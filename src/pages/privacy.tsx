/* eslint-disable jsx-a11y/anchor-has-content */
/* eslint-disable jsx-a11y/control-has-associated-label */
/* eslint-disable i18next/no-literal-string */
import { NextPage } from 'next';
import Trans from 'next-translate/Trans';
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
          <p>
            <strong>Zero Cloud Audio Upload:</strong> When you or your child use{' '}
            <strong>Listen &amp; Repeat</strong>, <strong>Kids Mode</strong>, or{' '}
            <strong>Live Recitation (Tasmee&apos;)</strong> on <strong>QuranAI.live</strong>,
            microphone audio is processed <strong>100% locally inside your browser</strong> using{' '}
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
          <p>
            <strong>Child-Safe Local Storage:</strong> Learner name, stars, streaks, Surah
            medallions, tricky-word analytics, and flashcards are saved exclusively in your
            browser&apos;s local storage (<code>localStorage</code>) and Cache API. For questions,
            bug reports, or privacy requests, please open an issue at{' '}
            <a
              href="https://github.com/Yousif-GO/quran.com-frontend-next/issues"
              target="_blank"
              rel="noreferrer"
            >
              github.com/Yousif-GO/quran.com-frontend-next/issues
            </a>
            .
          </p>
          <h2>{t('info-collection.title')}</h2>
          <p>
            <Trans
              components={{
                br: <br />,
                underline: <span className={styles.underline} />,
              }}
              i18nKey="privacy:info-collection.desc"
            />
          </p>
          <h2>{t('personal-info-use.title')}</h2>
          <div>
            <Trans
              components={{
                br: <br />,
                li: <li />,
                underline: <span className={styles.underline} />,
              }}
              i18nKey="privacy:personal-info-use.desc"
            />
          </div>
          <h2>{t('log-data.title')}</h2>
          <p>{t('log-data.desc')}</p>
          <h2>{t('communication.title')}</h2>
          <p>{t('communication.desc')}</p>
          <h2>{t('data-protection.title')}</h2>
          <p>
            <Trans
              components={{
                br: <br />,
                boldSpan: <span key={2} className={styles.bold} />,
              }}
              i18nKey="privacy:data-protection.desc"
            />
          </p>
          <h2>{t('data-security.title')}</h2>
          <p>{t('data-security.desc')}</p>
          <h2>{t('data-sharing.title')}</h2>
          <p>{t('data-sharing.desc')}</p>
          <h2>{t('data-analysis.title')}</h2>
          <p>{t('data-analysis.desc')}</p>
          <h2>{t('data-deletion.title')}</h2>
          <p>{t('data-deletion.desc')}</p>
          <h2>{t('cookies.title')}</h2>
          <div>
            <Trans
              components={{
                br: <br />,
                li: <li />,
                subLi: <li className={styles.subListItem} />,
                underline: <span className={styles.underline} />,
              }}
              i18nKey="privacy:cookies.desc"
            />
          </div>
          <h2>{t('contact-us.title')}</h2>
          <p>
            For questions or feedback regarding <strong>QuranAI.live</strong>, please open an issue
            or discussion at{' '}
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
