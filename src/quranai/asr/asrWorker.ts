/* eslint-disable no-restricted-globals */
import type * as OrtNamespace from 'onnxruntime-web';

import { ensureAssetBundleCached, UNIFIED_WASM_ASR_ASSETS } from './assetCache';
import { preprocessBatchUtterance } from './melPreprocessor';
import {
  buildNoSpeechResult,
  computeStarsFromGrade,
  evaluateTurn,
  greedyDecodeCtc,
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
let unifiedSession: OrtNamespace.InferenceSession | null = null;
let unifiedInitPromise: Promise<void> | null = null;

// Rolling PCM window for incremental Live Tasmee' & Listen-and-Repeat reveal
const MAX_STREAM_WINDOW_SAMPLES = 16_000 * 14; // Cap rolling window at 14s for fast <1.5s WASM passes
const MIN_STREAM_SAMPLES = 16_000 * 0.45; // Wait for at least 450ms of audio before first decode
let streamPcmChunks: Float32Array[] = [];
let streamPcmTotalSamples = 0;
let lastDecodedWords: string[] = [];

function resetStreamWindow(): void {
  streamPcmChunks = [];
  streamPcmTotalSamples = 0;
  lastDecodedWords = [];
}

function appendStreamPcm(pcmChunk: Float32Array): Float32Array {
  if (pcmChunk.length > 0) {
    streamPcmChunks.push(pcmChunk);
    streamPcmTotalSamples += pcmChunk.length;
    while (streamPcmTotalSamples > MAX_STREAM_WINDOW_SAMPLES && streamPcmChunks.length > 1) {
      const removed = streamPcmChunks.shift();
      if (removed) streamPcmTotalSamples -= removed.length;
    }
  }
  const merged = new Float32Array(streamPcmTotalSamples);
  let offset = 0;
  for (let i = 0; i < streamPcmChunks.length; i += 1) {
    merged.set(streamPcmChunks[i], offset);
    offset += streamPcmChunks[i].length;
  }
  return merged;
}

async function ensureUnifiedSession(requestId: number): Promise<void> {
  if (unifiedSession) return;
  if (unifiedInitPromise) {
    await unifiedInitPromise;
    return;
  }

  unifiedInitPromise = (async () => {
    const buffers = await ensureAssetBundleCached(
      UNIFIED_WASM_ASR_ASSETS,
      (progress: AssetDownloadProgress) => {
        self.postMessage({ type: 'DOWNLOAD_PROGRESS', requestId, progress });
      },
    );

    const vocabJson = JSON.parse(new TextDecoder('utf-8').decode(buffers['vocab.json']));
    const { ctcTokens, blankId: parsedBlankId } = parseVocabBundle(vocabJson);
    vocabTokens = ctcTokens;
    blankId = parsedBlankId;
    delete buffers['vocab.json'];

    self.postMessage({ type: 'WARMING_UP', requestId });
    const ort = await getOrt();
    const modelBytes = new Uint8Array(buffers['fastconformer_full_mixed.onnx']);
    delete buffers['fastconformer_full_mixed.onnx'];

    // graphOptimizationLevel: 'disabled' cuts peak WASM memory by ~600MB and speeds up both
    // session creation (~2.4s) and inference (~0.95s / 3s audio) on the pre-slimmed FP32 ONNX graph.
    unifiedSession = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'disabled',
    });
  })();

  try {
    await unifiedInitPromise;
  } finally {
    unifiedInitPromise = null;
  }
}

async function runModelLogprobs(
  features: Float32Array,
  numFrames: number,
): Promise<Float32Array[]> {
  if (!unifiedSession) {
    throw new Error('On-device Quran ASR session is not loaded.');
  }
  const ort = await getOrt();
  const { inputNames, outputNames } = unifiedSession;
  const signalName =
    inputNames.find((n) => n.includes('signal') && !n.includes('length')) ?? inputNames[0];
  const lengthName = inputNames.find((n) => n.includes('length')) ?? inputNames[1];

  const feeds: Record<string, OrtNamespace.Tensor> = {
    [signalName]: new ort.Tensor('float32', features, [1, 80, numFrames]),
  };
  if (lengthName) {
    feeds[lengthName] = new ort.Tensor('int64', BigInt64Array.from([BigInt(numFrames)]), [1]);
  }

  const results = await unifiedSession.run(feeds);
  const outTensor = results[outputNames[0]];
  const timeSteps = Number(outTensor.dims[1]);
  const vocabSize = Number(outTensor.dims[2]);
  const raw = outTensor.data as Float32Array;
  const logprobs: Float32Array[] = new Array(timeSteps);
  for (let t = 0; t < timeSteps; t += 1) {
    logprobs[t] = raw.subarray(t * vocabSize, (t + 1) * vocabSize);
  }
  return logprobs;
}

async function initStreaming(requestId: number): Promise<void> {
  await ensureUnifiedSession(requestId);
  resetStreamWindow();
  self.postMessage({ type: 'INIT_STREAMING_DONE', requestId, ok: true });
}

async function initBatch(requestId: number): Promise<void> {
  await ensureUnifiedSession(requestId);
  self.postMessage({ type: 'INIT_BATCH_DONE', requestId, ok: true });
}

async function processStreamingChunk(requestId: number, pcmChunk: Float32Array): Promise<void> {
  if (!unifiedSession) {
    self.postMessage({ type: 'STREAM_CHUNK_RESULT', requestId, decodedWords: lastDecodedWords });
    return;
  }

  const mergedPcm = appendStreamPcm(pcmChunk);
  if (mergedPcm.length < MIN_STREAM_SAMPLES) {
    self.postMessage({ type: 'STREAM_CHUNK_RESULT', requestId, decodedWords: lastDecodedWords });
    return;
  }

  const prep = preprocessBatchUtterance(mergedPcm, 0.008);
  if (prep.kind === 'no_speech') {
    self.postMessage({ type: 'STREAM_CHUNK_RESULT', requestId, decodedWords: lastDecodedWords });
    return;
  }

  const logprobs = await runModelLogprobs(prep.features, prep.numFrames);
  const decodedText = greedyDecodeCtc(logprobs, vocabTokens, blankId);
  const words = decodedText.trim().split(/\s+/).filter(Boolean);
  if (words.length > 0) {
    lastDecodedWords = words;
  }

  self.postMessage({
    type: 'STREAM_CHUNK_RESULT',
    requestId,
    decodedWords: lastDecodedWords,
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
  await ensureUnifiedSession(requestId);

  const prep = preprocessBatchUtterance(payload.pcmFloat32, payload.minPeakRms ?? 0.014);

  let evaluation;
  if (prep.kind === 'no_speech') {
    evaluation = buildNoSpeechResult(payload.surah, payload.ayah, payload.turn);
  } else {
    const logprobs = await runModelLogprobs(prep.features, prep.numFrames);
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
        resetStreamWindow();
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
