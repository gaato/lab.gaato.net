import type {
	AudioPlane,
	CodecParameters,
	Frame,
	Libav,
	LibavFrontend,
	Packet,
	Stream
} from './libav';
import { videoDecoderConfig } from './libav-webcodecs';
import {
	TranscodeError,
	type VideoSourceInfo,
	type VideoWorkerPhase
} from './video-worker';

const directory = '/vendor/libav/';
const frontend = 'libav-6.11.9.0.2-lab1.mjs';
const readLimit = 128 * 1024;
const noTimestamp = -(2 ** 63);
const avPacketKey = 1;
const avPacketDiscard = 4;
const avPixelFormatAlpha = 128;
const avDisplayMatrix = 5;
let loading: Promise<Libav> | undefined;
let loaded = false;
let pending = Promise.resolve();

type SourceControls = {
	check: () => void;
	onProgress?: (phase: VideoWorkerPhase, fraction: number) => void;
};

type DecodeRange = {
	startUs: number;
	endUs: number;
	keepAudio: boolean;
	signal?: AbortSignal;
	check: () => void;
	video: (frame: VideoFrame, timestampUs: number) => Promise<void>;
	audio: (
		data: Float32Array<ArrayBuffer>,
		channels: number,
		sampleRate: number,
		timestampUs: number
	) => Promise<void>;
};

async function load({ onProgress }: SourceControls) {
	const cold = !loaded;
	if (cold) onProgress?.('loading', 0);
	loading ??= (async () => {
		const inNode = import.meta.url.startsWith('file:');
		const baseUrl = inNode
			? new URL('../../../static' + directory, import.meta.url)
			: new URL(directory, globalThis.location.href);
		const base = inNode ? decodeURIComponent(baseUrl.pathname) : baseUrl.href;
		const url = new URL(frontend, baseUrl).href;
		const { default: module } = (await import(/* @vite-ignore */ url)) as {
			default: LibavFrontend;
		};
		const libav = await module.LibAV({ noworker: true, nothreads: true, base });
		loaded = true;
		return libav;
	})().catch((error: unknown) => {
		loading = undefined;
		throw error;
	});
	const libav = await loading;
	if (cold) onProgress?.('inspect', 0);
	return libav;
}

async function withDemuxer<T>(
	libav: Libav,
	file: Blob,
	check: () => void,
	run: (fmt: number, streams: Stream[], packet: number) => Promise<T>
): Promise<T> {
	// A readahead operation can suspend the single-threaded WASM instance.
	const previous = pending;
	let release!: () => void;
	pending = new Promise<void>((resolve) => {
		release = resolve;
	});
	await previous;
	const name = 'input';
	let opened = false;
	let fmt = 0;
	let packet = 0;
	try {
		check();
		await libav.mkreadaheadfile(name, file);
		opened = true;
		let streams: Stream[];
		try {
			[fmt, streams] = await libav.ff_init_demuxer_file(name);
		} catch (error) {
			throw new TranscodeError('container_unsupported', String(error));
		}
		check();
		packet = await libav.av_packet_alloc();
		return await run(fmt, streams, packet);
	} finally {
		try {
			if (packet) await libav.av_packet_free_js(packet);
			if (fmt) await libav.avformat_close_input_js(fmt);
			if (opened) await libav.unlinkreadaheadfile(name);
		} finally {
			release();
		}
	}
}

function timeUnitUs(stream: Stream) {
	return (stream.time_base_num * 1_000_000) / stream.time_base_den;
}

function timestamp(libav: Libav, stream: Stream, lo?: number, hi?: number) {
	if (lo === undefined) return undefined;
	const value = libav.i64tof64(lo, hi ?? 0);
	if (value !== noTimestamp) return Math.round(value * timeUnitUs(stream));
}

function packetTime(libav: Libav, stream: Stream, packet: Packet) {
	return (
		timestamp(libav, stream, packet.pts, packet.ptshi) ??
		timestamp(libav, stream, packet.dts, packet.dtshi)
	);
}

function checkRead(libav: Libav, status: number) {
	if (status !== libav.AVERROR_EOF && status !== -libav.EAGAIN && status < 0)
		throw new TranscodeError(
			'internal',
			`could not read video file (${status})`
		);
}

function rotation(
	params: CodecParameters
): VideoSourceInfo['video']['rotation'] {
	const data = params.coded_side_data?.find(
		({ type }) => type === avDisplayMatrix
	)?.data;
	if (!data || data.length < 36) return 0;
	const matrix = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const quarterTurns = Math.round(
		Math.atan2(matrix.getInt32(4, true), matrix.getInt32(0, true)) /
			(Math.PI / 2)
	);
	return (((quarterTurns + 4) % 4) *
		90) as VideoSourceInfo['video']['rotation'];
}

function bitrate(libav: Libav, params: CodecParameters) {
	return Math.max(
		0,
		libav.i64tof64(params.bit_rate ?? 0, params.bit_ratehi ?? 0)
	);
}

export async function openLibavSource(file: Blob, controls: SourceControls) {
	const libav = await load(controls);
	const { check } = controls;
	const probe = await withDemuxer(
		libav,
		file,
		check,
		async (fmt, streams, packet) => {
			const video = streams.find(
				({ codec_type }) => codec_type === libav.AVMEDIA_TYPE_VIDEO
			);
			const audio = streams.find(
				({ codec_type }) => codec_type === libav.AVMEDIA_TYPE_AUDIO
			);
			if (!video)
				throw new TranscodeError(
					'codec_unsupported',
					'the file has no video track',
					'none'
				);

			const params = await libav.ff_copyout_codecpar(video.codecpar);
			const codec = await libav.avcodec_get_name(video.codec_id);
			const descriptor =
				params.format >= 0 ? await libav.av_pix_fmt_desc_get(params.format) : 0;
			const hasAlpha = Boolean(
				descriptor &&
				(await libav.AVPixFmtDescriptor_flags(descriptor)) & avPixelFormatAlpha
			);
			const depth = descriptor
				? await libav.AVPixFmtDescriptor_comp_depth(params.format, 0)
				: 8;
			const audioParams =
				audio && (await libav.ff_copyout_codecpar(audio.codecpar));
			const audioDecodable = Boolean(
				audio && (await libav.avcodec_find_decoder(audio.codec_id))
			);

			// Stream frame-rate fields are not exported by this build. Sample initial packets.
			const times: { pts: number; duration: number }[] = [];
			let firstPacket: Uint8Array | undefined;
			for (let i = 0; i < 32 && times.length < 32; i++) {
				check();
				const [status, packets] = await libav.ff_read_frame_multi(fmt, packet, {
					limit: readLimit
				});
				checkRead(libav, status);
				for (const entry of packets[video.index] ?? []) {
					if ((entry.flags ?? 0) & avPacketDiscard) continue;
					firstPacket ??= entry.data;
					const pts = packetTime(libav, video, entry);
					if (pts !== undefined) {
						times.push({
							pts,
							duration:
								timestamp(libav, video, entry.duration, entry.durationhi) ?? 0
						});
					}
				}
				if (status === libav.AVERROR_EOF) break;
			}
			times.sort((a, b) => a.pts - b.pts);
			const originUs = times[0]?.pts ?? 0;
			const span = (times.at(-1)?.pts ?? originUs) - originUs;
			const interval =
				span > 0
					? span / (times.length - 1)
					: times[0]?.duration || 1_000_000 / 30;
			const durations = times
				.map(({ duration }) => duration)
				.filter((duration) => duration > 0)
				.sort((a, b) => a - b);
			const frameIntervalUs =
				durations[Math.floor(durations.length / 2)] ?? interval;
			const fps = 1_000_000 / interval;
			const formatDuration = libav.i64tof64(
				await libav.AVFormatContext_duration(fmt),
				await libav.AVFormatContext_durationhi(fmt)
			);
			const durationUs =
				video.duration > 0
					? video.duration * 1_000_000
					: formatDuration > 0
						? formatDuration
						: span + interval;
			const width = params.width ?? 0;
			const height = params.height ?? 0;
			const decoderConfig = videoDecoderConfig(
				codec,
				params,
				depth || 8,
				firstPacket
			);
			const softwareVideo =
				!decoderConfig &&
				Boolean(await libav.avcodec_find_decoder(video.codec_id));
			if ((!softwareVideo && !decoderConfig) || !width || !height)
				throw new TranscodeError(
					'decode_unsupported',
					'no video decoder available',
					codec
				);

			const info: VideoSourceInfo = {
				durationUs: Math.round(durationUs),
				video: {
					codec,
					width,
					height,
					rotation: rotation(params),
					fps,
					hasAlpha,
					bitrate: bitrate(libav, params)
				},
				...(audio &&
					audioParams && {
						audio: {
							codec: await libav.avcodec_get_name(audio.codec_id),
							channelCount: audioParams.channels ?? 0,
							sampleRate: audioParams.sample_rate ?? 0,
							bitrate: bitrate(libav, audioParams)
						}
					})
			};
			return {
				info,
				videoIndex: video.index,
				audioIndex: audio?.index,
				audioDecodable,
				decoderConfig,
				originUs,
				frameIntervalUs
			};
		}
	);

	return {
		info: probe.info,
		audioDecodable: probe.audioDecodable,
		frameIntervalUs: probe.frameIntervalUs,
		async decode(range: DecodeRange) {
			const run = (seek: boolean) =>
				withDemuxer(libav, file, range.check, (fmt, streams, packet) =>
					decodeRange(libav, fmt, packet, streams, probe, range, seek)
				);
			if (range.startUs === 0 || !(await run(true))) await run(false);
		}
	};
}

type VideoDecoderState = {
	push: (packets: Packet[], fin: boolean) => Promise<void>;
	close: () => Promise<void> | void;
};

async function webVideoDecoder(
	config: VideoDecoderConfig,
	codec: string,
	libav: Libav,
	stream: Stream,
	emit: (frame: VideoFrame) => Promise<void>,
	check: () => void,
	signal?: AbortSignal
): Promise<VideoDecoderState> {
	const unsupported = () =>
		new TranscodeError(
			'decode_unsupported',
			'WebCodecs could not decode the video',
			codec
		);
	if (
		typeof VideoDecoder === 'undefined' ||
		!(await VideoDecoder.isConfigSupported(config).catch(() => null))?.supported
	)
		throw unsupported();

	check();
	const frames: VideoFrame[] = [];
	let failed = false;
	let keyNeeded = true;
	const decoder = new VideoDecoder({
		output: (frame) => frames.push(frame),
		error: () => {
			failed = true;
		}
	});
	try {
		decoder.configure(config);
	} catch {
		decoder.close();
		throw unsupported();
	}

	async function drain() {
		if (failed) throw unsupported();
		while (frames.length) {
			const frame = frames.shift()!;
			// The caller receives a borrowed frame and finishes with it before this returns.
			try {
				await emit(frame);
			} finally {
				frame.close();
			}
		}
	}

	function close() {
		if (decoder.state !== 'closed') decoder.close();
		for (const frame of frames.splice(0)) frame.close();
	}
	signal?.addEventListener('abort', close, { once: true });

	return {
		async push(packets, fin) {
			for (const packet of packets) {
				check();
				if (failed) throw unsupported();
				const key = Boolean((packet.flags ?? 0) & avPacketKey);
				if (keyNeeded && !key) continue;
				const timestamp = packetTime(libav, stream, packet);
				if (timestamp === undefined) continue;
				keyNeeded = false;
				while (decoder.decodeQueueSize >= 8 && !failed) {
					await new Promise<void>((resolve) => setTimeout(resolve, 0));
					check();
					await drain();
				}
				try {
					decoder.decode(
						new EncodedVideoChunk({
							type: key ? 'key' : 'delta',
							timestamp,
							data: packet.data
						})
					);
				} catch {
					throw unsupported();
				}
				await drain();
			}
			if (fin && !keyNeeded)
				await decoder.flush().catch(() => {
					throw unsupported();
				});
			await drain();
		},
		close() {
			signal?.removeEventListener('abort', close);
			close();
		}
	};
}

async function initDecoder(libav: Libav, stream: Stream) {
	const [, ctx, packet, frame] = await libav.ff_init_decoder(stream.codec_id, {
		codecpar: stream.codecpar,
		time_base: [stream.time_base_num, stream.time_base_den]
	});
	return {
		ctx,
		packet,
		frame,
		close: () => libav.ff_free_decoder(ctx, packet, frame)
	};
}

async function softwareVideoDecoder(
	libav: Libav,
	stream: Stream,
	codec: string,
	originUs: number,
	interval: number,
	emit: (frame: VideoFrame) => Promise<void>,
	check: () => void,
	inRange: (pts: number) => boolean
): Promise<VideoDecoderState> {
	const decoder = await initDecoder(libav, stream).catch(() => {
		throw new TranscodeError(
			'decode_unsupported',
			'libav could not initialize the video decoder',
			codec
		);
	});
	let dst = 0;
	let scale = 0;
	let scaleKey = '';
	let nextPts = originUs;
	return {
		async push(packets, fin) {
			const frames = await libav.ff_decode_multi(
				decoder.ctx,
				decoder.packet,
				decoder.frame,
				packets,
				{ fin, copyoutFrame: 'ptr' }
			);
			try {
				for (const frame of frames) {
					check();
					const pts =
						timestamp(
							libav,
							stream,
							await libav.AVFrame_best_effort_timestamp(frame),
							await libav.AVFrame_best_effort_timestamphi(frame)
						) ?? nextPts;
					nextPts = pts + interval;
					if (!inRange(pts)) continue;
					const width = await libav.AVFrame_width(frame);
					const height = await libav.AVFrame_height(frame);
					const format = await libav.AVFrame_format(frame);
					const key = `${width}/${height}/${format}`;
					if (scaleKey !== key) {
						if (scale) await libav.sws_freeContext(scale);
						scale = 0;
						scale = await libav.sws_getContext(
							width,
							height,
							format,
							width,
							height,
							libav.AV_PIX_FMT_RGBA,
							2,
							0,
							0,
							0
						);
						scaleKey = key;
					}
					dst ||= await libav.av_frame_alloc();
					await libav.av_frame_unref(dst);
					if (
						!scale ||
						!dst ||
						(await libav.sws_scale_frame(scale, dst, frame)) < 0
					)
						throw new TranscodeError(
							'decode_unsupported',
							'could not convert decoded video to RGBA',
							codec
						);
					const { data, layout } = await libav.ff_copyout_frame(dst);
					const video = new VideoFrame(data as Uint8Array<ArrayBuffer>, {
						format: 'RGBA',
						codedWidth: width,
						codedHeight: height,
						timestamp: pts,
						layout
					});
					try {
						await emit(video);
					} finally {
						video.close();
					}
				}
			} finally {
				for (const frame of frames) await libav.av_frame_free_js(frame);
			}
		},
		async close() {
			if (scale) await libav.sws_freeContext(scale);
			if (dst) await libav.av_frame_free_js(dst);
			await decoder.close();
		}
	};
}

export function toPlanarFloat(
	data: Frame['data'],
	sourceChannels: number,
	start: number,
	end: number
): Float32Array<ArrayBuffer> {
	const channels = Math.min(2, sourceChannels);
	const samples = end - start;
	const result = new Float32Array(samples * channels);
	const planar = Array.isArray(data);
	const stride = planar ? 1 : sourceChannels;
	for (let ch = 0; ch < channels; ch++) {
		const plane: AudioPlane = planar ? data[ch] : data;
		const offset = start * stride + (planar ? 0 : ch);
		const bias = plane instanceof Uint8Array ? 128 : 0;
		const float =
			plane instanceof Float32Array || plane instanceof Float64Array;
		const scale = float ? 1 : 2 ** (plane.BYTES_PER_ELEMENT * 8 - 1);
		for (let i = 0; i < samples; i++)
			result[ch * samples + i] =
				(Number(plane[offset + i * stride]) - bias) / scale;
	}
	return result;
}

async function decodeRange(
	libav: Libav,
	fmt: number,
	packet: number,
	streams: Stream[],
	probe: {
		info: VideoSourceInfo;
		videoIndex: number;
		audioIndex?: number;
		decoderConfig?: VideoDecoderConfig;
		originUs: number;
		frameIntervalUs: number;
	},
	range: DecodeRange,
	seek: boolean
) {
	const { info, originUs } = probe;
	const video = streams.find(({ index }) => index === probe.videoIndex)!;
	const audio = range.keepAudio
		? streams.find(({ index }) => index === probe.audioIndex)
		: undefined;
	const start = originUs + range.startUs;
	const end = originUs + range.endUs;
	const read = () =>
		libav.ff_read_frame_multi(fmt, packet, { limit: readLimit });
	let prefetched: Awaited<ReturnType<typeof read>> | undefined;
	if (seek) {
		const target = libav.f64toi64(Math.floor(start / timeUnitUs(video)));
		if (
			(await libav.avformat_seek_file_max(fmt, video.index, ...target, 0)) < 0
		)
			return false;
		prefetched = await read();
		const first = prefetched[1][video.index]?.[0];
		// Some unindexed streams report a successful seek to a delta frame.
		if (
			!first ||
			!((first.flags ?? 0) & avPacketKey) ||
			(packetTime(libav, video, first) ?? Infinity) > start
		)
			return false;
	}

	let videoDone = false;
	let audioDone = !audio;
	let nextAudioPts = originUs;
	function inRange(pts: number) {
		if (pts >= end) videoDone = true;
		return pts >= start && pts < end;
	}
	const emit = async (frame: VideoFrame) => {
		range.check();
		if (inRange(frame.timestamp))
			await range.video(frame, frame.timestamp - start);
	};
	const videoDecoder = probe.decoderConfig
		? await webVideoDecoder(
				probe.decoderConfig,
				info.video.codec,
				libav,
				video,
				emit,
				range.check,
				range.signal
			)
		: await softwareVideoDecoder(
				libav,
				video,
				info.video.codec,
				originUs,
				probe.frameIntervalUs,
				emit,
				range.check,
				inRange
			);

	let audioDecoder: Awaited<ReturnType<typeof initDecoder>> | undefined;
	try {
		if (audio) audioDecoder = await initDecoder(libav, audio);
		while (!videoDone || !audioDone) {
			// Let the worker receive cancel messages even when the input is already buffered.
			await new Promise<void>((resolve) => setTimeout(resolve, 0));
			range.check();
			const [status, packets] = prefetched ?? (await read());
			prefetched = undefined;
			checkRead(libav, status);
			const fin = status === libav.AVERROR_EOF;
			const videoPackets = packets[video.index] ?? [];
			for (let i = 0; !videoDone && i < videoPackets.length; i += 8) {
				range.check();
				await videoDecoder.push(videoPackets.slice(i, i + 8), false);
			}
			if (fin && !videoDone) await videoDecoder.push([], true);

			if (audio && audioDecoder && !audioDone) {
				const { ctx, packet, frame } = audioDecoder;
				const frames = await libav.ff_decode_multi(
					ctx,
					packet,
					frame,
					packets[audio.index] ?? [],
					{ fin }
				);
				for (const sample of frames) {
					range.check();
					const rate = sample.sample_rate || info.audio!.sampleRate;
					const channels = sample.channels || info.audio!.channelCount;
					const count = sample.nb_samples ?? 0;
					const pts =
						timestamp(
							libav,
							audio,
							sample.best_effort_timestamp,
							sample.best_effort_timestamphi
						) ??
						timestamp(libav, audio, sample.pts, sample.ptshi) ??
						nextAudioPts;
					nextAudioPts = pts + (count * 1_000_000) / rate;
					const from = Math.max(
						0,
						Math.ceil(((start - pts) * rate) / 1_000_000)
					);
					const to = Math.min(
						count,
						Math.ceil(((end - pts) * rate) / 1_000_000)
					);
					if (from < to) {
						await range.audio(
							toPlanarFloat(sample.data, channels, from, to),
							Math.min(2, channels),
							rate,
							Math.max(0, pts - start + (from * 1_000_000) / rate)
						);
					}
					if (nextAudioPts >= end) {
						audioDone = true;
						break;
					}
				}
			}
			if (fin) break;
		}
	} finally {
		try {
			await videoDecoder.close();
		} finally {
			await audioDecoder?.close();
		}
	}
	return true;
}

export type LibavSource = Awaited<ReturnType<typeof openLibavSource>>;
