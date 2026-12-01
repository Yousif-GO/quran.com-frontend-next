import React, { useMemo, useState } from 'react';

import classNames from 'classnames';
import { NextPage } from 'next';
import { useRouter } from 'next/router';
import useTranslation from 'next-translate/useTranslation';
import { useDispatch } from 'react-redux';

import NextSeoWrapper from '@/components/NextSeoWrapper';
import styles from '@/components/QuranAI/Flashcards.module.scss';
import {
  flashcardsStore,
  formatDueRemaining,
  getScheduleLabel,
  useMemoryFlashcards,
} from '@/quranai/stores/flashcardsStore';
import {
  getAyahCountForSurah,
  getSurahNameAr,
  getSurahNameEn,
  SURAH_NAMES_AR,
  SURAH_NAMES_EN,
  teacherRepository,
} from '@/quranai/teacher/teacherRepository';
import { FlashcardRating, FlashcardType, MemoryFlashcard } from '@/quranai/types';
import { setActiveRange, setHiddenModeEnabled } from '@/redux/slices/QuranReader/memorization';
import { getLanguageAlternates } from '@/utils/locale';
import { getCanonicalUrl } from '@/utils/navigation';

const MemoryFlashcardsPage: NextPage = () => {
  const router = useRouter();
  const dispatch = useDispatch();
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const cards = useMemoryFlashcards();

  const [createMode, setCreateMode] = useState<'NONE' | 'QURAN' | 'TEXT'>('NONE');
  const [fromSura, setFromSura] = useState(112);
  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(4);
  const [isCreating, setIsCreating] = useState(false);

  const [customTitle, setCustomTitle] = useState('');
  const [customText, setCustomText] = useState('');
  const [hintWords, setHintWords] = useState(4);

  const [studyQueue, setStudyQueue] = useState<MemoryFlashcard[]>([]);
  const [revealedWordCount, setRevealedWordCount] = useState(0);
  const [showFullAnswer, setShowFullAnswer] = useState(false);

  const now = Date.now();
  const dueCards = useMemo(() => cards.filter((c) => c.nextReviewTimeMillis <= now), [cards, now]);
  const activeStudyCard = studyQueue[0] ?? null;

  const startStudy = (queue: MemoryFlashcard[]) => {
    if (!queue.length) return;
    setStudyQueue(queue);
    setRevealedWordCount(queue[0].hintWordCount || 4);
    setShowFullAnswer(false);
  };

  const handleCreateQuranCard = async () => {
    setIsCreating(true);
    try {
      const maxA = getAyahCountForSurah(fromSura);
      const startA = Math.max(1, Math.min(maxA, fromAyah));
      const endA = Math.max(startA, Math.min(maxA, toAyah));

      const firstV = await teacherRepository.getVerse('husary_muallim', fromSura, startA);
      const lastV =
        endA === startA
          ? firstV
          : await teacherRepository.getVerse('husary_muallim', fromSura, endA);

      const snippetAyat: string[] = [];
      for (let a = startA; a <= Math.min(endA, startA + 12); a += 1) {
        // eslint-disable-next-line no-await-in-loop
        const v = await teacherRepository.getVerse('husary_muallim', fromSura, a);
        if (v?.uthmaniFull) snippetAyat.push(`${v.uthmaniFull} ﴿${a}﴾`);
      }

      flashcardsStore.createQuranCard({
        fromSura,
        fromAyah: startA,
        toSura: fromSura,
        toAyah: endA,
        firstAyahCue:
          firstV?.uthmaniFull.split(/\s+/).slice(0, 5).join(' ') ||
          `${getSurahNameAr(fromSura)} (${startA})`,
        lastAyahCue:
          lastV?.uthmaniFull.split(/\s+/).slice(-4).join(' ') ||
          `${getSurahNameAr(fromSura)} (${endA})`,
        fullText: snippetAyat.join(' '),
      });
      setCreateMode('NONE');
    } finally {
      setIsCreating(false);
    }
  };

  const handleCreateTextCard = () => {
    if (!customTitle.trim() || !customText.trim()) return;
    flashcardsStore.createTextCard({
      customTitle,
      fullText: customText,
      hintWordCount: hintWords,
    });
    setCustomTitle('');
    setCustomText('');
    setCreateMode('NONE');
  };

  const handleRateStudyCard = (rating: FlashcardRating) => {
    if (!activeStudyCard) return;
    flashcardsStore.rateCard(activeStudyCard.id, rating);
    const remaining = studyQueue.slice(1);
    setStudyQueue(remaining);
    if (remaining[0]) {
      setRevealedWordCount(remaining[0].hintWordCount || 4);
      setShowFullAnswer(false);
    }
  };

  const handleOpenInHiddenMushaf = (card: MemoryFlashcard) => {
    dispatch(setHiddenModeEnabled(true));
    dispatch(
      setActiveRange({
        startVerseKey: `${card.fromSura}:${card.fromAyah}`,
        endVerseKey: `${card.toSura}:${card.toAyah}`,
        targetRepetitions: -1,
        completedRepetitions: 0,
      }),
    );
    router.push(`/${card.fromSura}?startingVerse=${card.fromAyah}`);
  };

  const maxAyahForSelected = getAyahCountForSurah(fromSura);

  return (
    <>
      <NextSeoWrapper
        title={isArabic ? 'بطاقات المراجعة المتباعدة' : 'Memory Flashcards'}
        description="12-step spaced-repetition Quran and Hadith/Matn flashcards on QuranAI.live."
        url={getCanonicalUrl(lang, '/flashcards')}
        languageAlternates={getLanguageAlternates('/flashcards')}
      />

      <div className={styles.page} dir={isArabic ? 'rtl' : 'ltr'}>
        <div className={styles.headerRow}>
          <div>
            <h1 className={styles.title}>
              🗂️ {isArabic ? 'بطاقات المراجعة المتباعدة' : 'Memory Flashcards'}
            </h1>
            <p className={styles.subtitle}>
              {isArabic
                ? 'جدول مراجعة من ١٢ مرحلة (٢٠ دقيقة ← ٣٦٠ يوماً) للقرآن والمتون — محفوظ محلياً على جهازك'
                : '12-step spaced repetition (20min → 360d) for Quran ranges & Hadith/Matn — stored 100% locally'}
            </p>
          </div>
          <div className={styles.actionsRow}>
            {dueCards.length > 0 && !activeStudyCard && (
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={() => startStudy(dueCards)}
              >
                ▶{' '}
                {isArabic ? `راجع المستحق (${dueCards.length})` : `Study Due (${dueCards.length})`}
              </button>
            )}
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => setCreateMode(createMode === 'QURAN' ? 'NONE' : 'QURAN')}
            >
              + {isArabic ? 'بطاقة قرآن' : 'Quran Card'}
            </button>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={() => setCreateMode(createMode === 'TEXT' ? 'NONE' : 'TEXT')}
            >
              + {isArabic ? 'بطاقة حديث / متن' : 'Text / Hadith Card'}
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <div className={styles.statVal}>{dueCards.length}</div>
            <div className={styles.statLabel}>{isArabic ? 'مستحق الآن' : 'Due Now'}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statVal}>{cards.length}</div>
            <div className={styles.statLabel}>{isArabic ? 'إجمالي البطاقات' : 'Total Cards'}</div>
          </div>
          <div className={styles.statCard}>
            <div className={styles.statVal}>{cards.reduce((acc, c) => acc + c.reviewCount, 0)}</div>
            <div className={styles.statLabel}>
              {isArabic ? 'مراجعات مكتملة' : 'Reviews Completed'}
            </div>
          </div>
        </div>

        {/* Create Quran Card Form */}
        {createMode === 'QURAN' && (
          <div className={styles.formPanel}>
            <strong>{isArabic ? 'إنشاء بطاقة حفظ قرآني' : 'Create Quran Memorization Card'}</strong>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 10 }}>
              <select
                value={fromSura}
                onChange={(e) => {
                  const s = Number(e.target.value);
                  setFromSura(s);
                  setFromAyah(1);
                  setToAyah(Math.min(5, getAyahCountForSurah(s)));
                }}
              >
                {Array.from({ length: 114 }, (_, i) => i + 1).map((s) => (
                  <option key={s} value={s}>
                    {s}.{' '}
                    {isArabic ? SURAH_NAMES_AR[s] : `${SURAH_NAMES_EN[s]} (${SURAH_NAMES_AR[s]})`}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={maxAyahForSelected}
                value={fromAyah}
                onChange={(e) => setFromAyah(Number(e.target.value) || 1)}
                aria-label="From Ayah"
              />
              <input
                type="number"
                min={fromAyah}
                max={maxAyahForSelected}
                value={toAyah}
                onChange={(e) => setToAyah(Number(e.target.value) || fromAyah)}
                aria-label="To Ayah"
              />
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setCreateMode('NONE')}
              >
                {isArabic ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isCreating}
                className={styles.btnPrimary}
                onClick={handleCreateQuranCard}
              >
                {isCreating ? '...' : isArabic ? 'حفظ البطاقة' : 'Save Card'}
              </button>
            </div>
          </div>
        )}

        {/* Create Custom Text Card Form */}
        {createMode === 'TEXT' && (
          <div className={styles.formPanel}>
            <strong>
              {isArabic
                ? 'إنشاء بطاقة حديث أو متن علمي'
                : 'Create Custom Text / Hadith / Matn Card'}
            </strong>
            <input
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder={
                isArabic
                  ? 'العنوان (مثلاً: الحديث الأول من الأربعين النووية)'
                  : 'Title (e.g. Nawawi Hadith #1)'
              }
            />
            <textarea
              rows={4}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder={
                isArabic ? 'الصق النص الكامل للحفظ هنا...' : 'Paste full text to memorize...'
              }
            />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <label style={{ fontSize: 13 }}>
                {isArabic ? 'عدد كلمات التلميح:' : 'Hint words:'}{' '}
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={hintWords}
                  onChange={(e) => setHintWords(Number(e.target.value) || 4)}
                  style={{ width: 64, display: 'inline-block' }}
                />
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => setCreateMode('NONE')}
                >
                  {isArabic ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="button" className={styles.btnPrimary} onClick={handleCreateTextCard}>
                  {isArabic ? 'حفظ البطاقة' : 'Save Card'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Study Session */}
        {activeStudyCard && (
          <div className={styles.studySurface}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>
                {activeStudyCard.cardType === FlashcardType.QURAN
                  ? `${
                      isArabic
                        ? getSurahNameAr(activeStudyCard.fromSura)
                        : getSurahNameEn(activeStudyCard.fromSura)
                    } ${activeStudyCard.fromSura}:${activeStudyCard.fromAyah}–${
                      activeStudyCard.toAyah
                    }`
                  : activeStudyCard.customTitle}
              </strong>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setStudyQueue([])}
              >
                {isArabic ? 'إنهاء الجلسة' : 'Exit Study'}
              </button>
            </div>

            {(() => {
              const words = (activeStudyCard.fullText || activeStudyCard.firstAyahCue)
                .trim()
                .split(/\s+/)
                .filter(Boolean);
              const visibleWords = showFullAnswer ? words : words.slice(0, revealedWordCount);
              return (
                <>
                  <div className={styles.cueBox}>
                    {visibleWords.join(' ')}
                    {!showFullAnswer && revealedWordCount < words.length && ' …'}
                  </div>

                  <div
                    style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}
                  >
                    {!showFullAnswer && revealedWordCount < words.length && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={() =>
                          setRevealedWordCount((prev) => Math.min(words.length, prev + 2))
                        }
                      >
                        + {isArabic ? 'اكشف كلمتين' : 'Reveal +2 Words'}
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      onClick={() => setShowFullAnswer(true)}
                    >
                      {isArabic ? 'إظهار الإجابة كاملة' : 'Reveal Full Answer'}
                    </button>
                    {activeStudyCard.cardType === FlashcardType.QURAN && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={() => handleOpenInHiddenMushaf(activeStudyCard)}
                      >
                        📖 {isArabic ? 'افتح في المصحف المخفي' : 'Open in Hidden Mushaf'}
                      </button>
                    )}
                  </div>
                </>
              );
            })()}

            <div className={styles.ratingBar}>
              <button
                type="button"
                className={styles.rateBtn}
                style={{ background: '#dc2626' }}
                onClick={() => handleRateStudyCard(FlashcardRating.REPEAT)}
              >
                {isArabic ? 'إعادة' : 'Repeat'} ({getScheduleLabel(0, isArabic)})
              </button>
              <button
                type="button"
                className={styles.rateBtn}
                style={{ background: '#d97706' }}
                onClick={() => handleRateStudyCard(FlashcardRating.HARD)}
              >
                {isArabic ? 'صعب' : 'Hard'} (
                {getScheduleLabel(Math.max(0, activeStudyCard.stepIndex - 1), isArabic)})
              </button>
              <button
                type="button"
                className={styles.rateBtn}
                style={{ background: '#059669' }}
                onClick={() => handleRateStudyCard(FlashcardRating.GOOD)}
              >
                {isArabic ? 'متقن' : 'Good'} (
                {getScheduleLabel(activeStudyCard.stepIndex, isArabic)})
              </button>
            </div>
          </div>
        )}

        {/* Flashcards List */}
        {cards.length === 0 ? (
          <div className={styles.studySurface} style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>🗂️</div>
            <strong>{isArabic ? 'لا توجد بطاقات حفظ بعد' : 'No Memory Flashcards Yet'}</strong>
            <p className={styles.subtitle}>
              {isArabic
                ? 'أضف أول مقطع قرآني أو حديث/متن لتبدأ جدول المراجعة المتباعدة.'
                : 'Create your first Quran range or custom Hadith/Matn flashcard above.'}
            </p>
          </div>
        ) : (
          <div className={styles.cardList}>
            {cards.map((card) => {
              const isDue = card.nextReviewTimeMillis <= now;
              const title =
                card.cardType === FlashcardType.QURAN
                  ? `${
                      isArabic
                        ? `سورة ${getSurahNameAr(card.fromSura)}`
                        : getSurahNameEn(card.fromSura)
                    } (${card.fromSura}:${card.fromAyah}–${card.toAyah})`
                  : card.customTitle;

              return (
                <div key={card.id} className={styles.flashcardItem}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                    >
                      <strong>{title}</strong>
                      <span
                        className={classNames(styles.duePill, { [styles.upcomingPill]: !isDue })}
                      >
                        {formatDueRemaining(card.nextReviewTimeMillis, isArabic, now)} ·{' '}
                        {getScheduleLabel(card.stepIndex, isArabic)}
                      </span>
                    </div>
                    <div
                      style={{
                        marginTop: 4,
                        fontSize: 15,
                        opacity: 0.8,
                        fontFamily: 'var(--font-family-kitab, serif)',
                      }}
                    >
                      {card.firstAyahCue} …
                    </div>
                  </div>
                  <div className={styles.actionsRow}>
                    <button
                      type="button"
                      className={styles.btnPrimary}
                      onClick={() => startStudy([card])}
                    >
                      {isArabic ? 'مراجعة' : 'Review'}
                    </button>
                    {card.cardType === FlashcardType.QURAN && (
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={() => handleOpenInHiddenMushaf(card)}
                      >
                        📖
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={() => flashcardsStore.deleteCard(card.id)}
                      aria-label={isArabic ? 'حذف البطاقة' : 'Delete card'}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
};

export default MemoryFlashcardsPage;
