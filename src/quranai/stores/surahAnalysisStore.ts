import { useEffect, useState } from 'react';

import { getSurahNameAr } from '@/quranai/teacher/teacherRepository';
import {
  AyahAnalysisSummary,
  DifficultWordRecord,
  SurahAnalysisSummary,
  TurnEvaluationResult,
  WordGradeStatus,
} from '@/quranai/types';

const STORAGE_KEY = 'quranai_kids_surah_analysis_v1';

interface StoredSurahEntry {
  surah: number;
  surahNameAr: string;
  words: Record<string, DifficultWordRecord>;
  ayat: Record<
    number,
    {
      surah: number;
      ayah: number;
      attemptCount: number;
      passCount: number;
      scoreSum: number;
      lastScorePercent: number;
      bestScorePercent: number;
      mistakeCount: number;
    }
  >;
}

const listeners = new Set<() => void>();

function loadRaw(): Record<number, StoredSurahEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<number, StoredSurahEntry>) : {};
  } catch {
    return {};
  }
}

function saveRaw(data: Record<number, StoredSurahEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota error
  }
  listeners.forEach((cb) => cb());
}

export function computeWordDifficultyScore(record: DifficultWordRecord): number {
  return record.wordErrorCount * 3.0 + record.missingCount * 3.0 + record.tashkeelErrorCount * 1.5;
}

function buildSummary(entry: StoredSurahEntry): SurahAnalysisSummary {
  const difficultWords = Object.values(entry.words)
    .filter((w) => w.wordErrorCount + w.missingCount + w.tashkeelErrorCount > 0)
    .sort((a, b) => computeWordDifficultyScore(b) - computeWordDifficultyScore(a));

  const ayahSummaries: AyahAnalysisSummary[] = Object.values(entry.ayat)
    .sort((a, b) => a.ayah - b.ayah)
    .map((a) => ({
      surah: a.surah,
      ayah: a.ayah,
      attemptCount: a.attemptCount,
      passCount: a.passCount,
      lastScorePercent: a.lastScorePercent,
      bestScorePercent: a.bestScorePercent,
      avgScorePercent: a.attemptCount > 0 ? a.scoreSum / a.attemptCount : 0,
      mistakeCount: a.mistakeCount,
    }));

  const totalAttempts = ayahSummaries.reduce((acc, a) => acc + a.attemptCount, 0);
  const scoreSum = Object.values(entry.ayat).reduce((acc, a) => acc + a.scoreSum, 0);
  const wordErrorTotal = Object.values(entry.words).reduce((acc, w) => acc + w.wordErrorCount, 0);
  const missingTotal = Object.values(entry.words).reduce((acc, w) => acc + w.missingCount, 0);
  const tashkeelErrorTotal = Object.values(entry.words).reduce(
    (acc, w) => acc + w.tashkeelErrorCount,
    0,
  );

  return {
    surah: entry.surah,
    surahNameAr: entry.surahNameAr || getSurahNameAr(entry.surah),
    practicedAyahCount: ayahSummaries.length,
    totalAttempts,
    avgAccuracyPercent: totalAttempts > 0 ? Math.round(scoreSum / totalAttempts) : 0,
    totalMistakes: wordErrorTotal + missingTotal + tashkeelErrorTotal,
    wordErrorTotal,
    missingTotal,
    tashkeelErrorTotal,
    difficultWords,
    ayahSummaries,
  };
}

export const surahAnalysisStore = {
  getAllSummaries(): Record<number, SurahAnalysisSummary> {
    const raw = loadRaw();
    const out: Record<number, SurahAnalysisSummary> = {};
    Object.values(raw).forEach((entry) => {
      out[entry.surah] = buildSummary(entry);
    });
    return out;
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  recordEvaluation(evalResult: TurnEvaluationResult, effectivePassed = evalResult.passed): void {
    if (evalResult.noSpeechDetected) return;
    const raw = loadRaw();
    const { surah, ayah } = evalResult;
    const nowMs = Date.now();

    if (!raw[surah]) {
      raw[surah] = {
        surah,
        surahNameAr: getSurahNameAr(surah),
        words: {},
        ayat: {},
      };
    }
    const entry = raw[surah];
    if (!entry.ayat[ayah]) {
      entry.ayat[ayah] = {
        surah,
        ayah,
        attemptCount: 0,
        passCount: 0,
        scoreSum: 0,
        lastScorePercent: 0,
        bestScorePercent: 0,
        mistakeCount: 0,
      };
    }

    const ayahRec = entry.ayat[ayah];
    const score = Math.max(0, Math.min(100, evalResult.scorePercent));
    ayahRec.attemptCount += 1;
    if (effectivePassed) ayahRec.passCount += 1;
    ayahRec.scoreSum += score;
    ayahRec.lastScorePercent = score;
    if (score > ayahRec.bestScorePercent) ayahRec.bestScorePercent = score;

    let mistakesInEval = 0;
    evalResult.wordGrades.forEach((g) => {
      if (g.status === WordGradeStatus.PENDING || g.status === WordGradeStatus.ACTIVE_PLAYBACK) {
        return;
      }
      const key = `${ayah}:${g.mushafWordPosition}`;
      if (!entry.words[key]) {
        entry.words[key] = {
          surah,
          ayah,
          mushafWordPosition: g.mushafWordPosition,
          uthmaniWord: g.uthmaniWord,
          normalizedWord: g.normalizedWord,
          wordErrorCount: 0,
          missingCount: 0,
          tashkeelErrorCount: 0,
          totalAttempts: 0,
          correctCount: 0,
          lastMatchedHypWord: null,
          lastPracticedAtMs: nowMs,
        };
      }
      const w = entry.words[key];
      w.totalAttempts += 1;
      w.lastPracticedAtMs = nowMs;

      if (g.status === WordGradeStatus.CORRECT) {
        w.correctCount += 1;
      } else if (g.status === WordGradeStatus.WORD_ERROR) {
        w.wordErrorCount += 1;
        w.lastMatchedHypWord = g.matchedHypWord;
        mistakesInEval += 1;
      } else if (g.status === WordGradeStatus.MISSING) {
        w.missingCount += 1;
        w.lastMatchedHypWord = null;
        mistakesInEval += 1;
      } else if (g.status === WordGradeStatus.TASHKEEL_ERROR) {
        w.tashkeelErrorCount += 1;
        w.lastMatchedHypWord = g.matchedHypWord;
        mistakesInEval += 1;
      }
    });

    ayahRec.mistakeCount += mistakesInEval;
    saveRaw(raw);
  },

  clearSurah(surah: number): void {
    const raw = loadRaw();
    delete raw[surah];
    saveRaw(raw);
  },
};

export function useSurahAnalysisSummaries(): Record<number, SurahAnalysisSummary> {
  const [summaries, setSummaries] = useState<Record<number, SurahAnalysisSummary>>({});
  useEffect(() => {
    setSummaries(surahAnalysisStore.getAllSummaries());
    return surahAnalysisStore.subscribe(() => setSummaries(surahAnalysisStore.getAllSummaries()));
  }, []);
  return summaries;
}
