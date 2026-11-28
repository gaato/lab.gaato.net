import type { EncodePlan } from './plan';
import type { TranscodeResult } from './transcode';

export type VideoWorkerPhase = 'loading' | 'inspect' | 'encode' | 'mux';

export interface VideoSourceInfo {
	durationUs: number;
	video: {
		codec: string;
		width: number;
		height: number;
		/** Clockwise rotation in degrees. */
		rotation: 0 | 90 | 180 | 270;
		fps: number;
		hasAlpha: boolean;
		bitrate: number;
	};
	audio?: {
		codec: string;
		channelCount: number;
		sampleRate: number;
		bitrate: number;
	};
}

export type VideoEngine = 'libav';
export type VideoBackground = 'black' | 'white';

export type VideoWorkerRequest =
	| {
			type: 'inspect';
			requestId: string | number;
			file: File;
			engine?: VideoEngine;
			keepAudio?: boolean;
	  }
	| {
			type: 'encode';
			requestId: string | number;
			file: File;
			targetBytes: number;
			trimStartUs: number;
			trimEndUs: number;
			keepAudio: boolean;
			engine?: VideoEngine;
			background?: VideoBackground;
	  }
	| { type: 'cancel'; requestId: string | number };

export type VideoWorkerErrorCode =
	| 'invalid_request'
	| 'container_unsupported'
	| 'codec_unsupported'
	| 'decode_unsupported'
	| 'encode_unsupported'
	| 'cancelled'
	| 'internal';

export class TranscodeError extends Error {
	constructor(
		readonly code: VideoWorkerErrorCode,
		message: string,
		readonly detail?: string
	) {
		super(message);
		this.name = 'TranscodeError';
	}
}

export type VideoWorkerResponse =
	| { type: 'info'; requestId: string | number; info: VideoSourceInfo }
	| {
			type: 'progress';
			requestId: string | number;
			phase: VideoWorkerPhase;
			fraction: number;
	  }
	| {
			type: 'plan';
			requestId: string | number;
			plan: EncodePlan;
	  }
	| ({ type: 'result'; requestId: string | number } & TranscodeResult)
	| {
			type: 'error';
			requestId: string | number;
			error: { code: VideoWorkerErrorCode; message: string; detail?: string };
	  };

function requestIdFrom(value: unknown): string | number {
	if (
		typeof value === 'object' &&
		value !== null &&
		'requestId' in value &&
		(typeof value.requestId === 'string' || typeof value.requestId === 'number')
	)
		return value.requestId;
	return 'unknown';
}

function isFile(value: unknown): value is File {
	return typeof File !== 'undefined' && value instanceof File;
}

export function validateVideoWorkerRequest(
	value: unknown
):
	| { ok: true; request: VideoWorkerRequest }
	| { ok: false; response: VideoWorkerResponse } {
	const requestId = requestIdFrom(value);
	if (typeof value !== 'object' || value === null || !('type' in value))
		return invalid(requestId);
	if (value.type === 'cancel')
		return { ok: true, request: { type: 'cancel', requestId } };
	if (!('file' in value) || !isFile(value.file)) return invalid(requestId);
	const engine = 'engine' in value ? value.engine : undefined;
	if (engine !== undefined && engine !== 'libav') return invalid(requestId);
	const keepAudio = 'keepAudio' in value ? value.keepAudio : undefined;
	if (keepAudio !== undefined && typeof keepAudio !== 'boolean')
		return invalid(requestId);
	if (value.type === 'inspect')
		return {
			ok: true,
			request: {
				type: 'inspect',
				requestId,
				file: value.file,
				...(engine && { engine }),
				...(keepAudio !== undefined && { keepAudio })
			}
		};
	const background = 'background' in value ? value.background : undefined;
	if (
		background !== undefined &&
		background !== 'black' &&
		background !== 'white'
	)
		return invalid(requestId);
	if (
		value.type !== 'encode' ||
		!('targetBytes' in value) ||
		typeof value.targetBytes !== 'number' ||
		!Number.isFinite(value.targetBytes) ||
		value.targetBytes <= 0 ||
		!('trimStartUs' in value) ||
		typeof value.trimStartUs !== 'number' ||
		!Number.isFinite(value.trimStartUs) ||
		value.trimStartUs < 0 ||
		!('trimEndUs' in value) ||
		typeof value.trimEndUs !== 'number' ||
		!Number.isFinite(value.trimEndUs) ||
		value.trimEndUs <= value.trimStartUs ||
		!('keepAudio' in value) ||
		typeof value.keepAudio !== 'boolean'
	)
		return invalid(requestId);
	return { ok: true, request: value as VideoWorkerRequest };
}

function invalid(requestId: string | number) {
	return {
		ok: false as const,
		response: {
			type: 'error' as const,
			requestId,
			error: {
				code: 'invalid_request' as const,
				message: 'expected a valid video worker request'
			}
		}
	};
}
