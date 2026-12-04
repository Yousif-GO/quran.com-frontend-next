import { describe, expect, it } from 'vitest';

import {
  buildSlaneyMelFilterbank,
  CausalWelfordOnlineNormalizer,
  parseStreamingAsrConfig,
  preprocessBatchUtterance,
  SAMPLE_RATE,
  StreamingMelFeatureExtractor,
} from '@/quranai/asr/melPreprocessor';
import {
  computeStarsFromGrade,
  evaluateTurn,
  findTashkeelMismatch,
  gradeDecodedWords,
  greedyCtcDecode,
  greedyCtcDecodeWithConfidences,
  matchesPhoneticRasm,
  parseVocabBundle,
  phoneticRasm,
} from '@/quranai/asr/quranRecitationGrader';
import {
  AyahRevealSpec,
  computeNextRevealedCount,
  evaluateCrossAyahContinuation,
} from '@/quranai/asr/tasmeeMatcher';
import { concatPcmChunks } from '@/quranai/audio/micRecorder';
import {
  buildFullQuranJuzNodes,
  buildSurahJourneyPlan,
  QURAN_JUZ_SPECS,
} from '@/quranai/stores/surahJourney';
import {
  ALL_TAJWEED_PAGES,
  buildOfflinePagesLookupForChapter,
  buildOfflinePagesLookupForPage,
  getJuzForMadaniPage,
  getMadaniPageBounds,
  getMadaniPageForSurahAyah,
  JUZ_AMMA_TAJWEED_PAGES,
  JUZ_TABARAK_TAJWEED_PAGES,
} from '@/quranai/tajweed/madaniPageIndex';
import {
  decidePostGradeTransition,
  decideReciteOnlyCompletionTransition,
} from '@/quranai/teacher/lessonFlow';
import {
  computeNextTasmeeStep,
  computeTasmeeRouteNavigationTarget,
  resolveActiveReaderCoords,
} from '@/quranai/teacher/tasmeeNavigation';
import { buildMistakeTailTurn, sanitizeTurns } from '@/quranai/teacher/teacherRepository';
import {
  KidsRewardsState,
  RevealMode,
  SurahBadgeTier,
  SurahJourneyScope,
  TasmeeStage,
  TurnSpec,
  WordGradeStatus,
} from '@/quranai/types';
import DEFAULT_SETTINGS from '@/redux/defaultSettings/defaultSettings';
import arSettings from '@/redux/defaultSettings/locales/ar';
import enSettings from '@/redux/defaultSettings/locales/en';
import urSettings from '@/redux/defaultSettings/locales/ur';
import migrations from '@/redux/migrations';
import memorizationReducer, {
  isVerseInsideRange,
  openTasmeeReady,
  revealWordOnTap,
  setHiddenModeEnabled,
  setRevealMode,
  setWordWindowSize,
} from '@/redux/slices/QuranReader/memorization';
import ThemeType from '@/redux/types/ThemeType';
import { QuranFont, QuranReaderDataType, ReadingPreference } from '@/types/QuranReader';

describe('QuranAI.live On-Device ASR & Memorization Engine', () => {
  it('builds valid 80x257 Slaney Mel filterbank and normalizes speech with Bessel CMVN', () => {
    const basis = buildSlaneyMelFilterbank();
    expect(basis).toHaveLength(80);
    expect(basis[0]).toHaveLength(257);

    // Silence must be rejected as no_speech
    const silence = new Float32Array(SAMPLE_RATE);
    expect(preprocessBatchUtterance(silence).kind).toBe('no_speech');

    // Synthetic voiced sine burst must extract normalized 80-mel frames
    const tone = new Float32Array(SAMPLE_RATE);
    for (let i = 0; i < tone.length; i += 1) {
      tone[i] = 0.25 * Math.sin((2 * Math.PI * 320 * i) / SAMPLE_RATE);
    }
    const res = preprocessBatchUtterance(tone);
    expect(res.kind).toBe('mel');
    if (res.kind === 'mel') {
      expect(res.numFrames).toBeGreaterThan(80);
      expect(res.features.length).toBe(80 * res.numFrames);
      // Verify mean ~ 0 on mel bin 10
      let sum = 0;
      for (let t = 0; t < res.numFrames; t += 1) {
        sum += res.features[10 * res.numFrames + t];
      }
      expect(Math.abs(sum / res.numFrames)).toBeLessThan(1e-3);
    }
  });

  it('extracts causal streaming mel windows with 9-frame pre-encode cache', () => {
    const cfg = parseStreamingAsrConfig({
      blank_id: 1024,
      chunk_ms: 560,
      cache_shapes: { pre_encode_mel_cache_frames: 9, drop_extra_pre_encoded: 2 },
    });
    const norm = new CausalWelfordOnlineNormalizer(80, cfg.welfordPriorCount);
    const extractor = new StreamingMelFeatureExtractor();
    const chunk = new Float32Array(Math.round((SAMPLE_RATE * 560) / 1000));
    for (let i = 0; i < chunk.length; i += 1) {
      chunk[i] = 0.15 * Math.sin((2 * Math.PI * 240 * i) / SAMPLE_RATE);
    }
    const out = extractor.extractCausalWindowWithPreEncodeCache(
      chunk,
      norm,
      cfg.preEncodeMelCacheFrames,
    );
    expect(out.newFrames).toBeGreaterThan(40);
    expect(out.totalFrames).toBe(out.newFrames + 9);
    expect(out.features.length).toBe(80 * out.totalFrames);
  });

  it('decodes greedy CTC sequences and enforces strict Makharij & Tashkeel grading', () => {
    const vocabBundle = parseVocabBundle({ '▁بِسْمِ': 1, '▁اللَّهِ': 2, '<blk>': 1024 });
    expect(vocabBundle.blankId).toBe(1024);

    const f0 = new Float32Array(1025).fill(-10);
    f0[1] = -0.1;
    const f1 = new Float32Array(1025).fill(-10);
    f1[1] = -0.1; // duplicate -> collapse
    const f2 = new Float32Array(1025).fill(-10);
    f2[1024] = -0.1; // blank -> drop
    const f3 = new Float32Array(1025).fill(-10);
    f3[2] = -0.1;
    expect(greedyCtcDecode([f0, f1, f2, f3], vocabBundle.ctcTokens, 1024)).toEqual([
      'بِسْمِ',
      'اللَّهِ',
    ]);

    // Makharij errors on short words MUST NOT pass Rasm matching
    expect(matchesPhoneticRasm('سراط', 'صِرَاطَ')).toBe(false);
    expect(matchesPhoneticRasm('الدالين', 'الضَّالِّينَ')).toBe(false);
    expect(matchesPhoneticRasm('صِرَاطَ', 'صِرَاطَ')).toBe(true);
    expect(phoneticRasm('الْحَمْدُ')).toBe('لحمد');

    // Harakah/Tashkeel conflict detected cleanly
    expect(findTashkeelMismatch('الْحَمْدَ', 'الْحَمْدُ')).toBe(true);
    expect(findTashkeelMismatch('الْحَمْدُ', 'الْحَمْدُ')).toBe(false);

    const turn: TurnSpec = {
      turnIndex: 0,
      totalTurns: 1,
      wordStartIdx: 0,
      wordEndIdx: 2,
      qariStartSec: 0,
      qariEndSec: 3,
      kidsStartSec: 3,
      kidsEndSec: 6,
      contiguousPlayback: true,
      cutReason: 'end',
      uthmaniWords: ['الْحَمْدُ', 'لِلَّهِ', 'رَبِّ'],
      normalizedWords: ['الْحَمْدُ', 'لِلَّهِ', 'رَبِّ'],
      qariOnnxWords: ['الْحَمْدُ', 'لِلَّهِ', 'رَبِّ'],
      tokenIds: [],
    };

    const perfect = gradeDecodedWords(
      1,
      2,
      turn,
      ['الْحَمْدُ', 'لِلَّهِ', 'رَبِّ'],
      Float32Array.from([0.96, 0.95, 0.94]),
    );
    expect(perfect.passed).toBe(true);
    expect(perfect.scorePercent).toBeGreaterThanOrEqual(95);
    expect(computeStarsFromGrade(perfect)).toBe(3);

    const tashkeelSlip = gradeDecodedWords(
      1,
      2,
      turn,
      ['الْحَمْدَ', 'لِلَّهِ', 'رَبِّ'],
      Float32Array.from([0.9, 0.9, 0.9]),
    );
    expect(tashkeelSlip.wordGrades[0].status).toBe(WordGradeStatus.TASHKEEL_ERROR);
  });

  it('unlocks Live Tasmee words monotonically with Basmalah skip, Wasl merge, catch-up & cross-ayah continuation', () => {
    const spec: AyahRevealSpec = {
      surah: 2,
      ayah: 1,
      uthmaniWords: ['إِنَّ', 'ٱلَّذِينَ', 'كَفَرُوا۟', 'سَوَآءٌ', 'عَلَيْهِمْ'],
      normalizedWords: ['إِنَّ', 'الَّذِينَ', 'كَفَرُوا', 'سَوَاءٌ', 'عَلَيْهِمْ'],
      qariOnnxWords: ['إِنَّ', 'الَّذِينَ', 'كَفَرُوا', 'سَوَاءٌ', 'عَلَيْهِمْ'],
    };

    // Leading Basmalah skipped on Ayah 1 + merged Wasl token unlocks 2 words at once
    const afterWasl = computeNextRevealedCount(spec, 0, [
      'بسم',
      'الله',
      'الرحمن',
      'الرحيم',
      'إنالذين',
    ]);
    expect(afterWasl).toBe(2);

    // Skip-ahead recovery catches up if word 2 was missed and word 3 was heard
    const afterSkip = computeNextRevealedCount(spec, 2, ['إنالذين', 'سواء']);
    expect(afterSkip).toBe(4);

    // Cross-ayah continuation detects start of next Ayah when 1 word remains
    const nextSpec: AyahRevealSpec = {
      surah: 2,
      ayah: 2,
      uthmaniWords: ['خَتَمَ', 'ٱللَّهُ', 'عَلَىٰ', 'قُلُوبِهِمْ'],
      normalizedWords: ['خَتَمَ', 'اللَّهُ', 'عَلَى', 'قُلُوبِهِمْ'],
      qariOnnxWords: ['خَتَمَ', 'اللَّهُ', 'عَلَى', 'قُلُوبِهِمْ'],
    };
    const carry = evaluateCrossAyahContinuation(spec, 4, nextSpec, ['سواء', 'ختم', 'الله']);
    expect(carry).toBe(2);
  });

  it('builds 30-Juz Archipelago plans and slices Repeat-From-First-Mistake turns cleanly', () => {
    expect(QURAN_JUZ_SPECS).toHaveLength(30);
    const emptyRewards: KidsRewardsState = {
      totalStars: 0,
      streakDays: 0,
      lastPracticeDay: '',
      ayahStars: {},
      surahStars: {},
      surahMasteredCount: { 1: 7 },
      learnerName: '',
      surahBadges: {
        1: {
          surah: 1,
          surahNameAr: 'الفاتحة',
          tier: SurahBadgeTier.DIAMOND,
          bestAccuracyPercent: 98,
          completionsCount: 1,
          earnedAtMillis: Date.now(),
        },
      },
      milestoneBadges: [],
    };
    const ammaPlan = buildSurahJourneyPlan(SurahJourneyScope.JUZ_AMMA, emptyRewards);
    expect(ammaPlan.nodes).toHaveLength(38);
    expect(ammaPlan.nodes[0].surahNumber).toBe(1);
    expect(ammaPlan.nodes[1].surahNumber).toBe(114);
    expect(ammaPlan.completedSurahCount).toBe(1);
    expect(ammaPlan.nextRecommendedSurah).toBe(114);

    const juzNodes = buildFullQuranJuzNodes(emptyRewards);
    expect(juzNodes).toHaveLength(30);
    expect(juzNodes[0].juzSpec.juzNumber).toBe(30);

    const rawTurns: TurnSpec[] = [
      {
        turnIndex: 0,
        totalTurns: 1,
        wordStartIdx: 0,
        wordEndIdx: 3,
        qariStartSec: 1.0,
        qariEndSec: 5.0,
        kidsStartSec: 5.0,
        kidsEndSec: 9.0,
        contiguousPlayback: true,
        cutReason: 'end',
        uthmaniWords: ['w0', 'w1', 'w2', 'w3'],
        normalizedWords: ['w0', 'w1', 'w2', 'w3'],
        qariOnnxWords: ['w0', 'w1', 'w2', 'w3'],
        tokenIds: [],
      },
    ];
    const sanitized = sanitizeTurns(rawTurns, 9.0);
    const tail = buildMistakeTailTurn(sanitized[0], 2);
    expect(tail.uthmaniWords).toEqual(['w2', 'w3']);
    expect(tail.wordStartIdx).toBe(2);
    expect(tail.qariStartSec).toBeGreaterThan(2.5);
  });

  it('handles all 5 Normal Mode Reveal Modes and arms Tasmee in READY state', () => {
    let state = memorizationReducer(undefined, setHiddenModeEnabled(true));
    state = memorizationReducer(state, setRevealMode(RevealMode.WORD_WINDOW));
    state = memorizationReducer(state, setWordWindowSize(2));
    state = memorizationReducer(
      state,
      revealWordOnTap({ verseKey: '1:2', position: 4, totalWordsInVerse: 6 }),
    );
    expect(state.revealedWords['1:2']).toEqual([2, 3, 4]);

    state = memorizationReducer(state, setRevealMode(RevealMode.SINGLE_WORD_TAJWEED));
    state = memorizationReducer(
      state,
      revealWordOnTap({ verseKey: '1:2', position: 3, totalWordsInVerse: 6 }),
    );
    expect(state.revealedWords['1:2']).toEqual([3]);
    expect(state.singleActiveWord).toEqual({ verseKey: '1:2', position: 3 });

    state = memorizationReducer(state, openTasmeeReady({ surah: 112, ayah: 1 }));
    expect(state.tasmee.isEnabled).toBe(true);
    expect(state.tasmee.stage).toBe(TasmeeStage.READY);
    expect(state.isHiddenModeEnabled).toBe(true);

    expect(
      isVerseInsideRange('2:5', {
        startVerseKey: '2:1',
        endVerseKey: '2:7',
        targetRepetitions: 3,
        completedRepetitions: 0,
      }),
    ).toBe(true);
    expect(
      isVerseInsideRange('2:8', {
        startVerseKey: '2:1',
        endVerseKey: '2:7',
        targetRepetitions: 3,
        completedRepetitions: 0,
      }),
    ).toBe(false);
  });

  it('resolves exact Madani 604-page offline lookup and defaults to Tajweed V4 + Full Page + Light theme', () => {
    expect(getMadaniPageForSurahAyah(1, 1)).toBe(1);
    expect(getMadaniPageForSurahAyah(2, 1)).toBe(2);
    expect(getMadaniPageForSurahAyah(2, 6)).toBe(3);
    expect(getMadaniPageForSurahAyah(112, 1)).toBe(604);
    expect(getMadaniPageForSurahAyah(114, 6)).toBe(604);

    expect(getJuzForMadaniPage(1)).toBe(1);
    expect(getJuzForMadaniPage(582)).toBe(30);
    expect(getJuzForMadaniPage(604)).toBe(30);

    expect(getMadaniPageBounds(1)).toEqual({ from: '1:1', to: '1:7' });
    expect(getMadaniPageBounds(604)).toEqual({ from: '112:1', to: '114:6' });

    const fatihaLookup = buildOfflinePagesLookupForChapter(1);
    expect(fatihaLookup.totalPage).toBe(1);
    expect(fatihaLookup.pages['1']).toMatchObject({ from: '1:1', to: '1:7' });

    const ikhlasLookup = buildOfflinePagesLookupForChapter(112);
    expect(ikhlasLookup.totalPage).toBe(1);
    expect(ikhlasLookup.pages['604']).toMatchObject({ from: '112:1', to: '112:4' });

    const page604Lookup = buildOfflinePagesLookupForPage(604);
    expect(page604Lookup.lookupRange).toEqual({ from: '112:1', to: '114:6' });

    expect(JUZ_AMMA_TAJWEED_PAGES).toHaveLength(24);
    expect(JUZ_TABARAK_TAJWEED_PAGES).toHaveLength(20);
    expect(ALL_TAJWEED_PAGES).toHaveLength(604);

    // Verify Tajweed V4 + Full-Page Reading + Light Background defaults across locales
    [DEFAULT_SETTINGS, arSettings, enSettings, urSettings].forEach((cfg) => {
      expect(cfg.quranReaderStyles.quranFont).toBe(QuranFont.TajweedV4);
      expect(cfg.quranReaderStyles.showTajweedRules).toBe(true);
      expect(cfg.readingPreferences.readingPreference).toBe(ReadingPreference.Reading);
      expect(cfg.theme.type).toBe(ThemeType.Light);
    });

    // Verify migration 49 upgrades returning users cleanly to Tajweed V4 + Full-Page + Light
    const migrated = migrations[49]({
      quranReaderStyles: { quranFont: QuranFont.MadaniV1 },
      readingPreferences: { readingPreference: ReadingPreference.Translation },
      theme: { type: ThemeType.Auto },
      fundraisingBanner: { isHomepageBannerVisible: true },
    });
    expect(migrated.quranReaderStyles.quranFont).toBe(QuranFont.TajweedV4);
    expect(migrated.readingPreferences.readingPreference).toBe(ReadingPreference.Reading);
    expect(migrated.theme.type).toBe(ThemeType.Light);
    expect(migrated.fundraisingBanner.isHomepageBannerVisible).toBe(false);
  });

  it('auto-plays next Ayah/turn on pass and auto-repeats turn or mistake tail on failed score', () => {
    const turn: TurnSpec = {
      turnIndex: 0,
      totalTurns: 1,
      wordStartIdx: 0,
      wordEndIdx: 2,
      qariStartSec: 0,
      qariEndSec: 4,
      kidsStartSec: 4,
      kidsEndSec: 8,
      contiguousPlayback: true,
      cutReason: 'end',
      uthmaniWords: ['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَٰنِ'],
      normalizedWords: ['بسم', 'الله', 'الرحمن'],
      qariOnnxWords: ['بِسْمِ', 'اللَّهِ', 'الرَّحْمَٰنِ'],
      tokenIds: [],
    };
    const passedOutcome = {
      evaluation: {
        surah: 1,
        ayah: 1,
        turnIndex: 0,
        totalTurns: 1,
        scorePercent: 95,
        wordAccuracy: 1,
        tashkeelAccuracy: 0.95,
        confidenceScore: 0.95,
        passed: true,
        noSpeechDetected: false,
        decodedTranscript: 'بسم الله الرحمن',
        wordGrades: [],
      },
      starsEarned: 3,
      missedWordIndices: [],
      tashkeelHintWordIndices: [],
    };
    const failedOutcome = {
      evaluation: {
        surah: 1,
        ayah: 1,
        turnIndex: 0,
        totalTurns: 1,
        scorePercent: 50,
        wordAccuracy: 0.5,
        tashkeelAccuracy: 0.5,
        confidenceScore: 0.5,
        passed: false,
        noSpeechDetected: false,
        decodedTranscript: 'بسم',
        wordGrades: [],
      },
      starsEarned: 0,
      missedWordIndices: [1],
      tashkeelHintWordIndices: [],
    };

    // Passed Ayah -> auto-plays Next Ayah
    const nextAyah = decidePostGradeTransition({
      outcome: passedOutcome,
      turnGraded: turn,
      turnIndex: 0,
      totalTurns: 1,
      ayah: 1,
      maxAyah: 7,
      ayahRepeatDone: 0,
      ayahRepeatTarget: 1,
      surahRepeatDone: 0,
      surahRepeatTarget: 1,
      autoNextEnabled: true,
      repeatFromFirstMistakeOnly: true,
    });
    expect(nextAyah).toMatchObject({ kind: 'NEXT_AYAH', nextAyah: 2, autoPlay: true });

    // Passed multi-turn phrase -> auto-plays Next Turn
    const nextTurn = decidePostGradeTransition({
      outcome: passedOutcome,
      turnGraded: turn,
      turnIndex: 0,
      totalTurns: 2,
      ayah: 2,
      maxAyah: 7,
      ayahRepeatDone: 0,
      ayahRepeatTarget: 1,
      surahRepeatDone: 0,
      surahRepeatTarget: 1,
      autoNextEnabled: true,
      repeatFromFirstMistakeOnly: true,
    });
    expect(nextTurn).toMatchObject({ kind: 'NEXT_TURN', nextTurnIndex: 1, autoPlay: true });

    // Passed Ayah with repeat target > 1 -> auto-repeats same Ayah
    const repeatAyah = decidePostGradeTransition({
      outcome: passedOutcome,
      turnGraded: turn,
      turnIndex: 0,
      totalTurns: 1,
      ayah: 1,
      maxAyah: 7,
      ayahRepeatDone: 0,
      ayahRepeatTarget: 3,
      surahRepeatDone: 0,
      surahRepeatTarget: 1,
      autoNextEnabled: true,
      repeatFromFirstMistakeOnly: true,
    });
    expect(repeatAyah).toMatchObject({
      kind: 'REPEAT_AYAH',
      nextAyahRepeatDone: 1,
      autoPlay: true,
    });

    // Failed score with repeatFromFirstMistakeOnly=true -> auto-repeats sliced mistake tail
    const retryTail = decidePostGradeTransition({
      outcome: failedOutcome,
      turnGraded: turn,
      turnIndex: 0,
      totalTurns: 1,
      ayah: 1,
      maxAyah: 7,
      ayahRepeatDone: 0,
      ayahRepeatTarget: 1,
      surahRepeatDone: 0,
      surahRepeatTarget: 1,
      autoNextEnabled: true,
      repeatFromFirstMistakeOnly: true,
    });
    expect(retryTail.kind).toBe('AUTO_RETRY');
    if (retryTail.kind === 'AUTO_RETRY') {
      expect(retryTail.autoPlay).toBe(true);
      expect(retryTail.isMistakeTailRetry).toBe(true);
      expect(retryTail.retryTurn.wordStartIdx).toBe(1);
    }

    // Failed score with repeatFromFirstMistakeOnly=false -> auto-repeats full turn
    const retryFull = decidePostGradeTransition({
      outcome: failedOutcome,
      turnGraded: turn,
      turnIndex: 0,
      totalTurns: 1,
      ayah: 1,
      maxAyah: 7,
      ayahRepeatDone: 0,
      ayahRepeatTarget: 1,
      surahRepeatDone: 0,
      surahRepeatTarget: 1,
      autoNextEnabled: true,
      repeatFromFirstMistakeOnly: false,
    });
    expect(retryFull.kind).toBe('AUTO_RETRY');
    if (retryFull.kind === 'AUTO_RETRY') {
      expect(retryFull.autoPlay).toBe(true);
      expect(retryFull.isMistakeTailRetry).toBe(false);
      expect(retryFull.retryTurn.wordStartIdx).toBe(0);
    }

    // Final Ayah passed -> Surah Completed celebration
    const done = decidePostGradeTransition({
      outcome: passedOutcome,
      turnGraded: turn,
      turnIndex: 0,
      totalTurns: 1,
      ayah: 7,
      maxAyah: 7,
      ayahRepeatDone: 0,
      ayahRepeatTarget: 1,
      surahRepeatDone: 0,
      surahRepeatTarget: 1,
      autoNextEnabled: true,
      repeatFromFirstMistakeOnly: true,
    });
    expect(done).toEqual({ kind: 'SURAH_COMPLETED' });

    // Mistake on Al-Fatiha Ayah 4 stays on Ayah 4's exact turn (never jumps to Ayah 1)
    const fatihaAyah4Turn: TurnSpec = {
      ...turn,
      qariStartSec: 0.14,
      qariEndSec: 3.06,
      uthmaniWords: ['مَٰلِكِ', 'يَوۡمِ', 'ٱلدِّينِ'],
      normalizedWords: ['مالك', 'يوم', 'الدين'],
      qariOnnxWords: ['مَالِكِ', 'يَوْمِ', 'الدِّينِ'],
    };
    const retryAyah4 = decidePostGradeTransition({
      outcome: {
        ...failedOutcome,
        evaluation: { ...failedOutcome.evaluation, surah: 1, ayah: 4 },
        missedWordIndices: [0],
      },
      turnGraded: fatihaAyah4Turn,
      turnIndex: 0,
      totalTurns: 1,
      ayah: 4,
      maxAyah: 7,
      ayahRepeatDone: 0,
      ayahRepeatTarget: 1,
      surahRepeatDone: 0,
      surahRepeatTarget: 1,
      autoNextEnabled: true,
      repeatFromFirstMistakeOnly: true,
    });
    expect(retryAyah4.kind).toBe('AUTO_RETRY');
    if (retryAyah4.kind === 'AUTO_RETRY') {
      expect(retryAyah4.retryTurn.uthmaniWords).toEqual(['مَٰلِكِ', 'يَوۡمِ', 'ٱلدِّينِ']);
      expect(retryAyah4.retryTurn.qariStartSec).toBeCloseTo(0.14, 2);
    }
  });

  it('auto-advances to the next Surah in Kids Recite Only mode upon finishing a Surah', () => {
    // Mid-surah advances to next Ayah in same Surah
    expect(
      decideReciteOnlyCompletionTransition({
        surah: 112,
        ayah: 2,
        maxAyah: 4,
        autoNextEnabled: true,
      }),
    ).toMatchObject({ kind: 'NEXT_AYAH', nextSurah: 112, nextAyah: 3, autoPlay: true });

    // End of Al-Ikhlas (112:4) automatically moves to Al-Falaq (113:1)
    expect(
      decideReciteOnlyCompletionTransition({
        surah: 112,
        ayah: 4,
        maxAyah: 4,
        autoNextEnabled: true,
      }),
    ).toMatchObject({
      kind: 'NEXT_SURAH',
      completedSurah: 112,
      nextSurah: 113,
      nextAyah: 1,
      autoPlay: true,
    });

    // End of Al-Fatiha (1:7) automatically moves to Al-Baqarah (2:1)
    expect(
      decideReciteOnlyCompletionTransition({
        surah: 1,
        ayah: 7,
        maxAyah: 7,
        autoNextEnabled: true,
      }),
    ).toMatchObject({
      kind: 'NEXT_SURAH',
      completedSurah: 1,
      nextSurah: 2,
      nextAyah: 1,
      autoPlay: true,
    });

    // End of An-Nas (114:6) completes the Quran
    expect(
      decideReciteOnlyCompletionTransition({
        surah: 114,
        ayah: 6,
        maxAyah: 6,
        autoNextEnabled: true,
      }),
    ).toEqual({ kind: 'QURAN_COMPLETED', completedSurah: 114 });

    // Respects autoNextEnabled = false
    expect(
      decideReciteOnlyCompletionTransition({
        surah: 112,
        ayah: 4,
        maxAyah: 4,
        autoNextEnabled: false,
      }),
    ).toEqual({ kind: 'STAY_PASSED' });
  });

  it('accurately determines current Surah/Ayah and cross-Surah navigation for Normal Mode Live Recite', () => {
    // 1. Chapter route tracks scrolled Ayah within the same Surah
    const chScrolled = resolveActiveReaderCoords({
      initialData: {
        verses: [{ verseKey: '2:1', chapterId: 2, verseNumber: 1, pageNumber: 2 } as any],
      } as any,
      quranReaderDataType: QuranReaderDataType.Chapter,
      routeId: 2,
      lastReadVerseKey: '2:255',
      lastReadPage: '42',
    });
    expect(chScrolled.coords).toEqual({ surah: 2, ayah: 255 });
    expect(chScrolled.routeChapterId).toBe(2);

    // 2. Chapter route REJECTS stale lastReadVerseKey from a previously visited Surah
    const chStale = resolveActiveReaderCoords({
      initialData: {
        verses: [{ verseKey: '112:1', chapterId: 112, verseNumber: 1, pageNumber: 604 } as any],
      } as any,
      quranReaderDataType: QuranReaderDataType.Chapter,
      routeId: 112,
      lastReadVerseKey: '1:4',
      lastReadPage: '1',
    });
    expect(chStale.coords).toEqual({ surah: 112, ayah: 1 });

    // 3. Page route (/page/604) never confuses pageId=604 with Surah 604 and tracks multi-Surah page
    const page604Same = resolveActiveReaderCoords({
      initialData: {
        verses: [{ verseKey: '112:1', verseNumber: 1, pageNumber: 604 } as any],
      } as any,
      quranReaderDataType: QuranReaderDataType.Page,
      routeId: 604,
      lastReadVerseKey: '113:2',
      lastReadPage: '604',
    });
    expect(page604Same.coords).toEqual({ surah: 113, ayah: 2 });

    const page604Stale = resolveActiveReaderCoords({
      initialData: {
        verses: [{ verseKey: '112:1', verseNumber: 1, pageNumber: 604 } as any],
      } as any,
      quranReaderDataType: QuranReaderDataType.Page,
      routeId: 604,
      lastReadVerseKey: '2:10',
      lastReadPage: '3',
    });
    expect(page604Stale.coords).toEqual({ surah: 112, ayah: 1 });

    // 4. Juz route accepts verses inside lookupRange and rejects stale verses outside
    const juz30 = resolveActiveReaderCoords({
      initialData: {
        verses: [{ verseKey: '78:1', chapterId: 78, verseNumber: 1, pageNumber: 582 } as any],
        pagesLookup: { lookupRange: { from: '78:1', to: '114:6' } },
      } as any,
      quranReaderDataType: QuranReaderDataType.Juz,
      routeId: 30,
      lastReadVerseKey: '85:3',
    });
    expect(juz30.coords).toEqual({ surah: 85, ayah: 3 });

    const juz30Stale = resolveActiveReaderCoords({
      initialData: {
        verses: [{ verseKey: '78:1', chapterId: 78, verseNumber: 1, pageNumber: 582 } as any],
        pagesLookup: { lookupRange: { from: '78:1', to: '114:6' } },
      } as any,
      quranReaderDataType: QuranReaderDataType.Juz,
      routeId: 30,
      lastReadVerseKey: '2:5',
    });
    expect(juz30Stale.coords).toEqual({ surah: 78, ayah: 1 });

    // 5. Next step calculation crosses Surahs cleanly and only wraps activeRange when inside that range
    expect(computeNextTasmeeStep({ surah: 1, ayah: 4, activeRange: null })).toEqual({
      kind: 'ADVANCE',
      nextSurah: 1,
      nextAyah: 5,
      crossedSurah: false,
    });
    expect(computeNextTasmeeStep({ surah: 1, ayah: 7, activeRange: null })).toEqual({
      kind: 'ADVANCE',
      nextSurah: 2,
      nextAyah: 1,
      crossedSurah: true,
    });
    expect(computeNextTasmeeStep({ surah: 114, ayah: 6, activeRange: null })).toEqual({
      kind: 'END_OF_QURAN',
    });

    const range78 = {
      startVerseKey: '78:1',
      endVerseKey: '78:5',
      targetRepetitions: 3,
      completedRepetitions: 0,
    };
    expect(computeNextTasmeeStep({ surah: 78, ayah: 5, activeRange: range78 })).toEqual({
      kind: 'WRAP_RANGE',
      nextSurah: 78,
      nextAyah: 1,
    });
    // Verse outside range78 must NOT wrongly wrap to 78:1
    expect(computeNextTasmeeStep({ surah: 2, ayah: 5, activeRange: range78 })).toEqual({
      kind: 'ADVANCE',
      nextSurah: 2,
      nextAyah: 6,
      crossedSurah: false,
    });

    // 6. Cross-Surah / Cross-Page reader route navigation
    expect(
      computeTasmeeRouteNavigationTarget({
        targetSurah: 2,
        targetAyah: 1,
        quranReaderDataType: QuranReaderDataType.Chapter,
        routeChapterId: 1,
        routePageNumber: null,
        isTargetInDom: false,
      }),
    ).toBe('/2');
    expect(
      computeTasmeeRouteNavigationTarget({
        targetSurah: 1,
        targetAyah: 5,
        quranReaderDataType: QuranReaderDataType.Chapter,
        routeChapterId: 1,
        routePageNumber: null,
        isTargetInDom: true,
      }),
    ).toBeNull();
    // On page 604, moving from 112:4 to 113:1 stays on page 604 (same Madani page!)
    expect(
      computeTasmeeRouteNavigationTarget({
        targetSurah: 113,
        targetAyah: 1,
        quranReaderDataType: QuranReaderDataType.Page,
        routeChapterId: null,
        routePageNumber: 604,
        isTargetInDom: true,
      }),
    ).toBeNull();
    // On page 603, crossing to 112:1 navigates to /page/604
    expect(
      computeTasmeeRouteNavigationTarget({
        targetSurah: 112,
        targetAyah: 1,
        quranReaderDataType: QuranReaderDataType.Page,
        routeChapterId: null,
        routePageNumber: 603,
        isTargetInDom: false,
      }),
    ).toBe('/page/604');
  });

  it('scores Surahs 1, 112, 113, 114 accurately with Silat Ha, sukoon-free BPE confidences, Wasl/Idgham, Istiadhah+Basmalah & lossless PCM queuing', () => {
    // 1. Silat Ha (Uthmani small-waw / small-ya like 112:4 لَّهُۥ -> لَّهُو vs ONNX لَهُ)
    expect(matchesPhoneticRasm('لَهُ', 'لَّهُو')).toBe(true);
    expect(matchesPhoneticRasm('لَّهُو', 'لَهُ')).toBe(true);
    expect(matchesPhoneticRasm('بِهِ', 'بِهِي')).toBe(true);
    // Strict Makharij check remains intact
    expect(matchesPhoneticRasm('لهو', 'هو')).toBe(false);

    // 2. Surah 112:4 under minshawi_teacher where normalized & qariOnnx both contain لَّهُو
    const turn112A4: TurnSpec = {
      turnIndex: 0,
      totalTurns: 1,
      wordStartIdx: 0,
      wordEndIdx: 4,
      qariStartSec: 0,
      qariEndSec: 3,
      kidsStartSec: 0,
      kidsEndSec: 0,
      contiguousPlayback: true,
      cutReason: 'end',
      uthmaniWords: ['وَلَمْ', 'يَكُن', 'لَّهُۥ', 'كُفُوًا', 'أَحَدٌۢ'],
      normalizedWords: ['وَلَمْ', 'يَكُن', 'لَّهُو', 'كُفُوًا', 'أَحَدٌ'],
      qariOnnxWords: ['وَلَمْ', 'يَكُن', 'لَّهُو', 'كُفُوًا', 'أَحَدٌ'],
      tokenIds: [],
    };
    const res112A4 = gradeDecodedWords(
      112,
      4,
      turn112A4,
      ['وَلَم', 'يَكُن', 'لَهُ', 'كُفُوَا', 'أَحَدُ'], // Waqf on أحد + Madd al-Iwad on كفوا + Silat Ha on له
      Float32Array.from([0.99, 0.99, 0.99, 0.99, 0.99]),
      80,
      0.72,
    );
    expect(res112A4.passed).toBe(true);
    expect(res112A4.scorePercent).toBeGreaterThanOrEqual(95);
    expect(res112A4.wordGrades.every((g) => g.status === WordGradeStatus.CORRECT)).toBe(true);

    // 3. Idgham Bila Ghunnah (112:4 يَكُن لَّهُ -> يَكُلَّهُ) & Wasl merge (113:2 مِن شَرِّ -> مِنشَرِّ)
    const idghamRes = gradeDecodedWords(
      112,
      4,
      turn112A4,
      ['وَلَم', 'يَكُلَّهُ', 'كُفُوًا', 'أَحَدٌ'],
      Float32Array.from([0.98, 0.98, 0.98, 0.98, 0.98]),
      80,
      0.72,
    );
    expect(idghamRes.passed).toBe(true);
    expect(idghamRes.wordGrades[1].status).toBe(WordGradeStatus.CORRECT);
    expect(idghamRes.wordGrades[2].status).toBe(WordGradeStatus.CORRECT);

    const turn113A2: TurnSpec = {
      turnIndex: 0,
      totalTurns: 1,
      wordStartIdx: 0,
      wordEndIdx: 3,
      qariStartSec: 0,
      qariEndSec: 2,
      kidsStartSec: 0,
      kidsEndSec: 0,
      contiguousPlayback: true,
      cutReason: 'end',
      uthmaniWords: ['مِن', 'شَرِّ', 'مَا', 'خَلَقَ'],
      normalizedWords: ['مِن', 'شَرِّ', 'مَا', 'خَلَقَ'],
      qariOnnxWords: ['مِن', 'شَرِّ', 'مَا', 'خَلَقَ'],
      tokenIds: [],
    };
    const waslRes = gradeDecodedWords(
      113,
      2,
      turn113A2,
      ['مِنشَرِّ', 'مَا', 'خَلَقَ'],
      Float32Array.from([0.97, 0.97, 0.97, 0.97]),
      80,
      0.72,
    );
    expect(waslRes.passed).toBe(true);
    expect(waslRes.wordGrades.every((g) => g.status === WordGradeStatus.CORRECT)).toBe(true);

    // 4. Sukoon-free BPE decode confidences prevent false penalty when tokenIds use sukoon IDs
    const vocabBundle = parseVocabBundle({
      '▁وَلَم': 10,
      '▁يَكُن': 11,
      '▁لَهُ': 12,
      '▁وَلَمْ': 500, // Pre-tokenized sukoon token ID never emitted by ONNX!
      '<blk>': 1024,
    });
    const mkFrame = (tok: number) => {
      const f = new Float32Array(1025).fill(-12);
      f[tok] = -0.02; // exp(-0.02) ~ 0.98
      return f;
    };
    const logprobs = [mkFrame(10), mkFrame(1024), mkFrame(11), mkFrame(1024), mkFrame(12)];
    const decWithConf = greedyCtcDecodeWithConfidences(logprobs, vocabBundle.ctcTokens, 1024);
    expect(decWithConf.words).toEqual(['وَلَم', 'يَكُن', 'لَهُ']);
    expect(decWithConf.wordConfidences[0]).toBeGreaterThan(0.95);

    const sukoonTurn: TurnSpec = {
      turnIndex: 0,
      totalTurns: 1,
      wordStartIdx: 0,
      wordEndIdx: 2,
      qariStartSec: 0,
      qariEndSec: 2,
      kidsStartSec: 0,
      kidsEndSec: 0,
      contiguousPlayback: true,
      cutReason: 'end',
      uthmaniWords: ['وَلَمْ', 'يَكُن', 'لَّهُۥ'],
      normalizedWords: ['وَلَمْ', 'يَكُن', 'لَّهُو'],
      qariOnnxWords: ['وَلَمْ', 'يَكُن', 'لَّهُو'],
      tokenIds: [500, 11, 12], // token 500 never appears in logprobs!
    };
    const evaluated = evaluateTurn(
      112,
      4,
      sukoonTurn,
      logprobs,
      vocabBundle.ctcTokens,
      1024,
      90, // STRICT 90%!
      0.85,
    );
    expect(evaluated.passed).toBe(true);
    expect(evaluated.scorePercent).toBeGreaterThanOrEqual(96);

    // 5. Leading Isti'adhah + Basmalah stripped on Ayah 1 of Surahs 112/113/114 (and Isti'adhah on 1:1)
    const turn112A1: TurnSpec = {
      turnIndex: 0,
      totalTurns: 1,
      wordStartIdx: 0,
      wordEndIdx: 3,
      qariStartSec: 0,
      qariEndSec: 2,
      kidsStartSec: 0,
      kidsEndSec: 0,
      contiguousPlayback: true,
      cutReason: 'end',
      uthmaniWords: ['قُلْ', 'هُوَ', 'ٱللَّهُ', 'أَحَدٌ'],
      normalizedWords: ['قُلْ', 'هُوَ', 'اللَّهُ', 'أَحَدٌ'],
      qariOnnxWords: ['قُلْ', 'هُوَ', 'اللَّهُ', 'أَحَدٌ'],
      tokenIds: [],
    };
    const withOpening = gradeDecodedWords(
      112,
      1,
      turn112A1,
      [
        'أعوذ',
        'بالله',
        'من',
        'الشيطان',
        'الرجيم',
        'بسم',
        'الله',
        'الرحمن',
        'الرحيم',
        'قُل',
        'هُوَ',
        'اللَّهُ',
        'أَحَدٌ',
      ],
      Float32Array.from([0.96, 0.96, 0.96, 0.96]),
      80,
      0.72,
    );
    expect(withOpening.passed).toBe(true);
    expect(withOpening.scorePercent).toBeGreaterThanOrEqual(95);

    const spec112A1: AyahRevealSpec = {
      surah: 112,
      ayah: 1,
      uthmaniWords: turn112A1.uthmaniWords,
      normalizedWords: turn112A1.normalizedWords,
      qariOnnxWords: turn112A1.qariOnnxWords,
    };
    expect(
      computeNextRevealedCount(spec112A1, 0, [
        'أعوذ',
        'بالله',
        'من',
        'الشيطان',
        'الرجيم',
        'بسم',
        'الله',
        'الرحمن',
        'الرحيم',
        'قُل',
        'هُوَ',
        'اللَّهُ',
        'أَحَدٌ',
      ]),
    ).toBe(4);

    // 6. Rolling 6.5s window re-anchors cleanly on long verse 1:7 after early words scroll out
    const spec1A7: AyahRevealSpec = {
      surah: 1,
      ayah: 7,
      uthmaniWords: [
        'صِرَٰطَ',
        'ٱلَّذِينَ',
        'أَنْعَمْتَ',
        'عَلَيْهِمْ',
        'غَيْرِ',
        'ٱلْمَغْضُوبِ',
        'عَلَيْهِمْ',
        'وَلَا',
        'ٱلضَّآلِّينَ',
      ],
      normalizedWords: [
        'صِرَاطَ',
        'الَّذِينَ',
        'أَنْعَمْتَ',
        'عَلَيْهِمْ',
        'غَيْرِ',
        'الْمَغْضُوبِ',
        'عَلَيْهِمْ',
        'وَلَا',
        'الضَّالِّينَ',
      ],
      qariOnnxWords: [
        'صِرَاطَ',
        'الَّذِينَ',
        'أَنْعَمْتَ',
        'عَلَيْهِمْ',
        'غَيْرِ',
        'الْمَغْضُوبِ',
        'عَلَيْهِمْ',
        'وَلَا',
        'الضَّالِّينَ',
      ],
    };
    // Words 0..3 already revealed; rolling window now only holds words 2..8
    const afterWindowSlide = computeNextRevealedCount(spec1A7, 4, [
      'أَنْعَمْتَ',
      'عَلَيْهِم',
      'غَيْرِ',
      'الْمَغْضُوبِ',
      'عَلَيْهِم',
      'وَلَا',
      'الضَّالِّينَ',
    ]);
    expect(afterWindowSlide).toBe(9);

    // 7. Lossless PCM chunk concatenation preserves exact sample sequence
    const merged = concatPcmChunks([
      Float32Array.from([0.1, 0.2]),
      Float32Array.from([0.3, 0.4, 0.5]),
      Float32Array.from([0.6]),
    ]);
    expect(Array.from(merged).map((v) => Number(v.toFixed(1)))).toEqual([
      0.1, 0.2, 0.3, 0.4, 0.5, 0.6,
    ]);
  });
});
