export enum RevealMode {
  FULL_AYAH = 'FULL_AYAH',
  WORD_BY_WORD = 'WORD_BY_WORD',
  WORD_WINDOW = 'WORD_WINDOW',
  SINGLE_WORD = 'SINGLE_WORD',
  SINGLE_WORD_TAJWEED = 'SINGLE_WORD_TAJWEED',
}

export enum TasmeeStage {
  IDLE = 'IDLE',
  READY = 'READY',
  DOWNLOADING_MODELS = 'DOWNLOADING_MODELS',
  WARMING_UP = 'WARMING_UP',
  LISTENING = 'LISTENING',
  ERROR = 'ERROR',
}

export enum ClassroomStage {
  IDLE = 'IDLE',
  DOWNLOADING_MODELS = 'DOWNLOADING_MODELS',
  QARI_RECITING = 'QARI_RECITING',
  KIDS_REPEATING = 'KIDS_REPEATING',
  CHILD_RECITING = 'CHILD_RECITING',
  TASMEE_STREAMING = 'TASMEE_STREAMING',
  SCORING = 'SCORING',
  TURN_PASSED = 'TURN_PASSED',
  TURN_RETRY = 'TURN_RETRY',
}

export enum KidsPracticeMode {
  LISTEN_AND_REPEAT = 'LISTEN_AND_REPEAT',
  RECITE_AND_REVEAL = 'RECITE_AND_REVEAL',
}

export enum KidsLessonLaunchMode {
  LISTEN_AND_REPEAT = 'LISTEN_AND_REPEAT',
  RECITE_NOW = 'RECITE_NOW',
}

export enum KidsModeTab {
  ISLANDS = 'ISLANDS',
  REWARDS = 'REWARDS',
  MY_SPACE = 'MY_SPACE',
}

export enum KidsDifficultyLevel {
  EASY = 'EASY', // 70%
  MEDIUM = 'MEDIUM', // 80%
  STRICT = 'STRICT', // 90%
}

export const DIFFICULTY_THRESHOLDS: Record<
  KidsDifficultyLevel,
  { passPercent: number; minWordAccuracy: number; labelEn: string; labelAr: string }
> = {
  [KidsDifficultyLevel.EASY]: {
    passPercent: 70,
    minWordAccuracy: 0.65,
    labelEn: '70% Easy',
    labelAr: '٧٠٪ سهل',
  },
  [KidsDifficultyLevel.MEDIUM]: {
    passPercent: 80,
    minWordAccuracy: 0.75,
    labelEn: '80% Standard',
    labelAr: '٨٠٪ قياسي',
  },
  [KidsDifficultyLevel.STRICT]: {
    passPercent: 90,
    minWordAccuracy: 0.85,
    labelEn: '90% Mastery',
    labelAr: '٩٠٪ إتقان',
  },
};

export enum WordGradeStatus {
  PENDING = 'PENDING',
  ACTIVE_PLAYBACK = 'ACTIVE_PLAYBACK',
  CORRECT = 'CORRECT',
  TASHKEEL_ERROR = 'TASHKEEL_ERROR',
  WORD_ERROR = 'WORD_ERROR',
  MISSING = 'MISSING',
}

export interface WordGrade {
  wordIndexInTurn: number;
  mushafWordPosition: number;
  uthmaniWord: string;
  normalizedWord: string;
  status: WordGradeStatus;
  tokenConfidence: number;
  matchedHypWord: string | null;
}

export interface TurnEvaluationResult {
  surah: number;
  ayah: number;
  turnIndex: number;
  totalTurns: number;
  scorePercent: number;
  wordAccuracy: number;
  tashkeelAccuracy: number;
  confidenceScore: number;
  passed: boolean;
  noSpeechDetected: boolean;
  decodedTranscript: string;
  wordGrades: WordGrade[];
}

export interface OfflineGradingOutcome {
  evaluation: TurnEvaluationResult;
  starsEarned: number;
  missedWordIndices: number[];
  tashkeelHintWordIndices: number[];
}

export interface TurnSpec {
  turnIndex: number;
  totalTurns: number;
  wordStartIdx: number;
  wordEndIdx: number;
  qariStartSec: number;
  qariEndSec: number;
  kidsStartSec: number;
  kidsEndSec: number;
  contiguousPlayback: boolean;
  cutReason: string;
  uthmaniWords: string[];
  normalizedWords: string[];
  qariOnnxWords: string[];
  tokenIds: number[];
}

export interface TeacherVerseSpec {
  surah: number;
  ayah: number;
  surahNameAr: string;
  uthmaniFull: string;
  audioFile: string;
  audioUrl: string;
  fileDurationSec: number;
  totalTurns: number;
  nextSurah: number | null;
  nextAyah: number | null;
  turns: TurnSpec[];
}

export interface TeacherQariInfo {
  id: 'husary_muallim' | 'minshawi_teacher';
  nameEn: string;
  nameAr: string;
  isDefault: boolean;
  isStopReference: boolean;
  hasChildrenRepeat: boolean;
  streamBaseUrl: string;
  fullJsonFileName: string;
  bundledJuz30Path: string;
}

export const TEACHER_QARIS: Record<'husary_muallim' | 'minshawi_teacher', TeacherQariInfo> = {
  husary_muallim: {
    id: 'husary_muallim',
    nameEn: 'Mahmoud Khalil Al-Husary (Muallim)',
    nameAr: 'محمود خليل الحصري (المعلم)',
    isDefault: true,
    isStopReference: true,
    hasChildrenRepeat: false,
    streamBaseUrl: 'https://everyayah.com/data/Husary_Muallim_128kbps/',
    fullJsonFileName: 'husary_muallim_full.json',
    bundledJuz30Path: '/quran-teacher/husary_muallim_juz30.json',
  },
  minshawi_teacher: {
    id: 'minshawi_teacher',
    nameEn: 'Mohamed Siddiq Al-Minshawi (Teacher with Children)',
    nameAr: 'محمد صديق المنشاوي (المعلم مع الأطفال)',
    isDefault: false,
    isStopReference: false,
    hasChildrenRepeat: true,
    streamBaseUrl: 'https://everyayah.com/data/Minshawy_Teacher_128kbps/',
    fullJsonFileName: 'minshawi_teacher_full.json',
    bundledJuz30Path: '/quran-teacher/minshawi_teacher_juz30.json',
  },
};

export type TeacherQariId = keyof typeof TEACHER_QARIS;

export enum SurahBadgeTier {
  NONE = 'NONE',
  SILVER = 'SILVER',
  GOLD = 'GOLD',
  DIAMOND = 'DIAMOND',
}

export const SURAH_BADGE_META: Record<
  SurahBadgeTier,
  { minAccuracyPercent: number; titleEn: string; titleAr: string; emoji: string; order: number }
> = {
  [SurahBadgeTier.NONE]: {
    minAccuracyPercent: 0,
    titleEn: 'Keep Practicing',
    titleAr: 'واصل التدريب',
    emoji: '📖',
    order: 0,
  },
  [SurahBadgeTier.SILVER]: {
    minAccuracyPercent: 80,
    titleEn: 'Silver Crescent',
    titleAr: 'الهلال الفضي',
    emoji: '🥈',
    order: 1,
  },
  [SurahBadgeTier.GOLD]: {
    minAccuracyPercent: 90,
    titleEn: 'Golden Lantern',
    titleAr: 'الفانوس الذهبي',
    emoji: '🥇',
    order: 2,
  },
  [SurahBadgeTier.DIAMOND]: {
    minAccuracyPercent: 97,
    titleEn: 'Diamond Hafiz',
    titleAr: 'تاج الألماس',
    emoji: '💎',
    order: 3,
  },
};

export interface SurahCompletionBadge {
  surah: number;
  surahNameAr: string;
  tier: SurahBadgeTier;
  bestAccuracyPercent: number;
  completionsCount: number;
  earnedAtMillis: number;
}

export interface KidsLearnerRankInfo {
  id: string;
  minSurahBadges: number;
  titleEn: string;
  titleAr: string;
  emoji: string;
}

export const KIDS_LEARNER_RANKS: KidsLearnerRankInfo[] = [
  {
    id: 'LITTLE_SPROUT',
    minSurahBadges: 0,
    titleEn: 'Little Sprout',
    titleAr: 'برعم القرآن',
    emoji: '🌱',
  },
  {
    id: 'SHINING_RECITER',
    minSurahBadges: 1,
    titleEn: 'Shining Reciter',
    titleAr: 'القارئ المشرق',
    emoji: '⭐',
  },
  {
    id: 'GOLDEN_LANTERN',
    minSurahBadges: 3,
    titleEn: 'Golden Lantern',
    titleAr: 'حامل النور',
    emoji: '🏮',
  },
  {
    id: 'SURAH_CHAMPION',
    minSurahBadges: 7,
    titleEn: 'Surah Champion',
    titleAr: 'بطل السور',
    emoji: '🏅',
  },
  {
    id: 'MASTER_HAFIZ',
    minSurahBadges: 15,
    titleEn: 'Master Hafiz',
    titleAr: 'الحافظ المتقن',
    emoji: '👑',
  },
];

export interface KidsBadge {
  id: string;
  titleEn: string;
  titleAr: string;
  emoji: string;
  descriptionEn: string;
  descriptionAr: string;
  isUnlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
}

export interface KidsRewardsState {
  totalStars: number;
  streakDays: number;
  lastPracticeDay: string;
  ayahStars: Record<string, number>; // "surah:ayah" -> 1..3
  surahStars: Record<number, number>;
  surahMasteredCount: Record<number, number>;
  learnerName: string;
  surahBadges: Record<number, SurahCompletionBadge>;
  milestoneBadges: KidsBadge[];
}

export enum SurahJourneyScope {
  JUZ_AMMA = 'JUZ_AMMA',
  JUZ_TABARAK = 'JUZ_TABARAK',
  FULL_QURAN = 'FULL_QURAN',
}

export enum JourneyNodeStatus {
  COMPLETED_BADGED = 'COMPLETED_BADGED',
  COMPLETED_STARS = 'COMPLETED_STARS',
  IN_PROGRESS = 'IN_PROGRESS',
  NEXT_UP = 'NEXT_UP',
  UPCOMING = 'UPCOMING',
}

export interface DifficultWordRecord {
  surah: number;
  ayah: number;
  mushafWordPosition: number;
  uthmaniWord: string;
  normalizedWord: string;
  wordErrorCount: number;
  missingCount: number;
  tashkeelErrorCount: number;
  totalAttempts: number;
  correctCount: number;
  lastMatchedHypWord: string | null;
  lastPracticedAtMs: number;
}

export interface AyahAnalysisSummary {
  surah: number;
  ayah: number;
  attemptCount: number;
  passCount: number;
  lastScorePercent: number;
  bestScorePercent: number;
  avgScorePercent: number;
  mistakeCount: number;
}

export interface SurahAnalysisSummary {
  surah: number;
  surahNameAr: string;
  practicedAyahCount: number;
  totalAttempts: number;
  avgAccuracyPercent: number;
  totalMistakes: number;
  wordErrorTotal: number;
  missingTotal: number;
  tashkeelErrorTotal: number;
  difficultWords: DifficultWordRecord[];
  ayahSummaries: AyahAnalysisSummary[];
}

export enum FlashcardType {
  QURAN = 'QURAN',
  TEXT = 'TEXT',
}

export enum FlashcardRating {
  REPEAT = 'REPEAT',
  HARD = 'HARD',
  GOOD = 'GOOD',
}

export interface MemoryFlashcard {
  id: string;
  fromSura: number;
  fromAyah: number;
  toSura: number;
  toAyah: number;
  firstAyahCue: string;
  lastAyahCue: string;
  stepIndex: number;
  reviewCount: number;
  nextReviewTimeMillis: number;
  createdAtMillis: number;
  lastReviewedAtMillis: number;
  lastRating: FlashcardRating | null;
  cardType: FlashcardType;
  customTitle: string;
  fullText: string;
  hintWordCount: number;
  fastRevealMode: boolean;
}

export interface MemorizationRange {
  startVerseKey: string; // "sura:ayah"
  endVerseKey: string;
  targetRepetitions: number; // -1 = unlimited
  completedRepetitions: number;
}

export interface AssetDownloadProgress {
  fileName: string;
  label: string;
  loadedBytes: number;
  totalBytes: number;
  overallPercent: number;
}

export interface KidsReturnEvent {
  eventId: number;
  surah: number;
  ayah: number;
  surahNameAr: string;
  starsEarnedThisSession: number;
  badgeTierEarned: SurahBadgeTier;
  timestampMs: number;
}
