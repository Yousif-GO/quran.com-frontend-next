import styles from './Footer.module.scss';

import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
/* eslint-disable i18next/no-literal-string */
import Link, { LinkVariant } from '@/dls/Link/Link';

const TitleAndDescription = () => (
  <div className={styles.titleAndDescriptionContainer}>
    <div className={styles.headingContainer}>
      <div className={styles.iconContainer}>
        <CrescentIslandIcon size={26} />
      </div>
      <div className={styles.title}>QuranAI.live</div>
    </div>
    <p className={styles.description}>
      A free, non-profit, 100% private on-device Quran memorization &amp; live recitation web app
      built with gratitude upon the open-source{' '}
      <Link href="https://quran.com" variant={LinkVariant.Blend} isNewTab>
        Quran.com
      </Link>{' '}
      (
      <Link
        href="https://github.com/quran/quran.com-frontend-next"
        variant={LinkVariant.Blend}
        isNewTab
      >
        quran.com-frontend-next
      </Link>
      ) foundation and powered by open{' '}
      <Link
        href="https://huggingface.co/yousifgamalo/quran-asr-onnx"
        variant={LinkVariant.Blend}
        isNewTab
      >
        Tilawi Quran ASR ONNX
      </Link>{' '}
      models.
    </p>
  </div>
);

export default TitleAndDescription;
