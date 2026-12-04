import React, { useCallback, useEffect, useRef, useState } from 'react';

import classNames from 'classnames';
import { NextPage } from 'next';
import { useRouter } from 'next/router';
import useTranslation from 'next-translate/useTranslation';

import NextSeoWrapper from '@/components/NextSeoWrapper';
import GlowingMicButton, { MicOrbMode } from '@/components/QuranAI/GlowingMicButton';
import styles from '@/components/QuranAI/KidsLessonClassroom.module.scss';
import KidsTajweedMushafPage from '@/components/QuranAI/KidsTajweedMushafPage';
import { quranAsrClient } from '@/quranai/asr/asrClient';
import { AyahRevealSpec, computeNextRevealedCount } from '@/quranai/asr/tasmeeMatcher';
import { BrowserMicRecorder, concatPcmChunks } from '@/quranai/audio/micRecorder';
import { kidsSettingsStore, useKidsSettings } from '@/quranai/stores/kidsSettingsStore';
import { rewardsStore } from '@/quranai/stores/rewardsStore';
import { surahAnalysisStore } from '@/quranai/stores/surahAnalysisStore';
import {
  AYAH_FOR_PAGE,
  getMadaniPageForSurahAyah,
  SURA_FOR_PAGE,
} from '@/quranai/tajweed/madaniPageIndex';
import {
  decidePostGradeTransition,
  decideReciteOnlyCompletionTransition,
} from '@/quranai/teacher/lessonFlow';
import {
  estimateWordAudioWindow,
  getAyahCountForSurah,
  getSurahNameAr,
  getSurahNameEn,
  teacherRepository,
} from '@/quranai/teacher/teacherRepository';
import {
  ClassroomStage,
  DIFFICULTY_THRESHOLDS,
  KidsPracticeMode,
  OfflineGradingOutcome,
  SURAH_BADGE_META,
  SurahBadgeTier,
  TEACHER_QARIS,
  TeacherVerseSpec,
  TurnSpec,
  WordGradeStatus,
} from '@/quranai/types';
import { getLanguageAlternates } from '@/utils/locale';
import { getCanonicalUrl } from '@/utils/navigation';

function toArabicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num).replace(/\d/g, (d) => digits[Number(d)]);
}

const KidsLessonPage: NextPage = () => {
  const router = useRouter();
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const settings = useKidsSettings();

  const initialSurah = Math.max(
    1,
    Math.min(114, Number(router.query.surah) || settings.lastPracticedSurah || 1),
  );
  const initialAyah = Math.max(1, Number(router.query.ayah) || 1);
  const initialMode =
    router.query.mode === 'recite_now'
      ? KidsPracticeMode.RECITE_AND_REVEAL
      : KidsPracticeMode.LISTEN_AND_REPEAT;

  const [surah, setSurah] = useState(initialSurah);
  const [ayah, setAyah] = useState(initialAyah);
  const [practiceMode, setPracticeMode] = useState<KidsPracticeMode>(initialMode);
  const [viewMode, setViewMode] = useState<'TAJWEED_PAGE' | 'AYAH_CARD'>('TAJWEED_PAGE');
  const [stage, setStage] = useState<ClassroomStage>(ClassroomStage.IDLE);
  const [verseSpec, setVerseSpec] = useState<TeacherVerseSpec | null>(null);
  const [turnIndex, setTurnIndex] = useState(0);
  const [activeTailTurn, setActiveTailTurn] = useState<TurnSpec | null>(null);
  const [revealedCount, setRevealedCount] = useState(0);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [downloadLabel, setDownloadLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [waveformBars, setWaveformBars] = useState<number[]>(() => new Array(12).fill(0.08));
  const [voiceEnergy, setVoiceEnergy] = useState(0);
  const [lastOutcome, setLastOutcome] = useState<OfflineGradingOutcome | null>(null);
  const [ayahRepeatDone, setAyahRepeatDone] = useState(0);
  const [surahRepeatDone, setSurahRepeatDone] = useState(0);
  const [sessionStarsEarned, setSessionStarsEarned] = useState(0);
  const [sessionBestBadge, setSessionBestBadge] = useState<SurahBadgeTier>(SurahBadgeTier.NONE);
  const [isAutoTransitionPending, setIsAutoTransitionPending] = useState(false);
  const [nextSurahAnnouncement, setNextSurahAnnouncement] = useState<{
    completedSurah: number;
    nextSurah: number;
  } | null>(null);
  const [surahCelebration, setSurahCelebration] = useState<{
    surahNameAr: string;
    surahNum: number;
    accuracy: number;
    tier: SurahBadgeTier;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAutoPlayRef = useRef<KidsPracticeMode | null>(null);
  const activeCoordsRef = useRef({ surah: initialSurah, ayah: initialAyah });
  activeCoordsRef.current = { surah, ayah };
  const verseSpecRef = useRef<TeacherVerseSpec | null>(null);
  const activeRunSpecRef = useRef<TeacherVerseSpec | null>(null);
  const activeRunTurnRef = useRef<TurnSpec | null>(null);
  const lastSyncedQueryRef = useRef<string | null>(null);
  const startListenAndRepeatRef = useRef<
    (
      specOverride?: TeacherVerseSpec,
      turnOverride?: TurnSpec,
      isMistakeRetryOverride?: boolean,
    ) => void
  >(() => undefined);
  const startReciteAndRevealRef = useRef<(specOverride?: TeacherVerseSpec) => void>(
    () => undefined,
  );
  const recorderRef = useRef<BrowserMicRecorder | null>(null);
  const isChunkBusyRef = useRef(false);
  const pendingStreamChunksRef = useRef<Float32Array[]>([]);
  const isVoiceActiveRef = useRef(false);
  const allWordsRevealedAtRef = useRef<number | null>(null);
  const revealedRef = useRef(0);
  const hasSpokenRef = useRef(false);
  const surahScoresRef = useRef<Map<number, number>>(new Map());
  const sessionIdRef = useRef(0);

  // Sync URL query params only when the route query genuinely changes (never revert in-lesson Ayah advances)
  useEffect(() => {
    if (!router.isReady) return;
    const queryKey = `${router.query.surah ?? ''}|${router.query.ayah ?? ''}|${
      router.query.mode ?? ''
    }`;
    if (lastSyncedQueryRef.current === queryKey) return;
    lastSyncedQueryRef.current = queryKey;

    const qS = Number(router.query.surah);
    const qA = Number(router.query.ayah);
    if (qS >= 1 && qS <= 114) setSurah(qS);
    if (qA >= 1) setAyah(qA);
    if (router.query.mode === 'recite_now') {
      setPracticeMode(KidsPracticeMode.RECITE_AND_REVEAL);
    } else if (router.query.mode === 'listen_repeat') {
      setPracticeMode(KidsPracticeMode.LISTEN_AND_REPEAT);
    }
  }, [router.isReady, router.query.surah, router.query.ayah, router.query.mode]);

  const clearAutoTransition = useCallback(() => {
    if (autoTransitionTimerRef.current) {
      clearTimeout(autoTransitionTimerRef.current);
      autoTransitionTimerRef.current = null;
    }
    setIsAutoTransitionPending(false);
    setNextSurahAnnouncement(null);
  }, []);

  const stopAllMedia = useCallback(
    (preservePendingAutoPlay = false) => {
      sessionIdRef.current += 1;
      clearAutoTransition();
      if (!preservePendingAutoPlay) {
        pendingAutoPlayRef.current = null;
      }
      if (audioTimerRef.current) {
        clearTimeout(audioTimerRef.current);
        audioTimerRef.current = null;
      }
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.onloadedmetadata = null;
        audioRef.current.onseeked = null;
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
      }
      if (recorderRef.current) {
        recorderRef.current.stop();
        recorderRef.current = null;
      }
      pendingStreamChunksRef.current = [];
      isVoiceActiveRef.current = false;
      allWordsRevealedAtRef.current = null;
      setVoiceEnergy(0);
      setWaveformBars(new Array(12).fill(0.08));
    },
    [clearAutoTransition],
  );

  useEffect(() => () => stopAllMedia(), [stopAllMedia]);

  // Load verse metadata from bundled Juz 30 or on-demand Hugging Face full 114-Surah JSON
  useEffect(() => {
    let cancelled = false;
    stopAllMedia(true);
    // Clear stale spec immediately so an earlier Ayah's audio can never play for the new Ayah
    if (verseSpecRef.current?.surah !== surah || verseSpecRef.current?.ayah !== ayah) {
      verseSpecRef.current = null;
      setVerseSpec(null);
    }
    activeRunSpecRef.current = null;
    activeRunTurnRef.current = null;
    setStage(ClassroomStage.IDLE);
    setTurnIndex(0);
    setActiveTailTurn(null);
    setRevealedCount(0);
    revealedRef.current = 0;
    setLastOutcome(null);
    setErrorMsg(null);

    teacherRepository
      .getVerse(settings.selectedTeacherQari, surah, ayah, (p) => {
        if (!cancelled) {
          setStage(ClassroomStage.DOWNLOADING_MODELS);
          setDownloadPercent(p.overallPercent);
          setDownloadLabel(p.label);
        }
      })
      .then((spec) => {
        if (cancelled) return;
        verseSpecRef.current = spec;
        setVerseSpec(spec);
        setStage(ClassroomStage.IDLE);
        kidsSettingsStore.update({ lastPracticedSurah: surah, lastPracticedAyah: ayah });

        // If auto-play was queued by passing the previous Ayah/Surah, launch the new Ayah immediately
        const queuedMode = pendingAutoPlayRef.current;
        if (queuedMode && spec) {
          pendingAutoPlayRef.current = null;
          if (queuedMode === KidsPracticeMode.RECITE_AND_REVEAL) {
            startReciteAndRevealRef.current(spec);
          } else if (spec.turns?.[0]) {
            startListenAndRepeatRef.current(spec, spec.turns[0], false);
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        pendingAutoPlayRef.current = null;
        setErrorMsg(err?.message || 'Could not load Surah dataset.');
        setStage(ClassroomStage.IDLE);
      });

    return () => {
      cancelled = true;
    };
  }, [surah, ayah, settings.selectedTeacherQari, stopAllMedia]);

  const currentTurn: TurnSpec | null =
    activeTailTurn || verseSpec?.turns?.[turnIndex] || verseSpec?.turns?.[0] || null;

  const playAudioSegment = useCallback(
    (audioUrl: string, startSec: number, endSec: number, playbackRate = 1.0): Promise<void> =>
      new Promise((resolve, reject) => {
        // Reuse a persistent user-unlocked Audio element so browsers allow auto-played next Ayah & retries
        const audio = audioRef.current || new Audio();
        audio.pause();
        audio.crossOrigin = 'anonymous';
        audio.playbackRate = playbackRate;
        audioRef.current = audio;

        const playRunId = sessionIdRef.current;
        let settled = false;

        const cleanupListeners = () => {
          audio.onloadedmetadata = null;
          audio.onseeked = null;
          audio.onended = null;
          audio.onerror = null;
        };

        const finish = () => {
          if (settled) return;
          settled = true;
          if (audioTimerRef.current) {
            clearTimeout(audioTimerRef.current);
            audioTimerRef.current = null;
          }
          audio.pause();
          cleanupListeners();
          resolve();
        };

        const startPlayingAtRange = (safeStart: number, safeEnd: number) => {
          if (settled || sessionIdRef.current !== playRunId) {
            finish();
            return;
          }
          const ms = Math.max(450, ((safeEnd - safeStart) / playbackRate) * 1000 + 80);
          audio.play().catch((err) => {
            if (settled) return;
            settled = true;
            cleanupListeners();
            reject(err);
          });
          audioTimerRef.current = setTimeout(finish, ms);
        };

        const beginPlayback = () => {
          if (settled || sessionIdRef.current !== playRunId) {
            finish();
            return;
          }
          audio.onloadedmetadata = null;
          const duration = Number.isFinite(audio.duration) ? audio.duration : endSec || 30;
          const safeStart = Math.max(0, Math.min(startSec, Math.max(0, duration - 0.1)));
          const safeEnd = endSec > safeStart ? Math.min(endSec, duration) : duration;

          if (Math.abs(audio.currentTime - safeStart) > 0.06) {
            let seekStarted = false;
            const launchAfterSeek = () => {
              if (seekStarted) return;
              seekStarted = true;
              audio.onseeked = null;
              startPlayingAtRange(safeStart, safeEnd);
            };
            audio.onseeked = launchAfterSeek;
            audio.currentTime = safeStart;
            setTimeout(launchAfterSeek, 180);
          } else {
            audio.currentTime = safeStart;
            startPlayingAtRange(safeStart, safeEnd);
          }
        };

        audio.onended = finish;
        audio.onerror = () => {
          if (settled) return;
          settled = true;
          cleanupListeners();
          reject(new Error('Could not stream teacher audio from EveryAyah.'));
        };

        const isSameSrc = audio.src === audioUrl;
        if (isSameSrc && audio.readyState >= 1) {
          beginPlayback();
        } else {
          audio.onloadedmetadata = beginPlayback;
          audio.src = audioUrl;
          audio.load();
        }
      }),
    [],
  );

  const handleSlowMoWordTap = useCallback(
    async (wordIdxInTurn: number) => {
      const spec = verseSpecRef.current || verseSpec;
      if (!spec || !currentTurn) return;
      if (
        spec.surah !== activeCoordsRef.current.surah ||
        spec.ayah !== activeCoordsRef.current.ayah
      ) {
        return;
      }
      if (stage === ClassroomStage.CHILD_RECITING || stage === ClassroomStage.TASMEE_STREAMING) {
        return;
      }
      // Pause any pending auto-retry so the learner can listen to slow-mo without interruption
      clearAutoTransition();
      const { startSec, endSec } = estimateWordAudioWindow(currentTurn, wordIdxInTurn);
      try {
        await playAudioSegment(spec.audioUrl, startSec, endSec, 0.75);
      } catch {
        // ignore playback errors on tap
      }
    },
    [verseSpec, currentTurn, stage, clearAutoTransition, playAudioSegment],
  );

  const finalizeSurahBadge = useCallback(
    (finalAyahScore: number, completedSurahOverride?: number) => {
      const targetSurah = completedSurahOverride ?? activeCoordsRef.current.surah;
      const allScores = Array.from(surahScoresRef.current.values());
      const avgSurahScore = allScores.length
        ? Math.round(allScores.reduce((a, b) => a + b, 0) / allScores.length)
        : Math.round(finalAyahScore);
      const award = rewardsStore.recordSurahCompletion(
        targetSurah,
        avgSurahScore,
        getSurahNameAr(targetSurah),
      );
      if (award.badge.tier !== SurahBadgeTier.NONE) {
        setSessionBestBadge(award.badge.tier);
      }
      return { avgSurahScore, tier: award.badge.tier };
    },
    [],
  );

  const finalizeAndGradeChildTurn = useCallback(
    async (specToGrade: TeacherVerseSpec, turnToGrade: TurnSpec, runId: number) => {
      if (sessionIdRef.current !== runId) return;
      const recordedPcm = recorderRef.current ? recorderRef.current.stop() : new Float32Array(0);
      recorderRef.current = null;
      setVoiceEnergy(0);
      setStage(ClassroomStage.SCORING);

      const gradedSurah = specToGrade.surah;
      const gradedAyah = specToGrade.ayah;

      try {
        const threshold = DIFFICULTY_THRESHOLDS[settings.difficultyLevel];
        const outcome = await quranAsrClient.gradeFullUtterance(
          {
            pcmFloat32: recordedPcm,
            surah: gradedSurah,
            ayah: gradedAyah,
            turn: turnToGrade,
            passThresholdPercent: threshold.passPercent,
            minWordAccuracy: threshold.minWordAccuracy,
          },
          (p) => {
            setDownloadPercent(p.overallPercent);
            setDownloadLabel(p.label);
          },
        );

        if (sessionIdRef.current !== runId) return;
        setLastOutcome(outcome);
        surahAnalysisStore.recordEvaluation(outcome.evaluation, outcome.evaluation.passed);

        const totalTurns = specToGrade.turns?.length || 1;
        const gradedTurnIdx = Math.max(
          0,
          Math.min(totalTurns - 1, turnToGrade.turnIndex ?? turnIndex),
        );
        const maxAyahForSurah = getAyahCountForSurah(gradedSurah);
        const transition = decidePostGradeTransition({
          outcome,
          turnGraded: turnToGrade,
          turnIndex: gradedTurnIdx,
          totalTurns,
          ayah: gradedAyah,
          maxAyah: maxAyahForSurah,
          ayahRepeatDone,
          ayahRepeatTarget: settings.ayahRepeatTarget,
          surahRepeatDone,
          surahRepeatTarget: settings.surahRepeatTarget,
          autoNextEnabled: settings.autoNextEnabled,
          repeatFromFirstMistakeOnly: settings.repeatFromFirstMistakeOnly,
        });

        if (outcome.evaluation.passed) {
          setStage(ClassroomStage.TURN_PASSED);
          setRevealedCount(turnToGrade.uthmaniWords.length);
          const addedStars = rewardsStore.recordAyahStars(
            gradedSurah,
            gradedAyah,
            outcome.starsEarned,
          );
          if (addedStars > 0) setSessionStarsEarned((prev) => prev + addedStars);
          setActiveTailTurn(null);
          if (gradedTurnIdx + 1 >= totalTurns) {
            surahScoresRef.current.set(gradedAyah, outcome.evaluation.scorePercent);
          }

          if (transition.kind === 'SURAH_COMPLETED') {
            const { avgSurahScore, tier } = finalizeSurahBadge(
              outcome.evaluation.scorePercent,
              gradedSurah,
            );
            setSurahCelebration({
              surahNameAr: getSurahNameAr(gradedSurah),
              surahNum: gradedSurah,
              accuracy: avgSurahScore,
              tier,
            });
            return;
          }

          if (transition.kind === 'STAY_PASSED') return;

          // Auto-play the next phrase turn, repeated Ayah, next Ayah, or repeated Surah
          setIsAutoTransitionPending(true);
          autoTransitionTimerRef.current = setTimeout(() => {
            autoTransitionTimerRef.current = null;
            setIsAutoTransitionPending(false);
            if (sessionIdRef.current !== runId) return;

            if (transition.kind === 'NEXT_TURN') {
              const nextTurn = specToGrade.turns[transition.nextTurnIndex];
              setTurnIndex(transition.nextTurnIndex);
              if (nextTurn) {
                startListenAndRepeatRef.current(specToGrade, nextTurn, false);
              }
            } else if (transition.kind === 'REPEAT_AYAH') {
              setAyahRepeatDone(transition.nextAyahRepeatDone);
              setTurnIndex(0);
              if (specToGrade.turns[0]) {
                startListenAndRepeatRef.current(specToGrade, specToGrade.turns[0], false);
              }
            } else if (transition.kind === 'NEXT_AYAH') {
              setAyahRepeatDone(0);
              pendingAutoPlayRef.current = KidsPracticeMode.LISTEN_AND_REPEAT;
              setAyah(transition.nextAyah);
            } else if (transition.kind === 'REPEAT_SURAH') {
              finalizeSurahBadge(outcome.evaluation.scorePercent, gradedSurah);
              setSurahRepeatDone(transition.nextSurahRepeatDone);
              setAyahRepeatDone(0);
              if (gradedAyah === 1 && specToGrade.turns?.[0]) {
                setTurnIndex(0);
                startListenAndRepeatRef.current(specToGrade, specToGrade.turns[0], false);
              } else {
                pendingAutoPlayRef.current = KidsPracticeMode.LISTEN_AND_REPEAT;
                setAyah(1);
              }
            }
          }, transition.delayMs);
        } else if (transition.kind === 'AUTO_RETRY') {
          setStage(ClassroomStage.TURN_RETRY);
          setActiveTailTurn(transition.isMistakeTailRetry ? transition.retryTurn : null);
          setIsAutoTransitionPending(true);

          // Automatically replay Sheikh on THIS EXACT Ayah (specToGrade) & retry turn
          autoTransitionTimerRef.current = setTimeout(() => {
            autoTransitionTimerRef.current = null;
            setIsAutoTransitionPending(false);
            if (sessionIdRef.current !== runId) return;
            startListenAndRepeatRef.current(
              specToGrade,
              transition.retryTurn,
              transition.isMistakeTailRetry,
            );
          }, transition.delayMs);
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'On-device grading failed');
        setStage(ClassroomStage.IDLE);
      }
    },
    [
      ayahRepeatDone,
      surahRepeatDone,
      settings.difficultyLevel,
      settings.autoNextEnabled,
      settings.repeatFromFirstMistakeOnly,
      settings.ayahRepeatTarget,
      settings.surahRepeatTarget,
      turnIndex,
      finalizeSurahBadge,
    ],
  );

  // Stage 3: Child's Listening & Live Streaming Reveal Turn (Mode A)
  const startChildRecitationStage = useCallback(
    async (specToRecite: TeacherVerseSpec, turnToRecite: TurnSpec, runId: number) => {
      if (sessionIdRef.current !== runId) return;
      activeRunSpecRef.current = specToRecite;
      activeRunTurnRef.current = turnToRecite;
      setStage(ClassroomStage.CHILD_RECITING);
      setRevealedCount(0);
      revealedRef.current = 0;
      hasSpokenRef.current = false;
      pendingStreamChunksRef.current = [];
      isVoiceActiveRef.current = false;
      allWordsRevealedAtRef.current = null;

      await quranAsrClient.resetStream();
      const specForStream: AyahRevealSpec = {
        surah: specToRecite.surah,
        ayah: specToRecite.ayah,
        uthmaniWords: turnToRecite.uthmaniWords,
        normalizedWords: turnToRecite.normalizedWords,
        qariOnnxWords: turnToRecite.qariOnnxWords,
      };

      const recorder = new BrowserMicRecorder();
      recorderRef.current = recorder;

      await recorder.start({
        chunkMs: 560,
        speakerDrainGuardMs: 220, // Mandatory 220ms speaker-drain guard
        onTelemetry: ({ rms, isVoiceActive, waveformBars: bars }) => {
          if (sessionIdRef.current !== runId) return;
          const prevVoiceActive = isVoiceActiveRef.current;
          isVoiceActiveRef.current = isVoiceActive;
          setWaveformBars(bars);
          setVoiceEnergy(isVoiceActive ? Math.min(1, Math.max(0.45, rms * 8)) : 0);

          if (isVoiceActive) {
            hasSpokenRef.current = true;
            if (allWordsRevealedAtRef.current !== null) {
              // Child is still finishing the final word / Madd: keep safety cap at <= 2.2s after reveal
              if (!prevVoiceActive) {
                const elapsed = performance.now() - allWordsRevealedAtRef.current;
                const remainingMs = Math.max(250, 2200 - elapsed);
                if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
                silenceTimerRef.current = setTimeout(() => {
                  finalizeAndGradeChildTurn(specToRecite, turnToRecite, runId);
                }, remainingMs);
              }
            } else if (silenceTimerRef.current) {
              clearTimeout(silenceTimerRef.current);
              silenceTimerRef.current = null;
            }
          } else if (allWordsRevealedAtRef.current !== null) {
            // Final word already revealed and voice just went quiet: crisp 750ms beat before grading
            if (prevVoiceActive || !silenceTimerRef.current) {
              if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
              silenceTimerRef.current = setTimeout(() => {
                finalizeAndGradeChildTurn(specToRecite, turnToRecite, runId);
              }, 750);
            }
          } else if (hasSpokenRef.current && !silenceTimerRef.current) {
            silenceTimerRef.current = setTimeout(() => {
              finalizeAndGradeChildTurn(specToRecite, turnToRecite, runId);
            }, 1750);
          }
        },
        onChunk: async (pcmChunk) => {
          if (sessionIdRef.current !== runId) return;
          pendingStreamChunksRef.current.push(pcmChunk);
          if (isChunkBusyRef.current) return;
          isChunkBusyRef.current = true;
          try {
            while (pendingStreamChunksRef.current.length > 0 && sessionIdRef.current === runId) {
              const batch = concatPcmChunks(pendingStreamChunksRef.current.splice(0));
              // eslint-disable-next-line no-await-in-loop
              const decoded = await quranAsrClient.pushStreamingAudioChunk(batch);
              if (sessionIdRef.current !== runId) break;
              const nextCount = computeNextRevealedCount(
                specForStream,
                revealedRef.current,
                decoded,
              );
              if (nextCount > revealedRef.current) {
                revealedRef.current = nextCount;
                setRevealedCount(nextCount);
                hasSpokenRef.current = true;
                if (nextCount >= turnToRecite.uthmaniWords.length) {
                  if (allWordsRevealedAtRef.current === null) {
                    allWordsRevealedAtRef.current = performance.now();
                    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
                    const waitMs = isVoiceActiveRef.current ? 2200 : 750;
                    silenceTimerRef.current = setTimeout(() => {
                      finalizeAndGradeChildTurn(specToRecite, turnToRecite, runId);
                    }, waitMs);
                  }
                } else if (!isVoiceActiveRef.current && !silenceTimerRef.current) {
                  silenceTimerRef.current = setTimeout(() => {
                    finalizeAndGradeChildTurn(specToRecite, turnToRecite, runId);
                  }, 1750);
                }
              }
            }
          } finally {
            isChunkBusyRef.current = false;
          }
        },
      });
    },
    [finalizeAndGradeChildTurn],
  );

  // Mode A: Full Listen & Repeat Loop (Stage 1 Sheikh -> Stage 2 Kids -> Stage 3 Child -> Stage 4 Grade)
  const startListenAndRepeatTurn = useCallback(
    async (
      specOverride?: TeacherVerseSpec,
      turnOverride?: TurnSpec,
      isMistakeRetryOverride?: boolean,
    ) => {
      stopAllMedia();
      const runId = sessionIdRef.current;
      setErrorMsg(null);
      setLastOutcome(null);

      try {
        const { surah: expectedSurah, ayah: expectedAyah } = activeCoordsRef.current;
        const candidateSpec = specOverride || verseSpecRef.current || verseSpec;
        let targetSpec: TeacherVerseSpec | null =
          candidateSpec &&
          candidateSpec.surah === expectedSurah &&
          candidateSpec.ayah === expectedAyah
            ? candidateSpec
            : null;

        if (!targetSpec) {
          targetSpec = await teacherRepository.getVerse(
            settings.selectedTeacherQari,
            expectedSurah,
            expectedAyah,
            (p) => {
              if (sessionIdRef.current === runId) {
                setStage(ClassroomStage.DOWNLOADING_MODELS);
                setDownloadPercent(p.overallPercent);
                setDownloadLabel(p.label);
              }
            },
          );
          if (sessionIdRef.current !== runId || !targetSpec) return;
          verseSpecRef.current = targetSpec;
          setVerseSpec(targetSpec);
        }

        const targetTurn =
          turnOverride ||
          (activeTailTurn && targetSpec.turns.some((t) => t.turnIndex === activeTailTurn.turnIndex)
            ? activeTailTurn
            : targetSpec.turns[turnIndex] || targetSpec.turns[0]);
        if (!targetTurn) return;

        activeRunSpecRef.current = targetSpec;
        activeRunTurnRef.current = targetTurn;

        setStage(ClassroomStage.DOWNLOADING_MODELS);
        await quranAsrClient.ensureStreamingReady((p) => {
          setDownloadPercent(p.overallPercent);
          setDownloadLabel(p.label);
        });
        await quranAsrClient.ensureBatchReady((p) => {
          setDownloadPercent(p.overallPercent);
          setDownloadLabel(p.label);
        });
        if (sessionIdRef.current !== runId) return;

        // Stage 1: Sheikh Recites
        setStage(ClassroomStage.QARI_RECITING);
        setRevealedCount(targetTurn.uthmaniWords.length);
        await playAudioSegment(
          targetSpec.audioUrl,
          targetTurn.qariStartSec,
          targetTurn.qariEndSec,
          1.0,
        );
        if (sessionIdRef.current !== runId) return;

        // Stage 2: Audio Kids Repeat (if Minshawi Teacher and not a mistake-only Sheikh retry)
        const qariInfo = TEACHER_QARIS[settings.selectedTeacherQari];
        const isMistakeRetry =
          isMistakeRetryOverride !== undefined ? isMistakeRetryOverride : Boolean(activeTailTurn);
        if (
          qariInfo.hasChildrenRepeat &&
          !isMistakeRetry &&
          targetTurn.kidsEndSec > targetTurn.kidsStartSec + 0.35
        ) {
          setStage(ClassroomStage.KIDS_REPEATING);
          await playAudioSegment(
            targetSpec.audioUrl,
            targetTurn.kidsStartSec,
            targetTurn.kidsEndSec,
            1.0,
          );
          if (sessionIdRef.current !== runId) return;
        }

        // Stage 3: Child's Turn (words masked -> glowing mic + live streaming reveal -> Stage 4 batch grade)
        await startChildRecitationStage(targetSpec, targetTurn, runId);
      } catch (err: any) {
        stopAllMedia();
        setErrorMsg(err?.message || 'Lesson playback or microphone failed.');
        setStage(ClassroomStage.IDLE);
      }
    },
    [
      verseSpec,
      turnIndex,
      stopAllMedia,
      playAudioSegment,
      settings.selectedTeacherQari,
      activeTailTurn,
      startChildRecitationStage,
    ],
  );

  // Mode B: Recite & Reveal (Streaming Tasmee' — Auto-advances across Ayahs AND Surahs)
  const startReciteAndReveal = useCallback(
    async (specOverride?: TeacherVerseSpec) => {
      stopAllMedia();
      const runId = sessionIdRef.current;
      setErrorMsg(null);
      setLastOutcome(null);

      try {
        const { surah: expectedSurah, ayah: expectedAyah } = activeCoordsRef.current;
        const candidateSpec = specOverride || verseSpecRef.current || verseSpec;
        let targetSpec: TeacherVerseSpec | null =
          candidateSpec &&
          candidateSpec.surah === expectedSurah &&
          candidateSpec.ayah === expectedAyah
            ? candidateSpec
            : null;

        if (!targetSpec) {
          targetSpec = await teacherRepository.getVerse(
            settings.selectedTeacherQari,
            expectedSurah,
            expectedAyah,
            (p) => {
              if (sessionIdRef.current === runId) {
                setStage(ClassroomStage.DOWNLOADING_MODELS);
                setDownloadPercent(p.overallPercent);
                setDownloadLabel(p.label);
              }
            },
          );
          if (sessionIdRef.current !== runId || !targetSpec) return;
          verseSpecRef.current = targetSpec;
          setVerseSpec(targetSpec);
        }

        const allWords = targetSpec.turns.flatMap((t) => t.uthmaniWords);
        const allNorm = targetSpec.turns.flatMap((t) => t.normalizedWords);
        const allQari = targetSpec.turns.flatMap((t) => t.qariOnnxWords);
        const spec: AyahRevealSpec = {
          surah: targetSpec.surah,
          ayah: targetSpec.ayah,
          uthmaniWords: allWords,
          normalizedWords: allNorm,
          qariOnnxWords: allQari,
        };

        setStage(ClassroomStage.DOWNLOADING_MODELS);
        await quranAsrClient.ensureStreamingReady((p) => {
          setDownloadPercent(p.overallPercent);
          setDownloadLabel(p.label);
        });
        await quranAsrClient.resetStream();
        if (sessionIdRef.current !== runId) return;

        setStage(ClassroomStage.TASMEE_STREAMING);
        setRevealedCount(0);
        revealedRef.current = 0;
        pendingStreamChunksRef.current = [];

        const recorder = new BrowserMicRecorder();
        recorderRef.current = recorder;

        await recorder.start({
          chunkMs: 560,
          speakerDrainGuardMs: 120,
          onTelemetry: ({ rms, isVoiceActive, waveformBars: bars }) => {
            if (sessionIdRef.current !== runId) return;
            setWaveformBars(bars);
            setVoiceEnergy(isVoiceActive ? Math.min(1, Math.max(0.45, rms * 8)) : 0);
          },
          onChunk: async (pcmChunk) => {
            if (sessionIdRef.current !== runId) return;
            pendingStreamChunksRef.current.push(pcmChunk);
            if (isChunkBusyRef.current) return;
            isChunkBusyRef.current = true;
            try {
              while (pendingStreamChunksRef.current.length > 0 && sessionIdRef.current === runId) {
                const batch = concatPcmChunks(pendingStreamChunksRef.current.splice(0));
                // eslint-disable-next-line no-await-in-loop
                const decoded = await quranAsrClient.pushStreamingAudioChunk(batch);
                if (sessionIdRef.current !== runId) break;
                const nextCount = computeNextRevealedCount(spec, revealedRef.current, decoded);
                if (nextCount > revealedRef.current) {
                  revealedRef.current = nextCount;
                  setRevealedCount(nextCount);
                  if (nextCount >= allWords.length) {
                    const added = rewardsStore.recordAyahStars(
                      targetSpec.surah,
                      targetSpec.ayah,
                      2,
                    );
                    if (added > 0) setSessionStarsEarned((prev) => prev + added);
                    surahScoresRef.current.set(targetSpec.ayah, 100);
                    stopAllMedia();
                    setStage(ClassroomStage.TURN_PASSED);

                    const maxA = getAyahCountForSurah(targetSpec.surah);
                    const transition = decideReciteOnlyCompletionTransition({
                      surah: targetSpec.surah,
                      ayah: targetSpec.ayah,
                      maxAyah: maxA,
                      autoNextEnabled: settings.autoNextEnabled,
                    });

                    if (transition.kind === 'NEXT_AYAH') {
                      const passRunId = sessionIdRef.current;
                      setIsAutoTransitionPending(true);
                      autoTransitionTimerRef.current = setTimeout(() => {
                        autoTransitionTimerRef.current = null;
                        setIsAutoTransitionPending(false);
                        if (sessionIdRef.current !== passRunId) return;
                        pendingAutoPlayRef.current = KidsPracticeMode.RECITE_AND_REVEAL;
                        setAyah(transition.nextAyah);
                      }, transition.delayMs);
                    } else if (transition.kind === 'NEXT_SURAH') {
                      finalizeSurahBadge(100, transition.completedSurah);
                      const passRunId = sessionIdRef.current;
                      setIsAutoTransitionPending(true);
                      setNextSurahAnnouncement({
                        completedSurah: transition.completedSurah,
                        nextSurah: transition.nextSurah,
                      });
                      autoTransitionTimerRef.current = setTimeout(() => {
                        autoTransitionTimerRef.current = null;
                        setIsAutoTransitionPending(false);
                        setNextSurahAnnouncement(null);
                        if (sessionIdRef.current !== passRunId) return;
                        surahScoresRef.current.clear();
                        setAyahRepeatDone(0);
                        setSurahRepeatDone(0);
                        pendingAutoPlayRef.current = KidsPracticeMode.RECITE_AND_REVEAL;
                        setSurah(transition.nextSurah);
                        setAyah(1);
                      }, transition.delayMs);
                    } else if (transition.kind === 'QURAN_COMPLETED') {
                      const { avgSurahScore, tier } = finalizeSurahBadge(
                        100,
                        transition.completedSurah,
                      );
                      setSurahCelebration({
                        surahNameAr: getSurahNameAr(transition.completedSurah),
                        surahNum: transition.completedSurah,
                        accuracy: avgSurahScore,
                        tier,
                      });
                    }
                    break;
                  }
                }
              }
            } finally {
              isChunkBusyRef.current = false;
            }
          },
        });
      } catch (err: any) {
        stopAllMedia();
        setErrorMsg(err?.message || 'Microphone or streaming AI failed.');
        setStage(ClassroomStage.IDLE);
      }
    },
    [
      verseSpec,
      stopAllMedia,
      settings.autoNextEnabled,
      settings.selectedTeacherQari,
      finalizeSurahBadge,
    ],
  );

  // Keep imperative refs synced so scheduled auto-play & auto-retry never invoke stale closures
  startListenAndRepeatRef.current = startListenAndRepeatTurn;
  startReciteAndRevealRef.current = startReciteAndReveal;

  const handleBackToIslands = () => {
    stopAllMedia();
    kidsSettingsStore.publishReturnEvent({
      surah,
      ayah,
      surahNameAr: getSurahNameAr(surah),
      starsEarnedThisSession: sessionStarsEarned,
      badgeTierEarned: sessionBestBadge,
    });
    router.push('/');
  };

  const handleContinueToNextSurah = (completedSurahNum: number) => {
    if (completedSurahNum >= 114) {
      handleBackToIslands();
      return;
    }
    stopAllMedia();
    setSurahCelebration(null);
    surahScoresRef.current.clear();
    setAyahRepeatDone(0);
    setSurahRepeatDone(0);
    pendingAutoPlayRef.current = practiceMode;
    setSurah(completedSurahNum + 1);
    setAyah(1);
  };

  const handleMicOrbClick = () => {
    if (stage === ClassroomStage.CHILD_RECITING) {
      const specToGrade = activeRunSpecRef.current || verseSpecRef.current || verseSpec;
      const turnToGrade = activeRunTurnRef.current || currentTurn;
      if (specToGrade && turnToGrade) {
        finalizeAndGradeChildTurn(specToGrade, turnToGrade, sessionIdRef.current);
      }
      return;
    }
    if (stage === ClassroomStage.TASMEE_STREAMING) {
      stopAllMedia();
      setStage(ClassroomStage.IDLE);
      return;
    }
    if (practiceMode === KidsPracticeMode.RECITE_AND_REVEAL) {
      startReciteAndReveal();
    } else {
      startListenAndRepeatTurn();
    }
  };

  const displayWords: string[] =
    practiceMode === KidsPracticeMode.RECITE_AND_REVEAL
      ? verseSpec?.turns.flatMap((t) => t.uthmaniWords) ?? []
      : currentTurn?.uthmaniWords ?? [];

  const isListeningStage =
    stage === ClassroomStage.CHILD_RECITING || stage === ClassroomStage.TASMEE_STREAMING;

  let orbMode: MicOrbMode = 'ready';
  if (stage === ClassroomStage.DOWNLOADING_MODELS) orbMode = 'downloading';
  else if (stage === ClassroomStage.SCORING) orbMode = 'warming';
  else if (isListeningStage) orbMode = 'listening';
  else if (errorMsg) orbMode = 'error';

  const qariInfo = TEACHER_QARIS[settings.selectedTeacherQari];
  const maxAyah = getAyahCountForSurah(surah);

  let stageHeading = isArabic ? 'جاهز للبدء' : 'Ready for Your Turn';
  let stageSub = isArabic
    ? `الشيخ ${qariInfo.nameAr}`
    : `${qariInfo.nameEn} · Press play or mic to begin`;

  if (stage === ClassroomStage.DOWNLOADING_MODELS) {
    stageHeading = isArabic
      ? `تحميل نموذج الذكاء الاصطناعي (${downloadPercent}٪)`
      : `Loading On-Device AI (${downloadPercent}%)`;
    stageSub = downloadLabel || 'yousifgamalo/quran-asr-onnx';
  } else if (stage === ClassroomStage.QARI_RECITING) {
    stageHeading = isArabic ? '🎧 استمع إلى الشيخ...' : '🎧 Listen to the Sheikh...';
    stageSub = activeTailTurn
      ? isArabic
        ? 'إعادة من أول كلمة أخطأت فيها'
        : 'Replaying from your first missed word'
      : isArabic
      ? qariInfo.nameAr
      : qariInfo.nameEn;
  } else if (stage === ClassroomStage.KIDS_REPEATING) {
    stageHeading = isArabic ? '👧 استمع لترديد الأطفال...' : '👧 Listen to the Children Repeat...';
    stageSub = isArabic ? 'استعد لدورك الآن' : 'Get ready for your turn next';
  } else if (stage === ClassroomStage.CHILD_RECITING) {
    stageHeading = isArabic ? '🎙 دورك الآن! اقرأ من حفظك' : '🎙 Your Turn! Recite Aloud From Memory';
    stageSub = isArabic
      ? 'اضغط الميكروفون عند الانتهاء للتقييم الفوري'
      : 'Auto-grades after you pause (or tap mic when finished)';
  } else if (stage === ClassroomStage.TASMEE_STREAMING) {
    stageHeading = isArabic
      ? '🎙 التسميع الحي — اقرأ لتظهر الكلمات'
      : "🎙 Live Tasmee' — Recite to Reveal Words";
    stageSub = `${revealedCount} / ${displayWords.length}`;
  } else if (stage === ClassroomStage.SCORING) {
    stageHeading = isArabic
      ? '🧠 جاري التقييم المحلي على جهازك...'
      : '🧠 Grading On-Device (FastConformer ONNX)...';
    stageSub = isArabic
      ? 'فحص الرسم والمخارج والتشكيل'
      : 'Checking Rasm, Makharij & Tashkeel locally';
  } else if (stage === ClassroomStage.TURN_PASSED) {
    if (nextSurahAnnouncement) {
      stageHeading = isArabic
        ? `🌟 أتممت سورة ${getSurahNameAr(
            nextSurahAnnouncement.completedSurah,
          )}! جاري الانتقال إلى سورة ${getSurahNameAr(nextSurahAnnouncement.nextSurah)}...`
        : `🌟 Completed ${getSurahNameEn(
            nextSurahAnnouncement.completedSurah,
          )}! Moving to ${getSurahNameEn(nextSurahAnnouncement.nextSurah)}...`;
      stageSub = isArabic ? 'استعد للآية الأولى من السورة التالية' : 'Starting Ayah 1 next';
    } else {
      stageHeading = isAutoTransitionPending
        ? isArabic
          ? '🌟 أحسنت! جاري تشغيل الآية التالية تلقائياً...'
          : '🌟 MashaAllah! Auto-playing next Ayah...'
        : isArabic
        ? '🌟 أحسنت! تلاوة متقنة'
        : '🌟 MashaAllah! Turn Passed';
      stageSub = lastOutcome
        ? `${lastOutcome.evaluation.scorePercent}% · ${'⭐'.repeat(lastOutcome.starsEarned)}`
        : isArabic
        ? 'تم إتقان الآية'
        : 'Ayah completed!';
    }
  } else if (stage === ClassroomStage.TURN_RETRY) {
    stageHeading = isAutoTransitionPending
      ? isArabic
        ? '🔁 جاري إعادة التلاوة تلقائياً للمحاولة مرة أخرى...'
        : '🔁 Auto-repeating turn to try again...'
      : isArabic
      ? '🔁 حاول مرة أخرى — اضغط على أي كلمة للاستماع ببطء 0.75×'
      : '🔁 Try Again — Tap Any Word for 0.75× Slow-Mo';
    stageSub = lastOutcome?.evaluation.noSpeechDetected
      ? isArabic
        ? 'لم يُسمع صوت واضح — قرّب الميكروفون'
        : 'No clear speech heard — recite a little louder'
      : `${lastOutcome?.evaluation.scorePercent ?? 0}%`;
  }

  const isLoopActive =
    isAutoTransitionPending ||
    stage === ClassroomStage.QARI_RECITING ||
    stage === ClassroomStage.KIDS_REPEATING ||
    stage === ClassroomStage.CHILD_RECITING ||
    stage === ClassroomStage.SCORING ||
    stage === ClassroomStage.TASMEE_STREAMING;

  return (
    <>
      <NextSeoWrapper
        title={`${getSurahNameEn(surah)} ${surah}:${ayah} — Memorization Classroom`}
        description="Interactive offline Quran Listen & Repeat memorization session on QuranAI.live."
        url={getCanonicalUrl(lang, '/kids/lesson')}
        languageAlternates={getLanguageAlternates('/kids/lesson')}
      />
      <div className={styles.lessonRoot} dir={isArabic ? 'rtl' : 'ltr'}>
        {/* Top Bar */}
        <header className={styles.topBar}>
          <button type="button" className={styles.backBtn} onClick={handleBackToIslands}>
            🏝️ {isArabic ? 'الجزر' : 'Back to Islands'}
          </button>

          <div className={styles.surahHeading}>
            <div className={styles.surahName}>سورة {getSurahNameAr(surah)}</div>
            <div className={styles.ayahMeta}>
              {getSurahNameEn(surah)} ·{' '}
              {isArabic ? `آية ${ayah} من ${maxAyah}` : `Ayah ${ayah} of ${maxAyah}`}
              {verseSpec &&
              verseSpec.turns.length > 1 &&
              practiceMode === KidsPracticeMode.LISTEN_AND_REPEAT
                ? ` · ${
                    isArabic
                      ? `مقطع ${turnIndex + 1}/${verseSpec.turns.length}`
                      : `Phrase ${turnIndex + 1}/${verseSpec.turns.length}`
                  }`
                : ''}
            </div>
          </div>

          <div style={{ fontSize: 13, fontWeight: 800 }}>⭐ +{sessionStarsEarned}</div>
        </header>

        <main className={styles.lessonMain}>
          {/* Mode Toggle + Quick Reciter Pill */}
          <div className={styles.modeBar}>
            <div className={styles.segmented} role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={practiceMode === KidsPracticeMode.LISTEN_AND_REPEAT}
                className={classNames(styles.segTab, {
                  [styles.segTabActive]: practiceMode === KidsPracticeMode.LISTEN_AND_REPEAT,
                })}
                onClick={() => {
                  stopAllMedia();
                  setPracticeMode(KidsPracticeMode.LISTEN_AND_REPEAT);
                  setStage(ClassroomStage.IDLE);
                }}
              >
                🎧 {isArabic ? 'استمع وردد' : 'Listen & Repeat'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={practiceMode === KidsPracticeMode.RECITE_AND_REVEAL}
                className={classNames(styles.segTab, {
                  [styles.segTabActive]: practiceMode === KidsPracticeMode.RECITE_AND_REVEAL,
                })}
                onClick={() => {
                  stopAllMedia();
                  setPracticeMode(KidsPracticeMode.RECITE_AND_REVEAL);
                  setStage(ClassroomStage.IDLE);
                  setRevealedCount(0);
                }}
              >
                🎙 {isArabic ? 'سمّع واكشف' : 'Recite & Reveal'}
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={styles.backBtn}
                onClick={() =>
                  setViewMode((prev) => (prev === 'TAJWEED_PAGE' ? 'AYAH_CARD' : 'TAJWEED_PAGE'))
                }
              >
                {viewMode === 'TAJWEED_PAGE'
                  ? isArabic
                    ? '🔤 بطاقة الآية'
                    : '🔤 Ayah Card'
                  : isArabic
                  ? '📖 صفحة التجويد الكاملة'
                  : '📖 Full Tajweed Page'}
              </button>

              <button
                type="button"
                className={styles.backBtn}
                onClick={() =>
                  kidsSettingsStore.update({
                    selectedTeacherQari:
                      settings.selectedTeacherQari === 'husary_muallim'
                        ? 'minshawi_teacher'
                        : 'husary_muallim',
                  })
                }
              >
                🕌{' '}
                {isArabic
                  ? qariInfo.nameAr
                  : qariInfo.id === 'husary_muallim'
                  ? 'Husary Muallim'
                  : 'Minshawi Kids'}
              </button>
            </div>
          </div>

          {/* Stage Banner */}
          <div className={styles.stageBanner}>
            <div className={styles.stageLeft}>
              <div className={styles.teacherAvatar} aria-hidden="true">
                {stage === ClassroomStage.QARI_RECITING
                  ? '🎧'
                  : stage === ClassroomStage.KIDS_REPEATING
                  ? '👧'
                  : isListeningStage
                  ? '🎙️'
                  : stage === ClassroomStage.TURN_PASSED
                  ? '⭐'
                  : '🕌'}
              </div>
              <div>
                <div className={styles.stageTitle}>{stageHeading}</div>
                <div className={styles.stageSubtitle}>{errorMsg || stageSub}</div>
              </div>
            </div>
            {settings.ayahRepeatTarget > 1 && (
              <span style={{ fontSize: 12, fontWeight: 800, opacity: 0.78 }}>
                🔁 {ayahRepeatDone + 1}/{settings.ayahRepeatTarget}
              </span>
            )}
          </div>

          {/* Full-Page Color-Coded Tajweed Mushaf View (DEFAULT) or Focused Ayah Card */}
          {viewMode === 'TAJWEED_PAGE' ? (
            <>
              <KidsTajweedMushafPage
                pageNumber={getMadaniPageForSurahAyah(surah, ayah)}
                activeSurah={surah}
                activeAyah={ayah}
                activeTurn={currentTurn}
                practiceMode={practiceMode}
                stage={stage}
                revealedCount={revealedCount}
                lastOutcome={lastOutcome}
                isArabic={isArabic}
                onTapWordForSlowMo={handleSlowMoWordTap}
                onSelectAyah={(targetSurah, targetAyah) => {
                  stopAllMedia();
                  setSurah(targetSurah);
                  setAyah(targetAyah);
                }}
                onJumpToPage={(targetPage) => {
                  stopAllMedia();
                  const nextSurah = SURA_FOR_PAGE[targetPage - 1] || 1;
                  const nextAyah = AYAH_FOR_PAGE[targetPage - 1] || 1;
                  setSurah(nextSurah);
                  setAyah(nextAyah);
                }}
              />
              {isListeningStage && (
                <div className={styles.waveformRow} aria-hidden="true">
                  {waveformBars.map((b, i) => (
                    <div
                      // eslint-disable-next-line react/no-array-index-key
                      key={i}
                      className={styles.waveformBar}
                      style={{ height: `${Math.max(6, Math.round(b * 34))}px` }}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <section className={styles.mushafCard} aria-label="Quran Verse Practice Card">
              <div className={styles.wordsFlow}>
                {displayWords.map((word, idx) => {
                  const grade = lastOutcome?.evaluation.wordGrades?.[idx];
                  const isMaskingActive =
                    stage === ClassroomStage.CHILD_RECITING ||
                    stage === ClassroomStage.TASMEE_STREAMING ||
                    (practiceMode === KidsPracticeMode.RECITE_AND_REVEAL &&
                      stage === ClassroomStage.IDLE);
                  const isHidden = isMaskingActive && idx >= revealedCount;

                  let statusClass = '';
                  let tagText = '';
                  if (stage === ClassroomStage.QARI_RECITING) {
                    statusClass = styles.wordActivePlayback;
                  } else if (grade && !isMaskingActive) {
                    if (grade.status === WordGradeStatus.CORRECT) {
                      statusClass = styles.wordCorrect;
                      tagText = '✓';
                    } else if (grade.status === WordGradeStatus.TASHKEEL_ERROR) {
                      statusClass = styles.wordTashkeel;
                      tagText = isArabic ? 'حركة' : 'Harakah';
                    } else if (grade.status === WordGradeStatus.WORD_ERROR) {
                      statusClass = styles.wordError;
                      tagText = isArabic ? 'خطأ' : 'Retry';
                    } else if (grade.status === WordGradeStatus.MISSING) {
                      statusClass = styles.wordMissing;
                      tagText = isArabic ? 'نسيان' : 'Missed';
                    }
                  }

                  return (
                    <button
                      key={`${surah}:${ayah}:${idx}`}
                      type="button"
                      onClick={() => handleSlowMoWordTap(idx)}
                      title={isArabic ? 'اضغط للاستماع ببطء 0.75×' : 'Tap to hear at 0.75× Slow-Mo'}
                      className={classNames(styles.wordPill, statusClass, {
                        [styles.wordHidden]: isHidden,
                      })}
                    >
                      <span
                        className={styles.wordGlyph}
                        style={{ fontFamily: 'UthmanicHafs, serif' }}
                      >
                        {word}
                      </span>
                      {tagText && <span className={styles.wordTag}>{tagText}</span>}
                    </button>
                  );
                })}

                {/* End-of-Ayah medallion always remains visible */}
                <span className={styles.ayahEndMedallion} aria-hidden="true">
                  ﴿{toArabicDigits(ayah)}﴾
                </span>
              </div>

              {isListeningStage && (
                <div className={styles.waveformRow} aria-hidden="true">
                  {waveformBars.map((b, i) => (
                    <div
                      // eslint-disable-next-line react/no-array-index-key
                      key={i}
                      className={styles.waveformBar}
                      style={{ height: `${Math.max(6, Math.round(b * 34))}px` }}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Evaluation Summary Strip */}
          {lastOutcome && (
            <div
              className={classNames(styles.scoreStrip, {
                [styles.scoreStripRetry]: !lastOutcome.evaluation.passed,
              })}
            >
              <div>
                <div style={{ fontSize: 15, fontWeight: 800 }}>
                  {lastOutcome.evaluation.passed
                    ? `${'⭐'.repeat(lastOutcome.starsEarned)} ${
                        lastOutcome.evaluation.scorePercent
                      }%`
                    : `${isArabic ? 'النتيجة:' : 'Score:'} ${lastOutcome.evaluation.scorePercent}%`}
                </div>
                <div style={{ fontSize: 12.5, opacity: 0.85 }}>
                  {isArabic
                    ? `الكلمات: ${Math.round(
                        lastOutcome.evaluation.wordAccuracy * 100,
                      )}٪ · التشكيل: ${Math.round(lastOutcome.evaluation.tashkeelAccuracy * 100)}٪`
                    : `Words: ${Math.round(
                        lastOutcome.evaluation.wordAccuracy * 100,
                      )}% · Tashkeel: ${Math.round(
                        lastOutcome.evaluation.tashkeelAccuracy * 100,
                      )}%`}
                </div>
              </div>

              <button
                type="button"
                className={classNames(styles.actionPillBtn, styles.actionPillPrimary)}
                onClick={() => startListenAndRepeatTurn()}
              >
                {lastOutcome.evaluation.passed
                  ? isArabic
                    ? 'إعادة للتثبيت'
                    : 'Practice Again'
                  : activeTailTurn
                  ? isArabic
                    ? '🔁 أعد من أول خطأ'
                    : '🔁 Retry From Mistake'
                  : isArabic
                  ? '🔁 حاول مجدداً'
                  : '🔁 Retry Turn'}
              </button>
            </div>
          )}
        </main>

        {/* Bottom Interactive Session Controls */}
        <div className={styles.bottomControlDock}>
          <div className={styles.bottomControlPill}>
            <button
              type="button"
              className={styles.actionPillBtn}
              onClick={() => {
                stopAllMedia();
                const prev = teacherRepository.getPrevAyahCoords(surah, ayah);
                if (prev) {
                  if (prev.surah !== surah) {
                    surahScoresRef.current.clear();
                    setAyahRepeatDone(0);
                    setSurahRepeatDone(0);
                  }
                  setSurah(prev.surah);
                  setAyah(prev.ayah);
                }
              }}
              aria-label={isArabic ? 'الآية السابقة' : 'Previous Ayah'}
            >
              ‹
            </button>

            {practiceMode === KidsPracticeMode.LISTEN_AND_REPEAT &&
              !isListeningStage &&
              !isLoopActive && (
                <button
                  type="button"
                  className={classNames(styles.actionPillBtn, styles.actionPillPrimary)}
                  onClick={() => startListenAndRepeatTurn()}
                >
                  ▶ {isArabic ? 'استمع وردد' : 'Listen & Repeat'}
                </button>
              )}

            {isLoopActive && !isListeningStage && (
              <button
                type="button"
                className={styles.actionPillBtn}
                onClick={() => {
                  stopAllMedia();
                  setStage(ClassroomStage.IDLE);
                }}
              >
                ⏹ {isArabic ? 'إيقاف' : 'Stop'}
              </button>
            )}

            <GlowingMicButton
              mode={orbMode}
              voiceEnergy={voiceEnergy}
              downloadPercent={downloadPercent}
              ariaLabel={
                isListeningStage
                  ? isArabic
                    ? 'إنهاء والتقييم'
                    : 'Finish and grade'
                  : isArabic
                  ? 'بدء الجلسة'
                  : 'Start recitation session'
              }
              onClick={handleMicOrbClick}
            />

            {isListeningStage &&
              practiceMode === KidsPracticeMode.LISTEN_AND_REPEAT &&
              currentTurn && (
                <button
                  type="button"
                  className={classNames(styles.actionPillBtn, styles.actionPillPrimary)}
                  onClick={() => {
                    const specToGrade =
                      activeRunSpecRef.current || verseSpecRef.current || verseSpec;
                    const turnToGrade = activeRunTurnRef.current || currentTurn;
                    if (specToGrade && turnToGrade) {
                      finalizeAndGradeChildTurn(specToGrade, turnToGrade, sessionIdRef.current);
                    }
                  }}
                >
                  ✓ {isArabic ? 'قيّم الآن' : 'Grade Now'}
                </button>
              )}

            <button
              type="button"
              className={styles.actionPillBtn}
              onClick={() => {
                stopAllMedia();
                const next = teacherRepository.getNextAyahCoords(surah, ayah);
                if (next) {
                  if (next.surah !== surah) {
                    surahScoresRef.current.clear();
                    setAyahRepeatDone(0);
                    setSurahRepeatDone(0);
                  }
                  setSurah(next.surah);
                  setAyah(next.ayah);
                }
              }}
              aria-label={isArabic ? 'الآية التالية' : 'Next Ayah'}
            >
              ›
            </button>
          </div>
        </div>

        {/* Full-Surah Celebration Modal */}
        {surahCelebration && (
          <div className={styles.celebrationOverlay} role="dialog" aria-modal="true">
            <div className={styles.celebrationCard}>
              <div style={{ fontSize: 52, marginBottom: 8 }}>
                {SURAH_BADGE_META[surahCelebration.tier].emoji}
              </div>
              <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800 }}>
                {isArabic
                  ? `ما شاء الله! أتممت سورة ${surahCelebration.surahNameAr}`
                  : `MashaAllah! Completed ${getSurahNameEn(surahCelebration.surahNum)}`}
              </h2>
              <p style={{ fontSize: 14.5, opacity: 0.85, margin: '0 0 18px' }}>
                {isArabic
                  ? `دقة السورة: ${surahCelebration.accuracy}٪ · ${
                      SURAH_BADGE_META[surahCelebration.tier].titleAr
                    }`
                  : `Surah Accuracy: ${surahCelebration.accuracy}% · ${
                      SURAH_BADGE_META[surahCelebration.tier].titleEn
                    }`}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {surahCelebration.surahNum < 114 && (
                  <button
                    type="button"
                    className={classNames(styles.actionPillBtn, styles.actionPillPrimary)}
                    style={{ width: '100%', justifyContent: 'center', height: 44, fontSize: 15 }}
                    onClick={() => handleContinueToNextSurah(surahCelebration.surahNum)}
                  >
                    ▶{' '}
                    {isArabic
                      ? `السورة التالية: سورة ${getSurahNameAr(surahCelebration.surahNum + 1)}`
                      : `Next Surah: ${getSurahNameEn(surahCelebration.surahNum + 1)}`}
                  </button>
                )}
                <button
                  type="button"
                  className={classNames(styles.actionPillBtn, {
                    [styles.actionPillPrimary]: surahCelebration.surahNum >= 114,
                  })}
                  style={{ width: '100%', justifyContent: 'center', height: 44, fontSize: 15 }}
                  onClick={handleBackToIslands}
                >
                  ⛵ {isArabic ? 'الإبحار للعودة إلى الجزر' : 'Sail Back to Progress Islands'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default KidsLessonPage;
