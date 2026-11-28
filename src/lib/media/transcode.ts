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
import { openLibavSource, type LibavSource } from './libav-source';
import { nextAttemptBitrate, planEncode, type EncodePlan } from './plan';
import { nearestFrameSlot, trimEndUs } from './timing';
import {
	TranscodeError,
	type VideoBackground,
	type VideoEngine,
	type VideoSourceInfo,
	type VideoWorkerPhase
} from './video-worker';

export { TranscodeError } from './video-worker';

export interface CancellationToken {
	controller: AbortController;
	stop?: () => Promise<void>;
}

interface InspectOptions {
	engine?: VideoEngine;
	keepAudio?: boolean;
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
	void token.stop?.().catch(() => {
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

type BunnySource = Awaited<ReturnType<typeof readSource>> & { input: Input };
type Source = BunnySource | LibavSource;
type AttemptResult = { audioDropped: boolean } | { fallback: LibavSource };

// Inspecting metadata in Node does not require a WebCodecs implementation.
const metadataOnly = typeof globalThis.location === 'undefined';

async function prepareVideo(track: BunnySource['video']) {
	const codec = await track.getCodec();
	if (codec === 'prores' && !(await track.canDecode())) {
		setWorkerUrl('turbores', turboresWorkerUrl);
		const { registerProresDecoder } = await import('@mediabunny/prores');
		registerProresDecoder();
	}
	return Boolean(codec) && (metadataOnly || (await track.canDecode()));
}

async function prepareAudio(track: NonNullable<BunnySource['audio']>) {
	const codec = await track.getCodec();
	if ((codec === 'ac3' || codec === 'eac3') && !(await track.canDecode())) {
		setWorkerUrl('@mediabunny/ac3', ac3WorkerUrl);
		const { registerAc3Decoder } = await import('@mediabunny/ac3');
		registerAc3Decoder();
	}
	return Boolean(codec) && (metadataOnly || (await track.canDecode()));
}

function libavControls(options: InspectOptions, token: CancellationToken) {
	return {
		check: () => throwIfCancelled(token),
		onProgress: options.onProgress
	};
}

async function tryLibavAudio(
	file: Blob,
	controls: ReturnType<typeof libavControls>
) {
	try {
		const source = await openLibavSource(file, controls);
		return source.audioDecodable ? source : undefined;
	} catch {
		controls.check();
		// Conversion can still produce an MP4 without this audio track.
		return undefined;
	}
}

async function selectSource(
	file: Blob,
	options: InspectOptions,
	token: CancellationToken
): Promise<Source> {
	options.onProgress?.('inspect', 0);
	const controls = libavControls(options, token);
	if (options.engine === 'libav') return openLibavSource(file, controls);

	const input = openInput(file);
	let retained = false;
	try {
		let source: Awaited<ReturnType<typeof readSource>>;
		try {
			source = await readSource(input);
		} catch (error) {
			if (
				error instanceof TranscodeError &&
				(error.code === 'container_unsupported' ||
					error.code === 'codec_unsupported')
			) {
				return await openLibavSource(file, controls);
			}
			throw error;
		}
		controls.check();
		if (!(await prepareVideo(source.video)))
			return await openLibavSource(file, controls);
		if (
			options.keepAudio !== false &&
			source.audio &&
			!(await prepareAudio(source.audio))
		) {
			const libav = await tryLibavAudio(file, controls);
			if (libav) return libav;
		}
		retained = true;
		return { ...source, input };
	} finally {
		if (!retained) input.dispose();
	}
}

export async function inspectVideo(
	file: Blob,
	options: InspectOptions = {}
): Promise<VideoSourceInfo> {
	const source = await selectSource(file, options, createCancellationToken());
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

async function audioOptions(
	plan: EncodePlan,
	source: BunnySource
): Promise<ConversionAudioOptions> {
	if (plan.audioMode === 'none') return { discard: true };
	if (plan.audioMode === 'copy') return {};

	const { channelCount, sampleRate } = source.info.audio!;
	const numberOfChannels = Math.min(2, channelCount);
	if (await source.audio!.canDecode())
		await prepareAac(plan.audioBitrate, numberOfChannels, sampleRate);
	return { codec: 'aac', bitrate: plan.audioBitrate, numberOfChannels };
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

type AttemptOptions = {
	plan: EncodePlan;
	startUs: number;
	endUs: number;
	background: VideoBackground;
	token: CancellationToken;
	onProgress: TranscodeOptions['onProgress'];
	findAudioFallback: () => Promise<LibavSource | undefined>;
};

async function encodeBunny(
	file: Blob,
	source: BunnySource,
	output: Output,
	options: AttemptOptions
): Promise<AttemptResult> {
	const { plan, startUs, endUs, background, token, onProgress } = options;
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
		forceTranscode: true,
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
	const conversion = await Conversion.init({
		input: source.input,
		output,
		tracks: 'primary',
		trim: {
			start: timeOrigin + startUs / 1_000_000,
			end: endUs === info.durationUs ? end : timeOrigin + endUs / 1_000_000
		},
		video,
		audio: await audioOptions(plan, source),
		copy: { boundaryPolicy: 'shrink' },
		tags: {},
		showWarnings: false
	});
	let stopping: Promise<void> | undefined;
	token.stop = () => (stopping ??= conversion.cancel());
	try {
		throwIfCancelled(token);
		if (conversion.discardedTracks.some(({ track }) => track.isVideoTrack()))
			return {
				fallback: await openLibavSource(file, libavControls(options, token))
			};
		const audioDropped =
			plan.audioMode !== 'none' &&
			conversion.discardedTracks.some(
				({ track, reason }) =>
					track.isAudioTrack() && reason !== 'discarded_by_user'
			);
		if (audioDropped) {
			const fallback = await options.findAudioFallback();
			if (fallback) return { fallback };
		}
		throwIfCancelled(token);
		conversion.onProgress = (fraction) =>
			onProgress?.(fraction < 1 ? 'encode' : 'mux', fraction);
		await conversion.execute();
		return { audioDropped };
	} finally {
		token.stop = undefined;
		if (stopping) await stopping.catch(() => undefined);
	}
}

async function encodeLibav(
	source: LibavSource,
	output: Output,
	options: AttemptOptions
): Promise<AttemptResult> {
	const { plan, startUs, endUs, background, token, onProgress } = options;
	const { info } = source;
	const video = new VideoSampleSource({
		codec: 'avc',
		bitrate: plan.videoBitrate,
		keyFrameInterval: 2
	});
	output.addVideoTrack(video, { rotation: info.video.rotation });
	const keepAudio = plan.audioMode !== 'none' && source.audioDecodable;
	const audio = keepAudio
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
		const { sample: input, timestamp } = pending;
		const slot =
			gridInterval === undefined
				? timestamp
				: nearestFrameSlot(previous, timestamp, next, gridInterval, length);
		try {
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
		} finally {
			input.close();
			previous = timestamp;
			pending = undefined;
		}
	}

	let stopping: Promise<void> | undefined;
	token.stop = () => (stopping ??= output.cancel());
	try {
		await output.start();
		await source.decode({
			startUs,
			endUs,
			keepAudio,
			signal: token.controller.signal,
			check: () => throwIfCancelled(token),
			async video(frame, timestamp) {
				await writeVideo(timestamp);
				pending = {
					sample: new VideoSample(frame.clone(), { rotation: 0, flip: false }),
					timestamp
				};
			},
			async audio(data, numberOfChannels, sampleRate, timestampUs) {
				using sample = new AudioSample({
					data,
					format: 'f32-planar',
					numberOfChannels,
					sampleRate,
					timestamp: timestampUs / 1_000_000
				});
				await audio!.add(sample);
			}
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
		return { audioDropped: plan.audioMode !== 'none' && !keepAudio };
	} finally {
		token.stop = undefined;
		pending?.sample.close();
		if (stopping) await stopping.catch(() => undefined);
	}
}

export async function transcodeVideo(
	file: Blob,
	options: TranscodeOptions
): Promise<TranscodeResult> {
	const token = options.cancellation ?? createCancellationToken();
	const controls = libavControls(options, token);
	let source: Source | undefined;
	try {
		controls.check();
		source = await selectSource(file, options, token);
		let smallest: TranscodeResult | undefined;
		let attempt = 1;
		let audioFallback: Promise<LibavSource | undefined> | undefined;
		let retryBitrate: number | undefined;
		while (true) {
			controls.check();
			const { info } = source;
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
			if (!('input' in source) && plan.audioMode === 'copy')
				plan.audioMode = 'encode-aac';
			if (retryBitrate !== undefined) plan.videoBitrate = retryBitrate;
			if (attempt === 1) options.onPlan?.(plan);
			options.onProgress?.('encode', 0);

			const target = new BufferTarget();
			const output = new Output({
				format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
				target
			});
			const attemptOptions: AttemptOptions = {
				plan,
				startUs,
				endUs,
				background: options.background ?? 'black',
				token,
				onProgress: options.onProgress,
				findAudioFallback: () =>
					(audioFallback ??= tryLibavAudio(file, controls))
			};
			let outcome: AttemptResult;
			try {
				outcome =
					'input' in source
						? await encodeBunny(file, source, output, attemptOptions)
						: await encodeLibav(source, output, attemptOptions);
			} finally {
				if (output.state !== 'finalized' && output.state !== 'canceled')
					await output.cancel().catch(() => undefined);
			}
			controls.check();
			if ('fallback' in outcome) {
				if ('input' in source) source.input.dispose();
				source = outcome.fallback;
				retryBitrate = undefined;
				continue;
			}
			if (!target.buffer)
				throw new TranscodeError(
					'internal',
					'MP4 conversion produced no output'
				);
			const mp4 = new Uint8Array(target.buffer);
			const result: TranscodeResult = {
				mp4,
				attempts: attempt,
				exceededTarget: mp4.length > options.targetBytes,
				...(outcome.audioDropped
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
			retryBitrate = nextAttemptBitrate(
				plan.videoBitrate,
				mp4.length,
				options.targetBytes
			);
			attempt++;
		}
	} catch (error) {
		if (error instanceof ConversionCanceledError) token.controller.abort();
		controls.check();
		throw error;
	} finally {
		if (source && 'input' in source) source.input.dispose();
	}
}
