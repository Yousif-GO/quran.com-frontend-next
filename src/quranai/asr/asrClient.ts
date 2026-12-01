import { AssetDownloadProgress, OfflineGradingOutcome, TurnSpec } from '@/quranai/types';

type PendingResolver = {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
  onProgress?: (progress: AssetDownloadProgress) => void;
  onWarmingUp?: () => void;
};

/**
 * Main-thread singleton bridge to the dedicated on-device ONNX Runtime Web ASR Worker.
 * Keeps UI animations, Mushaf scrolling, and audio playback at 60fps while FastConformer
 * inference runs completely locally inside the browser.
 */
class QuranAsrWorkerClient {
  private worker: Worker | null = null;

  private nextRequestId = 1;

  private pending = new Map<number, PendingResolver>();

  private streamingLoaded = false;

  private batchLoaded = false;

  private ensureWorker(): Worker {
    if (typeof window === 'undefined') {
      throw new Error('ASR worker can only run in the browser.');
    }
    if (!this.worker) {
      this.worker = new Worker(new URL('./asrWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event: MessageEvent) => {
        const msg = event.data || {};
        const req = this.pending.get(msg.requestId);
        if (!req) return;

        if (msg.type === 'DOWNLOAD_PROGRESS') {
          req.onProgress?.(msg.progress);
          return;
        }
        if (msg.type === 'WARMING_UP') {
          req.onWarmingUp?.();
          return;
        }
        if (msg.type === 'ERROR') {
          this.pending.delete(msg.requestId);
          req.reject(new Error(msg.error || 'On-device ASR failed'));
          return;
        }

        this.pending.delete(msg.requestId);
        if (msg.type === 'INIT_STREAMING_DONE') {
          this.streamingLoaded = Boolean(msg.ok);
          req.resolve(this.streamingLoaded);
        } else if (msg.type === 'INIT_BATCH_DONE') {
          this.batchLoaded = Boolean(msg.ok);
          req.resolve(this.batchLoaded);
        } else if (msg.type === 'STREAM_CHUNK_RESULT') {
          req.resolve(msg.decodedWords as string[]);
        } else if (msg.type === 'GRADE_RESULT') {
          req.resolve(msg.outcome as OfflineGradingOutcome);
        } else {
          req.resolve(true);
        }
      };
      this.worker.onerror = (err) => {
        this.pending.forEach((p) => p.reject(new Error(err.message || 'ASR Worker crashed')));
        this.pending.clear();
        this.worker = null;
        this.streamingLoaded = false;
        this.batchLoaded = false;
      };
    }
    return this.worker;
  }

  private sendRequest<T>(
    type: string,
    payload?: any,
    transferables?: Transferable[],
    callbacks?: {
      onProgress?: (progress: AssetDownloadProgress) => void;
      onWarmingUp?: () => void;
    },
  ): Promise<T> {
    const worker = this.ensureWorker();
    const requestId = this.nextRequestId;
    this.nextRequestId += 1;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(requestId, {
        resolve,
        reject,
        onProgress: callbacks?.onProgress,
        onWarmingUp: callbacks?.onWarmingUp,
      });
      worker.postMessage({ type, requestId, payload }, transferables ?? []);
    });
  }

  public isStreamingReady(): boolean {
    return this.streamingLoaded;
  }

  public isBatchReady(): boolean {
    return this.batchLoaded;
  }

  public async ensureStreamingReady(
    onProgress?: (progress: AssetDownloadProgress) => void,
    onWarmingUp?: () => void,
  ): Promise<boolean> {
    if (this.streamingLoaded && this.worker) return true;
    return this.sendRequest<boolean>('INIT_STREAMING', undefined, undefined, {
      onProgress,
      onWarmingUp,
    });
  }

  public async ensureBatchReady(
    onProgress?: (progress: AssetDownloadProgress) => void,
    onWarmingUp?: () => void,
  ): Promise<boolean> {
    if (this.batchLoaded && this.worker) return true;
    return this.sendRequest<boolean>('INIT_BATCH', undefined, undefined, {
      onProgress,
      onWarmingUp,
    });
  }

  public async resetStream(): Promise<void> {
    if (!this.worker || !this.streamingLoaded) return;
    await this.sendRequest<boolean>('RESET_STREAM');
  }

  public async pushStreamingAudioChunk(pcmChunk: Float32Array): Promise<string[]> {
    const copy = new Float32Array(pcmChunk);
    return this.sendRequest<string[]>('PUSH_AUDIO_CHUNK', { pcmChunk: copy }, [copy.buffer]);
  }

  public async gradeFullUtterance(
    params: {
      pcmFloat32: Float32Array;
      surah: number;
      ayah: number;
      turn: TurnSpec;
      passThresholdPercent: number;
      minWordAccuracy: number;
      minPeakRms?: number;
    },
    onProgress?: (progress: AssetDownloadProgress) => void,
  ): Promise<OfflineGradingOutcome> {
    const copy = new Float32Array(params.pcmFloat32);
    return this.sendRequest<OfflineGradingOutcome>(
      'GRADE_FULL_UTTERANCE',
      { ...params, pcmFloat32: copy },
      [copy.buffer],
      { onProgress },
    );
  }
}

export const quranAsrClient = new QuranAsrWorkerClient();
export default quranAsrClient;
