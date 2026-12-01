/* eslint-disable i18next/no-literal-string */
import { useMemo } from 'react';

import useTranslation from 'next-translate/useTranslation';

import { PopoverMenuExpandDirection } from '../PopoverMenu/PopoverMenu';

import styles from './Footer.module.scss';
import FooterThemeSwitcher from './FooterThemeSwitcher';

import LanguageSelector from '@/components/Navbar/LanguageSelector';
import Link, { LinkVariant } from '@/dls/Link/Link';
import { toLocalizedDate } from '@/utils/locale';
import { ABOUT_US_URL, ROUTES } from '@/utils/navigation';

const BottomSection = () => {
  const { t, lang } = useTranslation('common');
  const localizedCurrentYear = useMemo(
    () =>
      toLocalizedDate(new Date(), lang, {
        year: 'numeric',
        calendar: 'gregory',
      }),
    [lang],
  );

  return (
    <div className={styles.bottomSectionContainer}>
      <div>
        <div className={styles.bottomLinks}>
          <Link href={ABOUT_US_URL} shouldPrefetch={false}>
            {t('about')}
          </Link>
          <Link href={ROUTES.PRIVACY} shouldPrefetch={false}>
            {t('privacy')}
          </Link>
          <Link
            href="https://github.com/Yousif-GO/quran.com-frontend-next"
            shouldPrefetch={false}
            isNewTab
          >
            GitHub
          </Link>
        </div>
        <div className={styles.copyright}>
          © {localizedCurrentYear}{' '}
          <Link href="https://quranai.live" variant={LinkVariant.Highlight} shouldPrefetch={false}>
            QuranAI.live
          </Link>
          {' · '}Free, Ad-Free &amp; Open Source{' · '}
          <Link href={ABOUT_US_URL} variant={LinkVariant.Highlight} shouldPrefetch={false}>
            About &amp; Credits
          </Link>
        </div>
      </div>
      <div className={styles.actionsSections}>
        <div className={styles.actionContainer} data-testid="theme-switcher">
          <FooterThemeSwitcher />
        </div>
        <div className={styles.actionContainer} data-testid="language-selector">
          <LanguageSelector
            shouldShowSelectedLang
            expandDirection={PopoverMenuExpandDirection.TOP}
          />
        </div>
      </div>
    </div>
  );
};

export default BottomSection;
