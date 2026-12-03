import React, { useEffect, useState } from 'react';

import classNames from 'classnames';
import Link from 'next/link';
import useTranslation from 'next-translate/useTranslation';
import { useDispatch, useSelector } from 'react-redux';

import CrescentIslandIcon from './CrescentIslandIcon';
import styles from './MemorizationOptionsModal.module.scss';

import { ALL_TAJWEED_PAGES, JUZ_AMMA_TAJWEED_PAGES } from '@/quranai/tajweed/madaniPageIndex';
import {
  downloadTajweedPagesBatch,
  getTajweedCacheStats,
  TajweedCacheStats,
} from '@/quranai/tajweed/tajweedPageStore';
import { detectVisibleVerseInDom } from '@/quranai/teacher/tasmeeNavigation';
import {
  getAyahCountForSurah,
  getSurahNameAr,
  getSurahNameEn,
} from '@/quranai/teacher/teacherRepository';
import { RevealMode } from '@/quranai/types';
import {
  closeTasmee,
  hideAllWords,
  openTasmeeReady,
  selectMemorization,
  setActiveRange,
  setHiddenModeEnabled,
  setMemorizationOptionsOpen,
  setRevealMode,
  setWordWindowSize,
  updateTasmeeState,
} from '@/redux/slices/QuranReader/memorization';

interface MemorizationOptionsModalProps {
  currentSurah: number;
  currentAyah: number;
}

const REVEAL_MODE_OPTIONS: Array<{ mode: RevealMode; labelEn: string; labelAr: string }> = [
  { mode: RevealMode.WORD_BY_WORD, labelEn: 'Word by Word', labelAr: 'كلمة بكلمة' },
  { mode: RevealMode.SINGLE_WORD, labelEn: 'Single Word', labelAr: 'كلمة واحدة' },
  { mode: RevealMode.WORD_WINDOW, labelEn: 'Word Window', labelAr: 'نافذة كلمات' },
  { mode: RevealMode.FULL_AYAH, labelEn: 'Full Ayah', labelAr: 'آية كاملة' },
  {
    mode: RevealMode.SINGLE_WORD_TAJWEED,
    labelEn: 'Single Word Tajweed',
    labelAr: 'كلمة واحدة بالتجويد',
  },
];

const WINDOW_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 8, 10, -1];
const REPEAT_OPTIONS = [1, 2, 3, 5, 10, -1];

const MemorizationOptionsModal: React.FC<MemorizationOptionsModalProps> = ({
  currentSurah,
  currentAyah,
}) => {
  const dispatch = useDispatch();
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const mem = useSelector(selectMemorization);

  const maxAyah = Math.max(1, getAyahCountForSurah(currentSurah));
  const [rangeStartAyah, setRangeStartAyah] = useState(currentAyah);
  const [rangeEndAyah, setRangeEndAyah] = useState(Math.min(maxAyah, currentAyah + 4));
  const [rangeRepeats, setRangeRepeats] = useState(-1);
  const [tajweedStats, setTajweedStats] = useState<TajweedCacheStats | null>(null);
  const [tajweedPct, setTajweedPct] = useState<number | null>(null);

  useEffect(() => {
    if (!mem.isOptionsModalOpen) return;
    const clampedStart = Math.max(1, Math.min(maxAyah, currentAyah));
    setRangeStartAyah(clampedStart);
    setRangeEndAyah(Math.min(maxAyah, clampedStart + 4));
    getTajweedCacheStats()
      .then(setTajweedStats)
      .catch(() => undefined);
  }, [mem.isOptionsModalOpen, currentSurah, currentAyah, maxAyah]);

  if (!mem.isOptionsModalOpen) return null;

  const handleDownloadTajweed = async (pages: readonly number[]) => {
    setTajweedPct(0);
    try {
      const updated = await downloadTajweedPagesBatch(pages, (p) => setTajweedPct(p.percent));
      setTajweedStats(updated);
    } catch {
      // ignore if cancelled
    } finally {
      setTajweedPct(null);
    }
  };

  const close = () => dispatch(setMemorizationOptionsOpen(false));

  const handleToggleTasmee = () => {
    if (mem.tasmee.isEnabled) {
      dispatch(closeTasmee());
    } else {
      const visible = detectVisibleVerseInDom();
      const targetSurah = visible?.surah ?? currentSurah;
      const targetMax = Math.max(1, getAyahCountForSurah(targetSurah));
      const targetAyah = Math.max(1, Math.min(targetMax, visible?.ayah ?? currentAyah));
      dispatch(openTasmeeReady({ surah: targetSurah, ayah: targetAyah }));
    }
  };

  const handleApplyRange = () => {
    const start = Math.max(1, Math.min(maxAyah, rangeStartAyah));
    const end = Math.max(start, Math.min(maxAyah, rangeEndAyah));
    dispatch(
      setActiveRange({
        startVerseKey: `${currentSurah}:${start}`,
        endVerseKey: `${currentSurah}:${end}`,
        targetRepetitions: rangeRepeats,
        completedRepetitions: 0,
      }),
    );
    if (mem.tasmee.isEnabled) {
      dispatch(updateTasmeeState({ activeSurah: currentSurah, activeAyah: start }));
    }
    close();
  };

  const surahLabel = isArabic
    ? `سورة ${getSurahNameAr(currentSurah)}`
    : `Surah ${getSurahNameEn(currentSurah)}`;

  return (
    <div
      className={styles.backdrop}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={isArabic ? 'خيارات الحفظ والتسميع' : 'Memorization & Live Recitation Options'}
    >
      <div className={styles.sheet}>
        <div className={styles.header}>
          <div>
            <h2 className={styles.title}>
              {isArabic ? 'الحفظ والتسميع الحي' : 'Memorization & Live Recitation'}
            </h2>
            <p className={styles.subtitle}>
              {surahLabel} · {isArabic ? '١٠٠٪ محلي على جهازك' : '100% private on-device AI'}
            </p>
          </div>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={close}
            aria-label={isArabic ? 'إغلاق' : 'Close'}
          >
            ×
          </button>
        </div>

        {/* 1. Live Recitation (Tasmee') */}
        <div className={styles.section}>
          <div className={styles.rowBetween}>
            <div>
              <div className={styles.rowTitle}>
                {isArabic ? 'التسميع الحي (تلاوة وكشف تلقائي)' : "Live Recitation (Tasmee')"}
              </div>
              <div className={styles.rowHint}>
                {isArabic
                  ? 'اضغط على الميكروفون للبدء — تظهر الكلمات أثناء تلاوتك بدون إنترنت'
                  : 'Press the glowing mic to start — words reveal on the Mushaf offline as you recite'}
              </div>
            </div>
            <button
              type="button"
              className={classNames(styles.primaryActionBtn, {
                [styles.activeActionBtn]: mem.tasmee.isEnabled,
              })}
              onClick={handleToggleTasmee}
            >
              {mem.tasmee.isEnabled
                ? isArabic
                  ? 'إيقاف'
                  : 'Stop'
                : isArabic
                ? 'تشغيل التسميع'
                : 'Open Tasmee'}
            </button>
          </div>
        </div>

        {/* 2. In-Place Hide / Show Text & 5 Reveal Modes */}
        <div className={styles.section}>
          <div className={styles.rowBetween}>
            <div>
              <div className={styles.rowTitle}>
                {isArabic ? 'إخفاء نص المصحف للحفظ' : 'Hide Mushaf Text (In-Place)'}
              </div>
              <div className={styles.rowHint}>
                {isArabic
                  ? 'تُخفى الكلمات في مكانها مع بقاء أرقام الآيات ﴿١﴾ ظاهرة'
                  : 'Masks words in place while preserving Ayah end medallions ﴿١﴾'}
              </div>
            </div>
            <button
              type="button"
              className={classNames(styles.toggleSwitch, {
                [styles.toggleSwitchOn]: mem.isHiddenModeEnabled,
              })}
              aria-pressed={mem.isHiddenModeEnabled}
              aria-label={isArabic ? 'تبديل إخفاء النص' : 'Toggle hide text'}
              onClick={() => dispatch(setHiddenModeEnabled(!mem.isHiddenModeEnabled))}
            />
          </div>

          <div style={{ marginTop: 14 }}>
            <div className={styles.sectionLabel}>
              {isArabic ? 'نمط كشف الكلمات' : 'Reveal Mode'}
            </div>
            <div className={styles.chipGrid}>
              {REVEAL_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.mode}
                  type="button"
                  className={classNames(styles.chip, {
                    [styles.chipSelected]: mem.revealMode === opt.mode,
                  })}
                  onClick={() => {
                    dispatch(setRevealMode(opt.mode));
                    if (!mem.isHiddenModeEnabled) dispatch(setHiddenModeEnabled(true));
                  }}
                >
                  {isArabic ? opt.labelAr : opt.labelEn}
                </button>
              ))}
            </div>
          </div>

          {mem.revealMode === RevealMode.WORD_WINDOW && (
            <div style={{ marginTop: 12 }}>
              <div className={styles.sectionLabel}>
                {isArabic ? 'حجم نافذة الكلمات السابقة' : 'Previous Words Window'}
              </div>
              <div className={styles.chipGrid}>
                {WINDOW_OPTIONS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={classNames(styles.chip, {
                      [styles.chipSelected]: mem.wordWindowSize === w,
                    })}
                    onClick={() => dispatch(setWordWindowSize(w))}
                  >
                    {w < 0 ? (isArabic ? 'الآية كاملة' : 'Full Ayah') : `${w}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mem.isHiddenModeEnabled && (
            <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className={styles.chip}
                onClick={() => dispatch(hideAllWords())}
              >
                {isArabic ? 'إعادة إخفاء كل الكلمات' : 'Re-hide all revealed words'}
              </button>
            </div>
          )}
        </div>

        {/* 3. Memorization Range Repetition */}
        <div className={styles.section}>
          <div className={styles.rowBetween}>
            <div className={styles.rowTitle}>
              {isArabic ? 'تكرار مقطع للحفظ' : 'Memorization Range Repetition'}
            </div>
            {mem.activeRange && (
              <button
                type="button"
                className={styles.chip}
                onClick={() => dispatch(setActiveRange(null))}
              >
                {isArabic ? 'إلغاء النطاق' : 'Clear Range'}
              </button>
            )}
          </div>
          <div className={styles.rangeInputs}>
            <div className={styles.inputGroup}>
              <label htmlFor="mem-start-ayah">{isArabic ? 'من الآية' : 'From Ayah'}</label>
              <input
                id="mem-start-ayah"
                type="number"
                min={1}
                max={maxAyah}
                value={rangeStartAyah}
                onChange={(e) => setRangeStartAyah(Number(e.target.value) || 1)}
              />
            </div>
            <div className={styles.inputGroup}>
              <label htmlFor="mem-end-ayah">{isArabic ? 'إلى الآية' : 'To Ayah'}</label>
              <input
                id="mem-end-ayah"
                type="number"
                min={rangeStartAyah}
                max={maxAyah}
                value={rangeEndAyah}
                onChange={(e) => setRangeEndAyah(Number(e.target.value) || rangeStartAyah)}
              />
            </div>
          </div>
          <div style={{ marginTop: 10 }} className={styles.rowBetween}>
            <div className={styles.chipGrid}>
              {REPEAT_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  className={classNames(styles.chip, {
                    [styles.chipSelected]: rangeRepeats === r,
                  })}
                  onClick={() => setRangeRepeats(r)}
                >
                  {r < 0 ? '∞' : `${r}×`}
                </button>
              ))}
            </div>
            <button type="button" className={styles.primaryActionBtn} onClick={handleApplyRange}>
              {isArabic ? 'تفعيل المقطع' : 'Start Range'}
            </button>
          </div>
        </div>

        {/* 4. Offline Tajweed Mushaf Pages */}
        <div className={styles.section}>
          <div className={styles.rowBetween}>
            <div>
              <div className={styles.rowTitle}>
                📖 {isArabic ? 'صفحات مصحف التجويد دون إنترنت' : 'Offline Tajweed Mushaf Pages'}
              </div>
              <div className={styles.rowHint}>
                {tajweedPct !== null
                  ? isArabic
                    ? `جاري الحفظ... ${tajweedPct}٪`
                    : `Downloading Tajweed pages... ${tajweedPct}%`
                  : tajweedStats
                  ? isArabic
                    ? `محفوظ: ${tajweedStats.cachedPagesCount} / ${tajweedStats.totalPages} صفحة (~${tajweedStats.estimatedMb} MB)`
                    : `Cached: ${tajweedStats.cachedPagesCount} / ${tajweedStats.totalPages} pages (~${tajweedStats.estimatedMb} MB)`
                  : isArabic
                  ? 'حمّل صفحات التجويد للعمل دون إنترنت'
                  : 'Download Tajweed pages for full offline reading'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={styles.chip}
                disabled={tajweedPct !== null}
                onClick={() => handleDownloadTajweed(JUZ_AMMA_TAJWEED_PAGES)}
              >
                {tajweedStats?.juzAmmaReady ? '✅' : '⬇️'}{' '}
                {isArabic ? 'جزء عمّ (٢٤)' : "Juz 'Amma (24)"}
              </button>
              <button
                type="button"
                className={styles.primaryActionBtn}
                disabled={tajweedPct !== null}
                onClick={() => handleDownloadTajweed(ALL_TAJWEED_PAGES)}
              >
                {tajweedStats?.fullQuranReady ? '✅' : '⬇️'}{' '}
                {isArabic ? 'المصحف (٦٠٤)' : 'All 604 Pages'}
              </button>
            </div>
          </div>
        </div>

        {/* 5. Memory Flashcards & Single Kids Mode Gateway */}
        <div className={styles.gatewayRow}>
          <Link href="/flashcards" className={styles.gatewayCard} onClick={close}>
            <span style={{ fontSize: 22 }} aria-hidden="true">
              🗂️
            </span>
            <div>
              <div className={styles.gatewayTitle}>
                {isArabic ? 'بطاقات المراجعة' : 'Memory Flashcards'}
              </div>
              <div className={styles.gatewayDesc}>
                {isArabic ? 'تكرار متباعد للقرآن والمتون' : '12-step spaced repetition'}
              </div>
            </div>
          </Link>

          <Link
            href="/"
            className={classNames(styles.gatewayCard, styles.kidsGatewayCard)}
            onClick={close}
          >
            <CrescentIslandIcon size={26} />
            <div>
              <div className={styles.gatewayTitle}>{isArabic ? 'وضع الأطفال' : 'Kids Mode'}</div>
              <div className={styles.gatewayDesc}>
                {isArabic ? 'جزر التقدم والمعلم التفاعلي' : 'Progress Islands & Teacher'}
              </div>
            </div>
          </Link>
        </div>

        <p className={styles.privacyNote}>
          {isArabic
            ? 'لا يتم رفع صوتك لأي خادم — نموذج FastConformer ONNX يعمل بالكامل داخل متصفحك'
            : 'Zero cloud audio upload — open FastConformer ONNX models run 100% locally in your browser'}
        </p>
      </div>
    </div>
  );
};

export default MemorizationOptionsModal;
