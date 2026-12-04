/* eslint-disable max-lines */
/* eslint-disable react-func/max-lines-per-function */
import React, { useCallback, useEffect, useRef, useState } from 'react';

import classNames from 'classnames';
import { useRouter } from 'next/router';
import useTranslation from 'next-translate/useTranslation';
import { useDispatch, useSelector } from 'react-redux';

import GlowingMicButton, { MicOrbMode } from './GlowingMicButton';
import styles from './LiveTasmeeDock.module.scss';

import { quranAsrClient } from '@/quranai/asr/asrClient';
import {
  AyahRevealSpec,
  computeNextRevealedCount,
  evaluateCrossAyahContinuation,
} from '@/quranai/asr/tasmeeMatcher';
import { BrowserMicRecorder, concatPcmChunks } from '@/quranai/audio/micRecorder';
import {
  computeNextTasmeeStep,
  computeTasmeeRouteNavigationTarget,
  detectVisibleVerseInDom,
  QURANAI_SCROLL_TO_VERSE_EVENT,
  SurahAyahCoords,
} from '@/quranai/teacher/tasmeeNavigation';
import {
  getAyahCountForSurah,
  getSurahNameAr,
  getSurahNameEn,
  teacherRepository,
} from '@/quranai/teacher/teacherRepository';
import { TasmeeStage, TeacherVerseSpec } from '@/quranai/types';
import {
  closeTasmee,
  hideAllWords,
  incrementRangeCompletion,
  openTasmeeReady,
  revealFullVerse,
  revealWordsUpToCount,
  selectMemorization,
  setHiddenModeEnabled,
  setMemorizationOptionsOpen,
  updateTasmeeState,
} from '@/redux/slices/QuranReader/memorization';
import { QuranReaderDataType } from '@/types/QuranReader';

interface LiveTasmeeDockProps {
  currentSurah: number;
  currentAyah: number;
  quranReaderDataType?: QuranReaderDataType;
  routeChapterId?: number | null;
  routePageNumber?: number | null;
  routeLookupRange?: { from: SurahAyahCoords; to: SurahAyahCoords } | null;
  routeIdentity?: string;
}

/**
 * Module-scoped handoff so crossing a Surah or Page boundary during active Live Recitation
 * seamlessly resumes listening once Next.js mounts the destination Surah/Page route.
 */
let pendingCrossRouteTasmeeResume: SurahAyahCoords | null = null;

function buildRevealSpecFromVerse(verse: TeacherVerseSpec): AyahRevealSpec {
  const uthmani = verse.turns.flatMap((t) => t.uthmaniWords);
  const normalized = verse.turns.flatMap((t) => t.normalizedWords);
  const qari = verse.turns.flatMap((t) => t.qariOnnxWords);
  const fallbackWords = verse.uthmaniFull.trim().split(/\s+/).filter(Boolean);
  return {
    surah: verse.surah,
    ayah: verse.ayah,
    uthmaniWords: uthmani.length ? uthmani : fallbackWords,
    normalizedWords: normalized.length ? normalized : fallbackWords,
    qariOnnxWords: qari.length ? qari : fallbackWords,
  };
}

function findVerseElementInDom(surah: number, ayah: number): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  // Prefer exact first-word location (works in ReadingView even when 2–3 short verses share one Mushaf line)
  const wordEl = document.querySelector<HTMLElement>(`[data-word-location="${surah}:${ayah}:1"]`);
  if (wordEl) return wordEl;
  const anyWordEl = document.querySelector<HTMLElement>(
    `[data-word-location^="${surah}:${ayah}:"]`,
  );
  if (anyWordEl) return anyWordEl;
  return document.querySelector<HTMLElement>(`[data-verse-key="${surah}:${ayah}"]`);
}

function scrollReaderToVerse(surah: number, ayah: number): boolean {
  const el = findVerseElementInDom(surah, ayah);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return true;
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(QURANAI_SCROLL_TO_VERSE_EVENT, {
        detail: { surah, ayah },
      }),
    );
  }
  return false;
}

/**
 * Normal-mode floating dock supporting:
 * 1. Live Recitation (Tasmee') — opens armed in READY state, tracks exact active Surah & Ayah
 *    across ReadingView / TranslationView / Page / Juz routes, auto-navigates across Surah & page
 *    boundaries, and reveals words cleanly in-place on the Mushaf.
 * 2. Compact Hide-Text Memorization bar when Hide Text is active without Tasmee'.
 */
const LiveTasmeeDock: React.FC<LiveTasmeeDockProps> = ({
  currentSurah,
  currentAyah,
  quranReaderDataType = QuranReaderDataType.Chapter,
  routeChapterId = null,
  routePageNumber = null,
  routeLookupRange = null,
  routeIdentity = '',
}) => {
  const dispatch = useDispatch();
  const router = useRouter();
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const mem = useSelector(selectMemorization);
  const { tasmee } = mem;

  const [voiceEnergy, setVoiceEnergy] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [totalWords, setTotalWords] = useState(0);
  const [isSpecLoading, setIsSpecLoading] = useState(false);

  const recorderRef = useRef<BrowserMicRecorder | null>(null);
  const currentSpecRef = useRef<AyahRevealSpec | null>(null);
  const nextSpecRef = useRef<AyahRevealSpec | null>(null);
  const revealedCountRef = useRef(0);
  const isProcessingChunkRef = useRef(false);
  const pendingStreamChunksRef = useRef<Float32Array[]>([]);
  const drainStreamChunksRef = useRef<() => Promise<void>>(async () => undefined);
  const isAdvancingRef = useRef(false);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastVoiceActiveMsRef = useRef(0);
  const hadSilenceGapRef = useRef(false);
  const activeCoordsRef = useRef<SurahAyahCoords>({
    surah: tasmee.isEnabled ? tasmee.activeSurah : currentSurah,
    ayah: tasmee.isEnabled ? tasmee.activeAyah : currentAyah,
  });
  const loadSeqRef = useRef(0);
  const pendingCarryRef = useRef<{ surah: number; ayah: number; count: number } | null>(null);
  const lastRouteIdentityRef = useRef<string>(routeIdentity);
  const tasmeeStageRef = useRef<TasmeeStage>(tasmee.stage);
  tasmeeStageRef.current = tasmee.stage;
  const startListeningRef = useRef<() => Promise<void>>(async () => undefined);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    isAdvancingRef.current = false;
  }, []);

  const stopMicHardware = useCallback(() => {
    clearAdvanceTimer();
    pendingStreamChunksRef.current = [];
    if (recorderRef.current) {
      recorderRef.current.stop();
      recorderRef.current = null;
    }
    setVoiceEnergy(0);
  }, [clearAdvanceTimer]);

  const navigateReaderIfNeeded = useCallback(
    (targetSurah: number, targetAyah: number, resumeListeningAfterNav: boolean): boolean => {
      const isTargetInDom = Boolean(findVerseElementInDom(targetSurah, targetAyah));
      const targetUrl = computeTasmeeRouteNavigationTarget({
        targetSurah,
        targetAyah,
        quranReaderDataType,
        routeChapterId,
        routePageNumber,
        routeLookupRange,
        isTargetInDom,
      });

      if (!targetUrl) {
        return false;
      }

      if (resumeListeningAfterNav) {
        pendingCrossRouteTasmeeResume = { surah: targetSurah, ayah: targetAyah };
      } else {
        pendingCrossRouteTasmeeResume = null;
      }
      stopMicHardware();
      dispatch(
        updateTasmeeState({
          activeSurah: targetSurah,
          activeAyah: targetAyah,
          stage: TasmeeStage.READY,
          errorMessage: null,
        }),
      );
      router.push(targetUrl).catch(() => undefined);
      return true;
    },
    [
      quranReaderDataType,
      routeChapterId,
      routePageNumber,
      routeLookupRange,
      stopMicHardware,
      dispatch,
      router,
    ],
  );

  // Single-flight verse metadata loader (never matches stale specs and preserves cross-ayah carryCount)
  const loadAyahSpecs = useCallback(
    async (surah: number, ayah: number): Promise<AyahRevealSpec | null> => {
      loadSeqRef.current += 1;
      const mySeq = loadSeqRef.current;

      activeCoordsRef.current = { surah, ayah };
      currentSpecRef.current = null;
      nextSpecRef.current = null;
      setIsSpecLoading(true);

      const pendingCarry = pendingCarryRef.current;
      const initialCarry =
        pendingCarry && pendingCarry.surah === surah && pendingCarry.ayah === ayah
          ? pendingCarry.count
          : 0;
      pendingCarryRef.current = null;

      revealedCountRef.current = initialCarry;
      setRevealedCount(initialCarry);

      try {
        const verse = await teacherRepository.getVerse('husary_muallim', surah, ayah, (p) => {
          if (loadSeqRef.current !== mySeq) return;
          dispatch(
            updateTasmeeState({
              downloadPercent: p.overallPercent,
              downloadLabel: p.label,
            }),
          );
        });
        if (loadSeqRef.current !== mySeq) return null;

        if (!verse) {
          currentSpecRef.current = null;
          nextSpecRef.current = null;
          setTotalWords(0);
          setIsSpecLoading(false);
          return null;
        }

        const spec = buildRevealSpecFromVerse(verse);
        currentSpecRef.current = spec;
        const clampedCarry = Math.min(initialCarry, spec.uthmaniWords.length);
        revealedCountRef.current = clampedCarry;
        setRevealedCount(clampedCarry);
        setTotalWords(spec.uthmaniWords.length);
        setIsSpecLoading(false);

        if (clampedCarry > 0) {
          dispatch(
            revealWordsUpToCount({
              verseKey: `${surah}:${ayah}`,
              count: clampedCarry,
              totalWordsInVerse: spec.uthmaniWords.length,
            }),
          );
        }

        // Scroll exact verse into view (supports multi-verse Mushaf lines and virtualized pages)
        scrollReaderToVerse(surah, ayah);

        // Drain any live speech chunks buffered while this Ayah's metadata was loading
        if (recorderRef.current?.isRecording() && pendingStreamChunksRef.current.length > 0) {
          drainStreamChunksRef.current().catch(() => undefined);
        }

        // Preload next Ayah spec (including across Surah boundaries for seamless continuation)
        const nextCoords = teacherRepository.getNextAyahCoords(surah, ayah);
        if (nextCoords) {
          teacherRepository
            .getVerse('husary_muallim', nextCoords.surah, nextCoords.ayah)
            .then((nextV) => {
              if (loadSeqRef.current === mySeq) {
                nextSpecRef.current = nextV ? buildRevealSpecFromVerse(nextV) : null;
              }
            })
            .catch(() => {
              if (loadSeqRef.current === mySeq) {
                nextSpecRef.current = null;
              }
            });
        } else {
          nextSpecRef.current = null;
        }

        return spec;
      } catch (err: any) {
        if (loadSeqRef.current === mySeq) {
          setIsSpecLoading(false);
          dispatch(
            updateTasmeeState({
              stage: TasmeeStage.ERROR,
              errorMessage: err?.message || 'Could not load Surah verse metadata',
            }),
          );
        }
        return null;
      }
    },
    [dispatch],
  );

  // Keep Tasmee coordinates synced when the user navigates to a different Surah/Page route
  useEffect(() => {
    if (!routeIdentity) return;
    const routeChanged = lastRouteIdentityRef.current !== routeIdentity;
    lastRouteIdentityRef.current = routeIdentity;

    if (!tasmee.isEnabled) return;

    // If this route navigation was triggered by Tasmee crossing into the next Surah/Page, resume seamlessly!
    if (pendingCrossRouteTasmeeResume) {
      const target = pendingCrossRouteTasmeeResume;
      const targetOnThisChapter =
        quranReaderDataType !== QuranReaderDataType.Chapter ||
        routeChapterId === null ||
        routeChapterId === target.surah;
      if (targetOnThisChapter) {
        pendingCrossRouteTasmeeResume = null;
        if (tasmee.activeSurah !== target.surah || tasmee.activeAyah !== target.ayah) {
          dispatch(
            updateTasmeeState({
              activeSurah: target.surah,
              activeAyah: target.ayah,
            }),
          );
        }
        setTimeout(() => {
          startListeningRef.current().catch(() => undefined);
        }, 250);
        return;
      }
    }

    if (!routeChanged) return;

    // User manually switched to another Surah/Page via sidebar or URL: resync Tasmee to the new Surah/Ayah
    const isOutOfRoute =
      (quranReaderDataType === QuranReaderDataType.Chapter &&
        routeChapterId !== null &&
        tasmee.activeSurah !== routeChapterId) ||
      (quranReaderDataType === QuranReaderDataType.Page &&
        routePageNumber !== null &&
        !findVerseElementInDom(tasmee.activeSurah, tasmee.activeAyah));

    if (isOutOfRoute) {
      stopMicHardware();
      dispatch(
        updateTasmeeState({
          activeSurah: currentSurah,
          activeAyah: currentAyah,
          stage: TasmeeStage.READY,
          errorMessage: null,
        }),
      );
    }
  }, [
    routeIdentity,
    tasmee.isEnabled,
    tasmee.activeSurah,
    tasmee.activeAyah,
    quranReaderDataType,
    routeChapterId,
    routePageNumber,
    currentSurah,
    currentAyah,
    dispatch,
    stopMicHardware,
  ]);

  useEffect(() => {
    if (!tasmee.isEnabled) {
      pendingCrossRouteTasmeeResume = null;
      stopMicHardware();
      return;
    }
    loadAyahSpecs(tasmee.activeSurah, tasmee.activeAyah).catch(() => undefined);
  }, [tasmee.isEnabled, tasmee.activeSurah, tasmee.activeAyah, loadAyahSpecs, stopMicHardware]);

  useEffect(() => () => stopMicHardware(), [stopMicHardware]);

  const advanceToNextAyah = useCallback(
    async (carryCount = 0) => {
      if (isAdvancingRef.current) return;
      isAdvancingRef.current = true;
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }

      try {
        const { surah, ayah } = activeCoordsRef.current;
        const step = computeNextTasmeeStep({
          surah,
          ayah,
          activeRange: mem.activeRange,
        });

        if (step.kind === 'END_OF_QURAN') {
          stopMicHardware();
          dispatch(updateTasmeeState({ stage: TasmeeStage.READY }));
          return;
        }

        if (step.kind === 'WRAP_RANGE') {
          dispatch(incrementRangeCompletion());
          const navigated = navigateReaderIfNeeded(
            step.nextSurah,
            step.nextAyah,
            tasmeeStageRef.current === TasmeeStage.LISTENING,
          );
          if (!navigated) {
            pendingCarryRef.current = null;
            pendingStreamChunksRef.current = [];
            await quranAsrClient.resetStream();
            dispatch(
              updateTasmeeState({
                activeSurah: step.nextSurah,
                activeAyah: step.nextAyah,
              }),
            );
          }
          return;
        }

        const wasListening = tasmeeStageRef.current === TasmeeStage.LISTENING;
        const navigated = navigateReaderIfNeeded(step.nextSurah, step.nextAyah, wasListening);
        if (navigated) {
          return;
        }

        pendingCarryRef.current =
          carryCount > 0 ? { surah: step.nextSurah, ayah: step.nextAyah, count: carryCount } : null;
        if (pendingStreamChunksRef.current.length > 2) {
          pendingStreamChunksRef.current = pendingStreamChunksRef.current.slice(-2);
        }
        await quranAsrClient.resetStream();
        dispatch(
          updateTasmeeState({
            activeSurah: step.nextSurah,
            activeAyah: step.nextAyah,
          }),
        );
      } finally {
        isAdvancingRef.current = false;
        if (
          recorderRef.current?.isRecording() &&
          currentSpecRef.current &&
          pendingStreamChunksRef.current.length > 0
        ) {
          drainStreamChunksRef.current().catch(() => undefined);
        }
      }
    },
    [dispatch, mem.activeRange, navigateReaderIfNeeded, stopMicHardware],
  );

  const handleStartListening = useCallback(async () => {
    try {
      clearAdvanceTimer();
      dispatch(
        updateTasmeeState({
          stage: TasmeeStage.DOWNLOADING_MODELS,
          downloadPercent: 0,
          errorMessage: null,
        }),
      );

      const targetSurah = tasmee.activeSurah;
      const targetAyah = tasmee.activeAyah;

      // Always verify loaded spec matches the EXACT active (surah, ayah) before opening the mic
      const existingSpec = currentSpecRef.current;
      if (!existingSpec || existingSpec.surah !== targetSurah || existingSpec.ayah !== targetAyah) {
        const loaded = await loadAyahSpecs(targetSurah, targetAyah);
        if (!loaded) {
          throw new Error(
            isArabic
              ? 'تعذر تحميل بيانات الآية الحالية'
              : 'Could not load metadata for current Ayah',
          );
        }
      }

      await quranAsrClient.ensureStreamingReady(
        (progress) => {
          dispatch(
            updateTasmeeState({
              stage: TasmeeStage.DOWNLOADING_MODELS,
              downloadPercent: progress.overallPercent,
              downloadLabel: progress.label,
            }),
          );
        },
        () => {
          dispatch(updateTasmeeState({ stage: TasmeeStage.WARMING_UP }));
        },
      );
      await quranAsrClient.resetStream();
      pendingStreamChunksRef.current = [];

      if (recorderRef.current) {
        recorderRef.current.stop();
        recorderRef.current = null;
      }

      const drainStreamChunks = async () => {
        if (
          isProcessingChunkRef.current ||
          isAdvancingRef.current ||
          advanceTimerRef.current !== null
        ) {
          return;
        }
        const initialSpec = currentSpecRef.current;
        if (
          !initialSpec ||
          initialSpec.surah !== activeCoordsRef.current.surah ||
          initialSpec.ayah !== activeCoordsRef.current.ayah
        ) {
          return;
        }

        isProcessingChunkRef.current = true;
        try {
          while (pendingStreamChunksRef.current.length > 0) {
            const spec = currentSpecRef.current;
            if (
              !spec ||
              isAdvancingRef.current ||
              advanceTimerRef.current !== null ||
              spec.surah !== activeCoordsRef.current.surah ||
              spec.ayah !== activeCoordsRef.current.ayah
            ) {
              break;
            }

            const batch = concatPcmChunks(pendingStreamChunksRef.current.splice(0));
            // eslint-disable-next-line no-await-in-loop
            const decodedWords = await quranAsrClient.pushStreamingAudioChunk(batch);
            if (!decodedWords.length) continue;

            // Re-verify active spec didn't change while awaiting ASR worker
            if (
              currentSpecRef.current !== spec ||
              isAdvancingRef.current ||
              advanceTimerRef.current !== null
            ) {
              break;
            }

            const prevCount = revealedCountRef.current;
            const nextCount = computeNextRevealedCount(
              spec,
              prevCount,
              decodedWords,
              hadSilenceGapRef.current,
            );

            if (nextCount > prevCount) {
              revealedCountRef.current = nextCount;
              hadSilenceGapRef.current = false;
              setRevealedCount(nextCount);
              dispatch(
                revealWordsUpToCount({
                  verseKey: `${spec.surah}:${spec.ayah}`,
                  count: nextCount,
                  totalWordsInVerse: spec.uthmaniWords.length,
                }),
              );

              if (nextCount >= spec.uthmaniWords.length) {
                advanceTimerRef.current = setTimeout(() => {
                  advanceTimerRef.current = null;
                  advanceToNextAyah(0).catch(() => undefined);
                }, 260);
                break;
              }
            }

            // Cross-ayah continuation if near end of current Ayah
            const nextSpec = nextSpecRef.current;
            if (nextSpec) {
              const carry = evaluateCrossAyahContinuation(
                spec,
                revealedCountRef.current,
                nextSpec,
                decodedWords,
              );
              if (carry > 0) {
                dispatch(
                  revealFullVerse({
                    verseKey: `${spec.surah}:${spec.ayah}`,
                    totalWordsInVerse: spec.uthmaniWords.length,
                  }),
                );
                // eslint-disable-next-line no-await-in-loop
                await advanceToNextAyah(carry);
                break;
              }
            }
          }
        } finally {
          isProcessingChunkRef.current = false;
        }
      };
      drainStreamChunksRef.current = drainStreamChunks;

      const recorder = new BrowserMicRecorder();
      recorderRef.current = recorder;

      await recorder.start({
        chunkMs: 560,
        speakerDrainGuardMs: 120,
        onTelemetry: ({ rms, isVoiceActive }) => {
          const now = performance.now();
          if (isVoiceActive) {
            if (lastVoiceActiveMsRef.current > 0 && now - lastVoiceActiveMsRef.current > 650) {
              hadSilenceGapRef.current = true;
            }
            lastVoiceActiveMsRef.current = now;
            setVoiceEnergy(Math.min(1, Math.max(0.42, rms * 8)));
          } else {
            setVoiceEnergy(0);
          }
        },
        onChunk: (pcmChunk) => {
          pendingStreamChunksRef.current.push(pcmChunk);
          if (pendingStreamChunksRef.current.length > 14) {
            pendingStreamChunksRef.current.shift();
          }
          drainStreamChunks().catch(() => undefined);
        },
      });

      dispatch(updateTasmeeState({ stage: TasmeeStage.LISTENING, errorMessage: null }));
    } catch (err: any) {
      stopMicHardware();
      dispatch(
        updateTasmeeState({
          stage: TasmeeStage.ERROR,
          errorMessage: err?.message || 'Microphone or AI model error',
        }),
      );
    }
  }, [
    clearAdvanceTimer,
    dispatch,
    isArabic,
    loadAyahSpecs,
    tasmee.activeSurah,
    tasmee.activeAyah,
    advanceToNextAyah,
    stopMicHardware,
  ]);

  startListeningRef.current = handleStartListening;

  const handleMicClick = () => {
    if (tasmee.stage === TasmeeStage.LISTENING) {
      pendingCrossRouteTasmeeResume = null;
      stopMicHardware();
      dispatch(updateTasmeeState({ stage: TasmeeStage.READY }));
      return;
    }
    if (
      tasmee.stage === TasmeeStage.DOWNLOADING_MODELS ||
      tasmee.stage === TasmeeStage.WARMING_UP
    ) {
      return;
    }
    handleStartListening();
  };

  const handleManualStep = (target: SurahAyahCoords | null) => {
    if (!target) return;
    clearAdvanceTimer();
    pendingCarryRef.current = null;
    pendingStreamChunksRef.current = [];
    const wasListening = tasmee.stage === TasmeeStage.LISTENING;
    const navigated = navigateReaderIfNeeded(target.surah, target.ayah, wasListening);
    if (!navigated) {
      dispatch(updateTasmeeState({ activeSurah: target.surah, activeAyah: target.ayah }));
      quranAsrClient.resetStream().catch(() => undefined);
    }
  };

  const handlePrevAyah = () => {
    const prev = teacherRepository.getPrevAyahCoords(tasmee.activeSurah, tasmee.activeAyah);
    handleManualStep(prev);
  };

  const handleNextAyah = () => {
    const next = teacherRepository.getNextAyahCoords(tasmee.activeSurah, tasmee.activeAyah);
    handleManualStep(next);
  };

  const handleSyncToCurrentView = () => {
    const visible = detectVisibleVerseInDom() || { surah: currentSurah, ayah: currentAyah };
    handleManualStep(visible);
  };

  // Case A: Live Recitation (Tasmee') Dock
  if (tasmee.isEnabled) {
    let orbMode: MicOrbMode = 'ready';
    if (tasmee.stage === TasmeeStage.DOWNLOADING_MODELS) orbMode = 'downloading';
    else if (tasmee.stage === TasmeeStage.WARMING_UP) orbMode = 'warming';
    else if (tasmee.stage === TasmeeStage.LISTENING) orbMode = 'listening';
    else if (tasmee.stage === TasmeeStage.ERROR) orbMode = 'error';

    let statusText = isArabic ? 'اضغط الميكروفون للبدء' : 'Tap mic to start';
    if (isSpecLoading && tasmee.stage !== TasmeeStage.DOWNLOADING_MODELS) {
      statusText = isArabic ? 'جاري تحميل الآية...' : 'Loading Ayah...';
    } else if (tasmee.stage === TasmeeStage.DOWNLOADING_MODELS) {
      statusText = isArabic
        ? `تحميل النموذج ${tasmee.downloadPercent}٪`
        : `Downloading AI ${tasmee.downloadPercent}%`;
    } else if (tasmee.stage === TasmeeStage.WARMING_UP) {
      statusText = isArabic ? 'تجهيز المعالج...' : 'Warming up AI...';
    } else if (tasmee.stage === TasmeeStage.LISTENING) {
      statusText =
        totalWords > 0
          ? `${revealedCount} / ${totalWords}`
          : isArabic
          ? 'جاري الاستماع...'
          : 'Listening...';
    } else if (tasmee.stage === TasmeeStage.ERROR) {
      statusText =
        tasmee.errorMessage || (isArabic ? 'حدث خطأ — أعد المحاولة' : 'Error — tap to retry');
    }

    const surahTitle = isArabic
      ? getSurahNameAr(tasmee.activeSurah)
      : getSurahNameEn(tasmee.activeSurah);

    const hasScrolledAwayWhilePaused =
      tasmee.stage === TasmeeStage.READY &&
      (currentSurah !== tasmee.activeSurah || currentAyah !== tasmee.activeAyah);

    return (
      <div className={styles.dockWrapper} dir={isArabic ? 'rtl' : 'ltr'}>
        <div className={styles.dockPill}>
          <button
            type="button"
            className={styles.navBtn}
            onClick={handlePrevAyah}
            aria-label={isArabic ? 'الآية السابقة' : 'Previous Ayah'}
            title={isArabic ? 'الآية السابقة' : 'Previous Ayah'}
          >
            {isArabic ? '›' : '‹'}
          </button>

          <div className={styles.statusBadge}>
            <span className={styles.ayahRef}>
              {surahTitle} {tasmee.activeSurah}:{tasmee.activeAyah}
            </span>
            <span
              className={classNames(styles.statusHint, {
                [styles.statusHintActive]: tasmee.stage === TasmeeStage.LISTENING,
                [styles.statusHintError]: tasmee.stage === TasmeeStage.ERROR,
              })}
            >
              {statusText}
            </span>
          </div>

          <GlowingMicButton
            mode={orbMode}
            voiceEnergy={voiceEnergy}
            downloadPercent={tasmee.downloadPercent}
            ariaLabel={
              tasmee.stage === TasmeeStage.LISTENING
                ? isArabic
                  ? 'إيقاف الاستماع'
                  : 'Pause live recitation'
                : isArabic
                ? 'بدء التسميع الحي'
                : 'Start live recitation'
            }
            onClick={handleMicClick}
          />

          <button
            type="button"
            className={styles.navBtn}
            onClick={handleNextAyah}
            aria-label={isArabic ? 'الآية التالية' : 'Next Ayah'}
            title={isArabic ? 'الآية التالية' : 'Next Ayah'}
          >
            {isArabic ? '‹' : '›'}
          </button>

          {hasScrolledAwayWhilePaused && (
            <button
              type="button"
              className={styles.navBtn}
              onClick={handleSyncToCurrentView}
              title={
                isArabic
                  ? `ابدأ التسميع من الموضع الحالي (${currentSurah}:${currentAyah})`
                  : `Jump Live Recite to visible verse (${currentSurah}:${currentAyah})`
              }
            >
              📍 {currentSurah}:{currentAyah}
            </button>
          )}

          <button
            type="button"
            className={styles.navBtn}
            onClick={() => dispatch(setMemorizationOptionsOpen(true))}
          >
            {isArabic ? 'خيارات' : 'Options'}
          </button>

          <button
            type="button"
            className={styles.closeCircle}
            onClick={() => {
              pendingCrossRouteTasmeeResume = null;
              stopMicHardware();
              dispatch(closeTasmee());
            }}
            aria-label={isArabic ? 'إغلاق التسميع' : 'Close live recitation'}
          >
            ×
          </button>
        </div>
      </div>
    );
  }

  // Case B: Compact Hide-Text Memorization Bar (when Hide Text is enabled without Tasmee')
  if (!mem.isHiddenModeEnabled) return null;

  return (
    <div className={styles.dockWrapper} dir={isArabic ? 'rtl' : 'ltr'}>
      <div className={styles.dockPill}>
        <button type="button" className={styles.navBtn} onClick={() => dispatch(hideAllWords())}>
          {isArabic ? 'إخفاء الكل' : 'Hide All'}
        </button>

        <button
          type="button"
          className={styles.navBtn}
          onClick={() => {
            const visible = detectVisibleVerseInDom();
            const targetSurah = visible?.surah ?? currentSurah;
            const targetMax = getAyahCountForSurah(targetSurah);
            const targetAyah = Math.max(1, Math.min(targetMax, visible?.ayah ?? currentAyah));
            dispatch(openTasmeeReady({ surah: targetSurah, ayah: targetAyah }));
          }}
          style={{
            background: 'rgba(16, 185, 129, 0.22)',
            borderColor: '#10b981',
            color: '#6ee7b7',
          }}
        >
          🎙 {isArabic ? 'التسميع الحي' : 'Live Recite'}
        </button>

        <button
          type="button"
          className={styles.navBtn}
          onClick={() => dispatch(setMemorizationOptionsOpen(true))}
        >
          {isArabic ? 'خيارات' : 'Options'}
        </button>

        <button
          type="button"
          className={styles.closeCircle}
          onClick={() => dispatch(setHiddenModeEnabled(false))}
          aria-label={isArabic ? 'إظهار النص' : 'Show text'}
        >
          ×
        </button>
      </div>
    </div>
  );
};

export default LiveTasmeeDock;
