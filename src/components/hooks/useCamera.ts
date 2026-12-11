'use client';

import { CAMERA_FACING_MODEL, getVideoConstraints } from '@/utils/utils';
import { useEffect, useRef, useState, useCallback, RefObject } from 'react';

interface UseCameraOptions {
  facingMode?: CAMERA_FACING_MODEL;
  onFrame?: (ctx: CanvasRenderingContext2D, video: HTMLVideoElement, canvas: HTMLCanvasElement) => void;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}

export function useCamera({ videoRef, canvasRef, facingMode = 'user', onFrame }: UseCameraOptions) {
  // const videoRef = useRef<HTMLVideoElement | null>(null);
  // const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // const animationFrameRef = useRef<number | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stop camera and release Samsung/Android hardware lock
  const stopCamera = useCallback(() => {
    // if (animationFrameRef.current) {
    //   cancelAnimationFrame(animationFrameRef.current);
    //   animationFrameRef.current = null;
    // }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }

    setIsStreaming(false);
  }, []);

  // Frame processing loop
  const processLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        // Match canvas resolution to actual video feed dimensions
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
        }

        // Draw current video frame to canvas
        // ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Run custom frame processing if provided
        if (onFrame) {
          onFrame(ctx, video, canvas);
        }
      }
    }

    // animationFrameRef.current = requestAnimationFrame(processLoop);
  }, [onFrame]);

  // Start camera
  const startCamera = useCallback(async () => {
    // Always ensure previous stream is fully closed first
    stopCamera();
    setError(null);

    try {
      const constraints: MediaStreamConstraints = getVideoConstraints(facingMode);

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        // Required for mobile Safari/Chrome autoplay policies
        videoRef.current.setAttribute('playsinline', 'true');
        try {
          await videoRef.current.play();
        } catch (err) {
          console.log('videoRef.current.play error', err);
        }
        setIsStreaming(true);
        //animationFrameRef.current = requestAnimationFrame(processLoop);
      }
    } catch (err: unknown) {
      console.error('Camera error:', err);
      setError(err instanceof Error ? err.message : 'Failed to access camera');
      stopCamera();
    }
  }, [facingMode, stopCamera]);

   useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;
    if (isStreaming) {
      intervalId = setInterval(() => {
        processLoop();
      }, 1500);
    }

    return () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
      }
    };
  }, [isStreaming, processLoop]);

  // Cleanup on page navigation / unmount OR when tab goes to background
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopCamera();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopCamera();
    };
  }, [stopCamera]);

  return {
    videoRef,
    canvasRef,
    isStreaming,
    error,
    startCamera,
    stopCamera,
  };
}
