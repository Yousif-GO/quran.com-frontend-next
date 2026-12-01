import { useEffect, useState } from 'react';

import { getSurahNameAr } from '@/quranai/teacher/teacherRepository';
import {
  KIDS_LEARNER_RANKS,
  KidsBadge,
  KidsLearnerRankInfo,
  KidsRewardsState,
  SURAH_BADGE_META,
  SurahBadgeTier,
  SurahCompletionBadge,
} from '@/quranai/types';

const STORAGE_KEY = 'quranai_kids_rewards_v1';

interface PersistedRewards {
  streakDays: number;
  lastPracticeDay: string;
  learnerName: string;
  ayahStars: Record<string, number>;
  surahBadges: Record<number, SurahCompletionBadge>;
}

const listeners = new Set<() => void>();

function todayStamp(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function yesterdayStamp(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function badgeTierFromAccuracy(accuracyPercent: number): SurahBadgeTier {
  if (accuracyPercent >= 97) return SurahBadgeTier.DIAMOND;
  if (accuracyPercent >= 90) return SurahBadgeTier.GOLD;
  if (accuracyPercent >= 80) return SurahBadgeTier.SILVER;
  return SurahBadgeTier.NONE;
}

export function getLearnerRankForBadges(surahBadgeCount: number): KidsLearnerRankInfo {
  let current = KIDS_LEARNER_RANKS[0];
  KIDS_LEARNER_RANKS.forEach((rank) => {
    if (surahBadgeCount >= rank.minSurahBadges) {
      current = rank;
    }
  });
  return current;
}

export function getNextLearnerRank(currentRank: KidsLearnerRankInfo): KidsLearnerRankInfo | null {
  const idx = KIDS_LEARNER_RANKS.findIndex((r) => r.id === currentRank.id);
  if (idx === -1 || idx + 1 >= KIDS_LEARNER_RANKS.length) return null;
  return KIDS_LEARNER_RANKS[idx + 1];
}

function buildMilestoneBadges(
  totalStars: number,
  streakDays: number,
  earnedBadgesCount: number,
  diamondCount: number,
): KidsBadge[] {
  return [
    {
      id: 'first_star',
      titleEn: 'First Shining Star',
      titleAr: 'أول نجمة مضيئة',
      emoji: '🌟',
      descriptionEn: 'Earn your first recitation star',
      descriptionAr: 'احصل على أول نجمة في التسميع',
      isUnlocked: totalStars >= 1,
      progressCurrent: Math.min(totalStars, 1),
      progressTarget: 1,
    },
    {
      id: 'star_collector_25',
      titleEn: 'Star Collector',
      titleAr: 'جامع النجوم',
      emoji: '✨',
      descriptionEn: 'Collect 25 recitation stars',
      descriptionAr: 'اجمع ٢٥ نجمة من التلاوة',
      isUnlocked: totalStars >= 25,
      progressCurrent: Math.min(totalStars, 25),
      progressTarget: 25,
    },
    {
      id: 'first_surah_badge',
      titleEn: 'First Surah Medallion',
      titleAr: 'أول وسام سورة',
      emoji: '🏅',
      descriptionEn: 'Complete any Surah with 80%+ accuracy',
      descriptionAr: 'أتمّ سورة كاملة بدقة ٨٠٪ فأكثر',
      isUnlocked: earnedBadgesCount >= 1,
      progressCurrent: Math.min(earnedBadgesCount, 1),
      progressTarget: 1,
    },
    {
      id: 'streak_3',
      titleEn: '3-Day Steadfastness',
      titleAr: 'مثابرة ٣ أيام',
      emoji: '🔥',
      descriptionEn: 'Practice 3 days in a row',
      descriptionAr: 'تدرب ٣ أيام متتالية',
      isUnlocked: streakDays >= 3,
      progressCurrent: Math.min(streakDays, 3),
      progressTarget: 3,
    },
    {
      id: 'diamond_master',
      titleEn: 'Diamond Perfection',
      titleAr: 'إتقان الألماس',
      emoji: '💎',
      descriptionEn: 'Earn a 97%+ Diamond Surah medallion',
      descriptionAr: 'احصل على وسام الألماس (٩٧٪+)',
      isUnlocked: diamondCount >= 1,
      progressCurrent: Math.min(diamondCount, 1),
      progressTarget: 1,
    },
    {
      id: 'five_surahs',
      titleEn: 'Archipelago Explorer',
      titleAr: 'مستكشف الجزر',
      emoji: '🏝️',
      descriptionEn: 'Earn medallions in 5 Surahs',
      descriptionAr: 'أتمّ ٥ سور بأوسمة دقة عالية',
      isUnlocked: earnedBadgesCount >= 5,
      progressCurrent: Math.min(earnedBadgesCount, 5),
      progressTarget: 5,
    },
  ];
}

function hydrateState(raw: PersistedRewards): KidsRewardsState {
  const ayahStars = raw.ayahStars || {};
  const surahBadges = raw.surahBadges || {};
  const surahStars: Record<number, number> = {};
  const surahMasteredCount: Record<number, number> = {};
  let totalStars = 0;

  Object.entries(ayahStars).forEach(([key, stars]) => {
    const [sStr] = key.split(':');
    const surah = Number(sStr);
    const val = Math.max(0, Math.min(3, Number(stars) || 0));
    if (surah && val > 0) {
      totalStars += val;
      surahStars[surah] = (surahStars[surah] || 0) + val;
      surahMasteredCount[surah] = (surahMasteredCount[surah] || 0) + 1;
    }
  });

  const earnedBadgesList = Object.values(surahBadges).filter((b) => b.tier !== SurahBadgeTier.NONE);
  const diamondCount = earnedBadgesList.filter((b) => b.tier === SurahBadgeTier.DIAMOND).length;

  return {
    totalStars,
    streakDays: raw.streakDays || 0,
    lastPracticeDay: raw.lastPracticeDay || '',
    ayahStars,
    surahStars,
    surahMasteredCount,
    learnerName: raw.learnerName || '',
    surahBadges,
    milestoneBadges: buildMilestoneBadges(
      totalStars,
      raw.streakDays || 0,
      earnedBadgesList.length,
      diamondCount,
    ),
  };
}

function loadPersisted(): PersistedRewards {
  if (typeof window === 'undefined') {
    return { streakDays: 0, lastPracticeDay: '', learnerName: '', ayahStars: {}, surahBadges: {} };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        streakDays: 0,
        lastPracticeDay: '',
        learnerName: '',
        ayahStars: {},
        surahBadges: {},
      };
    }
    return JSON.parse(raw) as PersistedRewards;
  } catch {
    return { streakDays: 0, lastPracticeDay: '', learnerName: '', ayahStars: {}, surahBadges: {} };
  }
}

function savePersisted(data: PersistedRewards): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota error
  }
  listeners.forEach((cb) => cb());
}

function bumpStreak(data: PersistedRewards): void {
  const today = todayStamp();
  if (data.lastPracticeDay === today) return;
  if (data.lastPracticeDay === yesterdayStamp()) {
    // eslint-disable-next-line no-param-reassign
    data.streakDays = (data.streakDays || 0) + 1;
  } else {
    // eslint-disable-next-line no-param-reassign
    data.streakDays = 1;
  }
  // eslint-disable-next-line no-param-reassign
  data.lastPracticeDay = today;
}

export const rewardsStore = {
  getState(): KidsRewardsState {
    return hydrateState(loadPersisted());
  },

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  setLearnerName(name: string): void {
    const data = loadPersisted();
    data.learnerName = name.trim().slice(0, 28);
    savePersisted(data);
  },

  recordAyahStars(surah: number, ayah: number, starsEarned: number): number {
    const clamped = Math.max(0, Math.min(3, Math.round(starsEarned)));
    if (clamped <= 0) return 0;
    const data = loadPersisted();
    const key = `${surah}:${ayah}`;
    const prevBest = data.ayahStars[key] || 0;
    const nextBest = Math.max(prevBest, clamped);
    data.ayahStars[key] = nextBest;
    bumpStreak(data);
    savePersisted(data);
    return nextBest - prevBest;
  },

  recordSurahCompletion(
    surah: number,
    accuracyPercent: number,
    surahNameAr = getSurahNameAr(surah),
  ): { badge: SurahCompletionBadge; isNewlyUnlocked: boolean; isTierUpgraded: boolean } {
    const clampedAcc = Math.max(0, Math.min(100, Math.round(accuracyPercent)));
    const newTier = badgeTierFromAccuracy(clampedAcc);
    const data = loadPersisted();
    const prev = data.surahBadges[surah];
    const prevOrder = prev ? SURAH_BADGE_META[prev.tier].order : 0;
    const newOrder = SURAH_BADGE_META[newTier].order;

    const finalTier = newOrder >= prevOrder ? newTier : prev.tier;
    const badge: SurahCompletionBadge = {
      surah,
      surahNameAr,
      tier: finalTier,
      bestAccuracyPercent: Math.max(prev?.bestAccuracyPercent ?? 0, clampedAcc),
      completionsCount: (prev?.completionsCount ?? 0) + 1,
      earnedAtMillis: Date.now(),
    };

    if (finalTier !== SurahBadgeTier.NONE) {
      data.surahBadges[surah] = badge;
    }
    bumpStreak(data);
    savePersisted(data);

    return {
      badge,
      isNewlyUnlocked: !prev && finalTier !== SurahBadgeTier.NONE,
      isTierUpgraded: Boolean(prev) && newOrder > prevOrder,
    };
  },
};

const EMPTY_REWARDS_STATE: KidsRewardsState = hydrateState({
  streakDays: 0,
  lastPracticeDay: '',
  learnerName: '',
  ayahStars: {},
  surahBadges: {},
});

export function useKidsRewards(): KidsRewardsState {
  const [state, setState] = useState<KidsRewardsState>(EMPTY_REWARDS_STATE);
  useEffect(() => {
    setState(rewardsStore.getState());
    return rewardsStore.subscribe(() => setState(rewardsStore.getState()));
  }, []);
  return state;
}
