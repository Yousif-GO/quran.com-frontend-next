import { getMadaniPageForSurahAyah } from '@/quranai/tajweed/madaniPageIndex';
import { getAyahCountForSurah } from '@/quranai/teacher/teacherRepository';
import { MemorizationRange } from '@/quranai/types';
import { QuranReaderDataType } from '@/types/QuranReader';
import { VersesResponse } from 'types/ApiResponses';

export interface SurahAyahCoords {
  surah: number;
  ayah: number;
}

export function parseVerseKeyCoords(verseKey?: string | null): SurahAyahCoords | null {
  if (!verseKey || typeof verseKey !== 'string') return null;
  const parts = verseKey.split(':');
  if (parts.length < 2) return null;
  const surah = Number(parts[0]);
  const ayah = Number(parts[1]);
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) return null;
  const maxAyah = getAyahCountForSurah(surah);
  if (!Number.isInteger(ayah) || ayah < 1 || (maxAyah > 0 && ayah > maxAyah)) return null;
  return { surah, ayah };
}

export function clampSurahAyah(surah: number, ayah: number): SurahAyahCoords {
  const safeSurah = Math.max(1, Math.min(114, Math.floor(surah) || 1));
  const maxAyah = Math.max(1, getAyahCountForSurah(safeSurah));
  const safeAyah = Math.max(1, Math.min(maxAyah, Math.floor(ayah) || 1));
  return { surah: safeSurah, ayah: safeAyah };
}

export function toLinearVerseOrder(coords: SurahAyahCoords): number {
  return coords.surah * 1000 + coords.ayah;
}

export interface ResolveActiveReaderCoordsInput {
  initialData?: VersesResponse | null;
  quranReaderDataType: QuranReaderDataType;
  routeId?: number | string;
  lastReadVerseKey?: string | null;
  lastReadPage?: string | number | null;
}

/**
 * Deterministically resolves the exact (surah, ayah) currently being viewed inside QuranReader:
 * - Always parses `verseKey` ("S:A") first (never misinterprets `/page/604` or `/juz/30` route IDs as a Surah).
 * - In Chapter mode, uses `lastReadVerseKey` only when it belongs to the active Chapter (tracking scroll
 *   progress within the Surah while rejecting stale Redux values from a previously visited Surah).
 * - In Page / Juz / Hizb / Rub / Ranges mode, accepts `lastReadVerseKey` when it lies within the loaded
 *   verses or matching page, falling back cleanly to `initialData.verses[0]`.
 * - In single-Verse mode, stays anchored on `initialData.verses[0]`.
 */
export function resolveActiveReaderCoords(input: ResolveActiveReaderCoordsInput): {
  coords: SurahAyahCoords;
  routeFirstCoords: SurahAyahCoords;
  routeChapterId: number | null;
} {
  const { initialData, quranReaderDataType, routeId, lastReadVerseKey, lastReadPage } = input;
  const verses = initialData?.verses || [];
  const firstVerse = verses[0];

  const firstFromKey = parseVerseKeyCoords(firstVerse?.verseKey);
  const firstFromFields =
    firstVerse?.chapterId && firstVerse?.verseNumber
      ? clampSurahAyah(Number(firstVerse.chapterId), Number(firstVerse.verseNumber))
      : null;

  const fallbackFromRoute =
    quranReaderDataType === QuranReaderDataType.Chapter && Number.isInteger(Number(routeId))
      ? clampSurahAyah(Number(routeId), 1)
      : { surah: 1, ayah: 1 };

  const routeFirstCoords = firstFromKey || firstFromFields || fallbackFromRoute;
  const routeChapterId =
    quranReaderDataType === QuranReaderDataType.Chapter ? routeFirstCoords.surah : null;

  const parsedLastRead = parseVerseKeyCoords(lastReadVerseKey);
  if (!parsedLastRead) {
    return { coords: routeFirstCoords, routeFirstCoords, routeChapterId };
  }

  if (quranReaderDataType === QuranReaderDataType.Verse) {
    return { coords: routeFirstCoords, routeFirstCoords, routeChapterId };
  }

  if (quranReaderDataType === QuranReaderDataType.Chapter) {
    if (parsedLastRead.surah === routeFirstCoords.surah) {
      return { coords: parsedLastRead, routeFirstCoords, routeChapterId };
    }
    return { coords: routeFirstCoords, routeFirstCoords, routeChapterId };
  }

  if (quranReaderDataType === QuranReaderDataType.Page) {
    const targetPage = Number(routeId) || firstVerse?.pageNumber || 0;
    const lastReadPageNum =
      Number(lastReadPage) || getMadaniPageForSurahAyah(parsedLastRead.surah, parsedLastRead.ayah);
    if (targetPage > 0 && lastReadPageNum === targetPage) {
      return { coords: parsedLastRead, routeFirstCoords, routeChapterId };
    }
    return { coords: routeFirstCoords, routeFirstCoords, routeChapterId };
  }

  // Juz / Hizb / Rub / Ranges: verify against lookupRange or initial verses when available
  const lookupRange = initialData?.pagesLookup?.lookupRange;
  const rangeFrom = parseVerseKeyCoords(lookupRange?.from);
  const rangeTo = parseVerseKeyCoords(lookupRange?.to);
  if (rangeFrom && rangeTo) {
    const v = toLinearVerseOrder(parsedLastRead);
    const lo = Math.min(toLinearVerseOrder(rangeFrom), toLinearVerseOrder(rangeTo));
    const hi = Math.max(toLinearVerseOrder(rangeFrom), toLinearVerseOrder(rangeTo));
    if (v >= lo && v <= hi) {
      return { coords: parsedLastRead, routeFirstCoords, routeChapterId };
    }
    return { coords: routeFirstCoords, routeFirstCoords, routeChapterId };
  }

  const loadedHasSurah = verses.some((v) => {
    const parsed = parseVerseKeyCoords(v.verseKey);
    return parsed
      ? parsed.surah === parsedLastRead.surah
      : Number(v.chapterId) === parsedLastRead.surah;
  });
  if (loadedHasSurah) {
    return { coords: parsedLastRead, routeFirstCoords, routeChapterId };
  }

  return { coords: routeFirstCoords, routeFirstCoords, routeChapterId };
}

export interface ComputeNextTasmeeStepInput {
  surah: number;
  ayah: number;
  activeRange: MemorizationRange | null;
}

export type NextTasmeeStep =
  | { kind: 'WRAP_RANGE'; nextSurah: number; nextAyah: number }
  | { kind: 'ADVANCE'; nextSurah: number; nextAyah: number; crossedSurah: boolean }
  | { kind: 'END_OF_QURAN' };

/**
 * Pure step calculator for advancing Normal Mode Live Recite (Tasmee') to the next Ayah:
 * - Respects active memorization range wrap-around ONLY when current (surah, ayah) belongs to that range.
 * - Crosses Surah boundaries cleanly (e.g. 1:7 -> 2:1, 112:4 -> 113:1).
 */
export function computeNextTasmeeStep(input: ComputeNextTasmeeStepInput): NextTasmeeStep {
  const { surah, ayah, activeRange } = input;
  if (activeRange) {
    const start = parseVerseKeyCoords(activeRange.startVerseKey);
    const end = parseVerseKeyCoords(activeRange.endVerseKey);
    if (start && end) {
      const [loCoords, hiCoords] =
        toLinearVerseOrder(start) <= toLinearVerseOrder(end) ? [start, end] : [end, start];
      const currOrder = toLinearVerseOrder({ surah, ayah });
      const loOrder = toLinearVerseOrder(loCoords);
      const hiOrder = toLinearVerseOrder(hiCoords);
      if (currOrder >= loOrder && currOrder === hiOrder) {
        return {
          kind: 'WRAP_RANGE',
          nextSurah: loCoords.surah,
          nextAyah: loCoords.ayah,
        };
      }
    }
  }

  const maxAyah = getAyahCountForSurah(surah);
  if (ayah < maxAyah) {
    return { kind: 'ADVANCE', nextSurah: surah, nextAyah: ayah + 1, crossedSurah: false };
  }
  if (surah < 114) {
    return { kind: 'ADVANCE', nextSurah: surah + 1, nextAyah: 1, crossedSurah: true };
  }
  return { kind: 'END_OF_QURAN' };
}

/**
 * Computes the Next.js route URL when Normal Mode Live Recite needs to navigate the reader to
 * a target (surah, ayah) that is outside the currently mounted Chapter or Page route.
 */
export function computeTasmeeRouteNavigationTarget(params: {
  targetSurah: number;
  targetAyah: number;
  quranReaderDataType: QuranReaderDataType;
  routeChapterId: number | null;
  routePageNumber: number | null;
  routeLookupRange?: { from: SurahAyahCoords; to: SurahAyahCoords } | null;
  isTargetInDom: boolean;
}): string | null {
  const {
    targetSurah,
    targetAyah,
    quranReaderDataType,
    routeChapterId,
    routePageNumber,
    routeLookupRange,
    isTargetInDom,
  } = params;

  if (quranReaderDataType === QuranReaderDataType.Chapter) {
    if (routeChapterId !== null && targetSurah !== routeChapterId) {
      return targetAyah > 1 ? `/${targetSurah}?startingVerse=${targetAyah}` : `/${targetSurah}`;
    }
    return null;
  }

  if (quranReaderDataType === QuranReaderDataType.Page) {
    const targetPage = getMadaniPageForSurahAyah(targetSurah, targetAyah);
    if (routePageNumber !== null && targetPage !== routePageNumber && !isTargetInDom) {
      return `/page/${targetPage}`;
    }
    return null;
  }

  if (quranReaderDataType === QuranReaderDataType.Verse) {
    return targetAyah > 1 ? `/${targetSurah}?startingVerse=${targetAyah}` : `/${targetSurah}`;
  }

  // Juz / Hizb / Rub / Ranges: stay on route if target lies within the route's verse range
  if (routeLookupRange) {
    const targetOrder = toLinearVerseOrder({ surah: targetSurah, ayah: targetAyah });
    const lo = Math.min(
      toLinearVerseOrder(routeLookupRange.from),
      toLinearVerseOrder(routeLookupRange.to),
    );
    const hi = Math.max(
      toLinearVerseOrder(routeLookupRange.from),
      toLinearVerseOrder(routeLookupRange.to),
    );
    if (targetOrder >= lo && targetOrder <= hi) {
      return null;
    }
    return targetAyah > 1 ? `/${targetSurah}?startingVerse=${targetAyah}` : `/${targetSurah}`;
  }

  if (!isTargetInDom) {
    return targetAyah > 1 ? `/${targetSurah}?startingVerse=${targetAyah}` : `/${targetSurah}`;
  }
  return null;
}

export const QURANAI_SCROLL_TO_VERSE_EVENT = 'quranai:scroll-to-verse';

/**
 * Inspects the rendered QuranReader DOM to find the verse closest to the upper reading band.
 * Works across both ReadingView (Mushaf lines with `[data-word-location]`) and TranslationView
 * (`[data-verse-key]`).
 */
export function detectVisibleVerseInDom(): SurahAyahCoords | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const readingAnchorY = Math.min(220, Math.max(110, window.innerHeight * 0.22));

  const candidates = document.querySelectorAll<HTMLElement>('[data-verse-key]');
  let bestCoords: SurahAyahCoords | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  candidates.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0 || rect.bottom < 64 || rect.top > window.innerHeight) return;
    const coords = parseVerseKeyCoords(el.getAttribute('data-verse-key'));
    if (!coords) return;
    const dist = Math.abs(rect.top - readingAnchorY);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestCoords = coords;
    }
  });

  return bestCoords;
}
