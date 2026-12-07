import * as Bowser from 'bowser';
import {
  GOOGLE_MEDIAPIPE_FACE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_HANDLE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_WASM_BASE_URL,
} from './Constants';
import { FaceLandmarker, HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
export type CAMERA_FACING_MODEL = 'user' | 'environment';
export type MediapipeModelStatus = 'not_loaded' | 'loading' | 'ready' | 'error';
export type FrameProcessingResult = {
  isNotValid: boolean; 
  elapsed: number;
  livenessResult: string | null;
  handResult: string | null;
};

export const isMobileDevice = () => {
  if (typeof window === 'undefined') {
    return false;
  }
  const parser = Bowser.getParser(window.navigator.userAgent);
  // Get the platform type string (e.g., 'mobile', 'tablet', 'desktop')
  const platformType = parser.getPlatformType();

  if (platformType === 'mobile' || platformType === 'tablet') {
    console.log(`This is a mobile phone. platformType: ${platformType}`);
    return true;
  } else {
    console.log(`This is not a mobile phone. platformType: ${platformType}`);
    return false;
  }
};

export const isIPhone = () => {
  if (typeof window === 'undefined') {
    return false;
  }
  const parser = Bowser.getParser(window.navigator.userAgent);
  const platform = parser.getPlatform();
  const osName = parser.getOSName(true); // lowercase, e.g., 'ios' or 'macos'

  // Check for iPhone
  const isIphone = platform.model === "iPhone" || platform.model === "iPad";
  console.log(`>>>>>>>>>>isIPhone: ${isIphone}, platform.model: ${platform.model}, osName: ${osName}`, window.navigator.userAgent);
  // Check for iPad (handles both older User-Agents and iPadOS 13+ desktop mode)
  // const isIpad =
  //   platform.model === "iPad" ||
  //   (osName === "macos" && navigator.maxTouchPoints > 1);
  // return isIPhone || isIpad;
  return isIphone;
}

export const getVideoConstraints = (facingMode: CAMERA_FACING_MODEL): MediaStreamConstraints => {
  return {
    audio: false,
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  };
};

export const loadGoogleMediapipe = async () => {
  const startModelLoadingTime = performance.now();
  const moduleWindow = window as Window & { Module?: unknown };
  const savedModule = moduleWindow.Module;
  moduleWindow.Module = null;
  try {
    // 1. Initialize MediaPipe Face Landmarker
    const filesetResolver = await FilesetResolver.forVisionTasks(GOOGLE_MEDIAPIPE_WASM_BASE_URL);

    // const [faceLandmarker, handLandmarker] = await Promise.all([
    //   FaceLandmarker.createFromOptions(filesetResolver, {
    //     baseOptions: {
    //       modelAssetPath: GOOGLE_MEDIAPIPE_FACE_LANDMARKER_URL,
    //       delegate: "GPU"
    //       // delegate: isIPhone() ? 'CPU' : "GPU",
    //     },
    //     runningMode: 'VIDEO',
    //     outputFaceBlendshapes: true,
    //     outputFacialTransformationMatrixes: true,
    //     numFaces: 1,
    //   }),
    //   HandLandmarker.createFromOptions(filesetResolver, {
    //     baseOptions: {
    //       modelAssetPath: GOOGLE_MEDIAPIPE_HANDLE_LANDMARKER_URL,
    //       delegate: "GPU"
    //       // delegate: isIPhone() ? 'CPU' : "GPU",
    //     },
    //     runningMode: 'VIDEO',
    //     numHands: 2,
    //   }),
    // ]);

    const faceLandmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
            modelAssetPath: GOOGLE_MEDIAPIPE_FACE_LANDMARKER_URL,
            delegate: "GPU",
            // delegate: isIPhone() ? 'CPU' : "GPU",
        },
        runningMode: "VIDEO",
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        numFaces: 1
    });

    const handLandmarker = await HandLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
            modelAssetPath: GOOGLE_MEDIAPIPE_HANDLE_LANDMARKER_URL,
            delegate: "GPU",
            // delegate: isIPhone() ? 'CPU' : "GPU",
        },
        runningMode: "VIDEO", // Use "VIDEO" for video files or webcam loops

        numHands: 2,
    });
    const endModelLoadingTime = performance.now();
    const elapsed = (endModelLoadingTime - startModelLoadingTime) / 1000;

    return { faceLandmarker, handLandmarker, elapsed };
  } finally {
    moduleWindow.Module = savedModule;
  }
};


export const isRealFace = (faceLandmarker: FaceLandmarker | null | undefined, video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
  if (!faceLandmarker) { return null;}
  const results = faceLandmarker.detectForVideo(video, performance.now());
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (results && results.faceLandmarks.length > 0) {
    // --- ANTI-SPOOFING LOGIC ---
    // Analyze depth: Real faces have variance in z-axis, 2D photos do not.
    const landmarks = results.faceLandmarks[0]; //478 points
    const zDepth = landmarks.map((l) => l.z);
    const maxZ = Math.max(...zDepth);
    const minZ = Math.min(...zDepth);
    const depthDifference = maxZ - minZ;
    if (depthDifference > 0.05) {
      // console.log('isRealFace: Real Face Detected ✅');
      return `Real Face Detected ✅`;
    } else {
      // console.log('isRealFace: Spoof Attempt: 2D Photo Detected ❌');
      return 'Spoof Attempt: 2D Photo Detected ❌';
    }
  } else {
    // console.log('isRealFace: No Face Detected');
    return 'No Face Detected'
  }
}

export const handDetected = (handLandmarker: HandLandmarker | null | undefined, video: HTMLVideoElement) => {
  if (!handLandmarker) { return null;}
  const results = handLandmarker.detectForVideo(video, performance.now());
  const count = results.landmarks.length;
  if (count > 0) {
    // Example: log the 21 normalized 3D landmarks for the first detected hand
    // console.log("Hand 0 Landmarks:", results.landmarks[0]);
    // console.log("Handedness:", results.handedness[0]);
    return `Hand Detected ✅. Count: ${count}`;
} else {
    // console.log('handDetected: No Hands Detected');
    return 'No Hands Detected'
  }
}

export const detectFaceAndHands = (faceLandmarker: FaceLandmarker | null | undefined, handLandmarker: HandLandmarker | null | undefined,video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): FrameProcessingResult => {
  if (!handLandmarker || !faceLandmarker) { return {isNotValid: true, elapsed: 0, livenessResult: null, handResult: null};}
  const startLoopTime = performance.now();
  const livenessResult = isRealFace(faceLandmarker, video, canvas, ctx);
  // console.log('Current time:', new Date().toLocaleTimeString(), `Liveness Result: ${livenessResult}`);
  const handResult = handDetected(handLandmarker, video);
  const endLoopTime = performance.now();
  const elapsed = (endLoopTime - startLoopTime) / 1000;
  const isNotValid = livenessResult?.includes('❌')  || handResult?.includes('❌') as boolean;
  // console.log('Current time:', new Date().toLocaleTimeString(), `Face and Hand Detection Time: ${elapsed.toFixed(2)} ms. Hand Result: ${handResult}`);
  return { livenessResult, handResult, isNotValid, elapsed };
}