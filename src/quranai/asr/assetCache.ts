import { AssetDownloadProgress, TEACHER_QARIS, TeacherQariId } from '@/quranai/types';

export const HF_ASR_BASE_URL = 'https://huggingface.co/yousifgamalo/quran-asr-onnx/resolve/main';

export const ASR_CACHE_NAME = 'quranai-asr-v2';
const LEGACY_ASR_CACHE_NAMES = ['quranai-asr-v1'];

export interface AsrAssetSpec {
  id: string;
  url: string;
  label: string;
  approxBytes: number;
}

/**
 * Unified ONNX Runtime Web WASM-compatible model bundle.
 * Note: Android INT8 models use `ConvInteger(10)` which ONNX Runtime Web WASM does not implement;
 * `fastconformer_full_mixed.onnx` (FP32, 4.72% CTC WER) uses standard WASM-native Conv/MatMul ops
 * and powers both live incremental reveal and high-accuracy full-utterance grading with one download.
 */
export const UNIFIED_WASM_ASR_ASSETS: AsrAssetSpec[] = [
  {
    id: 'vocab.json',
    url: `${HF_ASR_BASE_URL}/vocab.json`,
    label: 'BPE Vocabulary (vocab.json)',
    approxBytes: 19_010,
  },
  {
    id: 'fastconformer_full_mixed.onnx',
    url: `${HF_ASR_BASE_URL}/fastconformer_full_mixed.onnx`,
    label: 'Quran FastConformer ASR Model (437 MB · Cached Offline)',
    approxBytes: 458_050_996,
  },
];

export const STREAMING_ASSETS: AsrAssetSpec[] = UNIFIED_WASM_ASR_ASSETS;
export const BATCH_ASSETS: AsrAssetSpec[] = UNIFIED_WASM_ASR_ASSETS;

export function getTeacherFullJsonAsset(qariId: TeacherQariId): AsrAssetSpec {
  const qari = TEACHER_QARIS[qariId];
  return {
    id: qari.fullJsonFileName,
    url: `${HF_ASR_BASE_URL}/${qari.fullJsonFileName}`,
    label: `Full 114-Surah Teacher Metadata (${qari.nameEn})`,
    approxBytes: 24_000_000,
  };
}

let legacyCleaned = false;

async function openAsrCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') return null;
  try {
    if (!legacyCleaned) {
      legacyCleaned = true;
      LEGACY_ASR_CACHE_NAMES.forEach((oldName) => {
        caches.delete(oldName).catch(() => undefined);
      });
    }
    return await caches.open(ASR_CACHE_NAME);
  } catch {
    return null;
  }
}

export async function isAssetCached(url: string): Promise<boolean> {
  const cache = await openAsrCache();
  if (!cache) return false;
  const match = await cache.match(url);
  return Boolean(match);
}

export async function fetchAndCacheArrayBuffer(
  asset: AsrAssetSpec,
  onByteProgress?: (loaded: number, total: number) => void,
): Promise<ArrayBuffer> {
  const cache = await openAsrCache();
  if (cache) {
    const cached = await cache.match(asset.url);
    if (cached && cached.ok) {
      const buf = await cached.arrayBuffer();
      onByteProgress?.(buf.byteLength, buf.byteLength);
      return buf;
    }
  }

  const response = await fetch(asset.url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) {
    throw new Error(`Failed downloading ${asset.id}: HTTP ${response.status}`);
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : asset.approxBytes;

  if (!response.body) {
    const buf = await response.arrayBuffer();
    onByteProgress?.(buf.byteLength, buf.byteLength);
    if (cache) {
      try {
        await cache.put(asset.url, new Response(buf, { status: 200 }));
      } catch {
        // ignore quota errors
      }
    }
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  let keepReading = true;
  while (keepReading) {
    const { done, value } = await reader.read();
    if (done) {
      keepReading = false;
    } else if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      onByteProgress?.(loaded, Math.max(totalBytes, loaded));
    }
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  chunks.forEach((chunk) => {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  });
  chunks.length = 0; // Release chunk array immediately before caching

  if (cache) {
    try {
      await cache.put(
        asset.url,
        new Response(merged, {
          status: 200,
          headers: {
            'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
          },
        }),
      );
    } catch {
      // Quota or private-browsing fallback — keep working in RAM
    }
  }

  return merged.buffer;
}

export async function ensureAssetBundleCached(
  assets: AsrAssetSpec[],
  onProgress?: (progress: AssetDownloadProgress) => void,
): Promise<Record<string, ArrayBuffer>> {
  const uniqueAssets: AsrAssetSpec[] = [];
  const seenIds = new Set<string>();
  assets.forEach((item) => {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      uniqueAssets.push(item);
    }
  });

  const totalBundleBytes = uniqueAssets.reduce((acc, item) => acc + item.approxBytes, 0);
  let completedBytesBefore = 0;
  const results: Record<string, ArrayBuffer> = {};

  for (let i = 0; i < uniqueAssets.length; i += 1) {
    const spec = uniqueAssets[i];
    const bytesBefore = completedBytesBefore;
    const buffer = await fetchAndCacheArrayBuffer(spec, (loaded, total) => {
      const effectiveTotal = Math.max(totalBundleBytes, bytesBefore + total);
      const overall = Math.min(
        100,
        Math.round(((bytesBefore + loaded) / Math.max(1, effectiveTotal)) * 100),
      );
      onProgress?.({
        fileName: spec.id,
        label: spec.label,
        loadedBytes: loaded,
        totalBytes: total,
        overallPercent: overall,
      });
    });
    results[spec.id] = buffer;
    completedBytesBefore += Math.max(spec.approxBytes, buffer.byteLength);
  }

  return results;
}

export interface AsrCacheStats {
  streamingReady: boolean;
  batchReady: boolean;
  cachedCount: number;
  estimatedCachedMb: number;
}

export async function getAsrCacheStats(): Promise<AsrCacheStats> {
  const cache = await openAsrCache();
  if (!cache) {
    return { streamingReady: false, batchReady: false, cachedCount: 0, estimatedCachedMb: 0 };
  }
  const keys = await cache.keys();
  const urls = new Set(keys.map((req) => req.url));
  const modelReady = UNIFIED_WASM_ASR_ASSETS.every((a) => urls.has(a.url));
  let estimatedBytes = 0;
  const allKnown = [
    ...UNIFIED_WASM_ASR_ASSETS,
    getTeacherFullJsonAsset('husary_muallim'),
    getTeacherFullJsonAsset('minshawi_teacher'),
  ];
  const counted = new Set<string>();
  allKnown.forEach((a) => {
    if (urls.has(a.url) && !counted.has(a.url)) {
      counted.add(a.url);
      estimatedBytes += a.approxBytes;
    }
  });
  return {
    streamingReady: modelReady,
    batchReady: modelReady,
    cachedCount: urls.size,
    estimatedCachedMb: Math.round(estimatedBytes / (1024 * 1024)),
  };
}

export async function clearAsrCache(): Promise<void> {
  if (typeof caches !== 'undefined') {
    await caches.delete(ASR_CACHE_NAME);
    await Promise.all(LEGACY_ASR_CACHE_NAMES.map((name) => caches.delete(name)));
  }
}
