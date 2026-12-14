"use client";

import React, { useEffect, useRef, useState } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import styles from "./GazeCapture.module.css";

// Threshold for determining if the user is looking "center" (0.0 to 1.0)
const CENTER_THRESHOLD = 0.15;

export default function GazeCapture() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);

  const [isLoaded, setIsLoaded] = useState(false);
  const [isGazingCenter, setIsGazingCenter] = useState(false);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);

  // 1. Initialize MediaPipe FaceLandmarker & Webcam
  useEffect(() => {
    let active = true;

    async function setup() {
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );

        const landmarker = await FaceLandmarker.createFromOptions(
          filesetResolver,
          {
            baseOptions: {
              modelAssetPath:
                "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
              delegate: "GPU",
            },
            outputFaceBlendshapes: true,
            runningMode: "VIDEO",
            numFaces: 1,
          }
        );

        if (!active) return;
        faceLandmarkerRef.current = landmarker;

        // Start Webcam
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadeddata = () => {
            setIsLoaded(true);
            predictWebcam();
          };
        }
      } catch (err) {
        console.error("Error initializing FaceLandmarker or Camera:", err);
      }
    }

    setup();

    return () => {
      active = false;
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // 2. Real-time Detection Loop
  const predictWebcam = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = faceLandmarkerRef.current;

    if (!video || !canvas || !landmarker) return;

    if (video.videoWidth > 0 && video.videoHeight > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      const startTimeMs = performance.now();
      const results = landmarker.detectForVideo(video, startTimeMs);

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (
          results.faceLandmarks &&
          results.faceLandmarks.length > 0 &&
          results.faceBlendshapes &&
          results.faceBlendshapes.length > 0
        ) {
          const landmarks = results.faceLandmarks[0];
          const categories = results.faceBlendshapes[0].categories;

          // Map blendshapes by name for easy lookup
          const blendshapes: Record<string, number> = {};
          categories.forEach((cat) => {
            blendshapes[cat.categoryName] = cat.score;
          });

          // Calculate horizontal & vertical gaze scores
          // Note: Because webcam is mirrored via CSS, we invert horizontal math to match user perspective
          const lookLeft =
            ((blendshapes["eyeLookOutLeft"] || 0) +
              (blendshapes["eyeLookInRight"] || 0)) /
            2;
          const lookRight =
            ((blendshapes["eyeLookInLeft"] || 0) +
              (blendshapes["eyeLookOutRight"] || 0)) /
            2;
          const lookUp =
            ((blendshapes["eyeLookUpLeft"] || 0) +
              (blendshapes["eyeLookUpRight"] || 0)) /
            2;
          const lookDown =
            ((blendshapes["eyeLookDownLeft"] || 0) +
              (blendshapes["eyeLookDownRight"] || 0)) /
            2;

          // Net gaze vector (-1 to 1 range)
          const dx = lookRight - lookLeft;
          const dy = lookDown - lookUp;

          // Calculate magnitude of deviation from center
          const deviation = Math.sqrt(dx * dx + dy * dy);
          const centered = deviation < CENTER_THRESHOLD;
          setIsGazingCenter(centered);

          // Draw gaze lines from eye centers (Landmarks 468 = Left Iris, 473 = Right Iris)
          // Fallback to eye corners if iris landmarks aren't active
          const leftEye = landmarks[468] || landmarks[159];
          const rightEye = landmarks[473] || landmarks[386];

          drawGazeVector(ctx, leftEye, dx, dy, centered, canvas.width, canvas.height);
          drawGazeVector(ctx, rightEye, dx, dy, centered, canvas.width, canvas.height);
        } else {
          setIsGazingCenter(false);
        }
      }
    }

    requestRef.current = requestAnimationFrame(predictWebcam);
  };

  // 3. Helper to draw directional line on canvas
  const drawGazeVector = (
    ctx: CanvasRenderingContext2D,
    eyeLandmark: { x: number; y: number },
    dx: number,
    dy: number,
    centered: boolean,
    width: number,
    height: number
  ) => {
    const startX = eyeLandmark.x * width;
    const startY = eyeLandmark.y * height;

    // Scale vector length for visual clarity
    const lineLength = 120;
    const endX = startX + dx * lineLength;
    const endY = startY + dy * lineLength;

    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.lineWidth = 4;
    // Green when gazing center, Red when looking away
    ctx.strokeStyle = centered ? "#00ff00" : "#ff0000";
    ctx.stroke();

    // Draw dot at eye origin
    ctx.beginPath();
    ctx.arc(startX, startY, 4, 0, 2 * Math.PI);
    ctx.fillStyle = centered ? "#00ff00" : "#ff0000";
    ctx.fill();
  };

  // 4. Capture clean photo from the video feed (without overlay lines)
  const handleCapture = () => {
    const video = videoRef.current;
    if (!video) return;

    const captureCanvas = document.createElement("canvas");
    captureCanvas.width = video.videoWidth;
    captureCanvas.height = video.videoHeight;
    const ctx = captureCanvas.getContext("2d");

    if (ctx) {
      // Mirror the captured photo to match the live preview
      ctx.translate(captureCanvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height);
      setCapturedPhoto(captureCanvas.toDataURL("image/png"));
    }
  };

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.cameraIndicator}>▲ Look Here (Camera)</div>

      <div className={styles.videoContainer}>
        {!isLoaded && <div className={styles.loader}>Loading Face Landmarker...</div>}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={styles.videoElement}
        />
        <canvas ref={canvasRef} className={styles.overlayCanvas} />
      </div>

      <div className={styles.controls}>
        <p className={styles.statusText}>
          Status:{" "}
          <strong style={{ color: isGazingCenter ? "green" : "red" }}>
            {isGazingCenter ? "Gazing Center" : "Not Gazing Center"}
          </strong>
        </p>

        <button
          onClick={handleCapture}
          disabled={!isGazingCenter}
          className={styles.captureButton}
        >
          Capture Photo
        </button>
      </div>

      {capturedPhoto && (
        <div className={styles.previewSection}>
          <h3>Captured Photo</h3>
          <img src={capturedPhoto} alt="Captured" className={styles.capturedImg} />
        </div>
      )}
    </div>
  );
}
