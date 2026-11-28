import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { inspectVideo } from './transcode';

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

	it('identifies unrecognized input for a future fallback', async () => {
		await expect(
			inspectVideo(new Blob(['unknown format']))
		).rejects.toMatchObject({
			code: 'container_unsupported'
		});
	});
});
