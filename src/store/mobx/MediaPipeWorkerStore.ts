import { makeAutoObservable, runInAction } from 'mobx';
import type { WorkerResults } from '@/workers/mediapipe.worker';
import { MediapipeModelStatus, RunningMode, analysisFaceAndHandsAndShoulderResult, FrameProcessingResult } from '@/utils/utils';

export class MediaPipeWorkerStore {
  mediapipeStatus: MediapipeModelStatus = 'not_loaded';
  private worker: Worker | null = null;
  private pendingRequests = new Map<
    string,
    { resolve: (val: any) => void; reject: (err: any) => void }
  >();

  // Observable states
  isProcessing = false;
  error: string | null = null;
  latestResults: WorkerResults | null = null;
  // processedResult: FrameProcessingResult|null = null;
  timeToLoadMediaPipe = 0;
  constructor() {
    makeAutoObservable(this);
  }

  private initWorker() {
    if (typeof window === 'undefined') return; // Prevent SSR execution
    if (this.worker) return;

    this.worker = new Worker(
      new URL('../workers/mediapipe.worker.ts', import.meta.url),
      { type: 'module' }
    );

    this.worker.onmessage = (event: MessageEvent) => {
      const { type, payload, error, requestId } = event.data;

      if (type === 'ERROR') {
        console.log('********************************Current time:', new Date().toLocaleTimeString(), '=== moboxStore.loadMediapipe. Failed to load models.', error);
        runInAction(() => {
          this.mediapipeStatus = 'error';  
          this.error = error;
          this.isProcessing = false;
        });
        this.pendingRequests.get(requestId)?.reject(new Error(error));
        this.pendingRequests.delete(requestId);
        return;
      }

      if (type === 'MODELS_LOADED') {
        runInAction(() => {
            this.timeToLoadMediaPipe = payload.elapsed;
            this.mediapipeStatus = 'ready';        
        });
        console.log('********************************Current time:', new Date().toLocaleTimeString(), '=== moboxStore.loadMediapipe. Model loaded', `elapsed: ${payload.elapsed}`);
        this.pendingRequests.get(requestId)?.resolve(true);
        this.pendingRequests.delete(requestId);
      }

      if (type === 'INFERENCE_RESULT') {
        runInAction(() => {
          this.latestResults = payload;
          this.isProcessing = false;
        });
        this.pendingRequests.get(requestId)?.resolve(payload);
        this.pendingRequests.delete(requestId);
      }

      if (type === 'FACE_HAND_POSE_INFERENCE_RESULT') {
        // const processedResult = analysisFaceAndHandsAndShoulderResult(payload.face, payload.hand, payload.pose);
        runInAction(() => {
          this.latestResults = payload;
          // this.processedResult = processedResult;
          this.isProcessing = false;
        });
        this.pendingRequests.get(requestId)?.resolve(payload);
        this.pendingRequests.delete(requestId);
      }
    };
  }

  private sendWorkerMessage<T>(
    type: string,
    payload?: any,
    transferables: Transferable[] = []
  ): Promise<T> {
    this.initWorker();
    if (!this.worker) {
      return Promise.reject(new Error('Web Worker not supported in this environment.'));
    }

    const requestId = crypto.randomUUID();

    return new Promise<T>((resolve, reject) => {
      this.pendingRequests.set(requestId, { resolve, reject });
      this.worker!.postMessage({ type, payload, requestId }, transferables);
    });
  }

  /**
   * MobX Action 1: Load Face, Hand, and Pose Landmarkers inside the Worker
   */
  async loadModels(initialMode: RunningMode = 'IMAGE') {
    if (this.mediapipeStatus !== 'not_loaded') return;

    runInAction(() => {
      this.mediapipeStatus = 'loading';
      this.error = null;
    });

    await this.sendWorkerMessage('LOAD_MODELS', { runningMode: initialMode });
  }

  /**
   * MobX Action 2: Run models in IMAGE mode inside the Worker
   */
  async runImageMode(imageSource: ImageBitmapSource): Promise<WorkerResults> {
    if (this.mediapipeStatus !== 'ready') throw new Error('Call loadModels() first.');

    runInAction(() => {
      this.isProcessing = true;
    });

    // Convert HTMLImageElement / Canvas / Blob into transferable ImageBitmap
    const bitmap = await createImageBitmap(imageSource);

    // Transfer ownership of the bitmap to the worker (zero-copy)
    return this.sendWorkerMessage<WorkerResults>(
      'RUN_IMAGE',
      { image: bitmap },
      [bitmap]
    );
  }

  /**
   * MobX Action 3: Run models in VIDEO mode inside the Worker
   */
  async runVideoMode(
    videoElement: HTMLVideoElement,
    timestamp: number = performance.now()
  ): Promise<WorkerResults> {
    if (this.mediapipeStatus !== 'ready') throw new Error('Call loadModels() first.');
    if (videoElement.readyState < 2) return {}; // Video frame not ready

    runInAction(() => {
      this.isProcessing = true;
    });

    // Extract current video frame as a transferable ImageBitmap
    const bitmap = await createImageBitmap(videoElement);

    return this.sendWorkerMessage<WorkerResults>(
      'RUN_VIDEO',
      { image: bitmap, timestamp },
      [bitmap]
    );
  }

  async analysisFaceAndHandsAndShoulder(videoElement: HTMLVideoElement, timestamp: number = performance.now()): Promise<WorkerResults> {
    if (this.mediapipeStatus !== 'ready') throw new Error('Call loadModels() first.');
    if (videoElement.readyState < 2) return {}; // Video frame not ready

    runInAction(() => {
      this.isProcessing = true;
    });

    // Extract current video frame as a transferable ImageBitmap
    const bitmap = await createImageBitmap(videoElement);

    return this.sendWorkerMessage<WorkerResults>(
      'RUN_FACE_HAND_POSE_VIDEO',
      { image: bitmap, timestamp },
      [bitmap]
    );
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    runInAction(() => {
      this.mediapipeStatus = 'not_loaded';
      this.latestResults = null;
    });
  }
}

export const mediaPipeWorkerStore = new MediaPipeWorkerStore();
