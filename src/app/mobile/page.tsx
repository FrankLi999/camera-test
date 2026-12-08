'use client';

import React, { useEffect, useRef, useState } from 'react';
import styles from './CameraCapture.module.css';

export default function CameraCapturePage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // 1.0 = normal, 0.5 = zoomed out to 50%
  const [zoom, setZoom] = useState<number>(1);
  const [isValid, setIsValid] = useState<boolean>(false);
  const [instruction, setInstruction] = useState<string>('Initializing camera...');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);

  // Initialize mobile-compatible front camera
  useEffect(() => {
    let stream: MediaStream | null = null;

    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user', // Front camera
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        setIsValid(false);
        setInstruction('Camera access denied or unavailable');
      }
    };

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Process video frame every 400ms
  useEffect(() => {
    const interval = setInterval(() => {
      processVideoFrame();
    }, 400);

    return () => clearInterval(interval);
  }, [zoom]);

  const processVideoFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || video.readyState < 2) {
      setIsValid(false);
      setInstruction('Waiting for video stream...');
      return;
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    // Sample a small downscaled frame for fast mobile performance
    canvas.width = 160;
    canvas.height = 120;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const frameData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let totalBrightness = 0;

    for (let i = 0; i < frameData.length; i += 4) {
      totalBrightness += (frameData[i] + frameData[i + 1] + frameData[i + 2]) / 3;
    }

    const avgBrightness = totalBrightness / (frameData.length / 4);

    // Replace this condition with your own validation logic (e.g. face/ID detection)
    if (avgBrightness < 45) {
      setIsValid(false);
      setInstruction('Too dark — move to a brighter area');
    } else if (avgBrightness > 235) {
      setIsValid(false);
      setInstruction('Too bright — avoid direct glare');
    } else {
      setIsValid(true);
      setInstruction('Position looks good — ready to capture');
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror the captured image so it matches the live preview
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    setCapturedImage(dataUrl);
  };

  const handleNext = () => {
    if (!capturedImage) return;
    // Handle navigation or upload here
    alert('Proceeding with captured photo!');
  };

  const statusColorClass = isValid ? styles.valid : styles.invalid;

  return (
    <main className={styles.container}>
      <h1>Photo capture</h1>
      <p className={`${styles.instruction}`}>
        Align your face inside the frame. Model loading time: 02.ms
      </p>
      {/* Camera Viewport */}
      <div className={styles.cameraWrapper}>
        {/* Video element scales independently inside wrapper */}
        <video
          ref={videoRef}
          autoPlay
          playsInline // Required for iOS Safari
          muted
          className={styles.video}
          style={{
            // scaleX(-1) mirrors the camera; scale() zooms out without affecting overlay
            transform: `scaleX(-1) scale(${zoom})`,
          }}
        />

        {/* Fixed Overlay Layer */}
        <div className={styles.overlay}>
          <p className={`${styles.instructionText} ${statusColorClass}`}>
            {instruction}
          </p>

          {/* Fixed-size Rounded Rectangle Frame */}
          <div className={`${styles.frame} ${statusColorClass}`}>
            <div className={styles.crosshairHorizontal} />
            <div className={styles.crosshairVertical} />
          </div>

          {/* Zoom Controls directly under the frame inside overlay */}
          <div className={styles.zoomRow}>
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

      {/* Bottom Controls */}
      <div className={styles.buttonRow}>
        <button
          type="button"
          onClick={handleCapture}
          disabled={!isValid}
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

      {/* Hidden canvas for frame processing & photo capture */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Optional Thumbnail Preview */}
      {capturedImage && (
        <div className={styles.previewBox}>
          <span>Captured Preview:</span>
          <img src={capturedImage} alt="Captured" className={styles.previewImg} />
        </div>
      )}
    </main>
  );
}
