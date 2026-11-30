'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import styles from './FaceCamera.module.css';

export default function FaceCamera7() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const cutoutRef = useRef(null);

  const [photo, setPhoto] = useState(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1); // Allows user to shrink/zoom out video if needed

  // Initialize camera
  const startCamera = useCallback(async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user', // Front camera on mobile
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError('Camera access denied or unavailable.');
      console.error(err);
    }
  }, []);

  useEffect(() => {
    startCamera();
    return () => {
      // Cleanup camera stream on unmount
      if (videoRef.current && videoRef.current.srcObject) {
        const tracks = videoRef.current.srcObject.getTracks();
        tracks.forEach((track) => track.stop());
      }
    };
  }, [startCamera]);

  // Capture and crop strictly to the center cutout
  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const cutout = cutoutRef.current;

    if (!video || !canvas || !cutout) return;

    const videoRect = video.getBoundingClientRect();
    const cutoutRect = cutout.getBoundingClientRect();

    // Calculate scale between actual video resolution and rendered CSS size
    const scaleX = video.videoWidth / videoRect.width;
    const scaleY = video.videoHeight / videoRect.height;

    // Find the cutout position relative to the video element
    // Note: Because video is mirrored via CSS scaleX(-1), we mirror the X crop coordinate
    const relativeY = cutoutRect.top - videoRect.top;
    const relativeX = videoRect.right - cutoutRect.right;

    const sourceX = relativeX * scaleX;
    const sourceY = relativeY * scaleY;
    const sourceWidth = cutoutRect.width * scaleX;
    const sourceHeight = cutoutRect.height * scaleY;

    // Set canvas size to the cutout dimensions
    canvas.width = sourceWidth;
    canvas.height = sourceHeight;

    const ctx = canvas.getContext('2d');

    // Mirror the canvas output so the saved photo matches the preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);

    ctx.drawImage(
      video,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      canvas.width,
      canvas.height
    );

    setPhoto(canvas.toDataURL('image/jpeg', 0.9));
  };

  const handleRetake = () => {
    setPhoto(null);
    startCamera();
  };

  return (
    <div className={styles.container}>
      {error && <div className={styles.error}>{error}</div>}

      {!photo ? (
        <>
          {/* Wrapper allows scaling/shrinking the camera feed so the face fits */}
          <div
            className={styles.videoWrapper}
            style={{ transform: `scale(${zoom})` }}
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline // Crucial for iOS Safari
              muted
              className={styles.video}
            />
          </div>

          {/* Dark overlay with transparent cutout */}
          <div className={styles.overlay}>
            <div ref={cutoutRef} className={styles.faceCutout} />
            <p className={styles.instruction}>Align your face inside the frame</p>
          </div>

          {/* Controls */}
          <div className={styles.controls}>
            <div className={styles.zoomControl}>
              <label htmlFor="zoom">Fit Face: </label>
              <input
                id="zoom"
                type="range"
                min="0.6"
                max="1.2"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
              />
            </div>

            <button onClick={handleCapture} className={styles.captureBtn}>
              Take Photo
            </button>
          </div>
        </>
      ) : (
        /* Preview captured photo */
        <div className={styles.previewContainer}>
          <img src={photo} alt="Captured face" className={styles.previewImage} />
          <button onClick={handleRetake} className={styles.retakeBtn}>
            Retake Photo
          </button>
        </div>
      )}

      {/* Hidden canvas used for cropping */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
}
