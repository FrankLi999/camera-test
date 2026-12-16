/// <reference lib="webworker" />

import {
  FilesetResolver,
  FaceLandmarker,
  HandLandmarker,
  PoseLandmarker,
  FaceLandmarkerResult,
  HandLandmarkerResult,
  PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import { loadGoogleMediapipe, RunningMode } from '@/utils/utils';


export interface WorkerResults {
  face?: FaceLandmarkerResult;
  hand?: HandLandmarkerResult;
  pose?: PoseLandmarkerResult;
}

// Model instances kept in Worker scope
let faceLandmarker: FaceLandmarker | null = null;
let handLandmarker: HandLandmarker | null = null;
let poseLandmarker: PoseLandmarker | null = null;
let currentMode: RunningMode = 'IMAGE';

async function initModels(runningMode: RunningMode) {
  currentMode = runningMode;

  const models = await loadGoogleMediapipe(runningMode);

  faceLandmarker = models.faceLandmarker;
  handLandmarker = models.handLandmarker;
  poseLandmarker = models.poseLandmarker;
  return models.elapsed;
}

async function ensureMode(targetMode: RunningMode) {
  if (currentMode !== targetMode) {
    currentMode = targetMode;
    await Promise.all([
      faceLandmarker?.setOptions({ runningMode: targetMode }),
      handLandmarker?.setOptions({ runningMode: targetMode }),
      poseLandmarker?.setOptions({ runningMode: targetMode }),
    ]);
  }
}

self.onmessage = async (event: MessageEvent) => {
  const { type, payload, requestId } = event.data;

  try {
    switch (type) {
      case 'LOAD_MODELS': {
        const elapsed = await initModels(payload?.runningMode || 'IMAGE');
        self.postMessage({ type: 'MODELS_LOADED', payload: {elapsed: elapsed}, requestId });
        break;
      }

      case 'RUN_IMAGE': {
        if (!faceLandmarker || !handLandmarker || !poseLandmarker) {
          throw new Error('Models not loaded yet.');
        }
        await ensureMode('IMAGE');

        // payload.image must be an ImageBitmap
        const imageBitmap: ImageBitmap = payload.image;

        const results: WorkerResults = {
          face: faceLandmarker.detect(imageBitmap),
          hand: handLandmarker.detect(imageBitmap),
          pose: poseLandmarker.detect(imageBitmap),
        };

        // Close bitmap to prevent memory leaks in the worker
        imageBitmap.close();

        self.postMessage({ type: 'INFERENCE_RESULT', payload: results, requestId });
        break;
      }

      case 'RUN_FACELANDMARKER_IMAGE': {
        if (!faceLandmarker) {
          throw new Error('Facelandmarker model has not been loaded yet.');
        }
        await ensureMode('IMAGE');

        // payload.image must be an ImageBitmap
        const imageBitmap: ImageBitmap = payload.image;

        const results: WorkerResults = {
          face: faceLandmarker.detect(imageBitmap),
        };

        // Close bitmap to prevent memory leaks in the worker
        imageBitmap.close();
        self.postMessage({ type: 'INFERENCE_RESULT', payload: results, requestId });
        break;
      }

      case 'RUN_VIDEO': {
        if (!faceLandmarker || !handLandmarker || !poseLandmarker) {
          throw new Error('Models not loaded yet.');
        }
        await ensureMode('VIDEO');

        // payload.image is an ImageBitmap, payload.timestamp is performance.now()
        const imageBitmap: ImageBitmap = payload.image;
        const timestamp: number = payload.timestamp;

        const results: WorkerResults = {
          face: faceLandmarker.detectForVideo(imageBitmap, timestamp),
          hand: handLandmarker.detectForVideo(imageBitmap, timestamp),
          pose: poseLandmarker.detectForVideo(imageBitmap, timestamp),
        };

        imageBitmap.close();

        self.postMessage({ type: 'INFERENCE_RESULT', payload: results, requestId });
        break;
      }

      case 'RUN_FACE_HAND_POSE_VIDEO': {
        if (!faceLandmarker || !handLandmarker || !poseLandmarker) {
          throw new Error('Models not loaded yet.');
        }
        await ensureMode('VIDEO');

        // payload.image is an ImageBitmap, payload.timestamp is performance.now()
        const imageBitmap: ImageBitmap = payload.image;
        const timestamp: number = payload.timestamp;

        const results: WorkerResults = {
          face: faceLandmarker.detectForVideo(imageBitmap, timestamp),
          hand: handLandmarker.detectForVideo(imageBitmap, timestamp),
          pose: poseLandmarker.detectForVideo(imageBitmap, timestamp),
        };

        imageBitmap.close();

        self.postMessage({ type: 'FACE_HAND_POSE_INFERENCE_RESULT', payload: results, requestId });
        break;
      }
    }
  } catch (error: any) {
    self.postMessage({
      type: 'ERROR',
      error: error?.message || 'Worker error',
      requestId,
    });
  }
};
