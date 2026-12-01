/* eslint-disable i18next/no-literal-string */
import { NextPage } from 'next';
import useTranslation from 'next-translate/useTranslation';

import styles from './contentPage.module.scss';

import NextSeoWrapper from '@/components/NextSeoWrapper';
import PageContainer from '@/components/PageContainer';
import { getLanguageAlternates } from '@/utils/locale';
import { getCanonicalUrl } from '@/utils/navigation';

const PATH = '/privacy';

const PrivacyPage: NextPage = (): JSX.Element => {
  const { t, lang } = useTranslation('privacy');

  return (
    <>
      <NextSeoWrapper
        title={t('privacy-header')}
        url={getCanonicalUrl(lang, PATH)}
        languageAlternates={getLanguageAlternates(PATH)}
      />
      <PageContainer>
        <div className={styles.contentPage}>
          <h1>QuranAI.live Privacy Policy — 100% On-Device Voice Processing</h1>

          <h2>Zero Cloud Audio Upload</h2>
          <p>
            When you or your child use <strong>Listen &amp; Repeat</strong>,{' '}
            <strong>Kids Mode</strong>, or <strong>Live Recitation (Tasmee&apos;)</strong> on{' '}
            <strong>QuranAI.live</strong>, microphone audio is processed{' '}
            <strong>100% locally inside your browser</strong> using{' '}
            <a href="https://onnxruntime.ai" target="_blank" rel="noreferrer">
              ONNX Runtime Web
            </a>{' '}
            and our open{' '}
            <a
              href="https://huggingface.co/yousifgamalo/quran-asr-onnx"
              target="_blank"
              rel="noreferrer"
            >
              yousifgamalo/quran-asr-onnx
            </a>{' '}
            models. Audio frames exist strictly in volatile browser memory during the active turn
            and are immediately discarded —{' '}
            <strong>no recording, voiceprint, or transcript is ever sent to any server</strong>.
          </p>

          <h2>Child-Safe Local Storage Only</h2>
          <p>
            Learner display name, stars, streaks, Surah medallions, tricky-word analytics,
            memorization settings, and flashcards are saved exclusively inside your browser&apos;s
            local storage (<code>localStorage</code>) and Cache API. Clearing site data in your
            browser or clicking &ldquo;Clear Cache&rdquo; inside My Space deletes them immediately.
          </p>

          <h2>No Ads, No Accounts Required, No Tracking</h2>
          <p>
            <strong>QuranAI.live</strong> is a free, non-profit, open-source project with zero
            advertisements, zero commercial analytics trackers, and no account registration required
            for children or adults. Network requests are limited strictly to loading public Quran
            text/fonts, streaming public Sheikh teacher audio from <code>everyayah.com</code>, and
            one-time download of the open ONNX model files from Hugging Face for offline browser
            caching.
          </p>

          <h2>Contact &amp; Open-Source Verification</h2>
          <p>
            You can audit the full source code or report any privacy question directly on GitHub at{' '}
            <a
              href="https://github.com/Yousif-GO/quran.com-frontend-next/issues"
              target="_blank"
              rel="noreferrer"
            >
              github.com/Yousif-GO/quran.com-frontend-next/issues
            </a>
            .
          </p>
        </div>
      </PageContainer>
    </>
  );
};

export default PrivacyPage;
