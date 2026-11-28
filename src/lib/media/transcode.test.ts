import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { inspectVideo } from './transcode';

const libavBase = fileURLToPath(
	new URL('../../../static/vendor/libav/', import.meta.url)
);

async function fixture(name: string): Promise<Blob> {
	return new Blob([
		await readFile(new URL(`./fixtures/${name}`, import.meta.url))
	]);
}

describe('inspectVideo', () => {
	it('reports H.264 and AAC metadata and per-track bitrates', async () => {
		const info = await inspectVideo(await fixture('h264-aac.mp4'));
		expect(info).toMatchObject({
			durationUs: 2_000_000,
			video: {
				codec: 'avc1.64000d',
				width: 320,
				height: 240,
				rotation: 0,
				fps: 30,
				bitrate: 160_424
			},
			audio: { codec: 'mp4a.40.2', channelCount: 2, sampleRate: 44_100 }
		});
		expect(info.audio?.bitrate).toBeCloseTo(64_151.2, 1);
	});

	it('reports the clockwise rotation of a QuickTime HEVC track', async () => {
		const info = await inspectVideo(await fixture('hevc-rotated.mov'));
		expect(info).toMatchObject({
			durationUs: 1_000_000,
			video: { width: 320, height: 240, rotation: 270, fps: 30 },
			audio: { codec: 'mp4a.40.2', channelCount: 1, sampleRate: 48_000 }
		});
		expect(info.video.codec).toMatch(/^hvc1\./u);
	});

	it('reports the presentation end and average frame rate for a VFR video', async () => {
		const info = await inspectVideo(await fixture('vfr-jitter.mp4'));
		expect(info.durationUs).toBe(2_495_989);
		expect(info.video.fps).toBeCloseTo(30.0482, 4);
		expect(info.audio).toBeUndefined();
	});

	it('reads fragmented MP4', async () => {
		const info = await inspectVideo(await fixture('fragmented.mp4'));
		expect(info).toMatchObject({
			durationUs: 1_066_667,
			video: { width: 320, height: 240, rotation: 0 }
		});
		expect(info.video.fps).toBeCloseTo(30);
		expect(info.audio).toBeUndefined();
	});

	it('reports an unsupported container after fallback', async () => {
		await expect(
			inspectVideo(new Blob(['unknown format']), { libavBase })
		).rejects.toMatchObject({
			code: 'container_unsupported'
		});
	});
});

describe('libav inspection fallback', () => {
	it.each([
		{
			name: 'qtrle-argb.mov',
			codec: 'qtrle',
			fps: 10,
			hasAlpha: true,
			audio: undefined
		},
		{
			name: 'utvideo-pcm.avi',
			codec: 'utvideo',
			fps: 10,
			hasAlpha: false,
			audio: { codec: 'pcm_s16le', sampleRate: 22_050, channelCount: 1 }
		},
		{
			name: 'mpeg2-mp2.ts',
			codec: 'mpeg2video',
			fps: 25,
			hasAlpha: false,
			audio: { codec: 'mp2', sampleRate: 48_000, channelCount: 1 }
		},
		{
			name: 'h264-alac.mov',
			codec: 'h264',
			fps: 10,
			hasAlpha: false,
			audio: { codec: 'alac', sampleRate: 44_100, channelCount: 1 }
		}
	])(
		'reads $name with the fallback',
		async ({ name, codec, fps, hasAlpha, audio }) => {
			const info = await inspectVideo(await fixture(name), { libavBase });
			expect(info.video).toMatchObject({
				codec,
				width: 96,
				height: 64,
				fps,
				hasAlpha
			});
			expect(info.durationUs / 1_000_000).toBeCloseTo(1);
			if (audio) expect(info.audio).toMatchObject(audio);
			else expect(info.audio).toBeUndefined();
		}
	);

	it('forces libav for a recognized container and reads display rotation', async () => {
		const info = await inspectVideo(await fixture('hevc-rotated.mov'), {
			engine: 'libav',
			libavBase
		});
		expect(info.video).toMatchObject({ codec: 'hevc', rotation: 270 });
		expect(info.video.fps).toBeCloseTo(30);
	});

	it('reports square-pixel display dimensions for anamorphic MPEG-2', async () => {
		const info = await inspectVideo(await fixture('mpeg2-anamorphic.ts'), {
			engine: 'libav',
			libavBase
		});
		expect(info.video).toMatchObject({
			codec: 'mpeg2video',
			width: 112,
			height: 64
		});
	});
});
