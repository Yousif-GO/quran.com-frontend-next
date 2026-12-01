import React, { useCallback, useEffect, useRef, useState } from 'react';

import classNames from 'classnames';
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
import { BrowserMicRecorder } from '@/quranai/audio/micRecorder';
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

interface LiveTasmeeDockProps {
  currentSurah: number;
  currentAyah: number;
}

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

/**
 * Normal-mode floating dock supporting:
 * 1. Live Recitation (Tasmee') — opens armed in READY state, glowing mic glyph when listening,
 *    zero detected-word highlight drawer (clean in-place Mushaf reveal only).
 * 2. Compact Hide-Text Memorization bar when Hide Text is active without Tasmee'.
 */
const LiveTasmeeDock: React.FC<LiveTasmeeDockProps> = ({ currentSurah, currentAyah }) => {
  const dispatch = useDispatch();
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const mem = useSelector(selectMemorization);
  const { tasmee } = mem;

  const [voiceEnergy, setVoiceEnergy] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [totalWords, setTotalWords] = useState(0);

  const recorderRef = useRef<BrowserMicRecorder | null>(null);
  const currentSpecRef = useRef<AyahRevealSpec | null>(null);
  const nextSpecRef = useRef<AyahRevealSpec | null>(null);
  const revealedCountRef = useRef(0);
  const isProcessingChunkRef = useRef(false);
  const lastVoiceActiveMsRef = useRef(0);
  const hadSilenceGapRef = useRef(false);
  const activeCoordsRef = useRef({ surah: currentSurah, ayah: currentAyah });

  const stopMicHardware = useCallback(() => {
    if (recorderRef.current) {
      recorderRef.current.stop();
      recorderRef.current = null;
    }
    setVoiceEnergy(0);
  }, []);

  // Load verse metadata (and next verse for seamless cross-ayah continuation)
  const loadAyahSpecs = useCallback(async (surah: number, ayah: number) => {
    activeCoordsRef.current = { surah, ayah };
    revealedCountRef.current = 0;
    setRevealedCount(0);

    const verse = await teacherRepository.getVerse('husary_muallim', surah, ayah);
    if (verse) {
      const spec = buildRevealSpecFromVerse(verse);
      currentSpecRef.current = spec;
      setTotalWords(spec.uthmaniWords.length);

      const nextCoords = teacherRepository.getNextAyahCoords(surah, ayah);
      if (nextCoords && nextCoords.surah === surah) {
        const nextV = await teacherRepository.getVerse(
          'husary_muallim',
          nextCoords.surah,
          nextCoords.ayah,
        );
        nextSpecRef.current = nextV ? buildRevealSpecFromVerse(nextV) : null;
      } else {
        nextSpecRef.current = null;
      }
    } else {
      currentSpecRef.current = null;
      nextSpecRef.current = null;
      setTotalWords(0);
    }

    // Smoothly scroll the Mushaf verse into view
    if (typeof document !== 'undefined') {
      const el = document.querySelector(`[data-verse-key="${surah}:${ayah}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  useEffect(() => {
    if (!tasmee.isEnabled) {
      stopMicHardware();
      return;
    }
    loadAyahSpecs(tasmee.activeSurah, tasmee.activeAyah).catch(() => undefined);
  }, [tasmee.isEnabled, tasmee.activeSurah, tasmee.activeAyah, loadAyahSpecs, stopMicHardware]);

  useEffect(() => () => stopMicHardware(), [stopMicHardware]);

  const advanceToNextAyah = useCallback(
    async (carryCount = 0) => {
      const { surah, ayah } = activeCoordsRef.current;
      const next = teacherRepository.getNextAyahCoords(surah, ayah);
      if (!next) return;

      // Check active memorization range wrap-around
      if (mem.activeRange) {
        const [, endA] = mem.activeRange.endVerseKey.split(':').map(Number);
        const [startS, startA] = mem.activeRange.startVerseKey.split(':').map(Number);
        if (ayah >= endA) {
          dispatch(incrementRangeCompletion());
          dispatch(updateTasmeeState({ activeSurah: startS, activeAyah: startA }));
          await quranAsrClient.resetStream();
          return;
        }
      }

      dispatch(updateTasmeeState({ activeSurah: next.surah, activeAyah: next.ayah }));
      await quranAsrClient.resetStream();
      if (carryCount > 0) {
        revealedCountRef.current = carryCount;
        setRevealedCount(carryCount);
        dispatch(
          revealWordsUpToCount({
            verseKey: `${next.surah}:${next.ayah}`,
            count: carryCount,
          }),
        );
      }
    },
    [dispatch, mem.activeRange],
  );

  const handleStartListening = useCallback(async () => {
    try {
      dispatch(
        updateTasmeeState({
          stage: TasmeeStage.DOWNLOADING_MODELS,
          downloadPercent: 0,
          errorMessage: null,
        }),
      );

      if (!currentSpecRef.current) {
        await loadAyahSpecs(tasmee.activeSurah, tasmee.activeAyah);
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
        onChunk: async (pcmChunk) => {
          if (isProcessingChunkRef.current) return;
          const spec = currentSpecRef.current;
          if (!spec) return;
          isProcessingChunkRef.current = true;
          try {
            const decodedWords = await quranAsrClient.pushStreamingAudioChunk(pcmChunk);
            if (!decodedWords.length) return;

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
                setTimeout(() => {
                  advanceToNextAyah(0).catch(() => undefined);
                }, 280);
                return;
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
                await advanceToNextAyah(carry);
              }
            }
          } finally {
            isProcessingChunkRef.current = false;
          }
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
    dispatch,
    loadAyahSpecs,
    tasmee.activeSurah,
    tasmee.activeAyah,
    advanceToNextAyah,
    stopMicHardware,
  ]);

  const handleMicClick = () => {
    if (tasmee.stage === TasmeeStage.LISTENING) {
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

  const handlePrevAyah = () => {
    const prev = teacherRepository.getPrevAyahCoords(tasmee.activeSurah, tasmee.activeAyah);
    if (!prev) return;
    dispatch(updateTasmeeState({ activeSurah: prev.surah, activeAyah: prev.ayah }));
    quranAsrClient.resetStream().catch(() => undefined);
  };

  const handleNextAyah = () => {
    const next = teacherRepository.getNextAyahCoords(tasmee.activeSurah, tasmee.activeAyah);
    if (!next) return;
    dispatch(updateTasmeeState({ activeSurah: next.surah, activeAyah: next.ayah }));
    quranAsrClient.resetStream().catch(() => undefined);
  };

  // Case A: Live Recitation (Tasmee') Dock
  if (tasmee.isEnabled) {
    let orbMode: MicOrbMode = 'ready';
    if (tasmee.stage === TasmeeStage.DOWNLOADING_MODELS) orbMode = 'downloading';
    else if (tasmee.stage === TasmeeStage.WARMING_UP) orbMode = 'warming';
    else if (tasmee.stage === TasmeeStage.LISTENING) orbMode = 'listening';
    else if (tasmee.stage === TasmeeStage.ERROR) orbMode = 'error';

    let statusText = isArabic ? 'اضغط الميكروفون للبدء' : 'Tap mic to start';
    if (tasmee.stage === TasmeeStage.DOWNLOADING_MODELS) {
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

    return (
      <div className={styles.dockWrapper}>
        <div className={styles.dockPill}>
          <button
            type="button"
            className={styles.navBtn}
            onClick={handlePrevAyah}
            aria-label={isArabic ? 'الآية السابقة' : 'Previous Ayah'}
          >
            ‹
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
          >
            ›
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
            onClick={() => {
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

  const maxAyah = getAyahCountForSurah(currentSurah);
  return (
    <div className={styles.dockWrapper}>
      <div className={styles.dockPill}>
        <button type="button" className={styles.navBtn} onClick={() => dispatch(hideAllWords())}>
          {isArabic ? 'إخفاء الكل' : 'Hide All'}
        </button>

        <button
          type="button"
          className={styles.navBtn}
          onClick={() =>
            dispatch(
              openTasmeeReady({
                surah: currentSurah,
                ayah: Math.max(1, Math.min(maxAyah, currentAyah)),
              }),
            )
          }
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
