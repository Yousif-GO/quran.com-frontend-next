/**
 * Bit-for-bit TypeScript port of Android `NeMoMelPreprocessor` + `MelFeatureExtractor`
 * + `CausalWelfordOnlineNormalizer` for `yousifgamalo/quran-asr-onnx` (FastConformer
 * Stage-4 Offline Batch and Version-2 Strictly-Causal Stateful Streaming ONNX models).
 */

export const SAMPLE_RATE = 16000;
export const N_FFT = 512;
export const NUM_FFT_BINS = N_FFT / 2 + 1; // 257
export const WIN_LENGTH = 400;
export const HOP_LENGTH = 160;
export const N_MELS = 80;
export const CENTER_PAD = N_FFT / 2; // 256
export const SILENCE_PAD_SAMPLES = 3520; // 220 ms at 16 kHz
export const MIN_TRIMMED_SAMPLES = 1600; // 100 ms at 16 kHz
export const MIN_PEAK_RMS = 0.004;
export const PREEMPH = 0.97;
export const LOG_ZERO_GUARD = 5.9604645e-8; // 2^-24
export const NORM_EPS = 1e-5;
const VAD_TOP_DB_FACTOR = 10 ** (-32.0 / 20.0);

export interface StreamingAsrConfig {
  sampleRate: number;
  nMels: number;
  nFft: number;
  winLength: number;
  hopLength: number;
  blankId: number;
  chunkMs: number;
  cacheChannelShape: number[];
  cacheTimeShape: number[];
  preEncodeMelCacheFrames: number;
  dropExtraPreEncoded: number;
  welfordPriorCount: number;
  welfordPriorMean: Float32Array | null;
  welfordPriorStd: Float32Array | null;
}

export function defaultStreamingAsrConfig(): StreamingAsrConfig {
  return {
    sampleRate: SAMPLE_RATE,
    nMels: N_MELS,
    nFft: N_FFT,
    winLength: WIN_LENGTH,
    hopLength: HOP_LENGTH,
    blankId: 1024,
    chunkMs: 560,
    cacheChannelShape: [1, 17, 70, 512],
    cacheTimeShape: [1, 17, 512, 8],
    preEncodeMelCacheFrames: 9,
    dropExtraPreEncoded: 2,
    welfordPriorCount: 50,
    welfordPriorMean: null,
    welfordPriorStd: null,
  };
}

function readNumArray(obj: Record<string, any> | undefined, keys: string[]): number[] | null {
  if (!obj) return null;
  for (let i = 0; i < keys.length; i += 1) {
    const val = obj[keys[i]];
    if (Array.isArray(val) && val.length > 0) {
      return val.map((v) => Number(v) || 0);
    }
  }
  return null;
}

export function parseStreamingAsrConfig(
  raw: Record<string, any> | null | undefined,
): StreamingAsrConfig {
  const defaults = defaultStreamingAsrConfig();
  if (!raw || typeof raw !== 'object') return defaults;

  const frontend = raw.frontend as Record<string, any> | undefined;
  const cacheShapes = raw.cache_shapes as Record<string, any> | undefined;
  const welfordObj =
    frontend ||
    (raw.welford as Record<string, any> | undefined) ||
    (raw.cmvn_priors as Record<string, any> | undefined) ||
    raw;

  const nMels = Number(frontend?.n_mels ?? raw.n_mels ?? raw.features ?? N_MELS);
  const priorMeanArr =
    readNumArray(welfordObj, ['welford_prior_mean', 'mean', 'prior_mean', 'welford_mean']) ??
    readNumArray(raw, ['welford_prior_mean', 'mean', 'prior_mean', 'welford_mean']);
  const priorStdDirect =
    readNumArray(welfordObj, ['welford_prior_std', 'std', 'prior_std', 'welford_std']) ??
    readNumArray(raw, ['welford_prior_std', 'std', 'prior_std', 'welford_std']);
  const priorVarArr =
    readNumArray(welfordObj, ['welford_prior_var', 'var', 'prior_var', 'welford_var']) ??
    readNumArray(raw, ['welford_prior_var', 'var', 'prior_var', 'welford_var']);

  let priorStdArr: number[] | null = priorStdDirect;
  if (!priorStdArr && priorVarArr) {
    priorStdArr = priorVarArr.map((v) => Math.sqrt(Math.max(v, 1e-6)));
  }

  return {
    sampleRate: Number(frontend?.sample_rate ?? raw.sample_rate ?? SAMPLE_RATE),
    nMels,
    nFft: Number(frontend?.n_fft ?? raw.n_fft ?? N_FFT),
    winLength: Number(frontend?.win_length ?? raw.win_length ?? WIN_LENGTH),
    hopLength: Number(frontend?.hop_length ?? raw.hop_length ?? HOP_LENGTH),
    blankId: Number(raw.blank_id ?? 1024),
    chunkMs: Number(raw.chunk_ms ?? raw.default_chunk_ms ?? 560),
    cacheChannelShape: readNumArray(cacheShapes, ['cache_last_channel']) ??
      readNumArray(raw, ['cache_last_channel_shape']) ?? [
        1,
        Number(raw.num_layers ?? 17),
        Number(raw.cache_size ?? 70),
        Number(raw.d_model ?? 512),
      ],
    cacheTimeShape: readNumArray(cacheShapes, ['cache_last_time']) ??
      readNumArray(raw, ['cache_last_time_shape']) ?? [
        1,
        Number(raw.num_layers ?? 17),
        Number(raw.d_model ?? 512),
        Number(raw.conv_context ?? 8),
      ],
    preEncodeMelCacheFrames: Math.max(
      0,
      Number(cacheShapes?.pre_encode_mel_cache_frames ?? raw.pre_encode_mel_cache_frames ?? 9),
    ),
    dropExtraPreEncoded: Math.max(
      0,
      Number(cacheShapes?.drop_extra_pre_encoded ?? raw.drop_extra_pre_encoded ?? 2),
    ),
    welfordPriorCount: Math.max(
      1,
      Number(
        welfordObj?.welford_prior_count ??
          welfordObj?.n0 ??
          welfordObj?.prior_count ??
          raw.welford_n0 ??
          raw.n0 ??
          50,
      ),
    ),
    welfordPriorMean:
      priorMeanArr && priorMeanArr.length === nMels ? Float32Array.from(priorMeanArr) : null,
    welfordPriorStd:
      priorStdArr && priorStdArr.length === nMels ? Float32Array.from(priorStdArr) : null,
  };
}

function hzToMelSlaney(hz: number): number {
  const fSp = 200.0 / 3.0;
  const minLogHz = 1000.0;
  const minLogMel = minLogHz / fSp;
  const logStep = Math.log(6.4) / 27.0;
  return hz >= minLogHz ? minLogMel + Math.log(hz / minLogHz) / logStep : hz / fSp;
}

function melToHzSlaney(mel: number): number {
  const fSp = 200.0 / 3.0;
  const minLogHz = 1000.0;
  const minLogMel = minLogHz / fSp;
  const logStep = Math.log(6.4) / 27.0;
  return mel >= minLogMel ? minLogHz * Math.exp(logStep * (mel - minLogMel)) : fSp * mel;
}

export function buildSlaneyMelFilterbank(
  sr = SAMPLE_RATE,
  nFft = N_FFT,
  nMels = N_MELS,
  fMin = 0.0,
  fMax = SAMPLE_RATE / 2.0,
): Float32Array[] {
  const numBins = Math.floor(nFft / 2) + 1;
  const fftFreqs = new Float64Array(numBins);
  for (let k = 0; k < numBins; k += 1) {
    fftFreqs[k] = (k * sr) / nFft;
  }

  const minMel = hzToMelSlaney(fMin);
  const maxMel = hzToMelSlaney(fMax);
  const hzPts = new Float64Array(nMels + 2);
  for (let i = 0; i < nMels + 2; i += 1) {
    const mel = minMel + ((maxMel - minMel) * i) / (nMels + 1);
    hzPts[i] = melToHzSlaney(mel);
  }
  const fDiff = new Float64Array(nMels + 1);
  for (let i = 0; i < nMels + 1; i += 1) {
    fDiff[i] = hzPts[i + 1] - hzPts[i];
  }

  const weights: Float32Array[] = new Array(nMels);
  for (let m = 0; m < nMels; m += 1) {
    const row = new Float32Array(numBins);
    const enorm = 2.0 / (hzPts[m + 2] - hzPts[m]);
    for (let k = 0; k < numBins; k += 1) {
      const freq = fftFreqs[k];
      const lower = (freq - hzPts[m]) / fDiff[m];
      const upper = (hzPts[m + 2] - freq) / fDiff[m + 1];
      row[k] = Math.max(0.0, Math.min(lower, upper)) * enorm;
    }
    weights[m] = row;
  }
  return weights;
}

export function parseMelBasisBinary(buffer: ArrayBuffer): Float32Array[] | null {
  const expectedBytes = N_MELS * NUM_FFT_BINS * 4;
  if (!buffer || buffer.byteLength < expectedBytes) return null;
  const view = new DataView(buffer);
  const rows: Float32Array[] = new Array(N_MELS);
  let byteOffset = 0;
  for (let m = 0; m < N_MELS; m += 1) {
    const row = new Float32Array(NUM_FFT_BINS);
    for (let k = 0; k < NUM_FFT_BINS; k += 1) {
      row[k] = view.getFloat32(byteOffset, true);
      byteOffset += 4;
    }
    rows[m] = row;
  }
  return rows;
}

const PADDED_HANN_WINDOW_512 = (() => {
  const padded = new Float32Array(N_FFT);
  const leftPad = (N_FFT - WIN_LENGTH) / 2; // 56
  for (let n = 0; n < WIN_LENGTH; n += 1) {
    padded[leftPad + n] = 0.5 * (1.0 - Math.cos((2.0 * Math.PI * n) / (WIN_LENGTH - 1)));
  }
  return padded;
})();

const BUILTIN_MEL_BASIS = buildSlaneyMelFilterbank();

const BIT_REVERSED_512 = (() => {
  const table = new Int32Array(N_FFT);
  for (let i = 0; i < N_FFT; i += 1) {
    let x = i;
    let rev = 0;
    for (let b = 0; b < 9; b += 1) {
      rev = (rev << 1) | (x & 1);
      x >>= 1;
    }
    table[i] = rev;
  }
  return table;
})();

const FFT_COS_TABLE = (() => {
  const t = new Float64Array(N_FFT / 2);
  for (let k = 0; k < N_FFT / 2; k += 1) {
    t[k] = Math.cos((-2.0 * Math.PI * k) / N_FFT);
  }
  return t;
})();

const FFT_SIN_TABLE = (() => {
  const t = new Float64Array(N_FFT / 2);
  for (let k = 0; k < N_FFT / 2; k += 1) {
    t[k] = Math.sin((-2.0 * Math.PI * k) / N_FFT);
  }
  return t;
})();

function fft512InPlace(re: Float64Array, im: Float64Array): void {
  for (let i = 0; i < N_FFT; i += 1) {
    const j = BIT_REVERSED_512[i];
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= N_FFT; len <<= 1) {
    const halfLen = len >> 1;
    const step = N_FFT / len;
    for (let i = 0; i < N_FFT; i += len) {
      let k = 0;
      for (let j = 0; j < halfLen; j += 1) {
        const uIdx = i + j;
        const vIdx = uIdx + halfLen;
        const wr = FFT_COS_TABLE[k];
        const wi = FFT_SIN_TABLE[k];
        const vr = re[vIdx] * wr - im[vIdx] * wi;
        const vi = re[vIdx] * wi + im[vIdx] * wr;

        re[vIdx] = re[uIdx] - vr;
        im[vIdx] = im[uIdx] - vi;
        re[uIdx] += vr;
        im[uIdx] += vi;
        k += step;
      }
    }
  }
}

export type BatchMelPreprocessResult =
  | { kind: 'no_speech' }
  | { kind: 'mel'; features: Float32Array; numFrames: number };

export function computeBatchMelFromSignal(
  signal: Float32Array,
  melBasis: Float32Array[] = BUILTIN_MEL_BASIS,
): { kind: 'mel'; features: Float32Array; numFrames: number } {
  const totalCenteredLen = CENTER_PAD + signal.length + CENTER_PAD;
  const centered = new Float32Array(totalCenteredLen);
  if (signal.length > 0) {
    centered[CENTER_PAD] = signal[0];
    for (let t = 1; t < signal.length; t += 1) {
      centered[CENTER_PAD + t] = signal[t] - PREEMPH * signal[t - 1];
    }
  }

  const tMel = 1 + Math.floor((totalCenteredLen - N_FFT) / HOP_LENGTH);
  const rawMel = new Float32Array(N_MELS * tMel);
  const re = new Float64Array(N_FFT);
  const im = new Float64Array(N_FFT);
  const powerSpec = new Float64Array(NUM_FFT_BINS);

  for (let frameIdx = 0; frameIdx < tMel; frameIdx += 1) {
    const offset = frameIdx * HOP_LENGTH;
    for (let n = 0; n < N_FFT; n += 1) {
      re[n] = centered[offset + n] * PADDED_HANN_WINDOW_512[n];
      im[n] = 0.0;
    }
    fft512InPlace(re, im);

    for (let k = 0; k < NUM_FFT_BINS; k += 1) {
      powerSpec[k] = re[k] * re[k] + im[k] * im[k];
    }

    for (let m = 0; m < N_MELS; m += 1) {
      const weights = melBasis[m];
      let energy = 0.0;
      for (let k = 0; k < NUM_FFT_BINS; k += 1) {
        const w = weights[k];
        if (w !== 0) {
          energy += w * powerSpec[k];
        }
      }
      rawMel[m * tMel + frameIdx] = Math.log(energy + LOG_ZERO_GUARD);
    }
  }

  const denomBessel = Math.max(1, tMel - 1);
  for (let m = 0; m < N_MELS; m += 1) {
    const rowOffset = m * tMel;
    let sum = 0.0;
    for (let t = 0; t < tMel; t += 1) {
      sum += rawMel[rowOffset + t];
    }
    const mean = sum / tMel;

    let sumSqDiff = 0.0;
    for (let t = 0; t < tMel; t += 1) {
      const diff = rawMel[rowOffset + t] - mean;
      sumSqDiff += diff * diff;
    }
    const std = Math.sqrt(sumSqDiff / denomBessel);
    const invScale = 1.0 / (std + NORM_EPS);

    for (let t = 0; t < tMel; t += 1) {
      rawMel[rowOffset + t] = (rawMel[rowOffset + t] - mean) * invScale;
    }
  }

  return { kind: 'mel', features: rawMel, numFrames: tMel };
}

/**
 * Full-utterance VAD trim + 220ms zero-padding + NeMo Mel + Bessel normalization for Stage-4 offline batch grading.
 */
export function preprocessBatchUtterance(
  pcmFloat32: Float32Array,
  minPeakRms = MIN_PEAK_RMS,
  melBasis: Float32Array[] = BUILTIN_MEL_BASIS,
): BatchMelPreprocessResult {
  if (pcmFloat32.length < MIN_TRIMMED_SAMPLES) return { kind: 'no_speech' };

  const numVadFrames =
    pcmFloat32.length >= WIN_LENGTH
      ? 1 + Math.floor((pcmFloat32.length - WIN_LENGTH) / HOP_LENGTH)
      : 0;
  if (numVadFrames <= 0) return { kind: 'no_speech' };

  const frameRms = new Float32Array(numVadFrames);
  let peakRms = 0;
  const invWin = 1.0 / WIN_LENGTH;

  for (let f = 0; f < numVadFrames; f += 1) {
    const start = f * HOP_LENGTH;
    let sumSq = 0.0;
    for (let i = 0; i < WIN_LENGTH; i += 1) {
      const v = pcmFloat32[start + i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq * invWin + 1e-12);
    frameRms[f] = rms;
    if (rms > peakRms) peakRms = rms;
  }

  if (peakRms < minPeakRms) return { kind: 'no_speech' };

  const thresh = peakRms * VAD_TOP_DB_FACTOR;
  let firstActive = -1;
  let lastActive = -1;
  for (let f = 0; f < numVadFrames; f += 1) {
    if (frameRms[f] >= thresh) {
      if (firstActive === -1) firstActive = f;
      lastActive = f;
    }
  }
  if (firstActive === -1 || lastActive === -1) return { kind: 'no_speech' };

  const sliceStart = Math.max(0, Math.min(firstActive * HOP_LENGTH, pcmFloat32.length));
  const sliceEnd = Math.max(
    sliceStart,
    Math.min(lastActive * HOP_LENGTH + WIN_LENGTH, pcmFloat32.length),
  );
  const trimmedLength = sliceEnd - sliceStart;
  if (trimmedLength < MIN_TRIMMED_SAMPLES) return { kind: 'no_speech' };

  const paddedSignal = new Float32Array(SILENCE_PAD_SAMPLES + trimmedLength + SILENCE_PAD_SAMPLES);
  paddedSignal.set(pcmFloat32.subarray(sliceStart, sliceEnd), SILENCE_PAD_SAMPLES);

  return computeBatchMelFromSignal(paddedSignal, melBasis);
}

/**
 * Causal online Welford normalizer (0 ms lookahead) seeded with priors (N0 = 50) from streaming_config.json.
 */
export class CausalWelfordOnlineNormalizer {
  private readonly nMels: number;

  private readonly priorCount: number;

  private readonly priorMean: Float32Array | null;

  private readonly priorStd: Float32Array | null;

  private readonly counts: Float64Array;

  private readonly means: Float64Array;

  private readonly m2: Float64Array;

  constructor(
    nMels = N_MELS,
    priorCount = 50,
    priorMean: Float32Array | null = null,
    priorStd: Float32Array | null = null,
  ) {
    this.nMels = nMels;
    this.priorCount = Math.max(1, priorCount);
    this.priorMean = priorMean;
    this.priorStd = priorStd;
    this.counts = new Float64Array(nMels);
    this.means = new Float64Array(nMels);
    this.m2 = new Float64Array(nMels);
    this.reset();
  }

  public reset(): void {
    const n0 = this.priorCount;
    for (let m = 0; m < this.nMels; m += 1) {
      const initMean = this.priorMean ? this.priorMean[m] : -7.5;
      const initStd = Math.max(this.priorStd ? this.priorStd[m] : 3.2, 1e-3);
      this.counts[m] = n0;
      this.means[m] = initMean;
      this.m2[m] = initStd * initStd * Math.max(1.0, n0 - 1.0);
    }
  }

  public normalizeFrameInPlace(frame: Float32Array): void {
    const limit = Math.min(this.nMels, frame.length);
    for (let m = 0; m < limit; m += 1) {
      const x = frame[m];
      const nextCount = this.counts[m] + 1.0;
      const delta = x - this.means[m];
      const nextMean = this.means[m] + delta / nextCount;
      const delta2 = x - nextMean;
      const nextM2 = this.m2[m] + delta * delta2;

      this.counts[m] = nextCount;
      this.means[m] = nextMean;
      this.m2[m] = nextM2;

      const variance = nextCount > 1.0 ? nextM2 / (nextCount - 1.0) : 1.0;
      const std = Math.sqrt(Math.max(variance, 1e-10)) + 1e-5;
      // eslint-disable-next-line no-param-reassign
      frame[m] = (x - nextMean) / std;
    }
  }
}

/**
 * Stateful streaming Mel feature extractor with phase-continuous carry-over and pre-encode Mel cache.
 */
export class StreamingMelFeatureExtractor {
  private readonly melBasis: Float32Array[];

  private tailSample = 0;

  private carrySamples: Float32Array = new Float32Array(CENTER_PAD);

  private hasStartedStream = false;

  private preEncodeMelCache: Float32Array[] = [];

  constructor(melBasis: Float32Array[] | null = null) {
    this.melBasis = melBasis ?? BUILTIN_MEL_BASIS;
  }

  public resetStreamingState(): void {
    this.tailSample = 0;
    this.carrySamples = new Float32Array(CENTER_PAD);
    this.hasStartedStream = false;
    this.preEncodeMelCache = [];
  }

  public extractChunkLogMelFrames(pcmFloat32Chunk: Float32Array): Float32Array[] {
    if (pcmFloat32Chunk.length === 0) return [];

    const preemph = new Float32Array(pcmFloat32Chunk.length);
    let prev = this.tailSample;
    for (let i = 0; i < pcmFloat32Chunk.length; i += 1) {
      const x = pcmFloat32Chunk[i];
      preemph[i] = !this.hasStartedStream && i === 0 ? x : x - PREEMPH * prev;
      prev = x;
    }
    this.tailSample = prev;
    this.hasStartedStream = true;

    const combined = new Float32Array(this.carrySamples.length + preemph.length);
    if (this.carrySamples.length > 0) {
      combined.set(this.carrySamples, 0);
    }
    combined.set(preemph, this.carrySamples.length);

    if (combined.length < N_FFT) {
      this.carrySamples = combined;
      return [];
    }

    const numFrames = 1 + Math.floor((combined.length - N_FFT) / HOP_LENGTH);
    const consumed = numFrames * HOP_LENGTH;
    const remaining = Math.max(0, combined.length - consumed);
    this.carrySamples = remaining > 0 ? combined.slice(consumed) : new Float32Array(0);

    const frames: Float32Array[] = new Array(numFrames);
    const re = new Float64Array(N_FFT);
    const im = new Float64Array(N_FFT);
    const power = new Float64Array(NUM_FFT_BINS);

    for (let t = 0; t < numFrames; t += 1) {
      const offset = t * HOP_LENGTH;
      for (let i = 0; i < N_FFT; i += 1) {
        re[i] = combined[offset + i] * PADDED_HANN_WINDOW_512[i];
        im[i] = 0.0;
      }
      fft512InPlace(re, im);

      for (let k = 0; k < NUM_FFT_BINS; k += 1) {
        power[k] = re[k] * re[k] + im[k] * im[k];
      }

      const melFrame = new Float32Array(N_MELS);
      for (let m = 0; m < N_MELS; m += 1) {
        const weights = this.melBasis[m];
        let energy = 0.0;
        for (let k = 0; k < NUM_FFT_BINS; k += 1) {
          const w = weights[k];
          if (w !== 0) energy += w * power[k];
        }
        melFrame[m] = Math.log(energy + LOG_ZERO_GUARD);
      }
      frames[t] = melFrame;
    }
    return frames;
  }

  public extractCausalWindowWithPreEncodeCache(
    pcmFloat32Chunk: Float32Array,
    normalizer: CausalWelfordOnlineNormalizer,
    preEncodeCacheFrames = 9,
  ): { features: Float32Array; totalFrames: number; newFrames: number } {
    const newFrames = this.extractChunkLogMelFrames(pcmFloat32Chunk);
    const newCount = newFrames.length;
    if (newCount === 0) {
      return { features: new Float32Array(0), totalFrames: 0, newFrames: 0 };
    }

    for (let t = 0; t < newCount; t += 1) {
      normalizer.normalizeFrameInPlace(newFrames[t]);
    }

    const cacheLen = Math.max(0, preEncodeCacheFrames);
    let prefix: Float32Array[] = [];
    if (cacheLen > 0) {
      if (this.preEncodeMelCache.length === cacheLen) {
        prefix = this.preEncodeMelCache;
      } else {
        prefix = new Array(cacheLen);
        for (let idx = 0; idx < cacheLen; idx += 1) {
          const srcIdx = idx - (cacheLen - this.preEncodeMelCache.length);
          prefix[idx] =
            srcIdx >= 0 && srcIdx < this.preEncodeMelCache.length
              ? this.preEncodeMelCache[srcIdx]
              : new Float32Array(N_MELS);
        }
      }
    }

    const totalFrames = prefix.length + newCount;
    const features = new Float32Array(N_MELS * totalFrames);
    for (let m = 0; m < N_MELS; m += 1) {
      const rowOffset = m * totalFrames;
      for (let t = 0; t < prefix.length; t += 1) {
        features[rowOffset + t] = prefix[t][m];
      }
      for (let t = 0; t < newCount; t += 1) {
        features[rowOffset + prefix.length + t] = newFrames[t][m];
      }
    }

    if (cacheLen > 0) {
      const nextCache: Float32Array[] = new Array(cacheLen);
      const allCount = prefix.length + newCount;
      const start = Math.max(0, allCount - cacheLen);
      for (let i = 0; i < cacheLen; i += 1) {
        const src = start + i;
        const frame = src < prefix.length ? prefix[src] : newFrames[src - prefix.length];
        nextCache[i] = new Float32Array(frame);
      }
      this.preEncodeMelCache = nextCache;
    }

    return { features, totalFrames, newFrames: newCount };
  }
}
