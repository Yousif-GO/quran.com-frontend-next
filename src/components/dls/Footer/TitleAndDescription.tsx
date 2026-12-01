/* eslint-disable i18next/no-literal-string */
import useTranslation from 'next-translate/useTranslation';

import styles from './Footer.module.scss';

import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
import Link, { LinkVariant } from '@/dls/Link/Link';

const TitleAndDescription = () => {
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');

  return (
    <div className={styles.titleAndDescriptionContainer}>
      <div className={styles.headingContainer}>
        <div className={styles.iconContainer}>
          <CrescentIslandIcon size={26} />
        </div>
        <div className={styles.title}>QuranAI.live</div>
      </div>
      <p className={styles.description}>
        {isArabic ? (
          <>
            تطبيق ويب مجاني مفتوح المصدر وبدون إعلانات لتحفيظ القرآن والتسميع الحي بخصوصية ١٠٠٪ على
            جهازك، مدعوم بنماذج{' '}
            <Link
              href="https://huggingface.co/yousifgamalo/quran-asr-onnx"
              variant={LinkVariant.Blend}
              isNewTab
            >
              Tilawi Quran ASR ONNX
            </Link>{' '}
            المفتوحة.
          </>
        ) : (
          <>
            A free, ad-free, non-profit, 100% private on-device Quran memorization &amp; live
            recitation web app powered by open{' '}
            <Link
              href="https://huggingface.co/yousifgamalo/quran-asr-onnx"
              variant={LinkVariant.Blend}
              isNewTab
            >
              Tilawi Quran ASR ONNX
            </Link>{' '}
            models running locally in your browser.
          </>
        )}
      </p>
    </div>
  );
};

export default TitleAndDescription;
