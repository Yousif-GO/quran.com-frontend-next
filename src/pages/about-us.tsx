/* eslint-disable max-lines */
/* eslint-disable i18next/no-literal-string */
import useTranslation from 'next-translate/useTranslation';

import styles from './contentPage.module.scss';

import NextSeoWrapper from '@/components/NextSeoWrapper';
import PageContainer from '@/components/PageContainer';
import { getLanguageAlternates } from '@/utils/locale';
import { getCanonicalUrl } from '@/utils/navigation';

const path = '/about-us';

const AboutUsPage = () => {
  const { t, lang } = useTranslation('about');

  return (
    <>
      <NextSeoWrapper
        title={t('common:about')}
        url={getCanonicalUrl(lang, path)}
        languageAlternates={getLanguageAlternates(path)}
      />
      <PageContainer>
        <div className={styles.contentPage}>
          <h1>About QuranAI.live</h1>
          <p>
            <strong>QuranAI.live</strong> is a truly free, ad-free, non-profit, open-source Quran
            memorization and reading web application. It brings an interactive Sheikh–student{' '}
            <strong>Listen &amp; Repeat</strong> memorization classroom, a dedicated{' '}
            <strong>Kids Mode (Progress Islands)</strong>,{' '}
            <strong>Live Recitation (Tasmee&apos;)</strong>, and{' '}
            <strong>Spaced-Repetition Memory Flashcards</strong> directly into your browser — with
            all voice recognition running <strong>100% locally on your device</strong> and zero
            cloud audio uploads.
          </p>

          <h2 className={styles.heading}>Open-Source Repositories &amp; Open Quran ASR Models</h2>
          <ul className={styles.list}>
            <li>
              <strong>QuranAI.live Web Source, Contact &amp; Contributions:</strong>{' '}
              <a
                href="https://github.com/Yousif-GO/quran.com-frontend-next"
                target="_blank"
                rel="noreferrer"
              >
                github.com/Yousif-GO/quran.com-frontend-next
              </a>
            </li>
            <li>
              <strong>Quran Teacher Android Companion App:</strong>{' '}
              <a href="https://github.com/Yousif-GO/quran-teacher" target="_blank" rel="noreferrer">
                github.com/Yousif-GO/quran-teacher
              </a>
            </li>
            <li>
              <strong>
                Tilawi Quran FastConformer ONNX Models (CC-BY-NC-4.0, Free &amp; Open):
              </strong>{' '}
              <a
                href="https://huggingface.co/yousifgamalo/quran-asr-onnx"
                target="_blank"
                rel="noreferrer"
              >
                huggingface.co/yousifgamalo/quran-asr-onnx
              </a>{' '}
              — fine-tuned on 99,782 dual-decoder consensus-curated 16 kHz clips (4.72% CTC / 2.99%
              RNNT WER offline; 32.6× real-time strictly-causal streaming).
            </li>
          </ul>

          <h2 className={styles.heading}>100% On-Device Privacy</h2>
          <p>
            No ads, no trackers, no required login, and zero cloud voice servers. When you or your
            child recite, audio frames stay strictly inside volatile browser RAM while ONNX Runtime
            Web grades or reveals words locally, and are immediately discarded after each turn.
            Progress, medallions, tricky-word analytics, and flashcards live solely in your
            browser&apos;s local storage.
          </p>

          <h2 className={styles.heading}>Reference &amp; Upstream Open-Source Credits</h2>
          <p>
            <strong>QuranAI.live</strong> is built with deep gratitude upon the open-source Mushaf
            reader foundation and community work of{' '}
            <a href="https://quran.com" target="_blank" rel="noreferrer">
              Quran.com
            </a>{' '}
            and{' '}
            <a href="https://quran.foundation" target="_blank" rel="noreferrer">
              Quran Foundation
            </a>
            :
          </p>
          <ul className={styles.list}>
            <li>
              <strong>Upstream Web Codebase Reference:</strong>{' '}
              <a
                href="https://github.com/quran/quran.com-frontend-next"
                target="_blank"
                rel="noreferrer"
              >
                github.com/quran/quran.com-frontend-next
              </a>{' '}
              — thank you to all Quran.com maintainers and contributors.
            </li>
            <li>
              <strong>Quranic Text &amp; Typography:</strong>{' '}
              <a href="https://qurancomplex.gov.sa/" target="_blank" rel="noreferrer">
                King Fahd Glorious Quran Printing Complex
              </a>{' '}
              and{' '}
              <a href="https://tanzil.net/" target="_blank" rel="noreferrer">
                Tanzil Project
              </a>
              .
            </li>
            <li>
              <strong>Teacher Recitation Audio:</strong> Sheikh Mahmoud Khalil Al-Husary (Muallim)
              and Sheikh Mohamed Siddiq Al-Minshawi (Teacher with Children) via{' '}
              <a href="https://everyayah.com" target="_blank" rel="noreferrer">
                EveryAyah.com
              </a>
              .
            </li>
          </ul>
        </div>
      </PageContainer>
    </>
  );
};

export default AboutUsPage;
