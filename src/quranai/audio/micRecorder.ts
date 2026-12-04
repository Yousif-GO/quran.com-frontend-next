import { SAMPLE_RATE } from '@/quranai/asr/melPreprocessor';

export interface MicTelemetry {
  rms: number;
  isVoiceActive: boolean;
  waveformBars: number[];
}

export interface MicRecorderOptions {
  chunkMs?: number; // Default 560ms matching FastConformer balanced streaming chunk
  vadThreshold?: number;
  speakerDrainGuardMs?: number; // 220ms speaker echo guard matching Android
  onChunk?: (pcm16k: Float32Array) => void;
  onTelemetry?: (telemetry: MicTelemetry) => void;
}

/**
 * Concatenate queued 16 kHz mono PCM chunks into one contiguous Float32Array
 * so slow WASM inference passes never drop live speech audio.
 */
export function concatPcmChunks(chunks: Float32Array[]): Float32Array {
  if (chunks.length === 0) return new Float32Array(0);
  if (chunks.length === 1) return chunks[0];
  let total = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    total += chunks[i].length;
  }
  const merged = new Float32Array(total);
  let offset = 0;
  for (let i = 0; i < chunks.length; i += 1) {
    merged.set(chunks[i], offset);
    offset += chunks[i].length;
  }
  return merged;
}

function downsampleTo16k(input: Float32Array, sourceRate: number): Float32Array {
  if (sourceRate === SAMPLE_RATE) return new Float32Array(input);
  const ratio = sourceRate / SAMPLE_RATE;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(newLength);
  // Exact integer boxcar for 48k -> 16k; linear interpolation for fractional rates like 44.1k
  if (Math.abs(ratio - Math.round(ratio)) < 1e-4) {
    const step = Math.round(ratio);
    for (let i = 0; i < newLength; i += 1) {
      const start = i * step;
      const end = Math.min(input.length, start + step);
      let sum = 0;
      for (let j = start; j < end; j += 1) {
        sum += input[j];
      }
      output[i] = sum / Math.max(1, end - start);
    }
  } else {
    for (let i = 0; i < newLength; i += 1) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = input[idx] ?? 0;
      const s1 = input[Math.min(input.length - 1, idx + 1)] ?? s0;
      output[i] = s0 + (s1 - s0) * frac;
    }
  }
  return output;
}

/**
 * 100% local browser 16 kHz mono PCM microphone capture.
 * Audio stays strictly in volatile memory during the active turn and is discarded on stop.
 */
export class BrowserMicRecorder {
  private mediaStream: MediaStream | null = null;

  private audioCtx: AudioContext | null = null;

  private processorNode: ScriptProcessorNode | null = null;

  private sourceNode: MediaStreamAudioSourceNode | null = null;

  private chunkBuffer: number[] = [];

  private fullTurnSamples: Float32Array[] = [];

  private waveformBars: number[] = new Array(12).fill(0.08);

  private active = false;

  private ignoreUntilMs = 0;

  private ambientNoiseRms = 0.003;

  public async start(options: MicRecorderOptions = {}): Promise<void> {
    this.stop();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access requires a modern browser over HTTPS or localhost.');
    }

    const chunkSamples = Math.round((SAMPLE_RATE * (options.chunkMs ?? 560)) / 1000);
    const vadThreshold = options.vadThreshold ?? 0.007;
    const drainGuardMs = options.speakerDrainGuardMs ?? 220;

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === 'suspended') {
      await this.audioCtx.resume();
    }

    this.sourceNode = this.audioCtx.createMediaStreamSource(this.mediaStream);
    this.processorNode = this.audioCtx.createScriptProcessor(4096, 1, 1);

    this.chunkBuffer = [];
    this.fullTurnSamples = [];
    this.waveformBars = new Array(12).fill(0.08);
    this.ambientNoiseRms = 0.003;
    this.active = true;
    this.ignoreUntilMs = performance.now() + drainGuardMs;

    this.processorNode.onaudioprocess = (event) => {
      if (!this.active) return;
      if (performance.now() < this.ignoreUntilMs) return;

      const raw = event.inputBuffer.getChannelData(0);
      const pcm16k = downsampleTo16k(raw, this.audioCtx?.sampleRate ?? 48000);
      this.fullTurnSamples.push(pcm16k);

      let sumSq = 0;
      for (let i = 0; i < pcm16k.length; i += 1) {
        const s = pcm16k[i];
        sumSq += s * s;
        this.chunkBuffer.push(s);
      }
      const rms = Math.sqrt(sumSq / Math.max(1, pcm16k.length));
      const effectiveVadThreshold = Math.max(
        vadThreshold,
        Math.min(0.018, this.ambientNoiseRms * 2.2),
      );
      const isVoiceActive = rms >= effectiveVadThreshold;
      if (!isVoiceActive && rms < 0.015) {
        this.ambientNoiseRms = 0.94 * this.ambientNoiseRms + 0.06 * rms;
      }
      const normBar = Math.max(0.08, Math.min(1, rms * 9.0));
      this.waveformBars = [...this.waveformBars.slice(1), normBar];

      options.onTelemetry?.({
        rms,
        isVoiceActive,
        waveformBars: this.waveformBars,
      });

      while (this.chunkBuffer.length >= chunkSamples) {
        const slice = Float32Array.from(this.chunkBuffer.splice(0, chunkSamples));
        options.onChunk?.(slice);
      }
    };

    this.sourceNode.connect(this.processorNode);
    // Connect through zero-gain destination so onaudioprocess fires without audible loopback
    const muteGain = this.audioCtx.createGain();
    muteGain.gain.value = 0;
    this.processorNode.connect(muteGain);
    muteGain.connect(this.audioCtx.destination);
  }

  public collectRecordedPcmAndReset(): Float32Array {
    const total = this.fullTurnSamples.reduce((acc, chunk) => acc + chunk.length, 0);
    const merged = new Float32Array(total);
    let offset = 0;
    this.fullTurnSamples.forEach((chunk) => {
      merged.set(chunk, offset);
      offset += chunk.length;
    });
    this.fullTurnSamples = [];
    this.chunkBuffer = [];
    return merged;
  }

  public isRecording(): boolean {
    return this.active;
  }

  public stop(): Float32Array {
    this.active = false;
    const pcm = this.collectRecordedPcmAndReset();

    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {
        // ignore
      }
      this.processorNode.onaudioprocess = null;
      this.processorNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    return pcm;
  }
}
