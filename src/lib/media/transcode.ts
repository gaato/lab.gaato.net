import {
	ALL_FORMATS,
	BlobSource,
	BufferTarget,
	canEncodeAudio,
	Conversion,
	ConversionCanceledError,
	Input,
	MPEG_TS,
	Mp4OutputFormat,
	Output,
	UnsupportedInputFormatError,
	type ConversionAudioOptions,
	type InputTrack
} from 'mediabunny';

// Package exports hide the prebuilt classic workers. Vite emits these as raw assets.
import aacWorkerUrl from '../../../node_modules/@mediabunny/aac-encoder/dist/bundles/mediabunny-aac-encoder.worker.js?url&no-inline';
import ac3WorkerUrl from '../../../node_modules/@mediabunny/ac3/dist/bundles/mediabunny-ac3.worker.js?url&no-inline';
import mediabunnyWorkerUrl from '../../../node_modules/mediabunny/dist/bundles/mediabunny.worker.js?url&no-inline';
import turboresWorkerUrl from '../../../node_modules/turbores/dist/turbores.worker.js?url&no-inline';
import { nextAttemptBitrate, planEncode, type EncodePlan } from './plan';
import { trimEndUs } from './timing';
import type {
	VideoSourceInfo,
	VideoWorkerErrorCode,
	VideoWorkerPhase
} from './video-worker';

export class TranscodeError extends Error {
	constructor(
		readonly code: VideoWorkerErrorCode,
		message: string,
		readonly detail?: string
	) {
		super(message);
		this.name = 'TranscodeError';
	}
}

export interface CancellationToken {
	cancelled: boolean;
	conversion?: Conversion;
}

export interface TranscodeOptions {
	targetBytes: number;
	trimStartUs: number;
	trimEndUs: number;
	keepAudio: boolean;
	onProgress?: (phase: VideoWorkerPhase, fraction: number) => void;
	onPlan?: (plan: EncodePlan) => void;
	cancellation?: CancellationToken;
}

export type TranscodeResult = {
	mp4: Uint8Array;
	plan: EncodePlan;
	attempts: number;
	exceededTarget: boolean;
} & ({ audioDropped: true; audioCodec: string } | { audioDropped?: false });

export function createCancellationToken(): CancellationToken {
	return { cancelled: false };
}

export function cancelTranscode(token: CancellationToken): void {
	if (token.cancelled) return;
	token.cancelled = true;
	void token.conversion?.cancel().catch(() => {
		// Cancellation still takes precedence if output cleanup fails.
	});
}

function throwIfCancelled(token: CancellationToken): void {
	if (token.cancelled)
		throw new TranscodeError('cancelled', 'video compression was cancelled');
}

function setWorkerUrl(name: string, url: string): void {
	(globalThis as Record<symbol, unknown>)[Symbol.for(`${name}:workerUrl`)] =
		url;
}

function openInput(file: Blob): Input {
	setWorkerUrl('mediabunny', mediabunnyWorkerUrl);
	return new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
}

async function codecName(track: InputTrack): Promise<string> {
	return (
		(await track.getCodecParameterString()) ??
		(await track.getCodec()) ??
		String((await track.getInternalCodecId()) ?? 'unknown')
	);
}

async function readSource(input: Input) {
	const format = await input.getFormat().catch((error: unknown) => {
		if (error instanceof UnsupportedInputFormatError)
			throw new TranscodeError('container_unsupported', error.message);
		throw error;
	});
	const [video, audio] = await Promise.all([
		input.getPrimaryVideoTrack(),
		input.getPrimaryAudioTrack()
	]);
	if (!video)
		throw new TranscodeError(
			'codec_unsupported',
			'the file has no video track',
			'none'
		);

	// Transport stream timestamps can start at an arbitrary broadcast clock time.
	const [end, timeOrigin, videoInfo, audioInfo] = await Promise.all([
		input.computeDuration(),
		format === MPEG_TS ? input.getFirstTimestamp() : 0,
		Promise.all([
			codecName(video),
			video.getSquarePixelWidth(),
			video.getSquarePixelHeight(),
			video.getRotation(),
			video.computePacketStats()
		]),
		audio &&
			Promise.all([
				codecName(audio),
				audio.getNumberOfChannels(),
				audio.getSampleRate(),
				audio.computePacketStats()
			])
	]);
	const [codec, width, height, rotation, stats] = videoInfo;
	const info: VideoSourceInfo = {
		durationUs: Math.round((end - timeOrigin) * 1_000_000),
		video: {
			codec,
			width,
			height,
			rotation,
			fps: stats.averagePacketRate,
			bitrate: stats.averageBitrate
		}
	};
	if (audioInfo) {
		const [codec, channelCount, sampleRate, stats] = audioInfo;
		info.audio = {
			codec,
			channelCount,
			sampleRate,
			bitrate: stats.averageBitrate
		};
	}
	return { info, video, audio, timeOrigin, end };
}

export async function inspectVideo(file: Blob): Promise<VideoSourceInfo> {
	const input = openInput(file);
	try {
		return (await readSource(input)).info;
	} finally {
		input.dispose();
	}
}

async function audioOptions(
	plan: EncodePlan,
	source: Awaited<ReturnType<typeof readSource>>
): Promise<ConversionAudioOptions> {
	if (plan.audioMode === 'none') return { discard: true };
	if (plan.audioMode === 'copy') return {};

	const track = source.audio!;
	const codec = await track.getCodec();
	if ((codec === 'ac3' || codec === 'eac3') && !(await track.canDecode())) {
		setWorkerUrl('@mediabunny/ac3', ac3WorkerUrl);
		const { registerAc3Decoder } = await import('@mediabunny/ac3');
		registerAc3Decoder();
	}

	if (
		(await track.canDecode()) &&
		!(await canEncodeAudio('aac', { bitrate: plan.audioBitrate }))
	) {
		setWorkerUrl('@mediabunny/aac-encoder', aacWorkerUrl);
		const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
		registerAacEncoder();
	}

	return {
		codec: 'aac',
		bitrate: plan.audioBitrate,
		numberOfChannels: Math.min(2, source.info.audio!.channelCount)
	};
}

export async function transcodeVideo(
	file: Blob,
	options: TranscodeOptions
): Promise<TranscodeResult> {
	const token = options.cancellation ?? createCancellationToken();
	throwIfCancelled(token);
	const input = openInput(file);
	try {
		options.onProgress?.('inspect', 0);
		const source = await readSource(input);
		throwIfCancelled(token);
		const { info, video, timeOrigin, end } = source;
		const startUs = Math.max(0, options.trimStartUs);
		const endUs = trimEndUs(options.trimEndUs / 1_000_000, info.durationUs);
		if (endUs <= startUs)
			throw new TranscodeError('internal', 'trim range is empty');

		const plan = planEncode({
			...info.video,
			durationUs: endUs - startUs,
			videoSourceBitrate: info.video.bitrate,
			targetBytes: options.targetBytes,
			audioPresent: Boolean(info.audio),
			audioSourceBitrate: info.audio?.bitrate,
			audioCodec: info.audio?.codec,
			keepAudio: options.keepAudio
		});
		options.onPlan?.(plan);
		if ((await video.getCodec()) === 'prores' && !(await video.canDecode())) {
			setWorkerUrl('turbores', turboresWorkerUrl);
			const { registerProresDecoder } = await import('@mediabunny/prores');
			registerProresDecoder();
		}
		const audio = await audioOptions(plan, source);
		const rotated = info.video.rotation === 90 || info.video.rotation === 270;

		let bitrate = plan.videoBitrate;
		let smallest: TranscodeResult | undefined;
		for (let attempt = 1; attempt <= 3; attempt++) {
			throwIfCancelled(token);
			options.onProgress?.('encode', 0);
			const target = new BufferTarget();
			const conversion = await Conversion.init({
				input,
				output: new Output({
					format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
					target
				}),
				tracks: 'primary',
				trim: {
					start: timeOrigin + startUs / 1_000_000,
					end: endUs === info.durationUs ? end : timeOrigin + endUs / 1_000_000
				},
				video: {
					codec: 'avc',
					width: rotated ? plan.height : plan.width,
					height: rotated ? plan.width : plan.height,
					fit: 'fill',
					bitrate,
					keyFrameInterval: 2,
					forceTranscode: true,
					...(plan.fps < info.video.fps * 0.99 ? { frameRate: plan.fps } : {})
				},
				audio,
				copy: { boundaryPolicy: 'shrink' },
				tags: {},
				showWarnings: false
			});
			token.conversion = conversion;
			if (token.cancelled) {
				await conversion.cancel();
				throwIfCancelled(token);
			}
			const discardedVideo = conversion.discardedTracks.find(({ track }) =>
				track.isVideoTrack()
			);
			if (discardedVideo)
				throw new TranscodeError(
					'decode_unsupported',
					`video track discarded: ${discardedVideo.reason}`,
					info.video.codec
				);
			const discardedAudio = conversion.discardedTracks.find(
				({ track, reason }) =>
					track.isAudioTrack() && reason !== 'discarded_by_user'
			);

			conversion.onProgress = (fraction) =>
				options.onProgress?.(fraction < 1 ? 'encode' : 'mux', fraction);
			await conversion.execute();
			token.conversion = undefined;
			throwIfCancelled(token);
			if (!target.buffer)
				throw new TranscodeError(
					'internal',
					'MP4 conversion produced no output'
				);

			const mp4 = new Uint8Array(target.buffer);
			const result: TranscodeResult = {
				mp4,
				plan: discardedAudio
					? {
							...plan,
							videoBitrate: bitrate,
							audioMode: 'none',
							audioBitrate: 0
						}
					: { ...plan, videoBitrate: bitrate },
				attempts: attempt,
				exceededTarget: mp4.length > options.targetBytes,
				...(discardedAudio
					? { audioDropped: true, audioCodec: info.audio!.codec }
					: { audioDropped: false })
			};
			if (!result.exceededTarget) return result;
			if (!smallest || mp4.length < smallest.mp4.length) smallest = result;
			bitrate = nextAttemptBitrate(bitrate, mp4.length, options.targetBytes);
		}
		return { ...smallest!, attempts: 3 };
	} catch (error) {
		if (error instanceof ConversionCanceledError) token.cancelled = true;
		throwIfCancelled(token);
		throw error;
	} finally {
		token.conversion = undefined;
		input.dispose();
	}
}
