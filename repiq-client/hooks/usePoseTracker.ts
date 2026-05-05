import { useEffect, useRef, useState, RefObject } from 'react';
import { PoseLandmarker, FilesetResolver, DrawingUtils } from '@mediapipe/tasks-vision';
import { RepDetector } from '@/lib/repDetection';
import { computeAngles, computeFeatures } from '@/lib/angles';

export interface RepResult {
  repNumber: number;
  prediction: string;
  confidence: number;
  suggestion: string | null;
}

interface UsePoseTrackerProps {
  exercise: string;
  targetReps: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  onSessionComplete: (results: RepResult[]) => void;
  queueAudio: (text: string) => void;
}

export function usePoseTracker({
  exercise,
  targetReps,
  videoRef,
  canvasRef,
  onSessionComplete,
  queueAudio
}: UsePoseTrackerProps) {
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const repDetectorRef = useRef<RepDetector | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const resultsRef = useRef<RepResult[]>([]);
  const cameraReadyRef = useRef(false);
  const poseReadyRef = useRef(false);
  const loopStartedRef = useRef(false);
  const lastTimestampRef = useRef(0);
  const isDetectingRef = useRef(false);

  const [isInitializing, setIsInitializing] = useState(true);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isPoseReady, setIsPoseReady] = useState(false);
  const [isReadyToStart, setIsReadyToStart] = useState(false);
  const [poseError, setPoseError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentAngle, setCurrentAngle] = useState<number>(0);
  const [repCount, setRepCount] = useState(0);
  const [isInRep, setIsInRep] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastResult, setLastResult] = useState<{ prediction: string; confidence: number } | null>(null);

  const forceStartCamera = () => {
    const video = videoRef.current;
    if (!video) return;
    video.play().then(() => {
      cameraReadyRef.current = true;
      setIsCameraReady(true);
      if (poseReadyRef.current) {
        setIsReadyToStart(true);
        setIsInitializing(false);
      }
    }).catch(() => {
      // User gesture required or autoplay blocked.
    });
  };

  const startDetection = () => {
    if (!loopStartedRef.current && cameraReadyRef.current && poseReadyRef.current) {
      loopStartedRef.current = true;
      startDetectionLoop();
    }
  };

  const predictRep = async (features: number[]): Promise<{ prediction: string; confidence: number; suggestion?: string }> => {
    try {
      const response = await fetch('http://localhost:8000/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exercise,
          features
        })
      });

      if (response.ok) {
        return await response.json();
      }
    } catch (error) {
      console.error('Prediction failed:', error);
    }
    return { prediction: 'unknown', confidence: 0 };
  };

  const startDetectionLoop = () => {
    const detectFrame = async () => {
      if (!poseLandmarkerRef.current || !videoRef.current || !canvasRef.current || !repDetectorRef.current) {
        animationFrameRef.current = requestAnimationFrame(detectFrame);
        return;
      }
      if (isDetectingRef.current) {
        animationFrameRef.current = requestAnimationFrame(detectFrame);
        return;
      }
      isDetectingRef.current = true;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');

      if (!ctx || video.readyState !== 4) {
        isDetectingRef.current = false;
        animationFrameRef.current = requestAnimationFrame(detectFrame);
        return;
      }

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      try {
        let timestampMs = Math.floor(video.currentTime * 1000);
        if (!Number.isFinite(timestampMs) || timestampMs <= 0) {
          timestampMs = Math.floor(performance.now());
        }
        if (timestampMs <= lastTimestampRef.current) {
          timestampMs = lastTimestampRef.current + 1;
        }
        lastTimestampRef.current = timestampMs;
        const result = poseLandmarkerRef.current.detectForVideo(video, timestampMs);

        if (result.landmarks && result.landmarks.length > 0) {
          const landmarks = result.landmarks[0];

          const drawingUtils = new DrawingUtils(ctx);
          drawingUtils.drawLandmarks(landmarks, {
            color: '#10b981',
            lineWidth: 2,
            radius: 4
          });
          drawingUtils.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
            color: 'rgba(255, 255, 255, 0.5)',
            lineWidth: 2
          });

          const angles = computeAngles(landmarks, exercise);
          setCurrentAngle(Math.round(angles.primary));

          const repResult = repDetectorRef.current.processFrame(angles.primary, angles.secondary);

          if (repResult?.repCompleted) {
            setIsAnalyzing(true);
            setIsInRep(false);

            const features = computeFeatures(repResult.buffer);
            const prediction = await predictRep(features);

            const resultObj: RepResult = {
              repNumber: repDetectorRef.current.repCount,
              prediction: prediction.prediction,
              confidence: prediction.confidence,
              suggestion: prediction.suggestion || null
            };

            if (prediction.suggestion) {
              queueAudio(prediction.suggestion);
            }

            resultsRef.current.push(resultObj);
            setRepCount(repDetectorRef.current.repCount);
            setLastResult({ prediction: prediction.prediction, confidence: prediction.confidence });
            setIsAnalyzing(false);

            setTimeout(() => setLastResult(null), 3000);

            if (repDetectorRef.current.repCount >= targetReps) {
              onSessionComplete(resultsRef.current);
              return;
            }
          } else {
            const wasInRep = isInRep;
            const nowInRep = angles.primary < (exercise === 'squat' ? 160 : 155);
            if (wasInRep !== nowInRep) {
              setIsInRep(nowInRep);
            }
          }
        }
      } catch (error) {
        console.error('Detection error:', error);
      }

      isDetectingRef.current = false;
      animationFrameRef.current = requestAnimationFrame(detectFrame);
    };

    detectFrame();
  };

  useEffect(() => {
    let mounted = true;

    const maybeReady = () => {
      if (!mounted) return;
      if (cameraReadyRef.current && poseReadyRef.current) {
        setIsReadyToStart(true);
        setIsInitializing(false);
      }
    };

    const initializeMediaPipe = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );

        const poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU'
          },
          runningMode: 'VIDEO',
          numPoses: 1
        });

        if (mounted) {
          poseLandmarkerRef.current = poseLandmarker;
          repDetectorRef.current = new RepDetector(exercise);
          poseReadyRef.current = true;
          setIsPoseReady(true);
          maybeReady();
        }
      } catch (err) {
        if (mounted) {
          setPoseError('Pose detection unavailable. Camera will still display.');
          poseReadyRef.current = false;
        }
      }
    };

    const initializeCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 1280, height: 720 }
        });

        if (mounted && videoRef.current) {
          streamRef.current = stream;
          const video = videoRef.current;
          video.srcObject = stream;
          const markReady = () => {
            cameraReadyRef.current = true;
            setIsCameraReady(true);
            maybeReady();
          };
          video.onloadeddata = markReady;
          video.onplaying = markReady;
          video.play().then(markReady).catch(() => {
            // Autoplay may be blocked; wait for user interaction.
          });
          setIsInitializing(false);
        }
      } catch (err) {
        if (mounted) {
          setError('Camera access denied. Please allow camera access and refresh.');
        }
      }
    };

    Promise.all([initializeMediaPipe(), initializeCamera()]);

    return () => {
      mounted = false;
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
      if (poseLandmarkerRef.current) {
        poseLandmarkerRef.current.close();
      }
    };
  }, [exercise]);

  return {
    isInitializing,
    isCameraReady,
    isPoseReady,
    isReadyToStart,
    poseError,
    error,
    currentAngle,
    repCount,
    isInRep,
    isAnalyzing,
    lastResult,
    forceStartCamera,
    startDetection
  };
}
