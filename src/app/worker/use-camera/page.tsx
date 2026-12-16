'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { observer } from 'mobx-react-lite';
import { analysisFaceAndHandsAndShoulder, analysisFaceAndHandsAndShoulderResult, analyzeLighting } from '@/utils/utils';
import styles from './CameraCapture.module.css';
import { useCamera } from '@/components/hooks/useCamera';
import { mediaPipeWorkerStore } from '@/store/mobx/MediaPipeWorkerStore';
import LoadingIndicator from '@/components/loading/LoadingIndicator';

const UseCamera = () => {
  const router = useRouter();
  const [loading, setLoading] = useState<boolean>(true);
  const [hasError, setHasError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const analysisCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
  const stopCameraRef = useRef<(() => void) | null>(null);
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
    stopCameraRef.current?.();
  }, [resetCountdown]);

  // Custom frame processor: Convert video frame to Grayscale
  const handleFrame = useCallback(
    async (ctx: CanvasRenderingContext2D, video: HTMLVideoElement, canvas: HTMLCanvasElement) => {
      const detectionResult = await mediaPipeWorkerStore.analysisFaceAndHandsAndShoulder(video);
      if (detectionResult) {
        const { livenessResult, handResult, poseResult, isNotValid, elapsed } = analysisFaceAndHandsAndShoulderResult(detectionResult.face, detectionResult.hand, detectionResult.pose);        
        const faceDetectionResult = `Face and Hand Detection Time: ${elapsed.toFixed(2)} ms. ${isNotValid ? "❌" : "✅"} Liveness: ${livenessResult}. Hand: ${handResult}. Pose: ${poseResult}`;
        setFaceDetectionResult(() => faceDetectionResult);
        if (isNotValid !== hasError) {
          setHasError(() => isNotValid);
        }
        if (!isNotValid) {
          consecutiveValidRef.current += 1;
          if (consecutiveValidRef.current >= 3 && !countdownTimerRef.current) {
            let secondsLeft = 3;
            setCountdown(secondsLeft);

            countdownTimerRef.current = setInterval(async () => {
            secondsLeft -= 1;
            if (secondsLeft > 0) {
              setCountdown(secondsLeft);
            } else {
              const workerResult = await mediaPipeWorkerStore.analysisFaceAndHandsAndShoulder(video);
              const detectionResult = analysisFaceAndHandsAndShoulderResult(workerResult?.face, workerResult?.hand, workerResult?.pose);     
              if (detectionResult && (!detectionResult.isNotValid)) {
                capturePhoto();
              } else {
                 resetCountdown();
              }
            }
          }, 1000);
          } 
        }
      } else {
        resetCountdown();
      }
    },
    [mediaPipeWorkerStore, hasError, resetCountdown, capturePhoto],
  );
  
  const { isStreaming, startCamera, stopCamera } = useCamera({
    videoRef,
    canvasRef,
    facingMode: 'user',
    onFrame: handleFrame,
  });

  useEffect(() => {
    if (stopCamera) {
      stopCameraRef.current = stopCamera
    }
  },[stopCamera]);
  
  useEffect(() => {
    console.log('Current time:', new Date().toLocaleTimeString(), ">>>>>>zoom use camera >>>>>> mediapipeStatus: ", mediapipeStore.mediapipeStatus, "isStreaming: ", isStreaming);
    if (mediaPipeWorkerStore.mediapipeStatus === 'ready' && isStreaming) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
    }
  }, [mediaPipeWorkerStore.mediapipeStatus, isStreaming]);

  useEffect(() => {
    void mediaPipeWorkerStore.loadModels();
  }, [mediaPipeWorkerStore]);

  useEffect(() => {
    console.log(
      `>>>>>>>>>>>> init. videoElementLoaded: ${videoAndCanvasElementLoaded}, videoRef set:${!!videoRef.current}, canvasRef set:${!!canvasRef.current}`,
    );
    if (!videoAndCanvasElementLoaded && !videoRef.current && !canvasRef.current) {
      return;
    }
    const initFaceDetectorAndStartCamera = async () => {
      await mediaPipeWorkerStore.loadModels();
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

  // videoRef.current.onloadedmetadata = () => {
  //   videoRef.current?.play();
  //   setStreamReady(true);
  // };
  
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
    // router.push('/azure-liveness');
  };

  const handleRetake = useCallback(() => {
    setCapturedImage(null);
    resetCountdown();
    void startCamera();
  }, [startCamera, resetCountdown, setCapturedImage]);

  const statusColorClass = hasError ?  styles.invalid : styles.valid;

  return (
    <main className={styles.container}>
      {/* {error && <p className={styles.error}>{error}</p>} */}
      <h1>Photo capture</h1>

      {loading && (
        <div style={{ height: '40vh' }}>
          <LoadingIndicator />
        </div>
      )}
      <p className={`${styles.instructionText} ${statusColorClass}`}>
        {/* Align your face inside the frame. Model loading time: {mediapipeStore.timeToLoadMediaPipe} */}
        {faceDetectionResult} 
      </p>
      <div className={styles.cameraWrapper}>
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
          {/* <p className={`${styles.instructionText} ${statusColorClass}`}> 
            {faceDetectionResult} 
          </p> */}
          <div ref={frameRef} className={`${styles.frame} ${statusColorClass}`}>
             {/* Center Crosshair */}
            <div className={`${styles.crosshairVertical} ${statusColorClass}`}/>
            <div className={`${styles.crosshairHorizontal} ${statusColorClass}`}/>
            {/* Countdown Overlay */}
            {countdown !== null && (
              <div className={styles.countdownBadge}>{countdown}</div>
            )}
          </div>  
          
          <div className={styles.zoomRow}>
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
        </div>
      </div>
      <div className={styles.buttonRow}>   
        <button onClick={handleRetake} className={styles.captureBtn}>
          Retake photo
        </button>
        {/* <button type="button" onClick={handleNavToNext} disabled={!capturedImage} className={styles.nextBtn}> */}
        <button type="button" onClick={handleNavToNext} className={styles.nextBtn}>
          Next
        </button>
      </div>
      
      {/* <canvas ref={canvasRefCallback} className={styles.canvas} /> */}
      <canvas ref={canvasRefCallback} style={{ display: 'none' }} />
      <canvas ref={analysisCanvasRef} style={{ display: "none" }} />
      {/* Optional Thumbnail Preview */}
      {capturedImage && (
        <div className={styles.previewBox}>
          <span>Captured Preview:</span>
          <img src={capturedImage} alt="Captured" className={styles.previewImg} />
        </div>
      )}
    </main>
  );
};
export default observer(UseCamera);
