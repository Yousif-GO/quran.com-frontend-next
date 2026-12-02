/* eslint-disable max-lines */
import { camelizeKeys } from 'humps';

import {
  buildOfflinePagesLookupForChapter,
  buildOfflinePagesLookupForPage,
  JUZ_AMMA_TAJWEED_PAGES,
  JUZ_TABARAK_TAJWEED_PAGES,
  TOTAL_MADANI_PAGES,
} from './madaniPageIndex';

import { VersesResponse } from 'types/ApiResponses';
import Verse from 'types/Verse';

export const TAJWEED_PAGE_CACHE_NAME = 'quranai-tajweed-pages-v1';
const FALLBACK_UTHMANI_FONT_URL = '/fonts/quran/hafs/uthmanic_hafs/UthmanicHafs1Ver18.woff2';
const DIRECT_QDC_ORIGIN = 'https://api.qurancdn.com';
const TAJWEED_MUSHAF_ID = 19;

const loadedFontFaceSet = new Set<string>();
const inflightFontPromises = new Map<string, Promise<boolean>>();

export interface TajweedDownloadProgress {
  completedPages: number;
  totalPages: number;
  percent: number;
  currentPage: number;
}

export interface TajweedCacheStats {
  cachedPagesCount: number;
  totalPages: number;
  juzAmmaReady: boolean;
  juzTabarakReady: boolean;
  fullQuranReady: boolean;
  estimatedMb: number;
}

export function getTajweedFontFaceName(pageNumber: number): string {
  return `p${pageNumber}-v4`;
}

export function getTajweedFontUrl(pageNumber: number): string {
  return `/fonts/quran/hafs/v4/colrv1/woff2/p${pageNumber}.woff2`;
}

export function getOfflinePageJsonCacheKey(pageNumber: number): string {
  return `/__quranai_offline__/tajweed_page_${pageNumber}.json`;
}

function buildDirectTajweedPageApiUrl(pageNumber: number): string {
  return `${DIRECT_QDC_ORIGIN}/api/qdc/verses/by_page/${pageNumber}?mushaf=${TAJWEED_MUSHAF_ID}&words=true&per_page=all&filter_page_words=true&word_fields=verse_key,verse_id,page_number,location,text_uthmani,text_imlaei_simple,code_v2,qpc_uthmani_hafs&fields=text_uthmani,chapter_id,hizb_number,text_imlaei_simple,has_related_verses`;
}

function buildProxyTajweedPageApiUrl(pageNumber: number): string {
  return `/api/proxy/content/api/qdc/verses/by_page/${pageNumber}?mushaf=${TAJWEED_MUSHAF_ID}&words=true&per_page=all&filter_page_words=true&word_fields=verse_key,verse_id,page_number,location,text_uthmani,text_imlaei_simple,code_v2,qpc_uthmani_hafs&fields=text_uthmani,chapter_id,hizb_number,text_imlaei_simple,has_related_verses`;
}

async function openTajweedCache(): Promise<Cache | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    return await window.caches.open(TAJWEED_PAGE_CACHE_NAME);
  } catch {
    return null;
  }
}

/**
 * Read a Tajweed V4 page font (`p{page}-v4`) offline-first from Cache API and register it
 * with `document.fonts` so cached pages render in crisp Tajweed colors even completely offline.
 */
export async function ensureTajweedFontLoaded(pageNumber: number): Promise<boolean> {
  if (typeof window === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) {
    return false;
  }
  const safePage = Math.max(1, Math.min(TOTAL_MADANI_PAGES, Math.floor(pageNumber)));
  const faceName = getTajweedFontFaceName(safePage);

  if (loadedFontFaceSet.has(faceName)) {
    return true;
  }

  const existingPromise = inflightFontPromises.get(faceName);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = (async (): Promise<boolean> => {
    const fontUrl = getTajweedFontUrl(safePage);
    const cache = await openTajweedCache();

    try {
      let buffer: ArrayBuffer | null = null;
      if (cache) {
        const cachedResp = await cache.match(fontUrl);
        if (cachedResp && cachedResp.ok) {
          buffer = await cachedResp.arrayBuffer();
        }
      }

      if (!buffer) {
        const networkResp = await fetch(fontUrl, { credentials: 'same-origin' });
        if (!networkResp.ok) {
          return false;
        }
        if (cache) {
          await cache.put(fontUrl, networkResp.clone()).catch(() => undefined);
        }
        buffer = await networkResp.arrayBuffer();
      }

      const fontFace = new FontFace(faceName, buffer);
      fontFace.display = 'block';
      await fontFace.load();
      document.fonts.add(fontFace);
      loadedFontFaceSet.add(faceName);
      return true;
    } catch {
      return false;
    } finally {
      inflightFontPromises.delete(faceName);
    }
  })();

  inflightFontPromises.set(faceName, promise);
  return promise;
}

/**
 * Retrieve cached camelized `VersesResponse` for a Tajweed page (`1..604`), or null if not cached.
 */
export async function getCachedTajweedPageVerses(
  pageNumber: number,
): Promise<VersesResponse | null> {
  const safePage = Math.max(1, Math.min(TOTAL_MADANI_PAGES, Math.floor(pageNumber)));
  const cache = await openTajweedCache();
  if (!cache) return null;
  try {
    const resp = await cache.match(getOfflinePageJsonCacheKey(safePage));
    if (!resp || !resp.ok) return null;
    const data = (await resp.json()) as VersesResponse;
    if (data && Array.isArray(data.verses) && data.verses.length > 0) {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Persist a camelized `VersesResponse` for a Tajweed page into the local Cache API.
 */
export async function cacheTajweedPageVerses(
  pageNumber: number,
  data: VersesResponse,
): Promise<void> {
  if (!data || !Array.isArray(data.verses) || data.verses.length === 0) return;
  const safePage = Math.max(1, Math.min(TOTAL_MADANI_PAGES, Math.floor(pageNumber)));
  const cache = await openTajweedCache();
  if (!cache) return;
  try {
    const response = new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-QuranAI-Offline-Page': String(safePage),
      },
    });
    await cache.put(getOfflinePageJsonCacheKey(safePage), response);
  } catch {
    // Ignore storage quota issues on private browsing windows
  }
}

async function fetchTajweedPageFromNetwork(
  pageNumber: number,
  signal?: AbortSignal,
): Promise<VersesResponse> {
  const urls = [buildDirectTajweedPageApiUrl(pageNumber), buildProxyTajweedPageApiUrl(pageNumber)];
  let lastError: Error | null = null;

  for (let i = 0; i < urls.length; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      const resp = await fetch(urls[i], { signal });
      if (!resp.ok) {
        lastError = new Error(`HTTP ${resp.status} for page ${pageNumber}`);
        // eslint-disable-next-line no-continue
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const raw = await resp.json();
      const camelized = camelizeKeys(raw) as VersesResponse;
      if (camelized && Array.isArray(camelized.verses) && camelized.verses.length > 0) {
        return camelized;
      }
      lastError = new Error(`Empty verses returned for page ${pageNumber}`);
    } catch (err: any) {
      if (signal?.aborted) throw err;
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError || new Error(`Could not load Tajweed page ${pageNumber}`);
}

/**
 * Check whether both JSON verse glyphs AND the Tajweed V4 WOFF2 font are cached offline for a page.
 */
export async function isTajweedPageCachedOffline(pageNumber: number): Promise<boolean> {
  const safePage = Math.max(1, Math.min(TOTAL_MADANI_PAGES, Math.floor(pageNumber)));
  const cache = await openTajweedCache();
  if (!cache) return false;
  try {
    const [jsonResp, fontResp] = await Promise.all([
      cache.match(getOfflinePageJsonCacheKey(safePage)),
      cache.match(getTajweedFontUrl(safePage)),
    ]);
    return Boolean(jsonResp?.ok && fontResp?.ok);
  } catch {
    return false;
  }
}

/**
 * Load a full Tajweed V4 Mushaf page offline-first:
 * 1. Returns instantly from `quranai-tajweed-pages-v1` Cache API when downloaded.
 * 2. Otherwise fetches page JSON + `p{page}.woff2` font, caches both for future offline use, and registers the font.
 */
export async function loadTajweedPageOfflineFirst(
  pageNumber: number,
  signal?: AbortSignal,
): Promise<{ verses: Verse[]; fromCache: boolean; fontReady: boolean }> {
  const safePage = Math.max(1, Math.min(TOTAL_MADANI_PAGES, Math.floor(pageNumber)));
  const cached = await getCachedTajweedPageVerses(safePage);

  if (cached) {
    const fontReady = await ensureTajweedFontLoaded(safePage);
    return { verses: cached.verses, fromCache: true, fontReady };
  }

  const [networkData, fontReady] = await Promise.all([
    fetchTajweedPageFromNetwork(safePage, signal),
    ensureTajweedFontLoaded(safePage),
  ]);

  await cacheTajweedPageVerses(safePage, networkData);
  return { verses: networkData.verses, fromCache: false, fontReady };
}

/**
 * Download & cache a batch of Tajweed V4 Mushaf pages (JSON glyphs + WOFF2 color font)
 * so Kids Mode & Normal Mode work 100% offline.
 */
export async function downloadTajweedPagesBatch(
  pages: readonly number[],
  onProgress?: (progress: TajweedDownloadProgress) => void,
  signal?: AbortSignal,
): Promise<TajweedCacheStats> {
  const uniquePages = Array.from(
    new Set(pages.map((p) => Math.max(1, Math.min(TOTAL_MADANI_PAGES, Math.floor(p))))),
  ).sort((a, b) => a - b);

  const cache = await openTajweedCache();
  if (!cache) {
    throw new Error('Browser Cache Storage is unavailable in this environment.');
  }

  // Also cache the Uthmani fallback font so offline rendering never flashes system serif
  const existingFallback = await cache.match(FALLBACK_UTHMANI_FONT_URL);
  if (!existingFallback) {
    fetch(FALLBACK_UTHMANI_FONT_URL, { signal })
      .then((res) => (res.ok ? cache.put(FALLBACK_UTHMANI_FONT_URL, res) : undefined))
      .catch(() => undefined);
  }

  const totalPages = uniquePages.length;
  let completedPages = 0;
  let cursor = 0;
  const CONCURRENCY = 6;

  const downloadOnePage = async (page: number) => {
    const jsonKey = getOfflinePageJsonCacheKey(page);
    const fontUrl = getTajweedFontUrl(page);

    const [hasJson, hasFont] = await Promise.all([cache.match(jsonKey), cache.match(fontUrl)]);

    const tasks: Promise<unknown>[] = [];
    if (!hasJson?.ok) {
      tasks.push(
        fetchTajweedPageFromNetwork(page, signal).then((data) =>
          cacheTajweedPageVerses(page, data),
        ),
      );
    }
    if (!hasFont?.ok) {
      tasks.push(
        fetch(fontUrl, { credentials: 'same-origin', signal }).then((resp) => {
          if (!resp.ok) throw new Error(`Font HTTP ${resp.status} for p${page}.woff2`);
          return cache.put(fontUrl, resp);
        }),
      );
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
  };

  const workers = Array.from({ length: Math.min(CONCURRENCY, totalPages) }, async () => {
    while (cursor < totalPages) {
      if (signal?.aborted) {
        throw new DOMException('Download cancelled', 'AbortError');
      }
      const page = uniquePages[cursor];
      cursor += 1;
      // eslint-disable-next-line no-await-in-loop
      await downloadOnePage(page);
      completedPages += 1;
      onProgress?.({
        completedPages,
        totalPages,
        percent: Math.round((completedPages / totalPages) * 100),
        currentPage: page,
      });
    }
  });

  await Promise.all(workers);
  return getTajweedCacheStats();
}

/**
 * Inspect how many Tajweed Mushaf pages (both JSON + WOFF2 font) are currently cached offline.
 */
export async function getTajweedCacheStats(): Promise<TajweedCacheStats> {
  const cache = await openTajweedCache();
  if (!cache) {
    return {
      cachedPagesCount: 0,
      totalPages: TOTAL_MADANI_PAGES,
      juzAmmaReady: false,
      juzTabarakReady: false,
      fullQuranReady: false,
      estimatedMb: 0,
    };
  }

  try {
    const keys = await cache.keys();
    const jsonPages = new Set<number>();
    const fontPages = new Set<number>();

    keys.forEach((req) => {
      const jsonMatch = req.url.match(/tajweed_page_(\d+)\.json$/);
      if (jsonMatch) {
        jsonPages.add(Number(jsonMatch[1]));
        return;
      }
      const fontMatch = req.url.match(/\/v4\/colrv1\/woff2\/p(\d+)\.woff2$/);
      if (fontMatch) {
        fontPages.add(Number(fontMatch[1]));
      }
    });

    const completePages = new Set<number>();
    jsonPages.forEach((p) => {
      if (fontPages.has(p)) completePages.add(p);
    });

    const cachedPagesCount = completePages.size;
    const juzAmmaReady = JUZ_AMMA_TAJWEED_PAGES.every((p) => completePages.has(p));
    const juzTabarakReady = JUZ_TABARAK_TAJWEED_PAGES.every((p) => completePages.has(p));
    const fullQuranReady = cachedPagesCount >= TOTAL_MADANI_PAGES;
    // Average ~85 KB WOFF2 font + ~18 KB JSON per page (~0.103 MB / page)
    const estimatedMb = Math.round(cachedPagesCount * 0.103 * 10) / 10;

    return {
      cachedPagesCount,
      totalPages: TOTAL_MADANI_PAGES,
      juzAmmaReady,
      juzTabarakReady,
      fullQuranReady,
      estimatedMb,
    };
  } catch {
    return {
      cachedPagesCount: 0,
      totalPages: TOTAL_MADANI_PAGES,
      juzAmmaReady: false,
      juzTabarakReady: false,
      fullQuranReady: false,
      estimatedMb: 0,
    };
  }
}

export async function clearTajweedPageCache(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    await window.caches.delete(TAJWEED_PAGE_CACHE_NAME);
  } catch {
    // ignore
  }
}

function parseVerseRangeBound(key: string): [number, number] | null {
  const parts = key.split(':').map(Number);
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return [parts[0], parts[1]];
}

function isVerseWithinBounds(
  verseKey: string,
  fromKey: string | null,
  toKey: string | null,
): boolean {
  const cur = parseVerseRangeBound(verseKey);
  if (!cur) return true;
  if (fromKey) {
    const f = parseVerseRangeBound(fromKey);
    if (f && (cur[0] < f[0] || (cur[0] === f[0] && cur[1] < f[1]))) return false;
  }
  if (toKey) {
    const t = parseVerseRangeBound(toKey);
    if (t && (cur[0] > t[0] || (cur[0] === t[0] && cur[1] > t[1]))) return false;
  }
  return true;
}

/**
 * Offline fallback hook for `src/api.ts` `fetcher()`:
 * Resolves `/verses/by_page/{p}` (from cached Tajweed page JSON) and `/pages/lookup`
 * (from static Madani page index) when the browser is offline.
 */
export async function tryResolveOfflineApiRequest<T>(rawUrl: string): Promise<T | null> {
  if (typeof window === 'undefined' || !rawUrl) return null;

  try {
    const parsedUrl = new URL(rawUrl, window.location.origin);
    const { pathname, searchParams } = parsedUrl;

    // 1. Offline `/verses/by_page/{page}` resolution from Cache API
    const pageMatch = pathname.match(/\/verses\/by_page\/(\d+)$/);
    if (pageMatch) {
      const pageNum = Number(pageMatch[1]);
      const cached = await getCachedTajweedPageVerses(pageNum);
      if (cached) {
        const fromParam = searchParams.get('from');
        const toParam = searchParams.get('to');
        const filteredVerses =
          fromParam || toParam
            ? cached.verses.filter((v) => isVerseWithinBounds(v.verseKey, fromParam, toParam))
            : cached.verses;
        return {
          ...cached,
          verses: filteredVerses,
        } as unknown as T;
      }
      return null;
    }

    // 2. Offline `/pages/lookup` resolution from canonical 604-page Madani index
    if (pathname.endsWith('/pages/lookup')) {
      const chapterParam = searchParams.get('chapter_number');
      if (chapterParam) {
        return buildOfflinePagesLookupForChapter(Number(chapterParam)) as unknown as T;
      }
      const pageParam = searchParams.get('page_number');
      if (pageParam) {
        return buildOfflinePagesLookupForPage(Number(pageParam)) as unknown as T;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Opportunistically mirror online Normal Mode `verses/by_page/{page}?mushaf=19` responses
 * into `quranai-tajweed-pages-v1` so any page visited online works offline next time!
 */
export function mirrorOnlinePageResponseToCache(rawUrl: string, camelizedJson: unknown): void {
  if (typeof window === 'undefined' || !rawUrl || !camelizedJson) return;
  try {
    const parsedUrl = new URL(rawUrl, window.location.origin);
    const pageMatch = parsedUrl.pathname.match(/\/verses\/by_page\/(\d+)$/);
    if (!pageMatch) return;
    const mushafParam = parsedUrl.searchParams.get('mushaf');
    const fromParam = parsedUrl.searchParams.get('from');
    // Only cache complete unfiltered Tajweed V4 pages (mushaf=19) so partial chapter slices never overwrite full pages
    if (mushafParam === String(TAJWEED_MUSHAF_ID) && !fromParam) {
      const pageNum = Number(pageMatch[1]);
      const data = camelizedJson as VersesResponse;
      if (Array.isArray(data?.verses) && data.verses.length > 0) {
        cacheTajweedPageVerses(pageNum, data).catch(() => undefined);
      }
    }
  } catch {
    // ignore
  }
}
