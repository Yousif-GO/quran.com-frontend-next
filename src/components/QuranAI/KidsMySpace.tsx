import React, { useEffect, useRef, useState } from 'react';

import classNames from 'classnames';
import Link from 'next/link';

import styles from './KidsMode.module.scss';

import {
  AsrCacheStats,
  BATCH_ASSETS,
  clearAsrCache,
  ensureAssetBundleCached,
  getAsrCacheStats,
  STREAMING_ASSETS,
} from '@/quranai/asr/assetCache';
import { KidsSettingsState, kidsSettingsStore } from '@/quranai/stores/kidsSettingsStore';
import { rewardsStore } from '@/quranai/stores/rewardsStore';
import { surahAnalysisStore } from '@/quranai/stores/surahAnalysisStore';
import {
  ALL_TAJWEED_PAGES,
  JUZ_AMMA_TAJWEED_PAGES,
  JUZ_TABARAK_TAJWEED_PAGES,
} from '@/quranai/tajweed/madaniPageIndex';
import {
  clearTajweedPageCache,
  downloadTajweedPagesBatch,
  getTajweedCacheStats,
  TajweedCacheStats,
} from '@/quranai/tajweed/tajweedPageStore';
import {
  estimateWordAudioWindow,
  getSurahNameEn,
  teacherRepository,
} from '@/quranai/teacher/teacherRepository';
import {
  DIFFICULTY_THRESHOLDS,
  KidsDifficultyLevel,
  SurahAnalysisSummary,
  TEACHER_QARIS,
  TeacherQariId,
} from '@/quranai/types';

interface KidsMySpaceProps {
  displayName: string;
  settings: KidsSettingsState;
  analysisSummaries: Record<number, SurahAnalysisSummary>;
  initialExpandedSurah?: number | null;
  isArabic: boolean;
  onPracticeAyah: (surah: number, ayah: number) => void;
}

const KidsMySpace: React.FC<KidsMySpaceProps> = ({
  displayName,
  settings,
  analysisSummaries,
  initialExpandedSurah = null,
  isArabic,
  onPracticeAyah,
}) => {
  const [nameDraft, setNameDraft] = useState(displayName);
  const [nameSaved, setNameSaved] = useState(false);
  const [cacheStats, setCacheStats] = useState<AsrCacheStats | null>(null);
  const [downloadingPercent, setDownloadingPercent] = useState<number | null>(null);
  const [downloadMsg, setDownloadMsg] = useState('');
  const [tajweedStats, setTajweedStats] = useState<TajweedCacheStats | null>(null);
  const [tajweedDownloadPct, setTajweedDownloadPct] = useState<number | null>(null);
  const [tajweedMsg, setTajweedMsg] = useState('');
  const tajweedAbortRef = useRef<AbortController | null>(null);
  const [selectedSurah, setSelectedSurah] = useState<number | null>(initialExpandedSurah);
  const [playingWordKey, setPlayingWordKey] = useState<string | null>(null);

  useEffect(() => {
    setNameDraft(displayName);
  }, [displayName]);

  useEffect(() => {
    if (initialExpandedSurah) setSelectedSurah(initialExpandedSurah);
  }, [initialExpandedSurah]);

  const refreshCacheStats = async () => {
    const [stats, tStats] = await Promise.all([getAsrCacheStats(), getTajweedCacheStats()]);
    setCacheStats(stats);
    setTajweedStats(tStats);
  };

  useEffect(() => {
    refreshCacheStats().catch(() => undefined);
    return () => {
      tajweedAbortRef.current?.abort();
    };
  }, []);

  const handleDownloadTajweedPages = async (
    pages: readonly number[],
    labelAr: string,
    labelEn: string,
  ) => {
    tajweedAbortRef.current?.abort();
    const controller = new AbortController();
    tajweedAbortRef.current = controller;
    setTajweedDownloadPct(0);
    setTajweedMsg(isArabic ? `جاري تحميل ${labelAr}...` : `Downloading ${labelEn}...`);
    try {
      const updated = await downloadTajweedPagesBatch(
        pages,
        (p) => {
          setTajweedDownloadPct(p.percent);
          setTajweedMsg(
            isArabic
              ? `صفحة ${p.currentPage} (${p.completedPages}/${p.totalPages} — ${p.percent}٪)`
              : `Page ${p.currentPage} (${p.completedPages}/${p.totalPages} — ${p.percent}%)`,
          );
        },
        controller.signal,
      );
      setTajweedStats(updated);
      setTajweedMsg(
        isArabic
          ? `✅ اكتمل حفظ ${updated.cachedPagesCount} / ${updated.totalPages} صفحة تجويد للعمل دون إنترنت`
          : `✅ Saved ${updated.cachedPagesCount} / ${updated.totalPages} Tajweed pages for offline use`,
      );
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setTajweedMsg(isArabic ? 'تم إيقاف التحميل' : 'Download paused');
        const partial = await getTajweedCacheStats();
        setTajweedStats(partial);
      } else {
        setTajweedMsg(err?.message || (isArabic ? 'تعذر التحميل' : 'Download failed'));
      }
    } finally {
      setTajweedDownloadPct(null);
      tajweedAbortRef.current = null;
    }
  };

  const handleClearTajweedPages = async () => {
    tajweedAbortRef.current?.abort();
    await clearTajweedPageCache();
    await refreshCacheStats();
    setTajweedMsg(isArabic ? 'تم مسح صفحات التجويد المحفوظة' : 'Tajweed pages cache cleared');
  };

  const handleSaveName = () => {
    rewardsStore.setLearnerName(nameDraft);
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 1800);
  };

  const handlePreDownloadAiModels = async () => {
    try {
      setDownloadingPercent(0);
      setDownloadMsg(
        isArabic
          ? 'جاري تحميل نماذج الذكاء الاصطناعي...'
          : 'Downloading offline Quran ASR models...',
      );
      await ensureAssetBundleCached([...STREAMING_ASSETS, ...BATCH_ASSETS], (p) => {
        setDownloadingPercent(p.overallPercent);
        setDownloadMsg(`${p.label} (${p.overallPercent}%)`);
      });
      setDownloadMsg(
        isArabic
          ? 'اكتمل التحميل! جاهز للعمل دون إنترنت ✓'
          : 'Models cached locally — 100% offline ready ✓',
      );
      await refreshCacheStats();
    } catch (err: any) {
      setDownloadMsg(err?.message || 'Download failed');
    } finally {
      setDownloadingPercent(null);
    }
  };

  const handleClearCache = async () => {
    await clearAsrCache();
    await refreshCacheStats();
    setDownloadMsg(isArabic ? 'تم مسح الذاكرة المؤقتة' : 'Model cache cleared');
  };

  const handlePlaySlowMoWord = async (surah: number, ayah: number, wordPos: number) => {
    const key = `${surah}:${ayah}:${wordPos}`;
    setPlayingWordKey(key);
    try {
      const verse = await teacherRepository.getVerse(settings.selectedTeacherQari, surah, ayah);
      if (!verse || !verse.turns.length) return;
      const turn =
        verse.turns.find(
          (t) => wordPos >= t.wordStartIdx + 1 && wordPos <= t.wordStartIdx + t.uthmaniWords.length,
        ) || verse.turns[0];
      const idxInTurn = Math.max(0, wordPos - 1 - turn.wordStartIdx);
      const { startSec, endSec } = estimateWordAudioWindow(turn, idxInTurn);

      const audio = new Audio(verse.audioUrl);
      audio.crossOrigin = 'anonymous';
      audio.playbackRate = 0.75;
      audio.currentTime = startSec;
      await audio.play();
      const durationMs = Math.max(600, ((endSec - startSec) / 0.75) * 1000);
      setTimeout(() => {
        audio.pause();
        setPlayingWordKey(null);
      }, durationMs);
    } catch {
      setPlayingWordKey(null);
    }
  };

  const practicedList = Object.values(analysisSummaries).sort((a, b) => a.surah - b.surah);
  const activeAnalysis = selectedSurah ? analysisSummaries[selectedSurah] : practicedList[0];

  return (
    <div>
      {/* 1. Learner Profile */}
      <div className={styles.cardSurface}>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 10 }}>
          👤 {isArabic ? 'ملف المتعلم (محلي على الجهاز فقط)' : 'Learner Profile (Local-Only)'}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="text"
            value={nameDraft}
            maxLength={28}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder={isArabic ? 'اسم الطفل...' : 'Child display name...'}
            style={{
              flex: '1 1 160px',
              minWidth: 0,
              height: 40,
              borderRadius: 12,
              border: '1px solid rgba(14, 116, 144, 0.25)',
              padding: '0 12px',
              fontSize: 14,
              background: 'var(--color-background-elevated)',
              color: 'inherit',
            }}
          />
          <button
            type="button"
            className={styles.segBtnActive}
            style={{
              border: 'none',
              borderRadius: 12,
              padding: '0 18px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            onClick={handleSaveName}
          >
            {nameSaved ? (isArabic ? 'تم الحفظ ✓' : 'Saved ✓') : isArabic ? 'حفظ' : 'Save'}
          </button>
        </div>
      </div>

      {/* 2. Teacher Reciter & Hifz Classroom Controls */}
      <div className={styles.cardSurface}>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 12 }}>
          🎧 {isArabic ? 'إعدادات المعلم والتحفيظ' : 'Teacher & Memorization Controls'}
        </div>

        {/* Teacher Qari */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, opacity: 0.75, marginBottom: 6 }}>
            {isArabic
              ? 'الشيخ المعلم (الوقف الطبيعي المعتمد)'
              : 'Teacher Reciter (Canonical Waqf Stops)'}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
              gap: 8,
            }}
          >
            {(Object.keys(TEACHER_QARIS) as TeacherQariId[]).map((id) => {
              const q = TEACHER_QARIS[id];
              const selected = settings.selectedTeacherQari === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => kidsSettingsStore.update({ selectedTeacherQari: id })}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 14,
                    border: selected ? '2px solid #10b981' : '1px solid rgba(14,116,144,0.22)',
                    background: selected ? 'rgba(16, 185, 129, 0.12)' : 'transparent',
                    color: 'inherit',
                    textAlign: 'start',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 13.5, fontWeight: 800 }}>
                    {isArabic ? q.nameAr : q.nameEn}
                  </div>
                  <div style={{ fontSize: 11.5, opacity: 0.75, marginTop: 2 }}>
                    {q.hasChildrenRepeat
                      ? isArabic
                        ? 'تلاوة الشيخ مع ترديد الأطفال'
                        : 'Sheikh + children repeat chorus'
                      : isArabic
                      ? 'المرجع الأساسي للوقف (افتراضي)'
                      : 'Default canonical stop reference'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Difficulty / Pass Threshold */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, opacity: 0.75, marginBottom: 6 }}>
            {isArabic ? 'نسبة النجاح المطلوبة' : 'Pass Accuracy Threshold'}
          </div>
          <div className={styles.segmentedTabs}>
            {(Object.values(KidsDifficultyLevel) as KidsDifficultyLevel[]).map((level) => (
              <button
                key={level}
                type="button"
                className={classNames(styles.segBtn, {
                  [styles.segBtnActive]: settings.difficultyLevel === level,
                })}
                onClick={() => kidsSettingsStore.update({ difficultyLevel: level })}
              >
                {isArabic
                  ? DIFFICULTY_THRESHOLDS[level].labelAr
                  : DIFFICULTY_THRESHOLDS[level].labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Repeat Counters & Switches */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
            gap: '12px 24px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13.5, fontWeight: 700 }}>
              {isArabic ? 'تكرار الآية' : 'Ayah Repeat'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className={styles.exitBtn}
                onClick={() =>
                  kidsSettingsStore.update({ ayahRepeatTarget: settings.ayahRepeatTarget - 1 })
                }
              >
                −
              </button>
              <strong style={{ minWidth: 26, textAlign: 'center' }}>
                {settings.ayahRepeatTarget}×
              </strong>
              <button
                type="button"
                className={styles.exitBtn}
                onClick={() =>
                  kidsSettingsStore.update({ ayahRepeatTarget: settings.ayahRepeatTarget + 1 })
                }
              >
                +
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13.5, fontWeight: 700 }}>
              {isArabic ? 'تكرار السورة' : 'Surah Repeat'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className={styles.exitBtn}
                onClick={() =>
                  kidsSettingsStore.update({ surahRepeatTarget: settings.surahRepeatTarget - 1 })
                }
              >
                −
              </button>
              <strong style={{ minWidth: 26, textAlign: 'center' }}>
                {settings.surahRepeatTarget}×
              </strong>
              <button
                type="button"
                className={styles.exitBtn}
                onClick={() =>
                  kidsSettingsStore.update({ surahRepeatTarget: settings.surahRepeatTarget + 1 })
                }
              >
                +
              </button>
            </div>
          </div>

          <label
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <span>{isArabic ? 'الانتقال التلقائي للآية التالية' : 'Auto-Next Ayah'}</span>
            <input
              type="checkbox"
              checked={settings.autoNextEnabled}
              onChange={(e) => kidsSettingsStore.update({ autoNextEnabled: e.target.checked })}
            />
          </label>

          <label
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: 13.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <span>{isArabic ? 'إعادة الشيخ من أول خطأ فقط' : 'Repeat From First Mistake'}</span>
            <input
              type="checkbox"
              checked={settings.repeatFromFirstMistakeOnly}
              onChange={(e) =>
                kidsSettingsStore.update({ repeatFromFirstMistakeOnly: e.target.checked })
              }
            />
          </label>
        </div>
      </div>

      {/* 3. Offline Tajweed Mushaf Pages Downloader (Kids & Normal View) */}
      <div className={styles.cardSurface}>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>
          📖{' '}
          {isArabic
            ? 'صفحات مصحف التجويد للعمل دون إنترنت'
            : 'Offline Tajweed Mushaf Pages (Kids & Normal View)'}
        </div>
        <div style={{ fontSize: 12.5, opacity: 0.8, marginBottom: 10 }}>
          {isArabic
            ? 'احفظ صفحات مصحف التجويد الملون وخطوطها على جهازك لتعمل الصفحة الكاملة في وضع الأطفال والوضع العادي بدون إنترنت.'
            : 'Save color-coded Tajweed V4 Mushaf pages & fonts locally so Full-Page Tajweed works 100% offline in both Kids Mode and Normal Mode.'}
        </div>
        {tajweedStats && (
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>
            {tajweedStats.fullQuranReady
              ? isArabic
                ? `✅ المصحف كاملاً جاهز دون إنترنت (${tajweedStats.cachedPagesCount} / ${tajweedStats.totalPages} صفحة · ~${tajweedStats.estimatedMb} MB)`
                : `✅ Full Quran Tajweed ready offline (${tajweedStats.cachedPagesCount} / ${tajweedStats.totalPages} pages · ~${tajweedStats.estimatedMb} MB)`
              : isArabic
              ? `الصفحات المحفوظة: ${tajweedStats.cachedPagesCount} / ${tajweedStats.totalPages} صفحة (~${tajweedStats.estimatedMb} MB)`
              : `Cached Tajweed pages: ${tajweedStats.cachedPagesCount} / ${tajweedStats.totalPages} (~${tajweedStats.estimatedMb} MB)`}
          </div>
        )}
        {tajweedMsg && (
          <div style={{ fontSize: 12.5, color: '#0f766e', fontWeight: 700, marginBottom: 8 }}>
            {tajweedMsg}
          </div>
        )}
        {tajweedDownloadPct !== null && (
          <div className={styles.progressTrack} style={{ marginBottom: 10 }}>
            <div className={styles.progressFill} style={{ width: `${tajweedDownloadPct}%` }} />
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={tajweedDownloadPct !== null}
            className={styles.segBtnActive}
            style={{
              border: 'none',
              borderRadius: 12,
              padding: '9px 14px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            onClick={() =>
              handleDownloadTajweedPages(
                JUZ_AMMA_TAJWEED_PAGES,
                'جزء عمّ + الفاتحة (٢٤ صفحة)',
                "Juz 'Amma + Fatiha (24 pages)",
              )
            }
          >
            {tajweedStats?.juzAmmaReady ? '✅' : '⬇️'}{' '}
            {isArabic ? 'جزء عمّ + الفاتحة (٢٤ صفحة)' : "Juz 'Amma + Fatiha (24 pages)"}
          </button>
          <button
            type="button"
            disabled={tajweedDownloadPct !== null}
            className={styles.exitBtn}
            onClick={() =>
              handleDownloadTajweedPages(
                JUZ_TABARAK_TAJWEED_PAGES,
                'جزء تبارك (٢٠ صفحة)',
                'Juz 29 Tabarak (20 pages)',
              )
            }
          >
            {tajweedStats?.juzTabarakReady ? '✅' : '⬇️'}{' '}
            {isArabic ? 'جزء تبارك (٢٠ صفحة)' : 'Juz 29 (20 pages)'}
          </button>
          <button
            type="button"
            disabled={tajweedDownloadPct !== null}
            className={styles.exitBtn}
            onClick={() =>
              handleDownloadTajweedPages(
                ALL_TAJWEED_PAGES,
                'المصحف كاملاً بالتجويد (٦٠٤ صفحة)',
                'Full Quran Tajweed (604 pages)',
              )
            }
          >
            {tajweedStats?.fullQuranReady ? '✅' : '⬇️'}{' '}
            {isArabic ? 'المصحف كاملاً (٦٠٤ صفحة)' : 'All 604 Tajweed Pages (~62 MB)'}
          </button>
          {tajweedDownloadPct !== null ? (
            <button
              type="button"
              className={styles.exitBtn}
              onClick={() => tajweedAbortRef.current?.abort()}
            >
              ⏹ {isArabic ? 'إيقاف' : 'Stop'}
            </button>
          ) : (
            <button type="button" className={styles.exitBtn} onClick={handleClearTajweedPages}>
              🗑️ {isArabic ? 'مسح الصفحات' : 'Clear Pages'}
            </button>
          )}
        </div>
      </div>

      {/* 4. Offline On-Device AI Models Manager */}
      <div className={styles.cardSurface}>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>
          🧠{' '}
          {isArabic
            ? 'نماذج الذكاء الاصطناعي المحلية (Hugging Face)'
            : 'On-Device Quran ASR Models (100% Private)'}
        </div>
        <div style={{ fontSize: 12.5, opacity: 0.8, marginBottom: 10 }}>
          {isArabic
            ? 'نموذج FastConformer ONNX مفتوح المصدر (yousifgamalo/quran-asr-onnx، دقة ٤٫٧٢٪ WER، ~٤٣٧ ميجابايت لمرة واحدة) يعمل بالكامل داخل متصفحك بدون رفع صوتك.'
            : 'Open FastConformer ONNX model (yousifgamalo/quran-asr-onnx, 4.72% WER, ~437 MB one-time cache) runs 100% locally in your browser with zero cloud upload.'}
        </div>
        {cacheStats && (
          <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>
            {isArabic ? 'حالة النموذج الموحد (التسميع والتقييم):' : 'Unified ASR & Grading Model:'}{' '}
            {cacheStats.batchReady
              ? isArabic
                ? '✅ جاهز دون إنترنت'
                : '✅ Ready offline'
              : isArabic
              ? '⬇️ يُحمّل عند أول استخدام'
              : '⬇️ Downloads on first use'}{' '}
            (~{cacheStats.estimatedCachedMb} MB)
          </div>
        )}
        {downloadMsg && (
          <div style={{ fontSize: 12.5, color: '#0ea5e9', fontWeight: 700, marginBottom: 8 }}>
            {downloadMsg}
          </div>
        )}
        {downloadingPercent !== null && (
          <div className={styles.progressTrack} style={{ marginBottom: 10 }}>
            <div className={styles.progressFill} style={{ width: `${downloadingPercent}%` }} />
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={downloadingPercent !== null}
            className={styles.segBtnActive}
            style={{
              border: 'none',
              borderRadius: 12,
              padding: '9px 16px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            onClick={handlePreDownloadAiModels}
          >
            ⬇️ {isArabic ? 'تحميل النماذج للعمل دون إنترنت' : 'Pre-download Models for Offline Use'}
          </button>
          <button type="button" className={styles.exitBtn} onClick={handleClearCache}>
            🗑️ {isArabic ? 'مسح الذاكرة المؤقتة' : 'Clear Model Cache'}
          </button>
        </div>
      </div>

      {/* 4. Per-Surah Tricky-Word Revision Analytics (with 0.75x Slow-Mo replay) */}
      <div className={styles.cardSurface}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 800 }}>
            🔍{' '}
            {isArabic
              ? 'تحليل الكلمات الصعبة والمراجعة (0.75× بطيء)'
              : 'Per-Surah Tricky-Word Analysis (0.75× Slow-Mo)'}
          </div>
          {practicedList.length > 0 && activeAnalysis && (
            <select
              value={activeAnalysis.surah}
              onChange={(e) => setSelectedSurah(Number(e.target.value))}
              style={{
                height: 34,
                borderRadius: 10,
                border: '1px solid rgba(14,116,144,0.28)',
                padding: '0 10px',
                background: 'var(--color-background-elevated)',
                color: 'inherit',
                fontWeight: 600,
              }}
            >
              {practicedList.map((s) => (
                <option key={s.surah} value={s.surah}>
                  {s.surah}. {isArabic ? s.surahNameAr : getSurahNameEn(s.surah)} (
                  {s.avgAccuracyPercent}%)
                </option>
              ))}
            </select>
          )}
        </div>

        {!activeAnalysis || activeAnalysis.difficultWords.length === 0 ? (
          <div style={{ fontSize: 13, opacity: 0.75, padding: '10px 0' }}>
            {isArabic
              ? 'ستظهر هنا الكلمات التي أخطأ فيها الطفل أو نسيها مع إمكانية الاستماع لها بسرعة 0.75× ومراجعتها مباشرة.'
              : 'Words missed or mispronounced during Listen & Repeat sessions will appear here so you can replay them at 0.75× slow-mo and jump straight to the Ayah.'}
          </div>
        ) : (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
                fontSize: 12.5,
                opacity: 0.85,
              }}
            >
              <span>
                {isArabic
                  ? `متوسط الدقة: ${activeAnalysis.avgAccuracyPercent}٪ · ${activeAnalysis.totalMistakes} خطأ مسجل`
                  : `Avg accuracy: ${activeAnalysis.avgAccuracyPercent}% · ${activeAnalysis.totalMistakes} logged mistakes`}
              </span>
              <button
                type="button"
                className={styles.exitBtn}
                onClick={() => surahAnalysisStore.clearSurah(activeAnalysis.surah)}
              >
                {isArabic ? 'تصفير السورة' : 'Reset Surah'}
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeAnalysis.difficultWords.slice(0, 15).map((w) => {
                const key = `${w.surah}:${w.ayah}:${w.mushafWordPosition}`;
                const isPlaying = playingWordKey === key;
                return (
                  <div
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 14px',
                      borderRadius: 14,
                      border: '1px solid rgba(239, 68, 68, 0.22)',
                      background: 'rgba(239, 68, 68, 0.04)',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <span
                        style={{
                          fontFamily: 'var(--font-family-kitab, serif)',
                          fontSize: 22,
                          fontWeight: 700,
                          marginInlineEnd: 10,
                        }}
                      >
                        {w.uthmaniWord}
                      </span>
                      <span style={{ fontSize: 12, opacity: 0.8 }}>
                        {isArabic ? `آية ${w.ayah}` : `Ayah ${w.ayah}`}
                        {w.lastMatchedHypWord ? ` · "${w.lastMatchedHypWord}"` : ''}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={styles.exitBtn}
                        onClick={() => handlePlaySlowMoWord(w.surah, w.ayah, w.mushafWordPosition)}
                      >
                        {isPlaying ? '🔊 0.75×...' : '🐢 0.75×'}
                      </button>
                      <button
                        type="button"
                        className={styles.segBtnActive}
                        style={{
                          border: 'none',
                          borderRadius: 9999,
                          padding: '6px 12px',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        onClick={() => onPracticeAyah(w.surah, w.ayah)}
                      >
                        {isArabic ? 'تدرب على الآية' : 'Practice Ayah'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 7. Open-Source, Free & Privacy Links */}
      <div className={styles.cardSurface}>
        <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 800 }}>
          {isArabic
            ? 'مفتوح المصدر · بدون إعلانات · خاص ١٠٠٪'
            : 'Open Source · Ad-Free · 100% Private'}
        </h3>
        <p style={{ margin: '0 0 12px', fontSize: 12.5, opacity: 0.8, lineHeight: 1.5 }}>
          {isArabic
            ? 'لا إعلانات ولا تتبع ولا رفع لأي تسجيل صوتي. جميع نماذج التسميع تعمل محلياً على جهازك.'
            : 'No ads, no tracking, and zero cloud audio upload. Open-source and free for every learner.'}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Link href="/about-us" className={styles.exitBtn}>
            {isArabic ? 'عن المشروع والمصادر' : 'About & Open-Source Credits'}
          </Link>
          <Link href="/privacy" className={styles.exitBtn}>
            {isArabic ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </Link>
          <a
            href="https://github.com/Yousif-GO/quran.com-frontend-next"
            target="_blank"
            rel="noreferrer"
            className={styles.exitBtn}
          >
            GitHub
          </a>
          <a
            href="https://github.com/Yousif-GO/quran-teacher"
            target="_blank"
            rel="noreferrer"
            className={styles.exitBtn}
          >
            {isArabic ? 'تطبيق أندرويد' : 'Android App'}
          </a>
        </div>
      </div>
    </div>
  );
};

export default KidsMySpace;
