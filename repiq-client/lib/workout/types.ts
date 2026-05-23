export type ExerciseType = 'squat' | 'pushup';

export type RepPrediction = 'correct' | 'incorrect' | 'unknown';

export type SessionStatus = 'in_progress' | 'completed' | 'abandoned' | 'failed';

export interface SessionStartRequest {
  exerciseType: ExerciseType;
  targetReps: number;
  startedAt?: string;
}

export interface SessionStartResponse {
  sessionId: string;
}

export interface RepBatchItem {
  repIndex: number;
  prediction: RepPrediction;
  confidence: number;
  suggestion: string | null;
  repDurationMs: number | null;
  primaryAngleMin: number | null;
  primaryAngleMax: number | null;
  secondaryAngleMin: number | null;
  secondaryAngleMax: number | null;
  featureVector: number[] | null;
}

export interface FrameBatchItem {
  repIndex: number | null;
  tsOffsetMs: number;
  primaryAngle: number;
  secondaryAngle: number;
  phase: 'eccentric' | 'bottom' | 'concentric' | 'lockout' | 'unknown';
  landmarkQuality: number | null;
}

export interface CueBatchItem {
  repIndex: number | null;
  cueText: string;
  cueSource: 'model' | 'heuristic' | 'manual';
  ttsProvider: 'kokoro_local' | 'murf_api';
  playedAtMs: number | null;
}

export interface ClipBatchItem {
  repIndex: number | null;
  provider: 'cloudinary';
  publicId: string;
  secureUrl: string;
  durationMs: number | null;
  bytes: number | null;
  mimeType: string | null;
  createdAt?: string;
}

export interface SessionCompleteRequest {
  endedAt?: string;
  status?: SessionStatus;
}

export interface SessionSummaryData {
  sessionId: string;
  exerciseType: ExerciseType;
  targetReps: number;
  status: SessionStatus;
  startedAt: string;
  endedAt: string | null;
  durationMs: number | null;
  correctReps: number;
  incorrectReps: number;
  unknownReps: number;
  totalAnalyzedReps: number;
  correctnessRate: number;
  avgConfidence: number;
  formScore: number;
  dominantErrorType: string | null;
  aiSummaryText: string;
  reps: Array<{
    repIndex: number;
    prediction: RepPrediction;
    confidence: number;
    suggestion: string | null;
    repDurationMs: number | null;
    primaryAngleMin: number | null;
    primaryAngleMax: number | null;
    secondaryAngleMin: number | null;
    secondaryAngleMax: number | null;
  }>;
  cues: Array<{
    repIndex: number | null;
    cueText: string;
    playedAtMs: number | null;
  }>;
  clips: Array<{
    repIndex: number | null;
    secureUrl: string;
    durationMs: number | null;
    mimeType: string | null;
  }>;
}
