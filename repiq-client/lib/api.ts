/**
 * lib/api.ts
 *
 * Sends a video file + exercise type to the RepIQ FastAPI backend
 * and returns the full rep-by-rep analysis report.
 */

export interface RepResult {
  rep_number: number;
  prediction: 'correct' | 'incorrect';
  confidence: number;
  suggestion: string | null;
}

export interface AnalysisReport {
  exercise: string;
  total_reps: number;
  correct_reps: number;
  incorrect_reps: number;
  overall_score: number;
  reps: RepResult[];
  overall_suggestion: string;
}

const API_BASE = 'http://localhost:8000';

export async function analyzeVideo(
  exercise: string,
  file: File,
): Promise<AnalysisReport> {
  const formData = new FormData();
  formData.append('exercise', exercise);
  formData.append('video', file);

  const response = await fetch(`${API_BASE}/analyze`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Analysis failed (${response.status}): ${errorText}`);
  }

  return response.json() as Promise<AnalysisReport>;
}
