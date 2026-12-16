import * as Bowser from 'bowser';
import {
  GOOGLE_MEDIAPIPE_FACE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_HANDLE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_POSE_LANDMARKER_URL,
  GOOGLE_MEDIAPIPE_WASM_BASE_URL,
} from './Constants';
import { FaceLandmarker, HandLandmarker, FilesetResolver, PoseLandmarker, FaceLandmarkerResult, HandLandmarkerResult, PoseLandmarkerResult } from '@mediapipe/tasks-vision';
import { RefObject } from 'react';
export type CAMERA_FACING_MODEL = 'user' | 'environment';
export type MediapipeModelStatus = 'not_loaded' | 'loading' | 'ready' | 'error';
export type FrameProcessingResult = {
  isNotValid: boolean; 
  elapsed: number;
  livenessResult: string | null;
  handResult: string | null;
  poseResult?: string;
};
export type RunningMode = 'IMAGE' | 'VIDEO';
// Highlighted expression-related blendshapes to display cleanly

// there are no universal, one-size-fits-all thresholds for MediaPipe Face Landmarker blendshapes, 
// though a 0.4 to 0.5 baseline is commonly used as a starting point for prominent expressions

// Because the 52 ARKit-compatible blendshapes output continuous coefficients (0.0 to 1.0) designed primarily to drive 
// 3D avatar morph targets rather than act as binary classifiers, optimal thresholds vary significantly by 
// facial anatomy, camera angle, and lighting.

// High Variance Across Subjects. According to Google's Blendshape V2 model card, high-activation expression 
// items have a Mean Absolute Deviation (MAD) of ~0.20 across different subjects. A resting face for one user 
// might sit at 0.15 for mouthSmile, while another user's full smile might peak at 0.55



// Best Practices for Production

// • Neutral Baseline Calibration. Capture a 1–2 second neutral warmup window at session start to record the user's resting scores, 
//       then trigger expressions based on relative deltas (current_score - baseline_score > threshold) or min-max range normalization.
// • Hysteresis (Dual Thresholds). Prevent rapid flickering at the boundary by using a higher threshold to enter a state (e.g., 
//       score > 0.50 to trigger "smiling") and a lower threshold to exit it (e.g., score < 0.35 to return to "neutral").
// • Lightweight Classifier Over Hard Rules. If you need to classify complex emotions (e.g., anger, disgust, fear) rather than 
//       isolated mechanics like blinking, feed the 52-float vector into a small MLP, SVM, or logistic regression model trained on 
//       labeled frames rather than chaining hardcoded thresholds.

export const EXPRESSION_KEYS = new Set([
  "mouthSmileLeft", //0.40-0.50, Combining with cheekSquintLeft/Right (> 0.25) helps distinguish genuine smiles from subtle lip movements.
  "mouthSmileRight",
  
  "cheekSquintLeft",
  "cheekSquintRight",

  "mouthFrownLeft",
  "mouthFrownRight",
  "mouthPressLeft",
  "mouthPressRight",

  //moyth open/surprise
  "jawOpen", //0.35 - 0.50, Lower thresholds (~0.20) catch normal speech; higher thresholds (> 0.50) isolate yawning or surprise.
  "mouthPucker",
  
  // eyebrow raise
  "browInnerUp",  //0.4 - 0.50, 0.50 Sensitive to head pitch (tilting the head down can artificially elevate brow scores).
  "browOuterUpLeft",
  "browOuterUpRight",

  //frown/furrow
  "browDownLeft", //0.35 - 0.45, Frequently co-occurs with eyeSquintLeft/Right in bright lighting.
  "browDownRight",
  
  
  "eyeBlinkLeft", //0.45 - 0.55, Often paired with a 2–3 frame duration check to avoid false positives from partial squints.
  "eyeBlinkRight",

  "eyeWideLeft",
  "eyeWideRight",
  "eyeSquintLeft",
  "eyeSquintRight",

  "cheekPuff",

  
  "noseSneerLeft",
  "noseSneerRight"
]);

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

export const loadGoogleMediapipe = async (runningMode: RunningMode = "VIDEO") => {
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
        runningMode: runningMode,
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
        runningMode: runningMode, // Use "VIDEO" for video files or webcam loops

        numHands: 2,
    });

    const poseLandmarker = await PoseLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: GOOGLE_MEDIAPIPE_POSE_LANDMARKER_URL,
          // delegate: "GPU",
          delegate: isIPhone() ? 'CPU' : "GPU",
        },
        runningMode: runningMode,
        numPoses: 1,
      });

    const endModelLoadingTime = performance.now();
    const elapsed = (endModelLoadingTime - startModelLoadingTime) / 1000;

    return { faceLandmarker, handLandmarker, poseLandmarker, elapsed };
  } finally {
    moduleWindow.Module = savedModule;
  }
};


// Convert MediaPipe's column-major 4x4 transformation matrix to Euler angles (degrees)
const matrixToEuler = (m: number[]): { pitch: number; yaw: number; roll: number; pitch1: number; yaw1: number; roll1: number } => {
  // Rotation matrix elements (column-major: m[col * 4 + row])
  // [m0, m4, m8,  m12]
  // [m1, m5, m9,  m13]
  // [m2, m6, m10, m14]
  // [m3, m7, m11, m15]
  const r00 = m[0], r10 = m[1], r20 = m[2]; //column1
  const r01 = m[4], r11 = m[5], r21 = m[6]; // //column1
  const r02 = m[8], r12 = m[9], r22 = m[10]; // //column3

  const sy = Math.sqrt(r00 * r00 + r10 * r10); // 0, 1
  const singular = sy < 1e-6;

  let pitch: number, yaw: number, roll: number;

  if (!singular) {
    pitch = Math.atan2(r21, r22);    //6, 10
    yaw = Math.atan2(-r20, sy);      // -2 
    roll = Math.atan2(r10, r00);     // 1, 0
  } else {
    pitch = Math.atan2(-r12, r11); // -9, 5
    yaw = Math.atan2(-r20, sy);    // 2
    roll = 0;
  }

  // const toDeg = 180 / Math.PI;
  const toDeg =  (rad: number) => Math.round((rad * 180) / Math.PI);
  // https://medium.com/@susanne.thierfelder/head-pose-estimation-with-mediapipe-and-opencv-in-javascript-c87980df3acb
  const toDeg1 =  (rad: number) => (rad * 180) / Math.PI;
    
  const roll1 = toDeg1(Math.atan2(-r12, r22));
  const yaw1 = toDeg1(Math.atan2(r02, Math.sqrt(r00 * r00 + r01 * r01)));
  const pitch1 = toDeg1(Math.atan2(-r01, r00));

  return {
    // pitch: Math.round(pitch * toDeg),
    // yaw: Math.round(yaw * toDeg),
    // roll: Math.round(roll * toDeg),

    pitch: toDeg(pitch),
    yaw: toDeg(yaw),
    roll: toDeg(roll),
    roll1, 
    yaw1,
    pitch1
  };
}

const classifyPose = (pitch: number, yaw: number, roll: number): string => {
  const actions: string[] = [];

  // There are no universal hardcoded thresholds in MediaPipe for facialTransformationMatrixes, because the 4x4 matrix 
  // outputs continuous metric values rather than confidence scores. However, once you decompose the matrix into Euler 
  // angles (Pitch, Yaw, Roll), standard industry thresholds apply depending on your specific use case

  

  // Note: Signs may invert depending on whether your video feed is mirrored
  if (yaw > 2) actions.push(`Turning Left ${yaw}`); // 15
  else if (yaw < -2) actions.push(`Turning Right ${yaw}`);

  if (pitch > 4) actions.push(`Facing Down ${pitch}`); // 15
  else if (pitch < -4) actions.push(`Facing Up ${pitch}`); // 15

  if (roll > 2) actions.push(`Tilting Right ${roll}`); // 15
  else if (roll < -2) actions.push(`Tilting Left ${roll}`);

  return actions.length > 0 ? `${actions.join(" + ")} ❌`: `Facing Straight. r:${roll.toFixed(2)} y: ${yaw.toFixed(2)} p: ${pitch.toFixed(2)}✅`;
}

export const checkFace = (faceLandmarker: FaceLandmarker | null | undefined, video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => {
  if (!faceLandmarker) { return null;}
  return checkFaceResult(faceLandmarker.detectForVideo(video, performance.now()));
}

export const checkFaceResult = (results: FaceLandmarkerResult | null | undefined) => {
  if (!results) { return null;}
  if (results?.faceLandmarks.length === 1) {
    // --- ANTI-SPOOFING LOGIC ---
    // Analyze depth: Real faces have variance in z-axis, 2D photos do not.
    
    const categories = results.faceBlendshapes?.[0]?.categories;
    
    let expression = "Neutral✅";
    let gazing = 'Center ✅';
    if (categories) {
      const val = (k: string) => categories.find((c) => c.categoryName === k)?.score ?? 0;
      const lookLeft = (val("eyeLookOutLeft") + val("eyeLookInRight")) / 2;
      const lookRight = (val("eyeLookInLeft") + val("eyeLookOutRight")) / 2;
      const lookUp = (val("eyeLookUpLeft") + val("eyeLookUpRight")) / 2;
      const lookDown = (val("eyeLookDownLeft") + val("eyeLookDownRight")) / 2;    
      const openClose =   (val("eyeBlinkLeft") + val("eyeBlinkRight")) / 2;   
      const derivation = Math.sqrt((lookRight - lookLeft) * (lookRight - lookLeft) + (lookDown - lookUp) * (lookDown - lookUp));
      const derivation_threshold = 0.35; //0.15;

      // There are no universal, hard-coded thresholds for MediaPipe's eye-gaze blendshapes, because the scores (0.0 to 1.0) 
      // depend heavily on camera angle, lighting, distance, and individual eye anatomy.

      // However, developers commonly use 0.4 to 0.5 as a starting baseline for deliberate directional glances, combined 
      // with relative comparisons and temporal smoothing to prevent flickering

      // 0.25 - 0.30: Resting noise floor; rarely hits exact 0.0 due to camera placement above/below eye level.

      // Best practise:
      // 1. Use Differential Scoring. Instead of checking if a single score crosses a fixed number, compute a net directional vector:
      //     • horizontal_gaze = avg_look_right - avg_look_left
      //     • vertical_gaze = avg_look_up - avg_look_down
      //     • Trigger a direction when the net score exceeds a margin (e.g., > 0.35).

      // 2. Gate Against Blinks. When eyeBlinkLeft or eyeBlinkRight rises above 0.4, the model's iris visibility drops and eyeLookDown* 
      //       scores frequently spike falsely. Pause gaze evaluation during blinks.

      // 3. Average Both Eyes. Always average the paired metrics (e.g., (eyeLookOutLeft + eyeLookInRight) / 2) rather than checking each 
      // ```eye independently. Both eyes move together horizontally and vertically, so averaging cuts single-eye landmark jitter in half.

      // 4. Account for Head Pose. Blendshapes measure eye rotation relative to the head, not the camera. If a user turns their 
      //     head 30° left while looking straight at the webcam, eyeLookRight will spike. Combine blendshapes with 
      //     facialTransformationMatrixes if you need screen-space gaze.

      // 5. Apply Hysteresis & Smoothing. Use an Exponential Moving Average (EMA) over 3–5 frames and separate "enter" and "exit" thresholds 
      //     (e.g., trigger ON at 0.50, trigger OFF when dropping below 0.35) to eliminate rapid flickering.



      gazing = `Center l: ${lookLeft.toFixed(2)}. r: ${lookRight.toFixed(2)}, u: ${lookUp.toFixed(2)} d: ${lookDown.toFixed(2)} v: ${derivation.toFixed(2)}  ✅`;
      if (openClose > 0.5) {
        gazing = "()Closed ❌";
      } else if (lookLeft > 0.15) { //0/15
        gazing = `>>Left ${lookLeft.toFixed(2)} ❌`
      } else if (lookRight > 0.085) { //0.08
        gazing = `<<Right ${lookRight.toFixed(2)} ❌`
      } else if (lookUp > 0.085) { //0.085
        gazing = `||Up  ${lookUp.toFixed(2)} ❌`
      } else if (lookDown > 0.25) { 
        gazing = `^^Down  ${lookDown.toFixed(2)} ❌`
      } else if (derivation > derivation_threshold) {
        gazing = `<>NotCenter  ${derivation.toFixed(2)} ❌`
      }
      console.log(`------ gazing: ${gazing}. l: ${lookLeft}. r: ${lookRight}. u: ${lookUp}. d: ${lookDown} derivation: ${derivation}`);
      // if (Math.abs(horiz) > 0.25) setDirection(horiz > 0 ? "Left" : "Right");
      // else if (Math.abs(vert) > 0.25) setDirection(vert > 0 ? "Up" : "Down");
      // else setDirection("Center");
      const isSmile = (val("mouthSmileLeft") ?? 0) > 0.05 || (val("mouthSmileRight") ?? 0) > 0.05 as boolean;
      const mouthOpen = (val("jawOpen") ?? 0) > 0.15
      const eyeBrowActive = (val("browDownLeft") ?? 0 )> 0.15 || (val("browDownRight") ?? 0) > 0.15
      if (isSmile || mouthOpen || eyeBrowActive) {
        expression = `isSmile: ${isSmile}. mouthOpen: ${mouthOpen}. eyeBrowActive: ${eyeBrowActive} ❌`;
      }
      console.log("============ expression:", expression);
    }
    // const landmarks = results.faceLandmarks[0]; //478 points
    const matrix = results.facialTransformationMatrixes[0].data; //478 points
    const { pitch, yaw, roll, roll1, yaw1, pitch1 } = matrixToEuler(Array.from(matrix));
    const direction = classifyPose(pitch, yaw, roll);
    
    let tilting = `${roll1.toFixed(2)} ✅`;
    // mirrow mode
    if (roll1 < -4) { // should be -2
      tilting = `right ${roll1.toFixed(2)} ❌`
    } else if (roll1 > 4) { //should be 2
      tilting = `left ${roll1.toFixed(2)} ❌`;
    }
    let turning = `${yaw1.toFixed(2)} ✅`;;
    if (yaw1 < -4) { // // should be -2
      turning = `right ${yaw1.toFixed(2)}❌`
    } else if (yaw1 > 4) { //should be 2
      turning = `left ${yaw1.toFixed(2)}❌`;
    }

    let pitching = `${pitch1.toFixed(2)} ✅`;
    if (pitch1 < -6) {
      pitching = `up ${pitch1.toFixed(2)}❌`
    } else if (pitch1 > 6) {
      pitching = `down ${pitch1.toFixed(2)}❌`;
    }

    // Number(pitch.toFixed(2))
    console.log(`-------head pose: ${direction}. up/down: ${pitch.toFixed(2)}. tilting: ${roll.toFixed(2)}. turning: ${yaw.toFixed(2)}`); 

    console.log(`-------head pose 1: up/down: ${pitch1.toFixed(2)}/${pitching}. tilting: ${roll1.toFixed(2)}/${tilting}. turning: ${yaw1.toFixed(2)}/${turning}`); 
    

    return `${gazing}. direction:${direction}, pitching: ${pitching}, tilting: ${tilting}, turning: ${turning}. expression: ${expression} `;
  } else if (!results || results?.faceLandmarks.length === 0) {
    // console.log('isRealFace: No Face Detected');
    return 'No face detected. ❌'
  } else {
    return `${results?.faceLandmarks.length} faces detected. ❌`
  }
}

export const handDetected = (handLandmarker: HandLandmarker | null | undefined, video: HTMLVideoElement) => {
  if (!handLandmarker) { return null;}
  return handDetectedResult(handLandmarker.detectForVideo(video, performance.now()));
}

export const handDetectedResult = (results: HandLandmarkerResult| null | undefined) => {
  if (!results) { return null;}
  const count = results.landmarks.length;
  if (count > 0) {
    // Example: log the 21 normalized 3D landmarks for the first detected hand
    // console.log("Hand 0 Landmarks:", results.landmarks[0]);
    // console.log("Handedness:", results.handedness[0]);
    return `Hand Detected ❌. Count: ${count}`;
  } else {
    // console.log('handDetected: No Hands Detected');
    return 'No Hands Detected ✅'
  }
}

export const checkShoulderResult = (result: PoseLandmarkerResult | null | undefined) => {
  if (!result) { return null;}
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
    const isSquare1 = isLevel1 && isFacingForward1;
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

    console.log(`--------Shoulder pose. isSquare: ${isSquare}. isSquare1: ${isSquare1}, isLevel1: ${levelDiff}/${isLevel1}, isFacingForward1: ${depthDiff}/${isFacingForward1}. yawAngleDeg: ${yawAngleDeg}/${isFacingForward}. tiltAngleDeg: ${tiltAngleDeg}/${isLevel} `);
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

export const checkShoulder = (poseLandmarker: PoseLandmarker | null | undefined, video: HTMLVideoElement) => {
  if (!poseLandmarker) { return null;}
  return checkShoulderResult(poseLandmarker.detectForVideo(video, performance.now()));
}


export const analysisFaceAndHands = (faceLandmarker: FaceLandmarker | null | undefined, handLandmarker: HandLandmarker | null | undefined,video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): FrameProcessingResult => {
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

export const analysisFaceAndHandsAndShoulder = (faceLandmarker: FaceLandmarker | null | undefined, handLandmarker: HandLandmarker | null | undefined, poseLandmarker: PoseLandmarker | null | undefined, video: HTMLVideoElement, canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): FrameProcessingResult => {
  if (!handLandmarker || !faceLandmarker) { return {isNotValid: true, elapsed: 0, livenessResult: null, handResult: null};}
  const startLoopTime = performance.now();
  const livenessResult = checkFace(faceLandmarker, video, canvas, ctx);
  // console.log('Current time:', new Date().toLocaleTimeString(), `Liveness Result: ${livenessResult}`);
  const handResult = handDetected(handLandmarker, video);
  const poseResult = checkShoulder(poseLandmarker, video) as string;
  const endLoopTime = performance.now();
  const elapsed = (endLoopTime - startLoopTime) / 1000;
  const isNotValid = livenessResult?.includes('❌')  || handResult?.includes('❌') as boolean;
  console.log('*****************************Current time:', new Date().toLocaleTimeString(), `Time Spent to run three models: ${elapsed.toFixed(2)} ms. Hand Result: ${handResult}`);
  return { livenessResult, handResult, poseResult, isNotValid, elapsed };
}

export const analysisFaceAndHandsAndShoulderResult = (faceLandmarkerResult: FaceLandmarkerResult | null | undefined, handLandmarkerResult: HandLandmarkerResult| null | undefined, poseLandmarkerResult: PoseLandmarkerResult | null | undefined): FrameProcessingResult => {
  if (!handLandmarkerResult || !faceLandmarkerResult) { return {isNotValid: true, elapsed: 0, livenessResult: null, handResult: null};}
  const startLoopTime = performance.now();
  const livenessResult = checkFaceResult(faceLandmarkerResult);
  // console.log('Current time:', new Date().toLocaleTimeString(), `Liveness Result: ${livenessResult}`);
  const handResult = handDetectedResult(handLandmarkerResult);
  const poseResult = checkShoulderResult(poseLandmarkerResult) as string;
  const endLoopTime = performance.now();
  const elapsed = (endLoopTime - startLoopTime) / 1000;
  const isNotValid = livenessResult?.includes('❌')  || handResult?.includes('❌') as boolean;
  console.log('*****************************Current time:', new Date().toLocaleTimeString(), `Time Spent to run three models: ${elapsed.toFixed(2)} ms. Hand Result: ${handResult}`);
  return { livenessResult, handResult, poseResult, isNotValid, elapsed };
}

export interface LightingStatus {
  isValid: boolean;
  message: string;
  brightness: number;
  glareRatio: number;
  leftRightDiff: number;
};

//lighting uniformity, A recommended uniformity threshold is a coefficient of variation (CV) under 0.20 (20%), paired with a mean scene brightness 
// between 80 and 210 (on a 0–255 scale) to avoid under- or over-exposure.
const THRESHOLDS = {
  MIN_BRIGHTNESS: 80,   // Below this is too dark (0-255 scale)
  MAX_BRIGHTNESS: 210,  // Above this is blown out / overexposed
  MAX_CV: 0.20,         // Max allowed Coefficient of Variation (20% deviation)
  GRID_SIZE: 3,         // 3x3 grid
};

export const analyzeLighting = (videoRef: RefObject<HTMLVideoElement> , analysisCanvasRef: RefObject<HTMLCanvasElement> ) => {
    const video = videoRef.current;
    const canvas = analysisCanvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    // Downsample to a small size for fast pixel analysis
    const width = 160;
    const height = 120;

    // const sampleW = 320;
    // const sampleH = 240;
    canvas.width = width;
    canvas.height = height;

    // Draw current video frame
    ctx.drawImage(video, 0, 0, width, height);

    // Focus analysis on the center region (where the face/head sits inside the frame)
    // const roiX = Math.floor(width * 0.25);
    // const roiY = Math.floor(height * 0.15);
    const roiW = Math.floor(width * 0.5);
    const roiH = Math.floor(height * 0.7);

    const startX = Math.floor(width * 0.25);
    const endX = Math.floor(width * 0.75);
    const midX = Math.floor(width * 0.5);
    const startY = Math.floor(height * 0.15);
    const endY = Math.floor(height * 0.85);

    // const imageData = ctx.getImageData(roiX, roiY, roiW, roiH).data;
    const imageData  = ctx.getImageData(0, 0, width, height).data;
    // Focus analysis on the center region where the face/head sits (middle 50% width, 70% height)
    // const roiX = Math.floor(sampleW * 0.25);
    // const roiY = Math.floor(sampleH * 0.15);
    // const roiW = Math.floor(sampleW * 0.5);
    // const roiH = Math.floor(sampleH * 0.7);

    // const imageData = ctx.getImageData(roiX, roiY, roiW, roiH);
    // const data = imageData.data;

    let totalLuminance = 0;
    let blownOutPixels = 0;
    let leftLuminance = 0;
    let rightLuminance = 0;
    let leftCount = 0;
    let rightCount = 0;
    let edgeSum = 0, edgeCount = 0;
    const totalPixels = roiW * roiH;

    // for (let y = 0; y < roiH; y++) {
    //   for (let x = 0; x < roiW; x++) {
    //     const idx = (y * roiW + x) * 4;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {        
        const idx = (y * width + x) * 4;
        const r = imageData[idx];
        const g = imageData[idx + 1];
        const b = imageData[idx + 2];

        // Perceived luminance formula (Rec. 709)
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;

        // Standard: ITU-R BT.601 (formerly CCIR 601) in 1980s. Standard Definition Television (SDTV) and older CRT monitors
        // 0.299 * r + 0.587 * g + 0.114 * b (BT.601 / SDTV)
        // Where it is still used: Because it became the default standard for decades, it is still widely baked into legacy software, JPEG/YUV color space conversions, OpenCV (cv2.cvtColor(..., cv2.COLOR_BGR2GRAY)), and older web standards (like CSS filters).

        // Standard: ITU-R BT.709 (and the sRGB standard).  In the 1990s for High Definition Television (HDTV) and modern digital displays (LCD, OLED) -- much highrt green, lower red and blue, 
        // 0.2126 * r + 0.7152 * g + 0.0722 * b (BT.709 / sRGB / HDTV)
        // Modern screens use different color primaries (specifically a much brighter, more saturated green primary), so the weights were adjusted to match human eye sensitivity to modern displays.
        // Where it is used: Modern video (HD/4K), web graphics (sRGB), modern image processing pipelines, and accessibility contrast ratio calculations (WCAG).

        const inCenterY = y >= startY && y <= endY;
        if (inCenterY) {
          totalLuminance += luminance;

          // Check for harsh glare / overexposure
          if (luminance > 245) {
            blownOutPixels++;
          }
        }
        if (inCenterY && x >= startX && x < midX) {
          leftLuminance += luminance;
          leftCount++;
        } else if (inCenterY && x >= midX && x <= endX) {
          rightLuminance += luminance;
          rightCount++;
        } else {
          edgeSum += luminance;
          edgeCount++;
        }
      }
    }

    const avgBrightness = totalLuminance / totalPixels;
    const glareRatio = blownOutPixels / totalPixels;
    const avgLeft = leftLuminance / leftCount;
    const avgRight = rightLuminance / rightCount;
    const leftRightDiff = Math.abs(avgLeft - avgRight);

    const centerAvg = (avgLeft + avgRight) / 2;
    const edgeAvg = edgeSum / edgeCount;

    // Thresholds (0 – 255 scale)
    const hasBacklight = edgeAvg - centerAvg > 50; // Background much brighter than subject

    // Thresholds tuned for ID / Driver's License compliance
    let isValid = false;
    let message = "Lighting is good. Hold still and capture.";

    // check ighting uniformity, divide the video frame into a grid, calculate the average luminance for each cell using 
    // an offscreen <canvas>, and measure the variance across the grid

    // 
    const gridSize = THRESHOLDS.GRID_SIZE;
    const cellWidth = Math.floor(width / gridSize);
    const cellHeight = Math.floor(height / gridSize);
    const cellAverages: number[] = [];
    const gridMatrix: number[][] = [];

    // Calculate average luminance per grid cell
    // Checking camera light uniformity is primarily used to detect uneven lighting, harsh shadows, and glare across the frame
    // - Shadow Detection:
    // - Glare / Hotspots
    // - Backlighting: If the background is significantly brighter than the center region (the subject), the camera's auto-exposure will darken the subject into a silhouette.
    for (let row = 0; row < gridSize; row++) {
      const rowValues: number[] = [];
      for (let col = 0; col < gridSize; col++) {
        let cellLuminanceSum = 0;
        let pixelCount = 0;

        const startY = row * cellHeight;
        const startX = col * cellWidth;

        for (let y = startY; y < startY + cellHeight; y++) {
          for (let x = startX; x < startX + cellWidth; x++) {
            const idx = (y * width + x) * 4;
            const r = imageData[idx];
            const g = imageData[idx + 1];
            const b = imageData[idx + 2];

            // Rec. 709 relative luminance formula
            const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            cellLuminanceSum += luminance;
            pixelCount++;
          }
        }

        const cellAvg = cellLuminanceSum / pixelCount;
        cellAverages.push(cellAvg);
        rowValues.push(Math.round(cellAvg));
      }
      gridMatrix.push(rowValues);
    }

    // Calculate overall mean and standard deviation across cells
    const mean =
      cellAverages.reduce((acc, val) => acc + val, 0) / cellAverages.length;
    const variance =
      cellAverages.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) /
      cellAverages.length;
    const stdDev = Math.sqrt(variance);
      // Grid Standard Deviation (gridStd):• Ideal / Studio: < 10
      // Acceptable (General KYC / Face Capture): < 18 to 25
      // Uneven / Harsh Backlight or Side-Light: > 30  
    const range = Math.max(...cellAverages) - Math.min(...cellAverages)
      // Ideal / Studio: < 25
      // Acceptable (General KYC / Face Capture): < 50 to 65
      // Uneven / Strong Shadows or Glare: > 80

    
    // Coefficient of Variation (CV)
    // A standard deviation of 15 is barely noticeable in a bright room (mean luma 200), cv: 0.075 or 7.5 percent,
    // but creates heavy shadows in a dim room (mean luma 60), 0.25, or 25%
    // Coefficient of Variation (CV) is generally better for evaluating grid light uniformity, especially when comparing different light levels, zones, or setups.
    const cv = mean > 0 ? stdDev / mean : 1;
    
    if (avgBrightness < 85) { // 80
      message = "Too dark. Move to a brighter area or face a light source.";
    } else if (avgBrightness > 205) { // or 210 or 190
      message = "Too bright. Reduce direct light behind or above you.";
      // message = "Too bright. Avoid direct harsh light behind or in front of you.";
    } else if (glareRatio > 0.08) { // or 0.045
      message = "Harsh glare detected. Avoid direct reflections.";
    } else if (leftRightDiff > 35) { //28
      message = "Uneven lighting. Ensure both sides of your face are evenly lit.";
    }  else if (mean < THRESHOLDS.MIN_BRIGHTNESS) {
      message = "TOO_DARK";
    } else if (mean > THRESHOLDS.MAX_BRIGHTNESS) {
      message = "TOO_BRIGHT";
    } else if (cv > THRESHOLDS.MAX_CV || stdDev < 15 || range > 60) { // cv: <0.12, 0.12 - 0.20, mean_std <15 15-25, range: <40, 40-65
      message = "UNEVEN_LIGHTING";
    } else if (hasBacklight) {
      message = "Has backlight";
    } else {
      isValid = true;
    }


    return({
      isValid,
      message,
      brightness: Math.round(avgBrightness),
      glareRatio: Number((glareRatio * 100).toFixed(1)),
      leftRightDiff: Math.round(leftRightDiff),
    });
  };