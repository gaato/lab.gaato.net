import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Libav, LibavFrontend } from './libav';
import {
	LibavAudioDecodeError,
	openLibavSource,
	toPlanarFloat
} from './libav-source';
import { videoDecoderConfig } from './libav-webcodecs';
import { TranscodeError } from './video-worker';
import { nearestFrameSlot } from './timing';

const libavBase = fileURLToPath(
	new URL('../../../static/vendor/libav/', import.meta.url)
);

async function fixture(name: string) {
	return new Blob([
		await readFile(new URL(`./fixtures/${name}`, import.meta.url))
	]);
}

// The software decoder and scaler are real. The stand-in captures their output in Node.
function stubFrames() {
	const close = vi.fn();
	vi.stubGlobal(
		'VideoFrame',
		class {
			timestamp: number;
			close = close;
			constructor(_rgba: Uint8Array, init: VideoFrameBufferInit) {
				this.timestamp = init.timestamp;
			}
		}
	);
	return close;
}

afterEach(() => vi.unstubAllGlobals());

describe('nearestFrameSlot', () => {
	it('chooses the closest frame and resolves a tie in presentation order', () => {
		const pts = [5, 20, 35, 45, 74, 83, 99];
		const slots = pts.map((timestamp, i) =>
			nearestFrameSlot(pts[i - 1], timestamp, pts[i + 1], 40, 100)
		);
		expect(slots).toEqual([
			0,
			undefined,
			40,
			undefined,
			undefined,
			80,
			undefined
		]);
	});

	it('keeps one copy of a frame across a timing gap and respects the exclusive end', () => {
		expect(nearestFrameSlot(undefined, 0, 100, 20, 101)).toBe(0);
		expect(nearestFrameSlot(0, 100, undefined, 20, 60)).toBeUndefined();
	});
});

describe('toPlanarFloat', () => {
	it('trims and deinterleaves int16, keeping the first two channels', () => {
		const samples = Int16Array.of(0, 1, 2, -32768, 16384, 99, 8192, -16384, 99);
		expect(Array.from(toPlanarFloat(samples, 3, 1, 3))).toEqual([
			-1, 0.25, 0.5, -0.5
		]);
	});

	it('converts planar uint8 and preserves mono float samples', () => {
		expect(
			Array.from(toPlanarFloat([Uint8Array.of(0, 128, 192)], 1, 0, 3))
		).toEqual([-1, 0, 0.5]);
		expect(
			Array.from(toPlanarFloat([Float64Array.of(0.125, -0.25)], 1, 0, 2))
		).toEqual([0.125, -0.25]);
	});

	it('reports null frame data as an audio decode failure', () => {
		expect(() => toPlanarFloat(null, 1, 0, 1)).toThrow(LibavAudioDecodeError);
	});
});

it('reads component depth using the pixel format descriptor', async () => {
	const url = libavBase + 'libav-6.11.9.0.2-lab1.mjs';
	const { default: frontend } = (await import(/* @vite-ignore */ url)) as {
		default: LibavFrontend;
	};
	const create = frontend.LibAV;
	let libav: Libav | undefined;
	let descriptor = 0;
	try {
		vi.spyOn(frontend, 'LibAV').mockImplementationOnce(async (options) => {
			libav = await create(options);
			const lookup = libav.av_pix_fmt_desc_get;
			vi.spyOn(libav, 'av_pix_fmt_desc_get').mockImplementation(
				async (format) => {
					descriptor = await lookup(format);
					return descriptor;
				}
			);
			vi.spyOn(libav, 'AVPixFmtDescriptor_comp_depth');
			return libav;
		});
		await openLibavSource(await fixture('mpeg2-mp2.ts'), {}, libavBase);
		expect(descriptor).toBeGreaterThan(0);
		expect(libav?.AVPixFmtDescriptor_comp_depth).toHaveBeenCalledWith(
			descriptor,
			0
		);
	} finally {
		vi.restoreAllMocks();
	}
});

it('reports double-precision PCM as undecodable and still decodes video', async () => {
	const source = await openLibavSource(
		await fixture('utvideo-f64.avi'),
		{},
		libavBase
	);
	expect(source.info.audio?.codec).toBe('pcm_f64le');
	expect(source.audioDecodable).toBe(false);
	stubFrames();
	const video = vi.fn();
	const audio = vi.fn();
	await source.decode({ startUs: 0, endUs: 400_000, video, audio });
	expect(video).toHaveBeenCalledTimes(4);
	expect(audio).not.toHaveBeenCalled();
});

it('rebases and trims MPEG-TS after a seek without losing the preceding keyframe', async () => {
	const source = await openLibavSource(
		await fixture('mpeg2-mp2.ts'),
		{},
		libavBase
	);
	const videoTimes: number[] = [];
	const audio: { timestamp: number; frames: number; rate: number }[] = [];
	stubFrames();
	await source.decode({
		startUs: 400_000,
		endUs: 560_000,
		async video(_frame, time) {
			videoTimes.push(time);
		},
		async audio(samples, channels, rate, timestamp) {
			audio.push({ timestamp, frames: samples.length / channels, rate });
		}
	});
	expect(videoTimes).toEqual([0, 40_000, 80_000, 120_000]);
	expect(audio[0].timestamp).toBeLessThan(1_000_000 / 48_000);
	expect(audio.every(({ rate }) => rate === 48_000)).toBe(true);
	expect(audio.reduce((total, sample) => total + sample.frames, 0)).toBe(7_680);
});

it('stops software decode on cancellation and releases the demuxer for the next job', async () => {
	const file = await fixture('qtrle-argb.mov');
	const controller = new AbortController();
	const cancelled = new TranscodeError('cancelled', 'cancelled');
	const source = await openLibavSource(
		file,
		{ signal: controller.signal },
		libavBase
	);
	let delivered = 0;
	const close = stubFrames();
	const decoding = source.decode({
		startUs: 0,
		endUs: 1_000_000,
		signal: controller.signal,
		async video() {
			delivered++;
			controller.abort(cancelled);
		}
	});
	const [, reloaded] = await Promise.all([
		expect(decoding).rejects.toBe(cancelled),
		openLibavSource(file, {}, libavBase)
	]);
	expect(delivered).toBe(1);
	expect(close).toHaveBeenCalledTimes(1);
	expect(reloaded.info.video.codec).toBe('qtrle');
});

it('reports the codec when the WebCodecs decoder is unavailable', async () => {
	const source = await openLibavSource(
		await fixture('h264-alac.mov'),
		{},
		libavBase
	);
	await expect(
		source.decode({
			startUs: 0,
			endUs: 1_000_000,
			async video() {}
		})
	).rejects.toMatchObject(
		new TranscodeError(
			'decode_unsupported',
			'WebCodecs could not decode the video',
			'h264'
		)
	);
});

it('constructs WebCodecs codec strings from config records and Annex B', () => {
	const avcC = Uint8Array.of(1, 0x64, 0, 0x0d, 255, 225, 0);
	const avcB = Uint8Array.of(0, 0, 0, 1, 0x67, 0x64, 0, 0x0d);
	const hvcC = Uint8Array.of(
		1,
		1,
		0x60,
		0,
		0,
		0,
		0x90,
		0,
		0,
		0,
		0,
		0,
		60,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0
	);
	const vpcC = Uint8Array.of(2, 31, 0xa2, 1, 1, 1, 0, 0);
	const av1C = Uint8Array.of(0x81, 0x04, 0x40, 0);
	const config = (name: string, extradata?: Uint8Array<ArrayBuffer>) =>
		videoDecoderConfig(name, { format: -1, extradata }, 8);
	expect(config('h264', avcC)).toMatchObject({
		codec: 'avc1.64000d',
		description: avcC
	});
	expect(config('h264', avcB)).not.toHaveProperty('description');
	expect(config('h264', avcB)?.codec).toBe('avc1.64000d');
	expect(config('hevc', hvcC)).toMatchObject({
		codec: 'hvc1.1.6.L60.90',
		description: hvcC
	});
	expect(config('vp8')?.codec).toBe('vp8');
	expect(config('vp9', vpcC)?.codec).toBe('vp09.02.31.10');
	expect(config('av1', av1C)?.codec).toBe('av01.0.04M.10');
});
