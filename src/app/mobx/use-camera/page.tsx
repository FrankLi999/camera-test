'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { observer } from 'mobx-react-lite';
import { analysisFaceAndHands, isMobileDevice } from '@/utils/utils';
import styles from './use_camera.module.css';
import { useCamera } from '@/components/hooks/useCamera';
import { useMobxStore } from '@/store/mobx/useMobxStore';
import LoadingIndicator from '@/components/loading/LoadingIndicator';

const UseCamera = () => {
  const router = useRouter();
  const [loading, setLoading] = useState<boolean>(true);
  const { mediapipeStore } = useMobxStore();
  const [faceDetectionResult, setFaceDetectionResult] = useState('Checking...');
  const [videoAndCanvasElementLoaded, setVideoAndCanvasElementLoaded] = useState(false); // for iphone
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Custom frame processor: Convert video frame to Grayscale
  const handleFrame = useCallback(
    (ctx: CanvasRenderingContext2D, video: HTMLVideoElement, canvas: HTMLCanvasElement) => {
      const detectionResult = analysisFaceAndHands(mediapipeStore.faceLandmarker, mediapipeStore.handLandmarker, video, canvas, ctx);
      if (detectionResult) {
        const { livenessResult, handResult, elapsed } = detectionResult;        
        const faceDetectionResult = `Face and Hand Detection Time: ${elapsed.toFixed(2)} ms. Liveness Result: ${livenessResult}. Hand Result: ${handResult}`;
        setFaceDetectionResult(faceDetectionResult);
      }
    },
    [mediapipeStore],
  );

  const { startCamera, stopCamera, isStreaming } = useCamera({
    videoRef,
    canvasRef,
    facingMode: 'user',
    onFrame: handleFrame,
  });

  useEffect(() => {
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
      await startCamera();
    };
    void initFaceDetectorAndStartCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoAndCanvasElementLoaded, startCamera]);

  const videoRefCallback = useCallback((node: HTMLVideoElement | null) => {
    if (node !== null) {
      videoRef.current = node;
      setVideoAndCanvasElementLoaded(() => !!videoRef.current && !!canvasRef.current);
    }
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
    if (video) {
      setDimensions(() => {
        return {
          width: video.videoWidth * (isMobileDevice() ? 0.25 : 0.25),
          height: video.videoHeight * (isMobileDevice() ? 0.25 : 0.65),
        };
      });
      console.log(`>>>>>>>> setDimensions`);
    }
  };

  const handleNavToNext = () => {
    stopCamera();
    router.push('/mobx/use-camera2');
  };

  return (
    <div className={styles.wrapper}>
      {/* {error && <p className={styles.error}>{error}</p>} */}
      <h1 className="text-2xl mb-4">Photo capture with Mediapipe</h1>
      {/* eslint-disable-next-line react-hooks/refs */}
      <h2 className={`mt-4 text-lg ${faceDetectionResult.includes('❌') ? 'text-red-500' : 'text-green-500'}`}>
        {faceDetectionResult} - model loading time: {mediapipeStore.timeToLoadMediaPipe}
      </h2>
      <div className={styles.controls}>
        <button type="button" onClick={handleNavToNext} className={styles.button}>
          Next
        </button>
      </div>
      {loading && (
        <div style={{ height: '40vh' }}>
          <LoadingIndicator />
        </div>
      )}
      <div className={styles.mediaContainer}>
        <video
          ref={videoRefCallback}
          onLoadedMetadata={handleLoadedMetadata}
          autoPlay
          playsInline
          muted
          onPlay={() => {}}
          className={styles.video}
        />
        <canvas ref={canvasRefCallback} className={styles.canvas} />
        {/* Centered Oval Guide Overlay */}
        <div className={styles.overlay}>
          <div
            className={styles.ovalGuide}
            style={{
              width: `${dimensions.width}px`,
              height: `${dimensions.height}px`,
            }}
          />
          <p className={styles.instructionText}>
            {/* eslint-disable-next-line react-hooks/refs */}
            Position your face inside the oval {videoRef.current?.videoHeight}/{videoRef.current?.videoWidth}
          </p>
        </div>
      </div>
    </div>
  );
};
export default observer(UseCamera);
