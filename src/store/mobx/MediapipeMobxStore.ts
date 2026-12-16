import { makeAutoObservable, runInAction } from 'mobx';
import { loadGoogleMediapipe, MediapipeModelStatus } from '@/utils/utils';
import { FaceLandmarker, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import { run } from 'node:test';

export class MediapipeMobxStore {
  mediapipeStatus: MediapipeModelStatus = 'not_loaded';
  faceLandmarker: FaceLandmarker | null = null;
  handLandmarker: HandLandmarker | null = null;
  poseLandmarker: PoseLandmarker | null = null;
  timeToLoadMediaPipe = 0;
  constructor() {
    makeAutoObservable(this);
  }
  isLoading() {
    return this.mediapipeStatus === 'loading';
  }
  async loadMediapipe() {
    console.log('********************************Current time:', new Date().toLocaleTimeString(), '=== moboxStore.loadMediapipe. ', this.mediapipeStatus);
    if (this.mediapipeStatus !== 'not_loaded') return;
    runInAction(() => {
      this.mediapipeStatus = 'loading';
    });

    try {
      const { faceLandmarker, handLandmarker, poseLandmarker, elapsed } = await loadGoogleMediapipe();
      runInAction(() => {
        this.faceLandmarker = faceLandmarker;
        this.handLandmarker = handLandmarker;
        this.poseLandmarker = poseLandmarker;
        this.timeToLoadMediaPipe = elapsed;
        this.mediapipeStatus = 'ready';        
      });
      console.log('********************************Current time:', new Date().toLocaleTimeString(), '=== moboxStore.loadMediapipe. Model loaded', `elapsed: ${elapsed}`);
    } catch (err) {
      runInAction(() => {
        console.log('********************************Current time:', new Date().toLocaleTimeString(), '=== moboxStore.loadMediapipe. Failed to load models.', err);
        runInAction(() => {
          this.mediapipeStatus = 'error';  
        });
      });
    }
  }
}
