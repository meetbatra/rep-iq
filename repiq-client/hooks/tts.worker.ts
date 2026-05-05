import { KokoroTTS } from 'kokoro-js';

let tts: KokoroTTS | null = null;
const workerScope = self as typeof globalThis;
let loadPromise: Promise<void> | null = null;

type WorkerRequest =
  | { type: 'ensure-ready' }
  | { type: 'speak'; text: string };

async function ensureReady() {
  if (tts) {
    workerScope.postMessage({ type: 'ready' });
    return;
  }

  if (!loadPromise) {
    loadPromise = (async () => {
      const isWebGPUAvailable = typeof navigator !== 'undefined' && 'gpu' in navigator;

      const progress_callback = (info: { status?: string; loaded?: number; total?: number; progress?: number }) => {
        if (info.status === 'progress') {
          if (typeof info.progress === 'number') {
            workerScope.postMessage({ type: 'loading', progress: Math.round(info.progress) });
            return;
          }
          if (info.total && info.loaded) {
            const progress = Math.round((info.loaded / info.total) * 100);
            workerScope.postMessage({ type: 'loading', progress });
          }
        }
      };

      if (isWebGPUAvailable) {
        try {
          tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
            dtype: 'fp32',
            device: 'webgpu',
            progress_callback,
          });
          return;
        } catch {
          // Fall back to WASM below.
        }
      }

      tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        dtype: 'q8',
        device: 'wasm',
        progress_callback,
      });
    })();
  }

  try {
    await loadPromise;
    workerScope.postMessage({ type: 'ready' });
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    });
    loadPromise = null;
  }
}

async function speak(text: string) {
  if (!tts) {
    await ensureReady();
  }

  if (!tts) {
    workerScope.postMessage({ type: 'error', message: 'Model not available.' });
    return;
  }

  try {
    const output = await tts.generate(text, { voice: 'af_bella' });
    workerScope.postMessage({
      type: 'audio',
      audioData: output.audio,
      sampleRate: output.sampling_rate,
    });
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  if (message.type === 'ensure-ready') {
    void ensureReady();
    return;
  }

  if (message.type === 'speak') {
    void speak(message.text);
  }
});
