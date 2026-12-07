'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { observer } from 'mobx-react-lite';
import { detectFaceAndHands } from '@/utils/utils';
import styles from './use_camera.module.css';
import { useCamera } from '@/components/hooks/useCamera';
import { useMobxStore } from '@/store/mobx/useMobxStore';
import LoadingIndicator from '@/components/loading/LoadingIndicator';

const UseCamera = () => {
  const router = useRouter();
  const [loading, setLoading] = useState<boolean>(true);
  const { mediapipeStore } = useMobxStore();
  const [hasError, setHasError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [faceDetectionResult, setFaceDetectionResult] = useState('Checking...');
  const [videoAndCanvasElementLoaded, setVideoAndCanvasElementLoaded] = useState(false); // for iphone
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  // const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const frameRef = useRef<HTMLDivElement | null>(null);
  // Refs for interval tracking without stale closures
  const consecutiveValidRef = useRef<number>(0);
  const countdownTimerRef = useRef<NodeJS.Timeout | null>(null);
  // const FRAME_WIDTH = 600;
  // const FRAME_HEIGHT = 800;

  const resetCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
    consecutiveValidRef.current = 0;
  }, []);

  const capturePhoto = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const frame = frameRef.current;

    if (!video || !canvas || !frame) return;

    const videoRect = video.getBoundingClientRect();
    const frameRect = frame.getBoundingClientRect();

    // Calculate scale between actual video resolution and rendered CSS size
    const scaleX = video.videoWidth / videoRect.width;
    const scaleY = video.videoHeight / videoRect.height;

    // Determine crop coordinates relative to the zoomed video element
    const cropWidth = frameRect.width * scaleX;
    const cropHeight = frameRect.height * scaleY;

    // Because the video is mirrored via CSS scaleX(-1), invert the X offset
    const offsetLeftFromVideo = frameRect.left - videoRect.left;
    const offsetTopFromVideo = frameRect.top - videoRect.top;

    const sourceX =
      video.videoWidth - offsetLeftFromVideo * scaleX - cropWidth;
    const sourceY = offsetTopFromVideo * scaleY;

    canvas.width = cropWidth;
    canvas.height = cropHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Mirror the canvas context so the final image matches the preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);

    ctx.drawImage(
      video,
      sourceX,
      sourceY,
      cropWidth,
      cropHeight,
      0,
      0,
      cropWidth,
      cropHeight
    );

    setCapturedImage(canvas.toDataURL("image/png"));
    resetCountdown();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetCountdown]);

  // Custom frame processor: Convert video frame to Grayscale
  const handleFrame = useCallback(
    (ctx: CanvasRenderingContext2D, video: HTMLVideoElement, canvas: HTMLCanvasElement) => {
      const detectionResult = detectFaceAndHands(mediapipeStore.faceLandmarker, mediapipeStore.handLandmarker, video, canvas, ctx);
      if (detectionResult) {
        const { livenessResult, handResult, isNotValid, elapsed } = detectionResult;        
        const faceDetectionResult = `Face and Hand Detection Time: ${elapsed.toFixed(2)} ms. Liveness Result: ${livenessResult}. Hand Result: ${handResult}`;
        setFaceDetectionResult(() => faceDetectionResult);
        if (isNotValid !== hasError) {
          setHasError(() => isNotValid);
        }
        if (!isNotValid) {
          consecutiveValidRef.current += 1;
          if (consecutiveValidRef.current >= 2 && !countdownTimerRef.current) {
            let secondsLeft = 3;
            setCountdown(secondsLeft);

            countdownTimerRef.current = setInterval(() => {
            secondsLeft -= 1;
            if (secondsLeft > 0) {
              setCountdown(secondsLeft);
            } else {
              capturePhoto();
            }
          }, 1000);
          } 
        }
      } else {
        resetCountdown();
      }
    },
    [mediapipeStore, hasError, resetCountdown, capturePhoto],
  );
  
  const { isStreaming, startCamera, stopCamera } = useCamera({
    videoRef,
    canvasRef,
    facingMode: 'user',
    onFrame: handleFrame,
  });

  useEffect(() => {
    console.log('Current time:', new Date().toLocaleTimeString(), ">>>>>>zoom use camera >>>>>> mediapipeStatus: ", mediapipeStore.mediapipeStatus, "isStreaming: ", isStreaming);
    if (mediapipeStore.mediapipeStatus === 'ready' && isStreaming) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
    }
  }, [mediapipeStore.mediapipeStatus, isStreaming]);

  useEffect(() => {
    void mediapipeStore.loadMediapipe();
  }, [mediapipeStore]);

  useEffect(() => {
    console.log(
      `>>>>>>>>>>>> init. videoElementLoaded: ${videoAndCanvasElementLoaded}, videoRef set:${!!videoRef.current}, canvasRef set:${!!canvasRef.current}`,
    );
    if (!videoAndCanvasElementLoaded && !videoRef.current && !canvasRef.current) {
      return;
    }
    const initFaceDetectorAndStartCamera = async () => {
      await mediapipeStore.loadMediapipe();
      await startCamera();
    };
    void initFaceDetectorAndStartCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoAndCanvasElementLoaded, mediapipeStore, startCamera]);

  const videoRefCallback = useCallback((node: HTMLVideoElement | null) => {
    if (node !== null) {
      videoRef.current = node;
      setVideoAndCanvasElementLoaded(() => !!videoRef.current && !!canvasRef.current);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canvasRefCallback = useCallback((node: HTMLCanvasElement | null) => {
    if (node !== null) {
      canvasRef.current = node;
      setVideoAndCanvasElementLoaded(() => !!videoRef.current && !!canvasRef.current);
    }
  }, []);

  
  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    console.log(`>>>>>>>> handleLoadedMetadata. ${!!video}/${!!canvas}, ${video?.videoWidth}/${video?.videoHeight}`);
    if (video && canvas) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    }

  };

  const handleNavToNext = () => {
    stopCamera();
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
    }
    router.push('/zoom/use-camera2');
  };

  const handleRetake = () => {
    setCapturedImage(null);
    resetCountdown();
  };

  return (
    <div className={styles.wrapper}>
      {/* {error && <p className={styles.error}>{error}</p>} */}
      <h1 className="text-2xl mb-4">Photo capture with Mediapipe</h1>

      {loading && (
        <div style={{ height: '40vh' }}>
          <LoadingIndicator />
        </div>
      )}
      <p className={`${styles.instruction}`}>
        Align your face inside the frame. Model loading time: {mediapipeStore.timeToLoadMediaPipe}
      </p>
      <div className={styles.mediaContainer}>
          <video
            ref={videoRefCallback}
            onLoadedMetadata={handleLoadedMetadata}
            autoPlay
            playsInline
            muted
            onPlay={() => {}}
            className={styles.video}
            style={{ transform: `scaleX(-1) scale(${zoom})` }}
          />
        {/* Dark overlay with transparent cutout */}
        <div className={styles.overlay}>          
          <p className={`${styles.instruction} ${hasError ? styles['text-red-500'] : styles['text-green-500']}`}>
            {faceDetectionResult} 
          </p>
          <div ref={frameRef} className={`${styles.faceCutout} ${hasError ? styles['border-red-500'] : styles['border-green-500']}`}>
             {/* Center Crosshair */}
            <div className={`${styles.crosshairVertical} ${hasError ? styles['border-red-500'] : styles['border-green-500']}`}/>
            <div className={`${styles.crosshairHorizontal} ${hasError ? styles['border-red-500'] : styles['border-green-500']}`}/>
            {/* Countdown Overlay */}
            {countdown !== null && (
              <div className={styles.countdownBadge}>{countdown}</div>
            )}
          </div>  
          <div className={styles.controlsContainer}>
            <div className={styles.sliderRow}>
              <label htmlFor="zoom-slider" className={styles.zoomLabel}>
                Zoom: {zoom.toFixed(2)}x
              </label>
              <input
                id="zoom-slider"
                type="range"
                min="0.75"
                max="1"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className={styles.zoomSlider}
              />
            </div>
            <div className={styles.buttonGroup}>   
              <button onClick={handleRetake} className={styles.captureButton}>
                Retake photo
              </button>
              <button type="button" onClick={handleNavToNext} className={styles.nextButton}>
                Next
              </button>
            </div>
          </div>
          {/* <canvas ref={canvasRefCallback} className={styles.canvas} /> */}
          <canvas ref={canvasRefCallback} style={{ display: 'none' }} />
        </div>
      </div>
       {/* Optional Thumbnail Preview */}
      {capturedImage && (
        <div className={styles.previewBox}>
          <p>Captured Preview:</p>
          <img src={capturedImage} alt="Captured" className={styles.previewImg} />
        </div>
      )}
    </div>
  );
};
export default observer(UseCamera);
