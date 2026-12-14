"use client";

import React, { useEffect, useRef, useState } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import styles from "./page.module.css";

// MediaPipe Iris center landmark indices
const LEFT_IRIS_CENTER = 468;
const RIGHT_IRIS_CENTER = 473;

export default function GazeCapturePage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const requestRef = useRef<number | null>(null);

  const [status, setStatus] = useState<string>("Loading MediaPipe model...");
  const [gazeLabel, setGazeLabel] = useState<string>("Center");
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        // 1. Initialize MediaPipe FaceLandmarker with Blendshapes enabled
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );

        const faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU",
          },
          outputFaceBlendshapes: true,
          runningMode: "VIDEO",
          numFaces: 1,
        });

        if (!active) return;
        landmarkerRef.current = faceLandmarker;

        // 2. Start Webcam
        setStatus("Starting camera...");
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: false,
        });

        if (videoRef.current && active) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play();
            setStatus("Ready");
            detectLoop();
          };
        }
      } catch (err) {
        console.error(err);
        setStatus("Error initializing camera or MediaPipe.");
      }
    }

    init();

    return () => {
      active = false;
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
      landmarkerRef.current?.close();
    };
  }, []);

  const detectLoop = () => {
    const video = videoRef.current;
    const canvas = overlayCanvasRef.current;
    const landmarker = landmarkerRef.current;

    if (video && canvas && landmarker && video.readyState >= 2) {
      // Match canvas internal resolution to video resolution
      if (
        canvas.width !== video.videoWidth ||
        canvas.height !== video.videoHeight
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const startTimeMs = performance.now();
        const results = landmarker.detectForVideo(video, startTimeMs);

        if (
          results.faceLandmarks?.length > 0 &&
          results.faceBlendshapes?.length > 0
        ) {
          const landmarks = results.faceLandmarks[0];
          const categories = results.faceBlendshapes[0].categories;

          // Map blendshape names to their 0.0 - 1.0 scores
          const bs: Record<string, number> = {};
          for (const item of categories) {
            bs[item.categoryName] = item.score;
          }

          // Calculate normalized gaze vector (dx, dy) from blendshapes
          // Note: MediaPipe eyeLookIn/Out are anatomical (subject's left/right)
          const leftEyeDx =
            (bs["eyeLookOutLeft"] || 0) - (bs["eyeLookInLeft"] || 0);
          const rightEyeDx =
            (bs["eyeLookInRight"] || 0) - (bs["eyeLookOutRight"] || 0);
          const avgDx = (leftEyeDx + rightEyeDx) / 2;

          const leftEyeDy =
            (bs["eyeLookDownLeft"] || 0) - (bs["eyeLookUpLeft"] || 0);
          const rightEyeDy =
            (bs["eyeLookDownRight"] || 0) - (bs["eyeLookUpRight"] || 0);
          const avgDy = (leftEyeDy + rightEyeDy) / 2;

          // Update readable direction label (accounting for mirrored selfie view)
          updateDirectionText(avgDx, avgDy);

          // Draw gaze rays from both irises
          const leftIris = landmarks[LEFT_IRIS_CENTER];
          const rightIris = landmarks[RIGHT_IRIS_CENTER];

          if (leftIris && rightIris) {
            drawGazeArrow(
              ctx,
              leftIris.x * canvas.width,
              leftIris.y * canvas.height,
              avgDx,
              avgDy
            );
            drawGazeArrow(
              ctx,
              rightIris.x * canvas.width,
              rightIris.y * canvas.height,
              avgDx,
              avgDy
            );
          }
        }
      }
    }

    requestRef.current = requestAnimationFrame(detectLoop);
  };

  const updateDirectionText = (dx: number, dy: number) => {
    const threshold = 0.22;
    const dirs: string[] = [];

    if (dy < -threshold) dirs.push("Up");
    else if (dy > threshold) dirs.push("Down");

    // In mirrored view, subject's left (+dx) appears on viewer's right
    if (dx > threshold) dirs.push("Right");
    else if (dx < -threshold) dirs.push("Left");

    setGazeLabel(dirs.length > 0 ? dirs.join("-") : "Center");
  };

  const drawGazeArrow = (
    ctx: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    dx: number,
    dy: number
  ) => {
    const rayLength = 140;
    const endX = startX + dx * rayLength;
    const endY = startY + dy * rayLength;

    // Origin dot on pupil
    ctx.beginPath();
    ctx.arc(startX, startY, 4, 0, 2 * Math.PI);
    ctx.fillStyle = "#00ffcc";
    ctx.fill();

    // Gaze vector line
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.strokeStyle = "#00ffcc";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.stroke();

    // Endpoint circle
    ctx.beginPath();
    ctx.arc(endX, endY, 6, 0, 2 * Math.PI);
    ctx.fillStyle = "#ff3b5c";
    ctx.fill();
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    const overlay = overlayCanvasRef.current;
    if (!video || !overlay) return;

    const captureCanvas = document.createElement("canvas");
    captureCanvas.width = video.videoWidth;
    captureCanvas.height = video.videoHeight;
    const ctx = captureCanvas.getContext("2d");
    if (!ctx) return;

    // Mirror horizontally so the saved photo matches the selfie preview
    ctx.translate(captureCanvas.width, 0);
    ctx.scale(-1, 1);

    // Draw video frame + gaze overlay onto final image
    ctx.drawImage(video, 0, 0, captureCanvas.width, captureCanvas.height);
    // ctx.drawImage(overlay, 0, 0, captureCanvas.width, captureCanvas.height);

    setCapturedPhoto(captureCanvas.toDataURL("image/png"));
  };

  return (
    <main className={styles.container}>
      {/* Camera wrapper pinned top-center right under the physical webcam */}
      <div className={styles.cameraWrapper}>
        <video
          ref={videoRef}
          className={styles.videoElement}
          playsInline
          muted
        />
        <canvas ref={overlayCanvasRef} className={styles.overlayCanvas} />
        <div className={styles.badge}>
          {status === "Ready" ? `Gaze: ${gazeLabel}` : status}
        </div>
      </div>

      <div className={styles.controls}>
        <button
          onClick={handleCapturePhoto}
          disabled={status !== "Ready"}
          className={styles.captureButton}
        >
          Capture Photo
        </button>
      </div>

      {capturedPhoto && (
        <div className={styles.previewSection}>
          <h3>Captured Photo</h3>
          <img
            src={capturedPhoto}
            alt="Captured with gaze"
            className={styles.capturedImage}
          />
        </div>
      )}
    </main>
  );
}
