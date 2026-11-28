import { describe, expect, it } from 'vitest';

import { validateVideoWorkerRequest } from './video-worker';

describe('video worker protocol', () => {
	it('preserves request IDs on malformed requests', () => {
		expect(validateVideoWorkerRequest({ requestId: 'bad' })).toEqual({
			ok: false,
			response: {
				type: 'error',
				requestId: 'bad',
				error: {
					code: 'invalid_request',
					message: 'expected a valid video worker request'
				}
			}
		});
	});

	it('accepts cancellation without a File', () => {
		expect(
			validateVideoWorkerRequest({ type: 'cancel', requestId: 3 })
		).toEqual({
			ok: true,
			request: { type: 'cancel', requestId: 3 }
		});
	});

	it.each([
		{ trimEndUs: 5, ok: false },
		{ trimEndUs: 15, ok: true }
	])('validates encode requests ending at $trimEndUs', ({ trimEndUs, ok }) => {
		// Node does not expose File in every supported version.
		const previous = globalThis.File;
		class TestFile {}
		Object.defineProperty(globalThis, 'File', {
			value: TestFile,
			configurable: true
		});
		try {
			expect(
				validateVideoWorkerRequest({
					type: 'encode',
					requestId: 1,
					file: new TestFile(),
					targetBytes: 10,
					trimStartUs: 10,
					trimEndUs,
					keepAudio: true
				})
			).toMatchObject(
				ok ? { ok } : { ok, response: { error: { code: 'invalid_request' } } }
			);
		} finally {
			Object.defineProperty(globalThis, 'File', {
				value: previous,
				configurable: true
			});
		}
	});
});
