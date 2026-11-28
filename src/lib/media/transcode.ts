import {
	ALL_FORMATS,
	AudioSample,
	AudioSampleSource,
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
	VideoSample,
	VideoSampleSource,
	type ConversionVideoOptions,
	type ConversionAudioOptions,
	type InputTrack
} from 'mediabunny';

// Package exports hide the prebuilt classic workers. Vite emits these as raw assets.
import aacWorkerUrl from '../../../node_modules/@mediabunny/aac-encoder/dist/bundles/mediabunny-aac-encoder.worker.js?url&no-inline';
import ac3WorkerUrl from '../../../node_modules/@mediabunny/ac3/dist/bundles/mediabunny-ac3.worker.js?url&no-inline';
import mediabunnyWorkerUrl from '../../../node_modules/mediabunny/dist/bundles/mediabunny.worker.js?url&no-inline';
import turboresWorkerUrl from '../../../node_modules/turbores/dist/turbores.worker.js?url&no-inline';
import {
	LibavAudioDecodeError,
	openLibavSource,
	type LibavSource
} from './libav-source';
import { nextAttemptBitrate, planEncode, type EncodePlan } from './plan';
import { nearestFrameSlot, trimEndUs } from './timing';
import {
	TranscodeError,
	type VideoBackground,
	type VideoEngine,
	type VideoSourceInfo,
	type VideoWorkerPhase
} from './video-worker';

export interface CancellationToken {
	controller: AbortController;
	stop?: () => Promise<void>;
	stopping?: Promise<void>;
}

interface InspectOptions {
	engine?: VideoEngine;
	libavBase?: string;
	onProgress?: (phase: VideoWorkerPhase, fraction: number) => void;
}

export interface TranscodeOptions extends InspectOptions {
	targetBytes: number;
	trimStartUs: number;
	trimEndUs: number;
	keepAudio: boolean;
	background?: VideoBackground;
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
	return { controller: new AbortController() };
}

export function cancelTranscode(token: CancellationToken): void {
	if (token.controller.signal.aborted) return;
	token.controller.abort();
	token.stopping = token.stop?.().catch(() => {
		// Cancellation still takes precedence if output cleanup fails.
	});
}

function throwIfCancelled(token: CancellationToken): void {
	if (token.controller.signal.aborted)
		throw new TranscodeError('cancelled', 'video compression was cancelled');
}

function setWorkerUrl(name: string, url: string): void {
	(globalThis as Record<symbol, unknown>)[Symbol.for(`${name}:workerUrl`)] =
		url;
}

async function codecName(track: InputTrack): Promise<string> {
	return (
		(await track.getCodecParameterString()) ??
		(await track.getCodec()) ??
		String((await track.getInternalCodecId()) ?? 'unknown')
	);
}

async function readSource(input: Input) {
	const format = await input.getFormat();
	const [video, audio] = await Promise.all([
		input.getPrimaryVideoTrack(),
		input.getPrimaryAudioTrack()
	]);
	if (!video) return;

	// Transport stream timestamps can start at an arbitrary broadcast clock time.
	const [end, timeOrigin, videoInfo, audioInfo] = await Promise.all([
		input.computeDuration(),
		format === MPEG_TS ? input.getFirstTimestamp() : 0,
		Promise.all([
			codecName(video),
			video.getSquarePixelWidth(),
			video.getSquarePixelHeight(),
			video.getRotation(),
			video.computePacketStats(),
			video.canBeTransparent()
		]),
		audio &&
			Promise.all([
				codecName(audio),
				audio.getNumberOfChannels(),
				audio.getSampleRate(),
				audio.computePacketStats()
			])
	]);
	const [codec, width, height, rotation, stats, hasAlpha] = videoInfo;
	const info: VideoSourceInfo = {
		durationUs: Math.round((end - timeOrigin) * 1_000_000),
		video: {
			codec,
			width,
			height,
			rotation,
			fps: stats.averagePacketRate,
			hasAlpha,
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

type BunnySource = NonNullable<Awaited<ReturnType<typeof readSource>>> & {
	input: Input;
	audioDecodable: boolean;
};

async function canDecode(track: InputTrack): Promise<boolean> {
	if (await track.canDecode()) return true;
	switch (await track.getCodec()) {
		case 'prores': {
			setWorkerUrl('turbores', turboresWorkerUrl);
			const { registerProresDecoder } = await import('@mediabunny/prores');
			registerProresDecoder();
			break;
		}
		case 'ac3':
		case 'eac3': {
			setWorkerUrl('@mediabunny/ac3', ac3WorkerUrl);
			const { registerAc3Decoder } = await import('@mediabunny/ac3');
			registerAc3Decoder();
			break;
		}
		default:
			return false;
	}
	return track.canDecode();
}

async function selectSource(
	file: Blob,
	options: InspectOptions,
	signal?: AbortSignal,
	keepAudio?: boolean
): Promise<BunnySource | LibavSource> {
	options.onProgress?.('inspect', 0);
	const openLibav = () =>
		openLibavSource(
			file,
			{ signal, onProgress: options.onProgress },
			options.libavBase
		);
	if (options.engine === 'libav') return openLibav();

	setWorkerUrl('mediabunny', mediabunnyWorkerUrl);
	const input = new Input({
		formats: ALL_FORMATS,
		source: new BlobSource(file)
	});
	let retained = false;
	try {
		const source = await readSource(input).catch((error: unknown) => {
			if (!(error instanceof UnsupportedInputFormatError)) throw error;
		});
		signal?.throwIfAborted();
		if (!source) return await openLibav();

		const { video, audio } = source;
		let audioDecodable = false;
		if (keepAudio === undefined) {
			if (
				(await video.getCodec()) === null ||
				(audio && (await audio.getCodec()) === null)
			)
				return await openLibav();
		} else {
			if (!(await canDecode(video))) return await openLibav();
			if (keepAudio && audio) {
				audioDecodable = await canDecode(audio);
				if (!audioDecodable) {
					const libav = await openLibav().catch(() => signal?.throwIfAborted());
					// Mediabunny can still produce an MP4 if neither engine can decode the audio.
					if (libav?.audioDecodable) return libav;
				}
			}
		}
		retained = true;
		return { ...source, input, audioDecodable };
	} finally {
		if (!retained) input.dispose();
	}
}

export async function inspectVideo(
	file: Blob,
	options: InspectOptions = {}
): Promise<VideoSourceInfo> {
	const source = await selectSource(file, options);
	if ('input' in source) source.input.dispose();
	return source.info;
}

async function prepareAac(
	bitrate: number,
	channelCount: number,
	sampleRate: number
) {
	if (
		await canEncodeAudio('aac', {
			bitrate,
			numberOfChannels: channelCount,
			sampleRate
		})
	)
		return;
	setWorkerUrl('@mediabunny/aac-encoder', aacWorkerUrl);
	const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
	registerAacEncoder();
}

function compositor(
	width: number,
	height: number,
	background: VideoBackground
) {
	const canvas = new OffscreenCanvas(width, height);
	const context = canvas.getContext('2d', { alpha: false });
	if (!context)
		throw new TranscodeError(
			'encode_unsupported',
			'a 2D canvas is unavailable',
			'H.264'
		);
	return (sample: VideoSample) => {
		context.fillStyle = background;
		context.fillRect(0, 0, width, height);
		sample.draw(context, 0, 0, width, height);
		return canvas;
	};
}

async function encodeBunny(
	source: BunnySource,
	output: Output,
	plan: EncodePlan,
	startUs: number,
	endUs: number,
	{ background = 'black', onProgress }: TranscodeOptions,
	token: CancellationToken
) {
	const { info, timeOrigin, end } = source;
	const rotated = info.video.rotation % 180 !== 0;
	const width = rotated ? plan.height : plan.width;
	const height = rotated ? plan.width : plan.height;
	const composite = info.video.hasAlpha
		? compositor(width, height, background)
		: undefined;
	const video: ConversionVideoOptions = {
		codec: 'avc',
		width,
		height,
		fit: 'fill',
		bitrate: plan.videoBitrate,
		keyFrameInterval: 2,
		...(plan.fps < info.video.fps * 0.99 ? { frameRate: plan.fps } : {}),
		...(composite && {
			// Conversion applies its alpha setting before calling process.
			alpha: 'keep',
			process: (sample: VideoSample) =>
				new VideoSample(
					new VideoFrame(composite(sample), {
						timestamp: sample.microsecondTimestamp,
						alpha: 'discard'
					}),
					{ timestamp: sample.timestamp, duration: sample.duration }
				)
		})
	};
	let audio: ConversionAudioOptions = {};
	if (plan.audioMode === 'none') audio = { discard: true };
	if (plan.audioMode === 'encode-aac') {
		const { channelCount, sampleRate } = info.audio!;
		const numberOfChannels = Math.min(2, channelCount);
		if (source.audioDecodable)
			await prepareAac(plan.audioBitrate, numberOfChannels, sampleRate);
		audio = { codec: 'aac', bitrate: plan.audioBitrate, numberOfChannels };
	}
	const conversion = await Conversion.init({
		input: source.input,
		output,
		tracks: 'primary',
		trim: {
			start: timeOrigin + startUs / 1_000_000,
			end: endUs === info.durationUs ? end : timeOrigin + endUs / 1_000_000
		},
		video,
		audio,
		copy: { boundaryPolicy: 'shrink' },
		tags: {},
		showWarnings: false
	});
	token.stop = () => conversion.cancel();
	throwIfCancelled(token);
	if (conversion.discardedTracks.some(({ track }) => track === source.video))
		throw new TranscodeError(
			'decode_unsupported',
			'conversion discarded the video track',
			info.video.codec
		);
	conversion.onProgress = (fraction) =>
		onProgress?.(fraction < 1 ? 'encode' : 'mux', fraction);
	await conversion.execute();
	return (
		plan.audioMode !== 'none' &&
		conversion.discardedTracks.some(({ track }) => track === source.audio)
	);
}

async function encodeLibav(
	source: LibavSource,
	output: Output,
	plan: EncodePlan,
	startUs: number,
	endUs: number,
	{ background = 'black', onProgress }: TranscodeOptions,
	token: CancellationToken
) {
	const { info } = source;
	const video = new VideoSampleSource({
		codec: 'avc',
		bitrate: plan.videoBitrate,
		keyFrameInterval: 2
	});
	output.addVideoTrack(video, { rotation: info.video.rotation });
	const audio =
		plan.audioMode !== 'none' && source.audioDecodable
			? new AudioSampleSource({ codec: 'aac', bitrate: plan.audioBitrate })
			: undefined;
	if (audio) {
		const { channelCount, sampleRate } = info.audio!;
		await prepareAac(plan.audioBitrate, Math.min(2, channelCount), sampleRate);
		output.addAudioTrack(audio);
	}
	throwIfCancelled(token);

	const composite = compositor(plan.width, plan.height, background);
	const interval = source.frameIntervalUs;
	const gridInterval =
		plan.fps < info.video.fps * 0.99 ? 1_000_000 / plan.fps : undefined;
	const length = endUs - startUs;
	let previous: number | undefined;
	let pending: { sample: VideoSample; timestamp: number } | undefined;
	let written = false;

	async function writeVideo(next?: number) {
		if (!pending) return;
		using input = pending.sample;
		const { timestamp } = pending;
		pending = undefined;
		const slot =
			gridInterval === undefined
				? timestamp
				: nearestFrameSlot(previous, timestamp, next, gridInterval, length);
		previous = timestamp;
		if (slot === undefined) return;
		const duration =
			next === undefined ? interval : (gridInterval ?? next - timestamp);
		using sample = new VideoSample(composite(input), {
			timestamp: slot / 1_000_000,
			duration: Math.min(Math.max(0, duration), length - slot) / 1_000_000
		});
		await video.add(sample);
		written = true;
		onProgress?.('encode', Math.min(1, timestamp / length));
	}

	token.stop = () => output.cancel();
	try {
		await output.start();
		await source.decode({
			startUs,
			endUs,
			signal: token.controller.signal,
			async video(frame, timestamp) {
				await writeVideo(timestamp);
				pending = { sample: new VideoSample(frame.clone()), timestamp };
			},
			audio:
				audio &&
				(async (data, numberOfChannels, sampleRate, timestampUs) => {
					using sample = new AudioSample({
						data,
						format: 'f32-planar',
						numberOfChannels,
						sampleRate,
						timestamp: timestampUs / 1_000_000
					});
					await audio.add(sample);
				})
		});
		throwIfCancelled(token);
		await writeVideo();
		if (!written)
			throw new TranscodeError(
				'decode_unsupported',
				'no video frames in the selected range',
				info.video.codec
			);
		onProgress?.('mux', 1);
		await output.finalize();
		return plan.audioMode !== 'none' && !audio;
	} finally {
		pending?.sample.close();
	}
}

export async function transcodeVideo(
	file: Blob,
	options: TranscodeOptions
): Promise<TranscodeResult> {
	const token = options.cancellation ?? createCancellationToken();
	const check = () => throwIfCancelled(token);
	const { targetBytes, keepAudio, onProgress } = options;
	let source: Awaited<ReturnType<typeof selectSource>> | undefined;
	try {
		check();
		source = await selectSource(
			file,
			options,
			token.controller.signal,
			keepAudio
		);
		check();
		const { info } = source;
		const startUs = Math.max(0, options.trimStartUs);
		const endUs = trimEndUs(options.trimEndUs / 1_000_000, info.durationUs);
		if (endUs <= startUs)
			throw new TranscodeError('internal', 'trim range is empty');
		let plan = planEncode({
			...info.video,
			durationUs: endUs - startUs,
			videoSourceBitrate: info.video.bitrate,
			targetBytes,
			audioPresent: Boolean(info.audio),
			audioSourceBitrate: info.audio?.bitrate,
			audioCodec: info.audio?.codec,
			keepAudio
		});
		if (!('input' in source) && plan.audioMode === 'copy')
			plan.audioMode = 'encode-aac';
		options.onPlan?.(plan);

		let smallest: TranscodeResult | undefined;
		for (let attempt = 1; ;) {
			check();
			onProgress?.('encode', 0);

			const target = new BufferTarget();
			const output = new Output({
				format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
				target
			});
			let audioDropped: boolean;
			try {
				const encode =
					'input' in source
						? encodeBunny.bind(null, source)
						: encodeLibav.bind(null, source);
				audioDropped = await encode(
					output,
					plan,
					startUs,
					endUs,
					options,
					token
				);
			} catch (error) {
				if (
					!(error instanceof LibavAudioDecodeError) ||
					'input' in source ||
					!source.audioDecodable
				)
					throw error;
				// A started MP4 output already has its audio track. Retry with a fresh output.
				source = { ...source, audioDecodable: false };
				continue;
			} finally {
				token.stop = undefined;
				await token.stopping;
				if (output.state !== 'finalized' && output.state !== 'canceled')
					await output.cancel().catch(() => undefined);
			}
			check();
			if (!target.buffer)
				throw new TranscodeError(
					'internal',
					'MP4 conversion produced no output'
				);
			const mp4 = new Uint8Array(target.buffer);
			const result: TranscodeResult = {
				mp4,
				attempts: attempt,
				exceededTarget: mp4.length > targetBytes,
				...(audioDropped
					? {
							plan: { ...plan, audioMode: 'none', audioBitrate: 0 },
							audioDropped: true,
							audioCodec: info.audio!.codec
						}
					: { plan, audioDropped: false })
			};
			if (!result.exceededTarget) return result;
			if (!smallest || mp4.length < smallest.mp4.length) smallest = result;
			if (attempt === 3) return { ...smallest, attempts: attempt };
			plan = {
				...plan,
				videoBitrate: nextAttemptBitrate(
					plan.videoBitrate,
					mp4.length,
					targetBytes
				)
			};
			attempt++;
		}
	} catch (error) {
		if (error instanceof ConversionCanceledError) token.controller.abort();
		check();
		throw error;
	} finally {
		if (source && 'input' in source) source.input.dispose();
	}
}
