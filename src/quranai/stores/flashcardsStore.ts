import { useEffect, useState } from 'react';

import { FlashcardRating, FlashcardType, MemoryFlashcard } from '@/quranai/types';

const STORAGE_KEY = 'quranai_memory_flashcards_v1';

export const FLASHCARD_SCHEDULE_LABELS_EN = [
  '20min',
  '1h',
  '9h',
  '24h',
  '72h',
  '7d',
  '14d',
  '30d',
  '60d',
  '120d',
  '240d',
  '360d',
];

export const FLASHCARD_SCHEDULE_LABELS_AR = [
  '٢٠ د',
  '١ س',
  '٩ س',
  '٢٤ س',
  '٧٢ س',
  '٧ ي',
  '١٤ ي',
  '٣٠ ي',
  '٦٠ ي',
  '١٢٠ ي',
  '٢٤٠ ي',
  '٣٦٠ ي',
];

export const FLASHCARD_SCHEDULE_INTERVALS_MS = [
  20 * 60_000,
  1 * 3_600_000,
  9 * 3_600_000,
  24 * 3_600_000,
  72 * 3_600_000,
  7 * 86_400_000,
  14 * 86_400_000,
  30 * 86_400_000,
  60 * 86_400_000,
  120 * 86_400_000,
  240 * 86_400_000,
  360 * 86_400_000,
];

const listeners = new Set<() => void>();

export function getScheduleLabel(stepIndex: number, isArabic: boolean): string {
  const clamped = Math.max(0, Math.min(FLASHCARD_SCHEDULE_LABELS_EN.length - 1, stepIndex));
  return isArabic ? FLASHCARD_SCHEDULE_LABELS_AR[clamped] : FLASHCARD_SCHEDULE_LABELS_EN[clamped];
}

export function formatDueRemaining(
  nextReviewMs: number,
  isArabic: boolean,
  nowMs = Date.now(),
): string {
  const diff = nextReviewMs - nowMs;
  if (diff <= 0) return isArabic ? 'مستحق الآن' : 'Due now';
  const mins = Math.ceil(diff / 60_000);
  if (mins < 60) return isArabic ? `بعد ${mins} د` : `In ${mins}m`;
  const hours = Math.ceil(diff / 3_600_000);
  if (hours < 48) return isArabic ? `بعد ${hours} س` : `In ${hours}h`;
  const days = Math.ceil(diff / 86_400_000);
  return isArabic ? `بعد ${days} ي` : `In ${days}d`;
}

function loadCards(): MemoryFlashcard[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MemoryFlashcard[]) : [];
  } catch {
    return [];
  }
}

function saveCards(cards: MemoryFlashcard[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // ignore
  }
  listeners.forEach((cb) => cb());
}

function generateId(): string {
  return `fc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const flashcardsStore = {
  getCards(): MemoryFlashcard[] {
    return loadCards().sort((a, b) => a.nextReviewTimeMillis - b.nextReviewTimeMillis);
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  createQuranCard(params: {
    fromSura: number;
    fromAyah: number;
    toSura: number;
    toAyah: number;
    firstAyahCue: string;
    lastAyahCue: string;
    fullText?: string;
  }): MemoryFlashcard {
    const now = Date.now();
    const card: MemoryFlashcard = {
      id: generateId(),
      fromSura: params.fromSura,
      fromAyah: params.fromAyah,
      toSura: params.toSura,
      toAyah: params.toAyah,
      firstAyahCue: params.firstAyahCue.trim(),
      lastAyahCue: params.lastAyahCue.trim(),
      stepIndex: 0,
      reviewCount: 0,
      nextReviewTimeMillis: now,
      createdAtMillis: now,
      lastReviewedAtMillis: 0,
      lastRating: null,
      cardType: FlashcardType.QURAN,
      customTitle: '',
      fullText: params.fullText?.trim() || '',
      hintWordCount: 4,
      fastRevealMode: false,
    };
    const all = loadCards();
    all.unshift(card);
    saveCards(all);
    return card;
  },

  createTextCard(params: {
    customTitle: string;
    fullText: string;
    hintWordCount?: number;
    fastRevealMode?: boolean;
  }): MemoryFlashcard {
    const now = Date.now();
    const words = params.fullText.trim().split(/\s+/).filter(Boolean);
    const hintCount = Math.max(1, Math.min(12, params.hintWordCount ?? 4));
    const card: MemoryFlashcard = {
      id: generateId(),
      fromSura: 1,
      fromAyah: 1,
      toSura: 1,
      toAyah: 1,
      firstAyahCue: words.slice(0, hintCount).join(' '),
      lastAyahCue: words.slice(-Math.min(3, words.length)).join(' '),
      stepIndex: 0,
      reviewCount: 0,
      nextReviewTimeMillis: now,
      createdAtMillis: now,
      lastReviewedAtMillis: 0,
      lastRating: null,
      cardType: FlashcardType.TEXT,
      customTitle: params.customTitle.trim(),
      fullText: params.fullText.trim(),
      hintWordCount: hintCount,
      fastRevealMode: Boolean(params.fastRevealMode),
    };
    const all = loadCards();
    all.unshift(card);
    saveCards(all);
    return card;
  },

  rateCard(cardId: string, rating: FlashcardRating): MemoryFlashcard | null {
    const all = loadCards();
    const idx = all.findIndex((c) => c.id === cardId);
    if (idx === -1) return null;

    const card = all[idx];
    const maxStep = FLASHCARD_SCHEDULE_INTERVALS_MS.length - 1;
    let nextStep = card.stepIndex;

    if (rating === FlashcardRating.REPEAT) {
      nextStep = 0;
    } else if (rating === FlashcardRating.HARD) {
      nextStep = Math.max(0, card.stepIndex - 1);
    } else {
      nextStep = Math.min(maxStep, card.stepIndex + 1);
    }

    const intervalMs =
      rating === FlashcardRating.REPEAT
        ? FLASHCARD_SCHEDULE_INTERVALS_MS[0]
        : FLASHCARD_SCHEDULE_INTERVALS_MS[
            Math.max(
              0,
              Math.min(maxStep, rating === FlashcardRating.GOOD ? card.stepIndex : nextStep),
            )
          ];

    const now = Date.now();
    const updated: MemoryFlashcard = {
      ...card,
      stepIndex: nextStep,
      reviewCount: card.reviewCount + 1,
      lastReviewedAtMillis: now,
      nextReviewTimeMillis: now + intervalMs,
      lastRating: rating,
    };
    all[idx] = updated;
    saveCards(all);
    return updated;
  },

  deleteCard(cardId: string): void {
    const all = loadCards().filter((c) => c.id !== cardId);
    saveCards(all);
  },
};

export function useMemoryFlashcards(): MemoryFlashcard[] {
  const [cards, setCards] = useState<MemoryFlashcard[]>([]);
  useEffect(() => {
    setCards(flashcardsStore.getCards());
    return flashcardsStore.subscribe(() => setCards(flashcardsStore.getCards()));
  }, []);
  return cards;
}
