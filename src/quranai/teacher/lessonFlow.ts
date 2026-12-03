import { buildMistakeTailTurn } from './teacherRepository';

import { OfflineGradingOutcome, TurnSpec } from '@/quranai/types';

export const AUTO_NEXT_DELAY_MS = 1400;
export const AUTO_RETRY_DELAY_MS = 2200;
export const AUTO_TASMEE_NEXT_DELAY_MS = 950;

export type PostGradeTransition =
  | {
      kind: 'NEXT_TURN';
      nextTurnIndex: number;
      delayMs: number;
      autoPlay: boolean;
    }
  | {
      kind: 'REPEAT_AYAH';
      nextAyahRepeatDone: number;
      delayMs: number;
      autoPlay: boolean;
    }
  | {
      kind: 'NEXT_AYAH';
      nextAyah: number;
      delayMs: number;
      autoPlay: boolean;
    }
  | {
      kind: 'REPEAT_SURAH';
      nextSurahRepeatDone: number;
      delayMs: number;
      autoPlay: boolean;
    }
  | {
      kind: 'SURAH_COMPLETED';
    }
  | {
      kind: 'STAY_PASSED';
    }
  | {
      kind: 'AUTO_RETRY';
      retryTurn: TurnSpec;
      isMistakeTailRetry: boolean;
      delayMs: number;
      autoPlay: true;
    };

export interface PostGradeDecisionInput {
  outcome: OfflineGradingOutcome;
  turnGraded: TurnSpec;
  turnIndex: number;
  totalTurns: number;
  ayah: number;
  maxAyah: number;
  ayahRepeatDone: number;
  ayahRepeatTarget: number;
  surahRepeatDone: number;
  surahRepeatTarget: number;
  autoNextEnabled: boolean;
  repeatFromFirstMistakeOnly: boolean;
}

/**
 * Pure state-transition decision after a child finishes a Listen & Repeat recitation turn:
 * - Passed + autoNext enabled -> auto-play next phrase turn, repeat Ayah, next Ayah, or repeat Surah.
 * - Failed score -> auto-repeat the turn (or slice from first mistake when enabled).
 */
export function decidePostGradeTransition(input: PostGradeDecisionInput): PostGradeTransition {
  const {
    outcome,
    turnGraded,
    turnIndex,
    totalTurns,
    ayah,
    maxAyah,
    ayahRepeatDone,
    ayahRepeatTarget,
    surahRepeatDone,
    surahRepeatTarget,
    autoNextEnabled,
    repeatFromFirstMistakeOnly,
  } = input;

  if (!outcome.evaluation.passed) {
    const canSliceTail =
      repeatFromFirstMistakeOnly &&
      !outcome.evaluation.noSpeechDetected &&
      outcome.missedWordIndices.length > 0 &&
      outcome.missedWordIndices[0] > 0;

    const retryTurn = canSliceTail
      ? buildMistakeTailTurn(turnGraded, outcome.missedWordIndices[0])
      : turnGraded;

    return {
      kind: 'AUTO_RETRY',
      retryTurn,
      isMistakeTailRetry: canSliceTail,
      delayMs: AUTO_RETRY_DELAY_MS,
      autoPlay: true,
    };
  }

  if (!autoNextEnabled) {
    return { kind: 'STAY_PASSED' };
  }

  if (turnIndex + 1 < totalTurns) {
    return {
      kind: 'NEXT_TURN',
      nextTurnIndex: turnIndex + 1,
      delayMs: AUTO_NEXT_DELAY_MS,
      autoPlay: true,
    };
  }

  if (ayahRepeatDone + 1 < ayahRepeatTarget) {
    return {
      kind: 'REPEAT_AYAH',
      nextAyahRepeatDone: ayahRepeatDone + 1,
      delayMs: AUTO_NEXT_DELAY_MS,
      autoPlay: true,
    };
  }

  if (ayah < maxAyah) {
    return {
      kind: 'NEXT_AYAH',
      nextAyah: ayah + 1,
      delayMs: AUTO_NEXT_DELAY_MS,
      autoPlay: true,
    };
  }

  if (surahRepeatDone + 1 < surahRepeatTarget) {
    return {
      kind: 'REPEAT_SURAH',
      nextSurahRepeatDone: surahRepeatDone + 1,
      delayMs: AUTO_NEXT_DELAY_MS,
      autoPlay: true,
    };
  }

  return { kind: 'SURAH_COMPLETED' };
}

export type ReciteOnlyCompletionTransition =
  | {
      kind: 'NEXT_AYAH';
      nextSurah: number;
      nextAyah: number;
      delayMs: number;
      autoPlay: true;
    }
  | {
      kind: 'NEXT_SURAH';
      completedSurah: number;
      nextSurah: number;
      nextAyah: 1;
      delayMs: number;
      autoPlay: true;
    }
  | {
      kind: 'QURAN_COMPLETED';
      completedSurah: number;
    }
  | {
      kind: 'STAY_PASSED';
    };

export interface ReciteOnlyCompletionInput {
  surah: number;
  ayah: number;
  maxAyah: number;
  autoNextEnabled: boolean;
}

/**
 * Pure state-transition decision when a child finishes all words of an Ayah in Kids Mode
 * Recite Only (`RECITE_AND_REVEAL`):
 * - Mid-Surah -> advances to next Ayah in the same Surah.
 * - End of Surah (< 114) -> marks Surah complete and advances automatically to Surah+1 Ayah 1.
 * - End of Surah 114 -> shows full completion celebration.
 */
export function decideReciteOnlyCompletionTransition(
  input: ReciteOnlyCompletionInput,
): ReciteOnlyCompletionTransition {
  const { surah, ayah, maxAyah, autoNextEnabled } = input;
  if (!autoNextEnabled) {
    return { kind: 'STAY_PASSED' };
  }
  if (ayah < maxAyah) {
    return {
      kind: 'NEXT_AYAH',
      nextSurah: surah,
      nextAyah: ayah + 1,
      delayMs: AUTO_TASMEE_NEXT_DELAY_MS,
      autoPlay: true,
    };
  }
  if (surah < 114) {
    return {
      kind: 'NEXT_SURAH',
      completedSurah: surah,
      nextSurah: surah + 1,
      nextAyah: 1,
      delayMs: AUTO_NEXT_DELAY_MS,
      autoPlay: true,
    };
  }
  return {
    kind: 'QURAN_COMPLETED',
    completedSurah: surah,
  };
}
