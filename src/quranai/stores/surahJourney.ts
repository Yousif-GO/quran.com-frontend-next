import {
  getAyahCountForSurah,
  getSurahNameAr,
  getSurahNameEn,
} from '@/quranai/teacher/teacherRepository';
import {
  JourneyNodeStatus,
  KidsRewardsState,
  SURAH_BADGE_META,
  SurahBadgeTier,
  SurahCompletionBadge,
  SurahJourneyScope,
} from '@/quranai/types';

export interface QuranJuzSpec {
  juzNumber: number;
  nameAr: string;
  surahNumbers: number[];
}

export interface SurahJourneyNode {
  stepIndex: number;
  surahNumber: number;
  surahNameAr: string;
  surahNameEn: string;
  totalAyat: number;
  masteredAyat: number;
  starsEarned: number;
  badge: SurahCompletionBadge | null;
  status: JourneyNodeStatus;
  progressFraction: number;
  isCompleted: boolean;
}

export interface JourneyMilestoneGate {
  id: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  emoji: string;
  afterStepIndex: number;
  requiredCount: number;
  currentCount: number;
  isUnlocked: boolean;
}

export type SurahTrailItem =
  | { type: 'surah'; key: string; node: SurahJourneyNode }
  | { type: 'gate'; key: string; gate: JourneyMilestoneGate };

export interface SurahJourneyPlan {
  scope: SurahJourneyScope;
  selectedJuzNumber: number | null;
  titleEn: string;
  titleAr: string;
  nodes: SurahJourneyNode[];
  gates: JourneyMilestoneGate[];
  trailItems: SurahTrailItem[];
  completedSurahCount: number;
  badgedSurahCount: number;
  unlockedGateCount: number;
  nextRecommendedSurah: number;
  progressPercent: number;
}

export interface JuzOverviewNode {
  juzSpec: QuranJuzSpec;
  completedSurahs: number;
  badgedSurahs: number;
  totalSurahs: number;
  totalStarsInJuz: number;
  bestTierInJuz: SurahBadgeTier;
  status: JourneyNodeStatus;
  progressFraction: number;
}

export const QURAN_JUZ_SPECS: QuranJuzSpec[] = [
  { juzNumber: 1, nameAr: 'الم', surahNumbers: [1, 2] },
  { juzNumber: 2, nameAr: 'سيقول', surahNumbers: [2] },
  { juzNumber: 3, nameAr: 'تلك الرسل', surahNumbers: [2, 3] },
  { juzNumber: 4, nameAr: 'لن تنالوا', surahNumbers: [3, 4] },
  { juzNumber: 5, nameAr: 'والمحصنات', surahNumbers: [4] },
  { juzNumber: 6, nameAr: 'لا يحب الله', surahNumbers: [4, 5] },
  { juzNumber: 7, nameAr: 'وإذا سمعوا', surahNumbers: [5, 6] },
  { juzNumber: 8, nameAr: 'ولو أننا', surahNumbers: [6, 7] },
  { juzNumber: 9, nameAr: 'قال الملأ', surahNumbers: [7, 8] },
  { juzNumber: 10, nameAr: 'واعلموا', surahNumbers: [8, 9] },
  { juzNumber: 11, nameAr: 'يعتذرون', surahNumbers: [9, 10, 11] },
  { juzNumber: 12, nameAr: 'وما من دابة', surahNumbers: [11, 12] },
  { juzNumber: 13, nameAr: 'وما أبرئ', surahNumbers: [12, 13, 14] },
  { juzNumber: 14, nameAr: 'ربما', surahNumbers: [15, 16] },
  { juzNumber: 15, nameAr: 'سبحان الذي', surahNumbers: [17, 18] },
  { juzNumber: 16, nameAr: 'قال ألم', surahNumbers: [18, 19, 20] },
  { juzNumber: 17, nameAr: 'اقترب للناس', surahNumbers: [21, 22] },
  { juzNumber: 18, nameAr: 'قد أفلح', surahNumbers: [23, 24, 25] },
  { juzNumber: 19, nameAr: 'وقال الذين', surahNumbers: [25, 26, 27] },
  { juzNumber: 20, nameAr: 'أمن خلق', surahNumbers: [27, 28, 29] },
  { juzNumber: 21, nameAr: 'اتل ما أوحي', surahNumbers: [29, 30, 31, 32, 33] },
  { juzNumber: 22, nameAr: 'ومن يقنت', surahNumbers: [33, 34, 35, 36] },
  { juzNumber: 23, nameAr: 'وما لي', surahNumbers: [36, 37, 38, 39] },
  { juzNumber: 24, nameAr: 'فمن أظلم', surahNumbers: [39, 40, 41] },
  { juzNumber: 25, nameAr: 'إليه يرد', surahNumbers: [41, 42, 43, 44, 45] },
  { juzNumber: 26, nameAr: 'حم', surahNumbers: [46, 47, 48, 49, 50, 51] },
  { juzNumber: 27, nameAr: 'قال فما خطبكم', surahNumbers: [51, 52, 53, 54, 55, 56, 57] },
  { juzNumber: 28, nameAr: 'قد سمع الله', surahNumbers: [58, 59, 60, 61, 62, 63, 64, 65, 66] },
  {
    juzNumber: 29,
    nameAr: 'تبارك الذي',
    surahNumbers: [67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77],
  },
  {
    juzNumber: 30,
    nameAr: 'عمّ',
    surahNumbers: Array.from({ length: 37 }, (_, i) => 78 + i),
  },
];

export function isSurahCompleted(surah: number, rewards: KidsRewardsState): boolean {
  const badge = rewards.surahBadges[surah];
  if (badge && badge.tier !== SurahBadgeTier.NONE) return true;
  const totalAyat = getAyahCountForSurah(surah);
  const mastered = rewards.surahMasteredCount[surah] || 0;
  return totalAyat > 0 && mastered >= totalAyat;
}

export function buildSurahJourneyPlan(
  scope: SurahJourneyScope,
  rewards: KidsRewardsState,
  selectedJuzNumber: number | null = null,
): SurahJourneyPlan {
  let orderedSurahs: number[];
  let titleEn: string;
  let titleAr: string;

  if (selectedJuzNumber !== null) {
    const spec = QURAN_JUZ_SPECS[Math.max(0, Math.min(29, selectedJuzNumber - 1))];
    orderedSurahs =
      selectedJuzNumber >= 28 ? [...spec.surahNumbers].reverse() : [...spec.surahNumbers];
    titleEn = `Juz ${spec.juzNumber} · ${spec.nameAr}`;
    titleAr = `الجزء ${spec.juzNumber} · ${spec.nameAr}`;
  } else if (scope === SurahJourneyScope.JUZ_TABARAK) {
    orderedSurahs = Array.from({ length: 11 }, (_, i) => 77 - i);
    titleEn = 'Juz 29 · Tabarak Islands';
    titleAr = 'جزر جزء تبارك (٢٩)';
  } else {
    orderedSurahs = [1, ...Array.from({ length: 37 }, (_, i) => 114 - i)];
    titleEn = "Juz 'Amma Archipelago";
    titleAr = 'أرخبيل جزء عمّ والفاتحة';
  }

  let foundNextUp = false;
  const nodes: SurahJourneyNode[] = orderedSurahs.map((surahNum, idx) => {
    const totalAyat = Math.max(1, getAyahCountForSurah(surahNum));
    const masteredAyat = Math.min(totalAyat, rewards.surahMasteredCount[surahNum] || 0);
    const rawBadge = rewards.surahBadges[surahNum];
    const badge = rawBadge && rawBadge.tier !== SurahBadgeTier.NONE ? rawBadge : null;
    const starsEarned = rewards.surahStars[surahNum] || 0;

    let status: JourneyNodeStatus;
    if (badge) {
      status = JourneyNodeStatus.COMPLETED_BADGED;
    } else if (masteredAyat >= totalAyat) {
      status = JourneyNodeStatus.COMPLETED_STARS;
    } else if (masteredAyat > 0) {
      if (!foundNextUp) foundNextUp = true;
      status = JourneyNodeStatus.IN_PROGRESS;
    } else if (!foundNextUp) {
      foundNextUp = true;
      status = JourneyNodeStatus.NEXT_UP;
    } else {
      status = JourneyNodeStatus.UPCOMING;
    }

    const isCompleted =
      status === JourneyNodeStatus.COMPLETED_BADGED || status === JourneyNodeStatus.COMPLETED_STARS;

    return {
      stepIndex: idx,
      surahNumber: surahNum,
      surahNameAr: getSurahNameAr(surahNum),
      surahNameEn: getSurahNameEn(surahNum),
      totalAyat,
      masteredAyat,
      starsEarned,
      badge,
      status,
      isCompleted,
      progressFraction: isCompleted ? 1 : Math.min(1, masteredAyat / totalAyat),
    };
  });

  const completedCount = nodes.filter((n) => n.isCompleted).length;
  const badgedCount = nodes.filter((n) => Boolean(n.badge)).length;

  const gates: JourneyMilestoneGate[] = [];
  if (scope === SurahJourneyScope.JUZ_AMMA && selectedJuzNumber === null) {
    gates.push(
      {
        id: 'gate_short_surahs',
        titleEn: 'Short Surahs Harbor',
        titleAr: 'ميناء قصار السور',
        subtitleEn: 'Complete 6 opening islands',
        subtitleAr: 'أتمّ ٦ جزر أولى',
        emoji: '⛵',
        afterStepIndex: 5,
        requiredCount: 6,
        currentCount: Math.min(completedCount, 6),
        isUnlocked: completedCount >= 6,
      },
      {
        id: 'gate_half_amma',
        titleEn: "Halfway Across Juz 'Amma",
        titleAr: 'منتصف رحلة جزء عمّ',
        subtitleEn: 'Complete 19 islands',
        subtitleAr: 'أتمّ ١٩ جزيرة',
        emoji: '🏮',
        afterStepIndex: 18,
        requiredCount: 19,
        currentCount: Math.min(completedCount, 19),
        isUnlocked: completedCount >= 19,
      },
      {
        id: 'gate_amma_crown',
        titleEn: "Juz 'Amma Crown",
        titleAr: 'تاج جزء عمّ',
        subtitleEn: 'Master all 38 islands',
        subtitleAr: 'أتمّ جميع الجزر الـ ٣٨',
        emoji: '👑',
        afterStepIndex: nodes.length - 1,
        requiredCount: nodes.length,
        currentCount: completedCount,
        isUnlocked: completedCount >= nodes.length,
      },
    );
  } else if (nodes.length >= 4) {
    gates.push({
      id: `gate_juz_finish_${selectedJuzNumber ?? scope}`,
      titleEn: 'Sea Mastery Crown',
      titleAr: 'تاج إتقان الجزء',
      subtitleEn: `Complete all ${nodes.length} islands`,
      subtitleAr: `أتمّ جميع الجزر (${nodes.length})`,
      emoji: '👑',
      afterStepIndex: nodes.length - 1,
      requiredCount: nodes.length,
      currentCount: completedCount,
      isUnlocked: completedCount >= nodes.length,
    });
  }

  const gateByStep = new Map<number, JourneyMilestoneGate[]>();
  gates.forEach((g) => {
    const list = gateByStep.get(g.afterStepIndex) || [];
    list.push(g);
    gateByStep.set(g.afterStepIndex, list);
  });

  const trailItems: SurahTrailItem[] = [];
  nodes.forEach((node) => {
    trailItems.push({ type: 'surah', key: `surah_${node.surahNumber}_${node.stepIndex}`, node });
    const stepGates = gateByStep.get(node.stepIndex);
    if (stepGates) {
      stepGates.forEach((gate) => {
        trailItems.push({ type: 'gate', key: `gate_${gate.id}`, gate });
      });
    }
  });

  const nextNode =
    nodes.find((n) => n.status === JourneyNodeStatus.IN_PROGRESS) ||
    nodes.find((n) => n.status === JourneyNodeStatus.NEXT_UP) ||
    nodes[0];

  return {
    scope,
    selectedJuzNumber,
    titleEn,
    titleAr,
    nodes,
    gates,
    trailItems,
    completedSurahCount: completedCount,
    badgedSurahCount: badgedCount,
    unlockedGateCount: gates.filter((g) => g.isUnlocked).length,
    nextRecommendedSurah: nextNode?.surahNumber ?? 1,
    progressPercent:
      nodes.length > 0 ? Math.min(100, Math.round((completedCount * 100) / nodes.length)) : 0,
  };
}

export function buildFullQuranJuzNodes(rewards: KidsRewardsState): JuzOverviewNode[] {
  const orderedSpecs = [...QURAN_JUZ_SPECS].reverse(); // 30 down to 1 (child-friendly order)
  let foundNextUp = false;

  return orderedSpecs.map((spec) => {
    const totalSurahs = spec.surahNumbers.length;
    let completedSurahs = 0;
    let badgedSurahs = 0;
    let totalStarsInJuz = 0;
    let bestTier = SurahBadgeTier.NONE;

    spec.surahNumbers.forEach((s) => {
      if (isSurahCompleted(s, rewards)) completedSurahs += 1;
      const badge = rewards.surahBadges[s];
      if (badge && badge.tier !== SurahBadgeTier.NONE) {
        badgedSurahs += 1;
        if (SURAH_BADGE_META[badge.tier].order > SURAH_BADGE_META[bestTier].order) {
          bestTier = badge.tier;
        }
      }
      totalStarsInJuz += rewards.surahStars[s] || 0;
    });

    let status: JourneyNodeStatus;
    if (badgedSurahs >= totalSurahs && totalSurahs > 0) {
      status = JourneyNodeStatus.COMPLETED_BADGED;
    } else if (completedSurahs >= totalSurahs && totalSurahs > 0) {
      status = JourneyNodeStatus.COMPLETED_STARS;
    } else if (completedSurahs > 0 || totalStarsInJuz > 0) {
      if (!foundNextUp) foundNextUp = true;
      status = JourneyNodeStatus.IN_PROGRESS;
    } else if (!foundNextUp) {
      foundNextUp = true;
      status = JourneyNodeStatus.NEXT_UP;
    } else {
      status = JourneyNodeStatus.UPCOMING;
    }

    return {
      juzSpec: spec,
      completedSurahs,
      badgedSurahs,
      totalSurahs,
      totalStarsInJuz,
      bestTierInJuz: bestTier,
      status,
      progressFraction: totalSurahs > 0 ? Math.min(1, completedSurahs / totalSurahs) : 0,
    };
  });
}
