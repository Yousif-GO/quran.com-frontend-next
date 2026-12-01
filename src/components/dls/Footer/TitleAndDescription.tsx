/* eslint-disable i18next/no-literal-string */
import styles from './Footer.module.scss';

import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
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
      A free, ad-free, non-profit, 100% private on-device Quran memorization &amp; live recitation
      web app powered by open{' '}
      <Link
        href="https://huggingface.co/yousifgamalo/quran-asr-onnx"
        variant={LinkVariant.Blend}
        isNewTab
      >
        Tilawi Quran ASR ONNX
      </Link>{' '}
      models running locally in your browser.
    </p>
  </div>
);

export default TitleAndDescription;
