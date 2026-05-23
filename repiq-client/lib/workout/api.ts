import type {
  ClipBatchItem,
  CueBatchItem,
  FrameBatchItem,
  RepBatchItem,
  SessionStartRequest,
  SessionStartResponse,
  SessionSummaryData,
} from '@/lib/workout/types';

async function parseJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed: ${response.status}`);
  }
  return payload;
}

export async function startWorkoutSession(body: SessionStartRequest): Promise<SessionStartResponse> {
  return postJson<SessionStartResponse>('/api/workouts/session/start', body);
}

export async function pushRepBatch(sessionId: string, items: RepBatchItem[]) {
  if (items.length === 0) return;
  await postJson(`/api/workouts/session/${sessionId}/rep-batch`, { items });
}

export async function pushFrameBatch(sessionId: string, items: FrameBatchItem[]) {
  if (items.length === 0) return;
  await postJson(`/api/workouts/session/${sessionId}/frame-batch`, { items });
}

export async function pushCueBatch(sessionId: string, items: CueBatchItem[]) {
  if (items.length === 0) return;
  await postJson(`/api/workouts/session/${sessionId}/cues`, { items });
}

export async function pushClipBatch(sessionId: string, items: ClipBatchItem[]) {
  if (items.length === 0) return;
  await postJson(`/api/workouts/session/${sessionId}/clips`, { items });
}

export async function completeWorkoutSession(sessionId: string): Promise<{ summary: SessionSummaryData }> {
  return postJson<{ summary: SessionSummaryData }>(`/api/workouts/session/${sessionId}/complete`, {});
}

export async function fetchWorkoutSummary(sessionId: string): Promise<SessionSummaryData> {
  const response = await fetch(`/api/workouts/session/${sessionId}/summary`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!response.ok) {
    const payload = await parseJson<{ error?: string }>(response);
    throw new Error(payload.error ?? 'Failed to load summary');
  }
  const payload = await parseJson<{ summary: SessionSummaryData }>(response);
  return payload.summary;
}

export async function uploadClipToCloudinary(params: {
  blob: Blob;
  folder: string;
  publicId: string;
}) {
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;
  if (!cloudName || !uploadPreset) {
    return null;
  }

  const formData = new FormData();
  formData.append('file', params.blob);
  formData.append('upload_preset', uploadPreset);
  formData.append('folder', params.folder);
  formData.append('public_id', params.publicId);

  const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`;
  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) return null;

  return (await response.json()) as {
    public_id: string;
    secure_url: string;
    duration?: number;
    bytes?: number;
    resource_type?: string;
    format?: string;
  };
}
