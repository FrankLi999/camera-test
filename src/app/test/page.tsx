"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import styles from "./CameraCapture.module.css";

export default function CameraCapturePage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const processCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState<number>(1); // 1.0 = 100%, 0.5 = 50% zoomed out
  const [isValid, setIsValid] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string>("Initializing camera...");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<boolean>(false);

  // 1. Initialize Browser Camera
  useEffect(() => {
    let stream: MediaStream | null = null;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user", // Front camera for mirror mode
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setStatusMessage("Align subject inside the frame");
          setIsValid(true);
          setCameraError(false);
        }
      } catch (err) {
        console.error("Camera access error:", err);
        setCameraError(true);
        setIsValid(false);
        setStatusMessage("Camera access denied or unavailable.");
      }
    }

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // 2. Process Video Frame Every 400ms
  useEffect(() => {
    const interval = setInterval(() => {
      const video = videoRef.current;
      const canvas = processCanvasRef.current;

      if (!video || !canvas || video.readyState !== 4 || cameraError) return;

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      // Downscale for fast processing
      canvas.width = 160;
      canvas.height = 120;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Example validation logic: check average brightness
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = frame.data;
      let totalBrightness = 0;

      for (let i = 0; i < data.length; i += 4) {
        // Perceived luminance formula
        totalBrightness += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }

      const avgBrightness = totalBrightness / (data.length / 4);

      // Replace this condition with your own CV/ML frame validation check
      if (avgBrightness < 45) {
        setIsValid(false);
        setStatusMessage("Too dark! Move to a brighter area.");
      } else {
        setIsValid(true);
        setStatusMessage("Frame looks good! Ready to capture.");
      }
    }, 400);

    return () => clearInterval(interval);
  }, [cameraError]);

  // 3. Capture Photo (Respecting Mirror Mode & Zoom Out)
  const handleCapture = useCallback(() => {
    const video = videoRef.current;
    const canvas = captureCanvasRef.current;
    if (!video || !canvas) return;

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Fill background for zoomed-out letterboxing
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    // Move origin to center, apply mirror flip and zoom scale
    ctx.translate(width / 2, height / 2);
    ctx.scale(-zoom, zoom); // Negative X creates the mirror effect
    ctx.drawImage(video, -width / 2, -height / 2, width, height);
    ctx.restore();

    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setCapturedImage(dataUrl);
  }, [zoom]);

  const handleNext = () => {
    if (!capturedImage) {
      alert("Please capture a photo first.");
      return;
    }
    // Proceed to next step (e.g., upload or router.push)
    console.log("Proceeding with image:", capturedImage.slice(0, 50) + "...");
    alert("Photo accepted! Proceeding to next step.");
  };

  const stateClass = isValid ? styles.validState : styles.errorState;

  return (
    <main className={styles.pageContainer}>
      <h1 className={styles.title}>Photo Verification</h1>

      {/* Camera Viewport Wrapper */}
      <div className={styles.viewportWrapper}>
        {/* Mirrored & Zoomable Video Element */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={styles.videoElement}
          style={{
            transform: `scaleX(-1) scale(${zoom})`,
          }}
        />

        {/* Fixed Overlay Layer (Does NOT scale with video zoom) */}
        <div className={styles.overlayLayer}>
          {/* Dynamic Status Instructions */}
          <p className={`${styles.instructions} ${stateClass}`}>
            {statusMessage}
          </p>

          {/* Fixed-Size Rounded Rectangle Frame */}
          <div className={`${styles.guideFrame} ${stateClass}`}>
            <div className={styles.crosshairHorizontal} />
            <div className={styles.crosshairVertical} />
          </div>

          {/* Zoom Control Inside Overlay Under Rectangle Frame */}
          <div className={styles.zoomControlRow}>
            <label htmlFor="zoom-slider" className={styles.zoomLabel}>
              Zoom ({Math.round(zoom * 100)}%)
            </label>
            <input
              id="zoom-slider"
              type="range"
              min="0.5"
              max="1"
              step="0.01"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className={styles.zoomSlider}
            />
          </div>
        </div>
      </div>

      {/* Action Buttons: Capture & Next side-by-side */}
      <div className={styles.buttonGroup}>
        <button
          type="button"
          onClick={handleCapture}
          disabled={!isValid || cameraError}
          className={styles.captureBtn}
        >
          Capture
        </button>
        <button
          type="button"
          onClick={handleNext}
          disabled={!capturedImage}
          className={styles.nextBtn}
        >
          Next
        </button>
      </div>

      {/* Captured Preview (Demonstrates Vertical Scrolling on Mobile/Desktop) */}
      {capturedImage && (
        <div className={styles.previewSection}>
          <h3>Captured Preview</h3>
          <img
            src={capturedImage}
            alt="Captured preview"
            className={styles.previewImage}
          />
        </div>
      )}

      {/* Hidden Canvases for Frame Processing & Final Capture */}
      <canvas ref={processCanvasRef} style={{ display: "none" }} />
      <canvas ref={captureCanvasRef} style={{ display: "none" }} />
    </main>
  );
}
