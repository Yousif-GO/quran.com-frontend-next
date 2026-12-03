/* eslint-disable max-lines */
/* eslint-disable react-func/max-lines-per-function */
import React, { useEffect, useMemo, useState } from 'react';

import classNames from 'classnames';

import styles from './KidsTajweedMushafPage.module.scss';

import TajweedFontPalettes from '@/components/Verse/TajweedFontPalettes';
import {
  getJuzForMadaniPage,
  JUZ_AMMA_TAJWEED_PAGES,
  TOTAL_MADANI_PAGES,
} from '@/quranai/tajweed/madaniPageIndex';
import {
  downloadTajweedPagesBatch,
  getTajweedFontFaceName,
  isTajweedPageCachedOffline,
  loadTajweedPageOfflineFirst,
} from '@/quranai/tajweed/tajweedPageStore';
import { getSurahNameAr } from '@/quranai/teacher/teacherRepository';
import {
  ClassroomStage,
  KidsPracticeMode,
  OfflineGradingOutcome,
  TurnSpec,
  WordGradeStatus,
} from '@/quranai/types';
import { QuranFont } from '@/types/QuranReader';
import Verse from 'types/Verse';
import Word, { CharType } from 'types/Word';

interface KidsTajweedMushafPageProps {
  pageNumber: number;
  activeSurah: number;
  activeAyah: number;
  activeTurn: TurnSpec | null;
  practiceMode: KidsPracticeMode;
  stage: ClassroomStage;
  revealedCount: number;
  lastOutcome: OfflineGradingOutcome | null;
  isArabic: boolean;
  onTapWordForSlowMo: (wordIdxInTurn: number) => void;
  onSelectAyah: (surah: number, ayah: number) => void;
  onJumpToPage?: (page: number) => void;
}

interface IndexedPageWord {
  word: Word;
  verseKey: string;
  surahNum: number;
  ayahNum: number;
  /** 0-based index among CharType.Word tokens in its verse (-1 for end medallion) */
  wordIdxInVerse: number;
  isFirstWordOfSurah: boolean;
}

interface PageLineGroup {
  lineNumber: number;
  surahHeaderBefore?: number;
  showBismillahBefore?: boolean;
  tokens: IndexedPageWord[];
}

function toArabicDigits(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num).replace(/\d/g, (d) => digits[Number(d)]);
}

const TAJWEED_LEGEND = [
  { color: '#d500b7', labelAr: 'غنة', labelEn: 'Ghunnah' },
  { color: '#537fff', labelAr: 'قلقلة', labelEn: 'Qalqalah' },
  { color: '#2144c1', labelAr: 'مد لازم', labelEn: 'Madd 6' },
  { color: '#e65100', labelAr: 'مد واجب/جائز', labelEn: 'Madd 4–5' },
  { color: '#169200', labelAr: 'إخفاء/إدغام', labelEn: 'Ikhfa/Idgham' },
];

const KidsTajweedMushafPage: React.FC<KidsTajweedMushafPageProps> = ({
  pageNumber,
  activeSurah,
  activeAyah,
  activeTurn,
  practiceMode,
  stage,
  revealedCount,
  lastOutcome,
  isArabic,
  onTapWordForSlowMo,
  onSelectAyah,
  onJumpToPage,
}) => {
  const [verses, setVerses] = useState<Verse[]>([]);
  const [fontReady, setFontReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCachedOffline, setIsCachedOffline] = useState(false);
  const [isQuickCaching, setIsQuickCaching] = useState(false);
  const [quickCachePct, setQuickCachePct] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setFontReady(false);

    loadTajweedPageOfflineFirst(pageNumber, controller.signal)
      .then(async (res) => {
        if (cancelled) return;
        setVerses(res.verses);
        setFontReady(res.fontReady);
        setIsLoading(false);
        const cached = await isTajweedPageCachedOffline(pageNumber);
        if (!cancelled) setIsCachedOffline(cached);
      })
      .catch((err) => {
        if (cancelled || controller.signal.aborted) return;
        setLoadError(
          err?.message ||
            (isArabic
              ? 'تعذر تحميل صفحة التجويد — تأكد من الاتصال أو حمّل الصفحات من مساحتي'
              : 'Could not load Tajweed page — connect once or pre-download pages in My Space'),
        );
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [pageNumber, reloadNonce, isArabic]);

  const lines: PageLineGroup[] = useMemo(() => {
    const map = new Map<number, PageLineGroup>();

    verses.forEach((verse) => {
      const [sStr, aStr] = (verse.verseKey || '1:1').split(':');
      const surahNum = Number(sStr) || Number(verse.chapterId) || 1;
      const ayahNum = Number(aStr) || verse.verseNumber || 1;
      let wordCounter = 0;

      (verse.words || []).forEach((word) => {
        if (word.pageNumber && word.pageNumber !== pageNumber) return;
        const lineNum = word.lineNumber || 1;
        const isWordToken =
          word.charTypeName !== CharType.End && word.charTypeName !== CharType.Pause;
        const wordIdxInVerse = isWordToken ? wordCounter : -1;
        if (isWordToken) wordCounter += 1;

        const isFirstWordOfSurah = ayahNum === 1 && wordIdxInVerse === 0;
        let group = map.get(lineNum);
        if (!group) {
          group = { lineNumber: lineNum, tokens: [] };
          map.set(lineNum, group);
        }
        if (isFirstWordOfSurah && !group.surahHeaderBefore) {
          group.surahHeaderBefore = surahNum;
          group.showBismillahBefore = surahNum !== 1 && surahNum !== 9;
        }
        group.tokens.push({
          word,
          verseKey: verse.verseKey,
          surahNum,
          ayahNum,
          wordIdxInVerse,
          isFirstWordOfSurah,
        });
      });
    });

    return Array.from(map.values()).sort((a, b) => a.lineNumber - b.lineNumber);
  }, [verses, pageNumber]);

  const activeVerseKey = `${activeSurah}:${activeAyah}`;
  const isMaskingStage =
    stage === ClassroomStage.CHILD_RECITING ||
    stage === ClassroomStage.TASMEE_STREAMING ||
    (practiceMode === KidsPracticeMode.RECITE_AND_REVEAL && stage === ClassroomStage.IDLE);
  const isBusyListening =
    stage === ClassroomStage.CHILD_RECITING || stage === ClassroomStage.TASMEE_STREAMING;

  const fontFaceName = getTajweedFontFaceName(pageNumber);
  const juzNum = getJuzForMadaniPage(pageNumber);
  const isCenteredPage = pageNumber <= 2;

  const handleQuickCacheJuzAmma = async () => {
    if (isQuickCaching) return;
    setIsQuickCaching(true);
    setQuickCachePct(0);
    try {
      const targetPages = Array.from(new Set([pageNumber, ...JUZ_AMMA_TAJWEED_PAGES]));
      await downloadTajweedPagesBatch(targetPages, (p) => {
        setQuickCachePct(p.percent);
      });
      setIsCachedOffline(true);
    } catch {
      // ignore if interrupted
    } finally {
      setIsQuickCaching(false);
    }
  };

  return (
    <section
      className={styles.mushafSheet}
      aria-label={isArabic ? 'صفحة مصحف التجويد الكاملة' : 'Full-Page Tajweed Mushaf'}
    >
      <TajweedFontPalettes pageNumber={pageNumber} quranFont={QuranFont.TajweedV4} />

      {/* Top Mushaf Page Header */}
      <div className={styles.sheetHeader}>
        <div className={styles.headerMeta}>
          <span>📖 سورة {getSurahNameAr(activeSurah)}</span>
          <span>·</span>
          <span>{isArabic ? `الجزء ${toArabicDigits(juzNum)}` : `Juz ${juzNum}`}</span>
          <span>·</span>
          <span>{isArabic ? `صفحة ${toArabicDigits(pageNumber)}` : `Page ${pageNumber}`}</span>
        </div>

        {isCachedOffline ? (
          <span className={styles.offlineBadge}>
            ✅ {isArabic ? 'صفحة التجويد محفوظة دون إنترنت' : 'Tajweed Page Offline Ready'}
          </span>
        ) : (
          <button
            type="button"
            className={styles.offlineActionBtn}
            disabled={isQuickCaching}
            onClick={handleQuickCacheJuzAmma}
          >
            {isQuickCaching
              ? `${isArabic ? 'جاري الحفظ' : 'Caching'} ${quickCachePct}%`
              : isArabic
              ? '⬇️ حفظ صفحات التجويد دون إنترنت'
              : '⬇️ Save Tajweed Pages Offline'}
          </button>
        )}
      </div>

      {/* Main 15-Line Tajweed Mushaf Page Body */}
      {isLoading ? (
        <div className={styles.loadingBox}>
          <span>📖</span>
          <span>
            {isArabic
              ? `جاري تحميل صفحة مصحف التجويد ${toArabicDigits(pageNumber)}...`
              : `Loading Tajweed Mushaf Page ${pageNumber}...`}
          </span>
        </div>
      ) : loadError ? (
        <div className={styles.loadingBox}>
          <span>⚠️</span>
          <span>{loadError}</span>
          <button
            type="button"
            className={styles.retryLoadBtn}
            onClick={() => setReloadNonce((n) => n + 1)}
          >
            {isArabic ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      ) : (
        <div
          className={classNames(styles.pageCanvas, {
            [styles.pageCanvasOpening]: isCenteredPage,
          })}
          translate="no"
        >
          {lines.map((line) => (
            <React.Fragment key={`p${pageNumber}-l${line.lineNumber}`}>
              {line.surahHeaderBefore && (
                <div className={styles.surahBanner} style={{ fontFamily: 'UthmanicHafs, serif' }}>
                  سُورَةُ {getSurahNameAr(line.surahHeaderBefore)}
                </div>
              )}
              {line.showBismillahBefore && (
                <div className={styles.bismillahLine} style={{ fontFamily: 'UthmanicHafs, serif' }}>
                  بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ
                </div>
              )}

              <div
                className={classNames(styles.mushafLine, {
                  [styles.mushafLineOpeningPage]: isCenteredPage,
                  [styles.mushafLineCentered]: !isCenteredPage && line.tokens.length <= 4,
                  [styles.mushafLineFallback]: !fontReady,
                })}
              >
                {line.tokens.map((tok) => {
                  const { word, verseKey, surahNum, ayahNum, wordIdxInVerse } = tok;
                  const isEndMedallion = word.charTypeName === CharType.End;
                  const isActiveVerse = verseKey === activeVerseKey;

                  // Determine whether this word belongs to the current practice phrase / turn
                  let wordIdxInTurn = -1;
                  if (isActiveVerse && !isEndMedallion) {
                    if (practiceMode === KidsPracticeMode.RECITE_AND_REVEAL) {
                      wordIdxInTurn = wordIdxInVerse;
                    } else if (activeTurn) {
                      const relIdx = wordIdxInVerse - activeTurn.wordStartIdx;
                      if (relIdx >= 0 && relIdx < activeTurn.uthmaniWords.length) {
                        wordIdxInTurn = relIdx;
                      }
                    } else {
                      wordIdxInTurn = wordIdxInVerse;
                    }
                  }

                  const isInActivePhrase = wordIdxInTurn >= 0;
                  const isHidden =
                    isInActivePhrase && isMaskingStage && wordIdxInTurn >= revealedCount;

                  const grade =
                    isInActivePhrase && !isMaskingStage
                      ? lastOutcome?.evaluation.wordGrades?.[wordIdxInTurn]
                      : undefined;

                  // Keep Tajweed colors pure: never place a green box over correct/revealed words!
                  let gradeClass = '';
                  if (grade) {
                    if (grade.status === WordGradeStatus.TASHKEEL_ERROR) {
                      gradeClass = styles.wordTashkeel;
                    } else if (grade.status === WordGradeStatus.WORD_ERROR) {
                      gradeClass = styles.wordError;
                    } else if (grade.status === WordGradeStatus.MISSING) {
                      gradeClass = styles.wordMissing;
                    }
                  }

                  const glyphText =
                    fontReady && word.codeV2
                      ? word.codeV2
                      : word.qpcUthmaniHafs || word.textUthmani || word.text || '';

                  // Inline fontFamily directly on the innermost glyph span so global `body :lang(ar)`
                  // rules never override the Tajweed V4 COLR page font (`p{page}-v4`).
                  const glyphStyle: React.CSSProperties = fontReady
                    ? { fontFamily: fontFaceName }
                    : { fontFamily: 'UthmanicHafs, serif' };

                  if (isEndMedallion) {
                    return (
                      <span
                        key={word.location || `${verseKey}-end`}
                        className={classNames(styles.wordToken, styles.wordEndMedallion, {
                          [styles.wordInActiveAyah]: isActiveVerse,
                        })}
                        aria-hidden="true"
                      >
                        <span className={styles.wordGlyph} style={glyphStyle}>
                          {glyphText}
                        </span>
                      </span>
                    );
                  }

                  return (
                    <button
                      key={word.location || `${verseKey}-${word.position}`}
                      type="button"
                      className={classNames(styles.wordToken, gradeClass, {
                        [styles.wordInActiveAyah]: isActiveVerse,
                        [styles.wordInActivePlayback]:
                          isInActivePhrase && stage === ClassroomStage.QARI_RECITING,
                        [styles.wordHidden]: isHidden,
                      })}
                      title={
                        isInActivePhrase
                          ? isArabic
                            ? 'اضغط للاستماع ببطء 0.75×'
                            : 'Tap for 0.75× Slow-Mo'
                          : isArabic
                          ? `الانتقال إلى الآية ${toArabicDigits(ayahNum)}`
                          : `Jump to Ayah ${ayahNum}`
                      }
                      onClick={() => {
                        if (isBusyListening) return;
                        if (isInActivePhrase) {
                          onTapWordForSlowMo(wordIdxInTurn);
                        } else {
                          onSelectAyah(surahNum, ayahNum);
                        }
                      }}
                    >
                      <span className={styles.wordGlyph} style={glyphStyle}>
                        {glyphText}
                      </span>
                    </button>
                  );
                })}
              </div>
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Footer: Page Number Navigation + Compact Tajweed Color Key */}
      <div className={styles.sheetFooter}>
        <div className={styles.pageNavRow}>
          <button
            type="button"
            className={styles.pageNavBtn}
            disabled={!onJumpToPage || pageNumber <= 1}
            onClick={() => onJumpToPage?.(Math.max(1, pageNumber - 1))}
          >
            {isArabic ? 'الصفحة السابقة ›' : '‹ Prev Page'}
          </button>
          <span className={styles.pageNumBadge}>
            {isArabic ? toArabicDigits(pageNumber) : pageNumber} /{' '}
            {isArabic ? toArabicDigits(TOTAL_MADANI_PAGES) : TOTAL_MADANI_PAGES}
          </span>
          <button
            type="button"
            className={styles.pageNavBtn}
            disabled={!onJumpToPage || pageNumber >= TOTAL_MADANI_PAGES}
            onClick={() => onJumpToPage?.(Math.min(TOTAL_MADANI_PAGES, pageNumber + 1))}
          >
            {isArabic ? '‹ الصفحة التالية' : 'Next Page ›'}
          </button>
        </div>

        <div className={styles.tajweedLegend} aria-label="Tajweed Colors Legend">
          {TAJWEED_LEGEND.map((item) => (
            <span key={item.labelEn} className={styles.legendItem}>
              <span className={styles.legendDot} style={{ backgroundColor: item.color }} />
              <span>{isArabic ? item.labelAr : item.labelEn}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
};

export default KidsTajweedMushafPage;
