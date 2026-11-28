/** A rounded UI end within 1 ms of the source end means the whole video. */
export function trimEndUs(endSeconds: number, durationUs: number): number {
	const endUs = Math.round(endSeconds * 1_000_000);
	return endUs >= durationUs - 1000 ? durationUs : endUs;
}

/** Finds the first grid slot for which this frame is nearest, breaking ties towards the earlier frame. */
export function nearestFrameSlot(
	previous: number | undefined,
	current: number,
	next: number | undefined,
	interval: number,
	end: number
): number | undefined {
	const slot =
		previous === undefined
			? 0
			: Math.floor((previous + current) / (2 * interval)) + 1;
	const time = slot * interval;
	if (time < end && (next === undefined || time <= (current + next) / 2))
		return time;
}
