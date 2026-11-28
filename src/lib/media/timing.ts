/** A rounded UI end within 1 ms of the source end means the whole video. */
export function trimEndUs(endSeconds: number, durationUs: number): number {
	const endUs = Math.round(endSeconds * 1_000_000);
	return endUs >= durationUs - 1000 ? durationUs : endUs;
}
