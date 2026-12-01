/* eslint-disable max-lines */
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

import { MemorizationRange, RevealMode, TasmeeStage } from '@/quranai/types';
import { RootState } from '@/redux/RootState';
import SliceName from '@/redux/types/SliceName';

export interface SingleActiveWordRef {
  verseKey: string;
  position: number;
}

export interface TasmeeSliceState {
  isEnabled: boolean;
  stage: TasmeeStage;
  activeSurah: number;
  activeAyah: number;
  downloadPercent: number;
  downloadLabel: string;
  errorMessage: string | null;
}

export interface MemorizationSliceState {
  isHiddenModeEnabled: boolean;
  revealMode: RevealMode;
  wordWindowSize: number; // 0..10, or -1 for full ayah
  revealedWords: Record<string, number[]>; // verseKey -> sorted 1-based positions
  singleActiveWord: SingleActiveWordRef | null;
  activeRange: MemorizationRange | null;
  isOptionsModalOpen: boolean;
  tasmee: TasmeeSliceState;
}

const initialState: MemorizationSliceState = {
  isHiddenModeEnabled: false,
  revealMode: RevealMode.WORD_BY_WORD,
  wordWindowSize: 4,
  revealedWords: {},
  singleActiveWord: null,
  activeRange: null,
  isOptionsModalOpen: false,
  tasmee: {
    isEnabled: false,
    stage: TasmeeStage.IDLE,
    activeSurah: 1,
    activeAyah: 1,
    downloadPercent: 0,
    downloadLabel: '',
    errorMessage: null,
  },
};

function parseVerseKey(vk: string): [number, number] {
  const [s, a] = vk.split(':').map(Number);
  return [s || 1, a || 1];
}

function rangeInclusive(start: number, end: number): number[] {
  const out: number[] = [];
  for (let p = start; p <= end; p += 1) {
    out.push(p);
  }
  return out;
}

export function isVerseInsideRange(verseKey: string, range: MemorizationRange | null): boolean {
  if (!range) return true;
  const [s, a] = parseVerseKey(verseKey);
  const [s1, a1] = parseVerseKey(range.startVerseKey);
  const [s2, a2] = parseVerseKey(range.endVerseKey);
  const v = s * 1000 + a;
  const start = s1 * 1000 + a1;
  const end = s2 * 1000 + a2;
  return v >= Math.min(start, end) && v <= Math.max(start, end);
}

const isSingleMode = (mode: RevealMode) =>
  mode === RevealMode.SINGLE_WORD || mode === RevealMode.SINGLE_WORD_TAJWEED;

const memorizationSlice = createSlice({
  name: SliceName.MEMORIZATION,
  initialState,
  reducers: {
    setHiddenModeEnabled: (draft, action: PayloadAction<boolean>) => {
      draft.isHiddenModeEnabled = action.payload;
      if (!action.payload) {
        draft.revealedWords = {};
        draft.singleActiveWord = null;
      }
    },
    setRevealMode: (draft, action: PayloadAction<RevealMode>) => {
      draft.revealMode = action.payload;
      if (isSingleMode(action.payload)) {
        draft.revealedWords = {};
      }
    },
    setWordWindowSize: (draft, action: PayloadAction<number>) => {
      draft.wordWindowSize = action.payload;
    },
    hideAllWords: (draft) => {
      draft.revealedWords = {};
      draft.singleActiveWord = null;
    },
    revealWordOnTap: (
      draft,
      action: PayloadAction<{ verseKey: string; position: number; totalWordsInVerse: number }>,
    ) => {
      const { verseKey, position, totalWordsInVerse } = action.payload;
      if (!draft.isHiddenModeEnabled) return;
      draft.singleActiveWord = { verseKey, position };

      if (draft.revealMode === RevealMode.FULL_AYAH) {
        draft.revealedWords[verseKey] = rangeInclusive(1, Math.max(1, totalWordsInVerse));
        return;
      }
      if (isSingleMode(draft.revealMode)) {
        draft.revealedWords = { [verseKey]: [position] };
        return;
      }
      if (draft.revealMode === RevealMode.WORD_WINDOW) {
        const win = draft.wordWindowSize;
        draft.revealedWords = {
          [verseKey]:
            win < 0
              ? rangeInclusive(1, Math.max(1, totalWordsInVerse))
              : rangeInclusive(Math.max(1, position - win), position),
        };
        return;
      }
      const existing = draft.revealedWords[verseKey] || [];
      if (!existing.includes(position)) {
        draft.revealedWords[verseKey] = [...existing, position].sort((a, b) => a - b);
      }
    },
    revealWordsUpToCount: (
      draft,
      action: PayloadAction<{ verseKey: string; count: number; totalWordsInVerse?: number }>,
    ) => {
      const { verseKey, count, totalWordsInVerse } = action.payload;
      if (count <= 0) return;
      draft.singleActiveWord = { verseKey, position: count };

      if (draft.revealMode === RevealMode.FULL_AYAH && totalWordsInVerse) {
        const cap = count >= totalWordsInVerse ? totalWordsInVerse : count;
        draft.revealedWords[verseKey] = rangeInclusive(1, cap);
        return;
      }
      if (isSingleMode(draft.revealMode)) {
        draft.revealedWords = { [verseKey]: [count] };
        return;
      }
      if (draft.revealMode === RevealMode.WORD_WINDOW && draft.wordWindowSize >= 0) {
        draft.revealedWords = {
          [verseKey]: rangeInclusive(Math.max(1, count - draft.wordWindowSize), count),
        };
        return;
      }
      const existing = new Set(draft.revealedWords[verseKey] || []);
      for (let p = 1; p <= count; p += 1) existing.add(p);
      draft.revealedWords[verseKey] = Array.from(existing).sort((a, b) => a - b);
    },
    revealFullVerse: (
      draft,
      action: PayloadAction<{ verseKey: string; totalWordsInVerse: number }>,
    ) => {
      const { verseKey, totalWordsInVerse } = action.payload;
      draft.revealedWords[verseKey] = rangeInclusive(1, Math.max(1, totalWordsInVerse));
    },
    setActiveRange: (draft, action: PayloadAction<MemorizationRange | null>) => {
      draft.activeRange = action.payload;
      if (action.payload) {
        draft.isHiddenModeEnabled = true;
        draft.revealedWords = {};
        draft.singleActiveWord = null;
      }
    },
    incrementRangeCompletion: (draft) => {
      if (draft.activeRange) {
        draft.activeRange.completedRepetitions += 1;
        draft.revealedWords = {};
        draft.singleActiveWord = null;
      }
    },
    setMemorizationOptionsOpen: (draft, action: PayloadAction<boolean>) => {
      draft.isOptionsModalOpen = action.payload;
    },
    openTasmeeReady: (draft, action: PayloadAction<{ surah: number; ayah: number }>) => {
      draft.isHiddenModeEnabled = true;
      draft.revealedWords = {};
      draft.singleActiveWord = null;
      draft.isOptionsModalOpen = false;
      draft.tasmee = {
        isEnabled: true,
        stage: TasmeeStage.READY,
        activeSurah: action.payload.surah,
        activeAyah: action.payload.ayah,
        downloadPercent: 0,
        downloadLabel: '',
        errorMessage: null,
      };
    },
    updateTasmeeState: (draft, action: PayloadAction<Partial<TasmeeSliceState>>) => {
      draft.tasmee = { ...draft.tasmee, ...action.payload };
    },
    closeTasmee: (draft) => {
      draft.tasmee.isEnabled = false;
      draft.tasmee.stage = TasmeeStage.IDLE;
      draft.tasmee.errorMessage = null;
    },
  },
});

export const {
  setHiddenModeEnabled,
  setRevealMode,
  setWordWindowSize,
  hideAllWords,
  revealWordOnTap,
  revealWordsUpToCount,
  revealFullVerse,
  setActiveRange,
  incrementRangeCompletion,
  setMemorizationOptionsOpen,
  openTasmeeReady,
  updateTasmeeState,
  closeTasmee,
} = memorizationSlice.actions;

export const selectMemorization = (state: RootState): MemorizationSliceState =>
  state.memorization ?? initialState;

export const selectIsHiddenModeEnabled = (state: RootState): boolean =>
  state.memorization?.isHiddenModeEnabled ?? false;

export const selectRevealMode = (state: RootState): RevealMode =>
  state.memorization?.revealMode ?? RevealMode.WORD_BY_WORD;

export const selectTasmeeState = (state: RootState): TasmeeSliceState =>
  state.memorization?.tasmee ?? initialState.tasmee;

export default memorizationSlice.reducer;
