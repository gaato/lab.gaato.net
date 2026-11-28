import {
	cancelTranscode,
	createCancellationToken,
	inspectVideo,
	transcodeVideo,
	type CancellationToken
} from './transcode';
import {
	TranscodeError,
	validateVideoWorkerRequest,
	type VideoWorkerPhase,
	type VideoWorkerRequest,
	type VideoWorkerResponse
} from './video-worker';

type WorkerScope = {
	addEventListener(
		type: 'message',
		listener: (event: MessageEvent<VideoWorkerRequest>) => void
	): void;
	postMessage(message: VideoWorkerResponse, transfer?: Transferable[]): void;
};

const workerScope = globalThis as unknown as WorkerScope;
const active = new Map<string | number, CancellationToken>();

workerScope.addEventListener('message', async (event) => {
	const validated = validateVideoWorkerRequest(event.data);
	if (!validated.ok) {
		workerScope.postMessage(validated.response);
		return;
	}
	const request = validated.request;
	const { requestId } = request;
	if (request.type === 'cancel') {
		const token = active.get(requestId);
		if (token) cancelTranscode(token);
		return;
	}
	const onProgress = (phase: VideoWorkerPhase, fraction: number) =>
		workerScope.postMessage({ type: 'progress', requestId, phase, fraction });
	try {
		if (request.type === 'inspect') {
			const info = await inspectVideo(request.file, {
				engine: request.engine,
				onProgress
			});
			workerScope.postMessage({ type: 'info', requestId, info });
			return;
		}

		const token = createCancellationToken();
		active.set(requestId, token);
		const result = await transcodeVideo(request.file, {
			targetBytes: request.targetBytes,
			trimStartUs: request.trimStartUs,
			trimEndUs: request.trimEndUs,
			keepAudio: request.keepAudio,
			engine: request.engine,
			background: request.background,
			cancellation: token,
			onProgress,
			onPlan: (plan) =>
				workerScope.postMessage({ type: 'plan', requestId, plan })
		});
		workerScope.postMessage({ type: 'result', requestId, ...result }, [
			result.mp4.buffer as ArrayBuffer
		]);
	} catch (error) {
		workerScope.postMessage({
			type: 'error',
			requestId,
			error:
				error instanceof TranscodeError
					? { code: error.code, message: error.message, detail: error.detail }
					: {
							code: 'internal',
							message:
								error instanceof Error
									? error.message
									: 'video compression failed'
						}
		});
	} finally {
		active.delete(requestId);
	}
});
