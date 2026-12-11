import * as Bowser from 'bowser';
import {
  GOOGLE_MEDIAPIPE_FACE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_HANDLE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_POSE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_WASM_BASE_URL,
} from './Constants';
import { FaceLandmarker, HandLandmarker, FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
export type CAMERA_FACING_MODEL = 'user' | 'environment';
export type MediapipeModelStatus = 'not_loaded' | 'loading' | 'ready' | 'error';
export type FrameProcessingResult = {
  isNotValid: boolean; 
  elapsed: number;
  livenessResult: string | null;
  handResult: string | null;
  poseResult?: string;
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
            // delegate: "GPU",
            delegate: isIPhone() ? 'CPU' : "GPU",
        },
        runningMode: "VIDEO",
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        numFaces: 1
    });

    const handLandmarker = await HandLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
            modelAssetPath: GOOGLE_MEDIAPIPE_HANDLE_LANDMARKER_URL,
            // delegate: "GPU",
            delegate: isIPhone() ? 'CPU' : "GPU",
        },
        runningMode: "VIDEO", // Use "VIDEO" for video files or webcam loops

        numHands: 2,
    });

    const poseLandmarker = await PoseLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: GOOGLE_MEDIAPIPE_POSE_LANDMARKER_URL,
          // delegate: "GPU",
          delegate: isIPhone() ? 'CPU' : "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
      });

    const endModelLoadingTime = performance.now();
    const elapsed = (endModelLoadingTime - startModelLoadingTime) / 1000;

    return { faceLandmarker, handLandmarker, poseLandmarker, elapsed };
  } finally {
    moduleWindow.Module = savedModule;
  }
};


export const checkFace = (faceLandmarker: FaceLandmarker | null | undefined, video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
  if (!faceLandmarker) { return null;}
  const results = faceLandmarker.detectForVideo(video, performance.now());
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (results?.faceLandmarks.length === 1) {
    // --- ANTI-SPOOFING LOGIC ---
    // Analyze depth: Real faces have variance in z-axis, 2D photos do not.
    const landmarks = results.faceLandmarks[0]; //478 points
    const categories = results.faceBlendshapes?.[0]?.categories;
    let gazing = "Center✅";
    if (categories) {
      const val = (k: string) => categories.find((c) => c.categoryName === k)?.score ?? 0;
      const lookLeft = (val("eyeLookOutLeft") + val("eyeLookInRight")) / 2;
      const lookRight = (val("eyeLookInLeft") + val("eyeLookOutRight")) / 2;
      const lookUp = (val("eyeLookUpLeft") + val("eyeLookUpRight")) / 2;
      const lookDown = (val("eyeLookDownLeft") + val("eyeLookDownRight")) / 2;      
      if (lookLeft > 0.15) {
        gazing = "Left"
      } else if (lookRight > 0.08) {
        gazing = "Right❌"
      } else if (lookUp > 0.085) {
        gazing = "Up❌"
      } else if (lookDown > 0.028) {
        gazing = "Down❌"
      }
      console.log("------ gazing: ${gazing}. l: ${lookLeft}. r: ${lookRight}. u: ${lookUp}. d: ${lookDown}")
      // if (Math.abs(horiz) > 0.25) setDirection(horiz > 0 ? "Left" : "Right");
      // else if (Math.abs(vert) > 0.25) setDirection(vert > 0 ? "Up" : "Down");
      // else setDirection("Center");
    }
    // const zDepth = landmarks.map((l) => l.z);
    // const maxZ = Math.max(...zDepth);
    // const minZ = Math.min(...zDepth);
    // const depthDifference = maxZ - minZ;
    // if (depthDifference > 0.05) {
    //   // console.log('isRealFace: Real Face Detected ✅');
    //   return `Real face detected ✅`;
    // } else {
    //   // console.log('isRealFace: Spoof Attempt: 2D Photo Detected ❌');
    //   return 'Spoof attempt: 2D photo detected ❌';
    // }
    return `${gazing}`;
  } else if (!results || results?.faceLandmarks.length === 0) {
    // console.log('isRealFace: No Face Detected');
    return 'No face detected. ❌'
  } else {
    return `${results?.faceLandmarks.length} faces detected. ❌`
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
    return 'No Hands Detected ❌'
  }
}

export const checkShoulder = (poseLandmarker: PoseLandmarker | null | undefined, video: HTMLVideoElement) => {
  if (!poseLandmarker) { return null;}
  const result = poseLandmarker.detectForVideo(video, performance.now());
  // worldLandmarks are for 3d images
  console.log(`>>>>>>poseLandmarker >>l:>>>${result.landmarks.length}. w: ${result.worldLandmarks.length} `)
  if (result.landmarks.length === 1 && result.worldLandmarks.length === 1) {
    // evaluateShouldersSquareOn(result.landmarks[0], result.worldLandmarks[0])
    const imageLandmarks = result.landmarks[0];
    const worldLandmarks = result.worldLandmarks[0];
    const leftImg = imageLandmarks[11];
    const rightImg = imageLandmarks[12];
    const leftWorld = worldLandmarks[11];
    const rightWorld = worldLandmarks[12];

    if ((leftImg.visibility ?? 0) < 0.6 || (rightImg.visibility ?? 0) < 0.6) {
      console.log({
        isSquare: false,
        tiltAngleDeg: 0,
        yawAngleDeg: 0,
        return : "Shoulders not fully visible",
      });
      
      return `Shoulders not fully visible Shoulders Detected ❌` ;
    }

    console.log(" >>>> pose world x:", leftWorld.x, rightWorld.x);
    console.log(" >>>> pose world y:", leftWorld.y, rightWorld.y);
    console.log(" >>>> pose world z:", leftWorld.x, rightWorld.z);
    console.log(" >>>> pose image x:", leftImg.x, rightImg.x);
    console.log(" >>>> pose image y:", leftImg.y, rightImg.y);
    console.log(" >>>> pose image z:", leftImg.z, rightImg.z);
    
    const levelDiff = Math.abs(leftImg.y - rightImg.y);
    const depthDiff = Math.abs(leftImg.z - rightImg.z);

    const isLevel1 = levelDiff < 0.05;
    const isFacingForward1 = depthDiff < 0.15;

    // 1. Roll (Tilt) in 2D image plane
    const dxImg = Math.abs(leftImg.x - rightImg.x);
    const dyImg = Math.abs(leftImg.y - rightImg.y);
    const tiltAngleDeg = (Math.atan2(dyImg, dxImg) * 180) / Math.PI;

    // 2. Yaw (Torso rotation) using 3D world coordinates (meters)
    
    
    const dxWorld = Math.abs(leftWorld.x - rightWorld.x);
    const dzWorld = Math.abs(leftWorld.z - rightWorld.z);
    const yawAngleDeg = (Math.atan2(dzWorld, dxWorld) * 180) / Math.PI;

    // Thresholds: allow up to 5° tilt and 12° torso rotation
    const isLevel = tiltAngleDeg <= 5;
    const isFacingForward = yawAngleDeg <= 12;
    const isSquare = isLevel && isFacingForward;

    console.log(`Pose is square: ${isSquare}. isLevel1: ${isLevel1}, isFacingForward1: ${isFacingForward1}. yawAngleDeg: ${yawAngleDeg}. tiltAngleDeg: ${tiltAngleDeg} `);
    if (isSquare) {
      return "Shoulders are square-on ✅";
    } else if (!isLevel) {
      return "Level your shoulders (tilted). ❌";
    } else if (!isFacingForward) {
      return "Turn torso to face camera directly. ❌" ;
    }

  } else if (result.landmarks.length === 0) {
     return 'No Shoulder Detected ❌'
  } else {
    return `${result.landmarks.length} Shoulders Detected ❌`
  }
}


export const detectFaceAndHands = (faceLandmarker: FaceLandmarker | null | undefined, handLandmarker: HandLandmarker | null | undefined,video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): FrameProcessingResult => {
  if (!handLandmarker || !faceLandmarker) { return {isNotValid: true, elapsed: 0, livenessResult: null, handResult: null};}
  const startLoopTime = performance.now();
  const livenessResult = checkFace(faceLandmarker, video, canvas, ctx);
  // console.log('Current time:', new Date().toLocaleTimeString(), `Liveness Result: ${livenessResult}`);
  const handResult = handDetected(handLandmarker, video);
  const endLoopTime = performance.now();
  const elapsed = (endLoopTime - startLoopTime) / 1000;
  const isNotValid = livenessResult?.includes('❌')  || handResult?.includes('❌') as boolean;
  // console.log('Current time:', new Date().toLocaleTimeString(), `Face and Hand Detection Time: ${elapsed.toFixed(2)} ms. Hand Result: ${handResult}`);
  return { livenessResult, handResult, isNotValid, elapsed };
}

export const detectFaceAndHandsAndShoulder = (faceLandmarker: FaceLandmarker | null | undefined, handLandmarker: HandLandmarker | null | undefined, poseLandmarker: PoseLandmarker | null | undefined, video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): FrameProcessingResult => {
  if (!handLandmarker || !faceLandmarker) { return {isNotValid: true, elapsed: 0, livenessResult: null, handResult: null};}
  const startLoopTime = performance.now();
  const livenessResult = checkFace(faceLandmarker, video, canvas, ctx);
  // console.log('Current time:', new Date().toLocaleTimeString(), `Liveness Result: ${livenessResult}`);
  const handResult = handDetected(handLandmarker, video);
  const poseResult = checkShoulder(poseLandmarker, video) as string;
  const endLoopTime = performance.now();
  const elapsed = (endLoopTime - startLoopTime) / 1000;
  const isNotValid = livenessResult?.includes('❌')  || handResult?.includes('❌') as boolean;
  // console.log('Current time:', new Date().toLocaleTimeString(), `Face and Hand Detection Time: ${elapsed.toFixed(2)} ms. Hand Result: ${handResult}`);
  return { livenessResult, handResult, poseResult, isNotValid, elapsed };
}