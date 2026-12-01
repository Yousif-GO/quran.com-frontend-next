/* eslint-disable i18next/no-literal-string, react-func/max-lines-per-function */
import { useState } from 'react';

import Head from 'next/head';
import useTranslation from 'next-translate/useTranslation';

import NavigationButton from './HeroButtons/NavigationButton';
import PopularButton from './HeroButtons/PopularButton';
import styles from './HomePageHero.module.scss';

import PopularDropdown from '@/components/HomePage/PopularDropdown';
import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
import SearchInput from '@/components/Search/SearchInput';
import Background from '@/icons/background.svg';

const HomePageHero = () => {
  const { t, lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const [isPopularDropdownOpen, setIsPopularDropdownOpen] = useState(false);

  const handlePopularClick = () => {
    setIsPopularDropdownOpen((prev) => !prev);
  };

  const handleDropdownClose = () => {
    setIsPopularDropdownOpen(false);
  };

  return (
    <div className={styles.outerContainer}>
      <Head>
        <link rel="preload" as="image" href="/images/background.png" />
      </Head>
      <div className={styles.backgroundImage}>
        <Background />
      </div>
      <div>
        <div className={styles.innerContainer}>
          <div
            className={styles.logoContainer}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 12,
                fontSize: 'clamp(34px, 5vw, 48px)',
                fontWeight: 900,
                letterSpacing: '-0.03em',
                color: 'var(--color-text-default)',
              }}
            >
              <CrescentIslandIcon size={44} />
              <span>
                QuranAI<span style={{ color: '#059669' }}>.live</span>
              </span>
            </div>
            <div
              style={{
                fontSize: 13.5,
                fontWeight: 600,
                color: 'var(--color-text-faded)',
                letterSpacing: '0.015em',
              }}
            >
              {isArabic
                ? 'مجاني بدون إعلانات · تحفيظ وتسميع القرآن بالذكاء الاصطناعي ١٠٠٪ على جهازك'
                : 'Free, Ad-Free, 100% On-Device AI Quran Memorization & Reader'}
            </div>
          </div>
          <SearchInput
            placeholder={t('command-bar.placeholder')}
            shouldExpandOnClick
            shouldOpenDrawerOnMobile
          />
          {!isPopularDropdownOpen && (
            <div className={styles.buttonsContainer}>
              <NavigationButton />
              <PopularButton onClick={handlePopularClick} />
            </div>
          )}
          <PopularDropdown isOpen={isPopularDropdownOpen} onClose={handleDropdownClose} />
        </div>
      </div>
    </div>
  );
};
export default HomePageHero;
