import { describe, expect, it } from 'vitest';

import { trimEndUs } from './timing';

describe('trim timing', () => {
	it.each([10_008_000, 2_495_989])(
		'preserves the entire %i us source',
		(duration) => {
			expect(trimEndUs(duration / 1_000_000, duration)).toBe(duration);
			expect(trimEndUs(Math.round(duration / 1000) / 1000, duration)).toBe(
				duration
			);
			expect(trimEndUs((duration - 999) / 1_000_000, duration)).toBe(duration);
			expect(trimEndUs((duration - 1001) / 1_000_000, duration)).toBe(
				duration - 1001
			);
		}
	);
});
