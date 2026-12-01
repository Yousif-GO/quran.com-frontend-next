import React from 'react';

import Link from 'next/link';
import useTranslation from 'next-translate/useTranslation';

import CrescentIslandIcon from './CrescentIslandIcon';
import styles from './HomeMemorizationShowcase.module.scss';

const HomeMemorizationShowcase: React.FC = () => {
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');

  return (
    <section className={styles.showcase} aria-label="QuranAI.live Memorization Tools">
      <div className={styles.topRow}>
        <div>
          <h2 className={styles.heading}>
            {isArabic
              ? 'معلم القرآن بالذكاء الاصطناعي — استمع، ردد، وتعلّم دون إنترنت'
              : 'QuranAI.live — Interactive Memorization Classroom & Offline Live Recitation'}
          </h2>
          <p className={styles.sub}>
            {isArabic
              ? 'جلسة تحفيظ حقيقية مع الشيخ الحصري المعلم والمنشاوي، وجزر التقدم للأطفال، والتسميع الحي المباشر — ١٠٠٪ داخل متصفحك بدون رفع صوتك.'
              : "Mirror a real Sheikh–student Hifz session with Al-Husary Al-Mu'allim & Al-Minshawi, Kids Progress Islands, and on-device Live Tasmee' — 100% locally in your browser."}
          </p>
        </div>

        <a
          href="https://huggingface.co/yousifgamalo/quran-asr-onnx"
          target="_blank"
          rel="noreferrer"
          className={styles.privacyPill}
        >
          🔒 {isArabic ? '١٠٠٪ محلي · نماذج مفتوحة المصدر' : 'Zero Cloud Upload · Open HF Models'}
        </a>
      </div>

      <div className={styles.grid}>
        <Link href="/kids/lesson?surah=1&ayah=1&mode=listen_repeat" className={styles.card}>
          <div>
            <div className={styles.cardTop}>
              <span style={{ fontSize: 24 }} aria-hidden="true">
                🎧
              </span>
              <div className={styles.cardTitle}>
                {isArabic ? 'استمع وردد (جلسة التحفيظ)' : 'Listen & Repeat Classroom'}
              </div>
            </div>
            <p className={styles.cardDesc}>
              {isArabic
                ? 'يتلو الشيخ بالوقف الطبيعي ثم تردد من المصحف المخفي مع تقييم فوري للكلمات والتشكيل وإعادة من أول خطأ ببطء 0.75×.'
                : 'Sheikh recites natural waqf stops, you repeat from memory with word & Tashkeel grading and 0.75× slow-mo correction from the first mistake.'}
            </p>
          </div>
          <span className={styles.cardCta}>
            {isArabic ? 'ابدأ جلسة التحفيظ ←' : 'Start Memorization Session →'}
          </span>
        </Link>

        <Link href="/kids" className={styles.card}>
          <div>
            <div className={styles.cardTop}>
              <CrescentIslandIcon size={26} />
              <div className={styles.cardTitle}>
                {isArabic ? 'وضع الأطفال — جزر التقدم' : 'Full Kids Mode — Progress Islands'}
              </div>
            </div>
            <p className={styles.cardDesc}>
              {isArabic
                ? 'أرخبيل تفاعلي عبر ٣٠ جزءاً مع قارب المستكشف، أوسمة الألماس والذهب والفضة، وتحليل الكلمات الصعبة لكل سورة.'
                : 'Interactive 30-Juz archipelago with Explorer Boat, Diamond/Gold/Silver medallions, Rewards Vault, and per-Surah tricky-word analysis.'}
            </p>
          </div>
          <span className={styles.cardCta}>
            {isArabic ? 'ادخل وضع الأطفال ←' : 'Explore Progress Islands →'}
          </span>
        </Link>

        <Link href="/flashcards" className={styles.card}>
          <div>
            <div className={styles.cardTop}>
              <span style={{ fontSize: 24 }} aria-hidden="true">
                🗂️
              </span>
              <div className={styles.cardTitle}>
                {isArabic ? 'التسميع الحي وبطاقات الحفظ' : "Live Tasmee' & Flashcards"}
              </div>
            </div>
            <p className={styles.cardDesc}>
              {isArabic
                ? 'إخفاء نص المصحف بـ ٥ أنماط كشف مع التسميع الحي في أي سورة، بالإضافة لبطاقات المراجعة المتباعدة للقرآن والمتون.'
                : '5 in-place Mushaf word-masking modes + live glowing-mic recitation in any Surah, plus 12-step spaced-repetition flashcards.'}
            </p>
          </div>
          <span className={styles.cardCta}>
            {isArabic ? 'افتح بطاقات المراجعة ←' : 'Open Memory Flashcards →'}
          </span>
        </Link>
      </div>
    </section>
  );
};

export default HomeMemorizationShowcase;
