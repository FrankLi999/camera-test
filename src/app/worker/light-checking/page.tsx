'use client';

import { useEffect, useRef, useState } from 'react';
import type { LightingResult } from '@/workers/LightConditionCanvasWorker';
import styles from './page.module.css';

export default function PassportLightingChecker() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const isProcessingRef = useRef(false);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lighting, setLighting] = useState<LightingResult>({
    status: 'too-dark',
    message: 'Initializing camera...',
    avgBrightness: 0,
    leftRightDiff: 0,
  });

  useEffect(() => {
    // 1. Initialize Web Worker
    const worker = new Worker(
      new URL('../workers/LightConditionCanvasWorker.ts', import.meta.url)
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<LightingResult>) => {
      setLighting(event.data);
      isProcessingRef.current = false;
    };

    // 2. Start Webcam
    let stream: MediaStream | null = null;
    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err) {
        setCameraError(
          err instanceof Error ? err.message : 'Could not access camera.'
        );
      }
    }

    startCamera();

    // 3. Periodic frame sampling (~5 FPS is sufficient and saves battery)
    const intervalId = setInterval(async () => {
      const video = videoRef.current;
      if (
        !video ||
        video.readyState < 2 ||
        isProcessingRef.current ||
        !workerRef.current
      ) {
        return;
      }

      try {
        isProcessingRef.current = true;
        const bitmap = await createImageBitmap(video);
        workerRef.current.postMessage({ bitmap }, [bitmap]); // Zero-copy transfer
      } catch {
        isProcessingRef.current = false;
      }
    }, 200);

    return () => {
      clearInterval(intervalId);
      worker.terminate();
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <main className={styles.container}>
      <h1 className={styles.title}>Passport Photo Lighting Check</h1>

      {cameraError ? (
        <div className={styles.errorBox}>{cameraError}</div>
      ) : (
        <div className={styles.cameraWrapper}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={styles.video}
          />
          {/* Passport head-position guide */}
          <div
            className={`${styles.faceGuide} ${
              lighting.status === 'good' ? styles.guideGood : styles.guideWarn
            }`}
          />
        </div>
      )}

      <div className={`${styles.statusCard} ${styles[lighting.status]}`}>
        <p className={styles.statusMessage}>{lighting.message}</p>
        <div className={styles.metrics}>
          <span>Brightness: {lighting.avgBrightness} / 255</span>
          <span>Side Shadow Delta: {lighting.leftRightDiff}</span>
        </div>
      </div>
    </main>
  );
}
