/* eslint-disable no-restricted-globals */
import type * as OrtNamespace from 'onnxruntime-web';

import { BATCH_ASSETS, ensureAssetBundleCached, STREAMING_ASSETS } from './assetCache';
import {
  CausalWelfordOnlineNormalizer,
  parseMelBasisBinary,
  parseStreamingAsrConfig,
  preprocessBatchUtterance,
  StreamingAsrConfig,
  StreamingMelFeatureExtractor,
} from './melPreprocessor';
import {
  buildNoSpeechResult,
  computeStarsFromGrade,
  evaluateTurn,
  parseVocabBundle,
} from './quranRecitationGrader';

import {
  AssetDownloadProgress,
  OfflineGradingOutcome,
  TurnSpec,
  WordGradeStatus,
} from '@/quranai/types';

let ortRuntimePromise: Promise<typeof OrtNamespace> | null = null;

async function getOrt(): Promise<typeof OrtNamespace> {
  if (!ortRuntimePromise) {
    const origin =
      typeof self !== 'undefined' && self.location?.origin && self.location.origin !== 'null'
        ? self.location.origin
        : '';
    const runtimeUrl = `${origin}/onnx/ort.wasm.min.mjs`;
    ortRuntimePromise = import(/* webpackIgnore: true */ runtimeUrl).then((mod: any) => {
      const runtime = (mod?.InferenceSession ? mod : mod?.default) as typeof OrtNamespace;
      runtime.env.wasm.wasmPaths = `${origin}/onnx/`;
      runtime.env.wasm.numThreads = 1; // Safe without COOP/COEP headers across all browsers & hosts
      runtime.env.wasm.simd = true;
      return runtime;
    });
  }
  return ortRuntimePromise;
}

let vocabTokens: string[] = [];
let blankId = 1024;
let streamingConfig: StreamingAsrConfig = parseStreamingAsrConfig(null);
let streamingSession: OrtNamespace.InferenceSession | null = null;
let batchSession: OrtNamespace.InferenceSession | null = null;
let melExtractor: StreamingMelFeatureExtractor | null = null;
let welfordNormalizer: CausalWelfordOnlineNormalizer | null = null;
let melBasis: Float32Array[] | null = null;

// Stateful streaming encoder caches
let cacheChannelData = new Float32Array(0);
let cacheChannelShape: number[] = [1, 17, 70, 512];
let cacheTimeData = new Float32Array(0);
let cacheTimeShape: number[] = [1, 17, 512, 8];
let cacheChannelLen = BigInt(0);
let lastCtcTokenId = -1;
let emittedTokenIds: number[] = [];

function productOf(shape: number[]): number {
  return shape.reduce((acc, dim) => acc * Math.max(1, dim), 1);
}

function resetStreamingCaches(): void {
  cacheChannelShape = [...streamingConfig.cacheChannelShape];
  cacheTimeShape = [...streamingConfig.cacheTimeShape];
  cacheChannelData = new Float32Array(productOf(cacheChannelShape));
  cacheTimeData = new Float32Array(productOf(cacheTimeShape));
  cacheChannelLen = BigInt(0);
  lastCtcTokenId = -1;
  emittedTokenIds = [];
  melExtractor?.resetStreamingState();
  welfordNormalizer?.reset();
}

function decodeEmittedWords(): string[] {
  if (!emittedTokenIds.length || !vocabTokens.length) return [];
  let text = '';
  for (let i = 0; i < emittedTokenIds.length; i += 1) {
    const id = emittedTokenIds[i];
    const piece = vocabTokens[id];
    if (!piece || piece === '<blk>' || piece === '<unk>' || piece === '<pad>') continue;
    text += piece.replace(/\u2581/g, ' ');
  }
  return text.trim().split(/\s+/).filter(Boolean);
}

async function initStreaming(requestId: number): Promise<void> {
  if (streamingSession) {
    resetStreamingCaches();
    self.postMessage({ type: 'INIT_STREAMING_DONE', requestId, ok: true });
    return;
  }

  const buffers = await ensureAssetBundleCached(
    STREAMING_ASSETS,
    (progress: AssetDownloadProgress) => {
      self.postMessage({ type: 'DOWNLOAD_PROGRESS', requestId, progress });
    },
  );

  const vocabJson = JSON.parse(new TextDecoder('utf-8').decode(buffers['vocab.json']));
  const { ctcTokens, blankId: parsedBlankId } = parseVocabBundle(vocabJson);
  vocabTokens = ctcTokens;
  blankId = parsedBlankId;

  const configJson = JSON.parse(
    new TextDecoder('utf-8').decode(buffers['streaming/streaming_config.json']),
  );
  streamingConfig = parseStreamingAsrConfig(configJson);
  streamingConfig.blankId = blankId;

  melBasis = parseMelBasisBinary(buffers['streaming/mel_basis_80x257.bin']);
  melExtractor = new StreamingMelFeatureExtractor(melBasis);
  welfordNormalizer = new CausalWelfordOnlineNormalizer(
    streamingConfig.nMels,
    streamingConfig.welfordPriorCount,
    streamingConfig.welfordPriorMean,
    streamingConfig.welfordPriorStd,
  );

  self.postMessage({ type: 'WARMING_UP', requestId });
  const ort = await getOrt();
  streamingSession = await ort.InferenceSession.create(
    new Uint8Array(buffers['streaming/fastconformer_quran_streaming_int8.onnx']),
    { executionProviders: ['wasm'], graphOptimizationLevel: 'all' },
  );
  resetStreamingCaches();
  self.postMessage({ type: 'INIT_STREAMING_DONE', requestId, ok: true });
}

async function initBatch(requestId: number): Promise<void> {
  if (batchSession) {
    self.postMessage({ type: 'INIT_BATCH_DONE', requestId, ok: true });
    return;
  }

  const buffers = await ensureAssetBundleCached(BATCH_ASSETS, (progress: AssetDownloadProgress) => {
    self.postMessage({ type: 'DOWNLOAD_PROGRESS', requestId, progress });
  });

  if (!vocabTokens.length) {
    const vocabJson = JSON.parse(new TextDecoder('utf-8').decode(buffers['vocab.json']));
    const { ctcTokens, blankId: parsedBlankId } = parseVocabBundle(vocabJson);
    vocabTokens = ctcTokens;
    blankId = parsedBlankId;
  }

  self.postMessage({ type: 'WARMING_UP', requestId });
  const ort = await getOrt();
  batchSession = await ort.InferenceSession.create(
    new Uint8Array(buffers['fastconformer_quran_int8.onnx']),
    { executionProviders: ['wasm'], graphOptimizationLevel: 'all' },
  );
  self.postMessage({ type: 'INIT_BATCH_DONE', requestId, ok: true });
}

async function processStreamingChunk(requestId: number, pcmChunk: Float32Array): Promise<void> {
  if (!streamingSession || !melExtractor || !welfordNormalizer) {
    self.postMessage({ type: 'STREAM_CHUNK_RESULT', requestId, decodedWords: [] });
    return;
  }

  const { features, totalFrames, newFrames } = melExtractor.extractCausalWindowWithPreEncodeCache(
    pcmChunk,
    welfordNormalizer,
    streamingConfig.preEncodeMelCacheFrames,
  );
  if (totalFrames <= 0 || newFrames <= 0) {
    self.postMessage({
      type: 'STREAM_CHUNK_RESULT',
      requestId,
      decodedWords: decodeEmittedWords(),
    });
    return;
  }

  const cacheLenBefore = cacheChannelLen;
  const expectedNewOutFrames = Math.max(1, Math.floor((newFrames + 7) / 8));
  const { inputNames } = streamingSession;

  const signalName =
    inputNames.find((n) => n.includes('signal') && !n.includes('length')) ?? 'audio_signal';
  const lengthName =
    inputNames.find((n) => n.includes('length') && !n.includes('cache')) ?? 'length';
  const cacheChName =
    inputNames.find((n) => n.includes('cache_last_channel') && !n.includes('len')) ??
    'cache_last_channel';
  const cacheTimeName = inputNames.find((n) => n.includes('cache_last_time')) ?? 'cache_last_time';
  const cacheLenName =
    inputNames.find((n) => n.includes('cache_last_channel_len')) ?? 'cache_last_channel_len';

  const ort = await getOrt();
  const feeds: Record<string, OrtNamespace.Tensor> = {
    [signalName]: new ort.Tensor('float32', features, [1, streamingConfig.nMels, totalFrames]),
    [lengthName]: new ort.Tensor('int64', BigInt64Array.from([BigInt(totalFrames)]), [1]),
  };
  if (inputNames.includes(cacheChName)) {
    feeds[cacheChName] = new ort.Tensor('float32', cacheChannelData, cacheChannelShape);
  }
  if (inputNames.includes(cacheTimeName)) {
    feeds[cacheTimeName] = new ort.Tensor('float32', cacheTimeData, cacheTimeShape);
  }
  if (inputNames.includes(cacheLenName)) {
    feeds[cacheLenName] = new ort.Tensor('int64', BigInt64Array.from([cacheChannelLen]), [1]);
  }

  const results = await streamingSession.run(feeds);
  const { outputNames } = streamingSession;

  // 1. Decode incremental CTC logits from output[0]
  const logitsTensor = results[outputNames[0]];
  if (logitsTensor && logitsTensor.dims.length >= 3) {
    const timeSteps = Number(logitsTensor.dims[1]);
    const vocabSize = Number(logitsTensor.dims[2]);
    const data = logitsTensor.data as Float32Array;
    const safeBlankId = Math.max(0, Math.min(blankId, vocabSize - 1));

    const startT =
      cacheLenBefore > BigInt(0) &&
      timeSteps > expectedNewOutFrames &&
      streamingConfig.dropExtraPreEncoded > 0
        ? Math.max(
            0,
            Math.min(timeSteps - expectedNewOutFrames, streamingConfig.dropExtraPreEncoded),
          )
        : 0;

    for (let t = startT; t < timeSteps; t += 1) {
      let bestId = safeBlankId;
      let bestVal = -Infinity;
      const base = t * vocabSize;
      for (let v = 0; v < vocabSize; v += 1) {
        const score = data[base + v];
        if (score > bestVal) {
          bestVal = score;
          bestId = v;
        }
      }
      if (bestId !== safeBlankId && bestId !== lastCtcTokenId) {
        emittedTokenIds.push(bestId);
      }
      lastCtcTokenId = bestId;
    }
  }

  // 2. Copy updated encoder caches
  outputNames.forEach((name) => {
    const tensor = results[name];
    if (!tensor) return;
    if (name.includes('cache_last_channel') && name.includes('len')) {
      const lenData = tensor.data as BigInt64Array;
      if (lenData.length > 0) cacheChannelLen = lenData[0];
    } else if (name.includes('cache_last_channel')) {
      const fData = tensor.data as Float32Array;
      cacheChannelShape = tensor.dims.map(Number);
      cacheChannelData = new Float32Array(fData);
    } else if (name.includes('cache_last_time')) {
      const fData = tensor.data as Float32Array;
      cacheTimeShape = tensor.dims.map(Number);
      cacheTimeData = new Float32Array(fData);
    }
  });

  self.postMessage({
    type: 'STREAM_CHUNK_RESULT',
    requestId,
    decodedWords: decodeEmittedWords(),
  });
}

async function gradeFullUtterance(
  requestId: number,
  payload: {
    pcmFloat32: Float32Array;
    surah: number;
    ayah: number;
    turn: TurnSpec;
    passThresholdPercent: number;
    minWordAccuracy: number;
    minPeakRms?: number;
  },
): Promise<void> {
  if (!batchSession) {
    await initBatch(requestId);
  }
  if (!batchSession) {
    throw new Error('Batch ASR session failed to load.');
  }

  const prep = preprocessBatchUtterance(
    payload.pcmFloat32,
    payload.minPeakRms ?? 0.014,
    melBasis ?? undefined,
  );

  let evaluation;
  if (prep.kind === 'no_speech') {
    evaluation = buildNoSpeechResult(payload.surah, payload.ayah, payload.turn);
  } else {
    const { inputNames, outputNames } = batchSession;
    const signalName =
      inputNames.find((n) => n.includes('signal') && !n.includes('length')) ?? inputNames[0];
    const lengthName = inputNames.find((n) => n.includes('length')) ?? inputNames[1];

    const ort = await getOrt();
    const feeds: Record<string, OrtNamespace.Tensor> = {
      [signalName]: new ort.Tensor('float32', prep.features, [1, 80, prep.numFrames]),
    };
    if (lengthName) {
      feeds[lengthName] = new ort.Tensor('int64', BigInt64Array.from([BigInt(prep.numFrames)]), [
        1,
      ]);
    }

    const results = await batchSession.run(feeds);
    const outTensor = results[outputNames[0]];
    const timeSteps = Number(outTensor.dims[1]);
    const vocabSize = Number(outTensor.dims[2]);
    const raw = outTensor.data as Float32Array;
    const logprobs: Float32Array[] = new Array(timeSteps);
    for (let t = 0; t < timeSteps; t += 1) {
      logprobs[t] = raw.subarray(t * vocabSize, (t + 1) * vocabSize);
    }

    evaluation = evaluateTurn(
      payload.surah,
      payload.ayah,
      payload.turn,
      logprobs,
      vocabTokens,
      blankId,
      payload.passThresholdPercent,
      payload.minWordAccuracy,
    );
  }

  const starsEarned = computeStarsFromGrade(evaluation);
  const missedWordIndices = evaluation.wordGrades
    .filter((g) => g.status === WordGradeStatus.WORD_ERROR || g.status === WordGradeStatus.MISSING)
    .map((g) => g.wordIndexInTurn);
  const tashkeelHintWordIndices = evaluation.wordGrades
    .filter((g) => g.status === WordGradeStatus.TASHKEEL_ERROR)
    .map((g) => g.wordIndexInTurn);

  const outcome: OfflineGradingOutcome = {
    evaluation,
    starsEarned,
    missedWordIndices,
    tashkeelHintWordIndices,
  };

  self.postMessage({ type: 'GRADE_RESULT', requestId, outcome });
}

self.onmessage = async (event: MessageEvent) => {
  const { type, requestId, payload } = event.data || {};
  try {
    switch (type) {
      case 'INIT_STREAMING':
        await initStreaming(requestId);
        break;
      case 'INIT_BATCH':
        await initBatch(requestId);
        break;
      case 'RESET_STREAM':
        resetStreamingCaches();
        self.postMessage({ type: 'RESET_STREAM_DONE', requestId });
        break;
      case 'PUSH_AUDIO_CHUNK':
        await processStreamingChunk(requestId, payload.pcmChunk);
        break;
      case 'GRADE_FULL_UTTERANCE':
        await gradeFullUtterance(requestId, payload);
        break;
      default:
        break;
    }
  } catch (err: any) {
    self.postMessage({
      type: 'ERROR',
      requestId,
      error: err?.message || 'On-device ASR worker error',
    });
  }
};
