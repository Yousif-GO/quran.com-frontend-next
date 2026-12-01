import React, { useEffect, useState } from 'react';

import classNames from 'classnames';
import Link from 'next/link';
import { useRouter } from 'next/router';
import useTranslation from 'next-translate/useTranslation';

import NextSeoWrapper from '@/components/NextSeoWrapper';
import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
import styles from '@/components/QuranAI/KidsMode.module.scss';
import KidsMySpace from '@/components/QuranAI/KidsMySpace';
import KidsProgressIslands from '@/components/QuranAI/KidsProgressIslands';
import KidsRewardsVault from '@/components/QuranAI/KidsRewardsVault';
import {
  kidsSettingsStore,
  useKidsReturnEvent,
  useKidsSettings,
} from '@/quranai/stores/kidsSettingsStore';
import { useKidsRewards } from '@/quranai/stores/rewardsStore';
import { useSurahAnalysisSummaries } from '@/quranai/stores/surahAnalysisStore';
import { KidsLessonLaunchMode, KidsModeTab } from '@/quranai/types';
import { getLanguageAlternates } from '@/utils/locale';
import { getCanonicalUrl } from '@/utils/navigation';

interface KidsModeShellProps {
  canonicalPath?: string;
}

const KidsModeShell: React.FC<KidsModeShellProps> = ({ canonicalPath = '' }) => {
  const router = useRouter();
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');

  const rewards = useKidsRewards();
  const settings = useKidsSettings();
  const returnEvent = useKidsReturnEvent();
  const analysisSummaries = useSurahAnalysisSummaries();

  const [activeTab, setActiveTab] = useState<KidsModeTab>(KidsModeTab.ISLANDS);
  const [expandedAnalysisSurah, setExpandedAnalysisSurah] = useState<number | null>(null);

  useEffect(() => {
    if (returnEvent) {
      setActiveTab(KidsModeTab.ISLANDS);
    }
  }, [returnEvent]);

  const displayName = rewards.learnerName || (isArabic ? 'المستكشف الصغير' : 'Little Explorer');

  const handleLaunchLesson = (surah: number, ayah: number, mode: KidsLessonLaunchMode) => {
    kidsSettingsStore.update({ lastPracticedSurah: surah, lastPracticedAyah: ayah });
    const modeQuery = mode === KidsLessonLaunchMode.RECITE_NOW ? 'recite_now' : 'listen_repeat';
    router.push(`/kids/lesson?surah=${surah}&ayah=${ayah}&mode=${modeQuery}`);
  };

  const handleOpenSurahAnalysis = (surah: number) => {
    setExpandedAnalysisSurah(surah);
    setActiveTab(KidsModeTab.MY_SPACE);
  };

  return (
    <>
      <NextSeoWrapper
        title={
          isArabic
            ? 'QuranAI.live — معلم القرآن للأطفال وجزر التقدم'
            : 'QuranAI.live — Interactive Kids Quran Memorization & Progress Islands'
        }
        description="Free, ad-free, 100% private on-device Quran memorization islands, Listen & Repeat Sheikh classroom, and offline live recitation on QuranAI.live."
        url={getCanonicalUrl(lang, canonicalPath)}
        languageAlternates={getLanguageAlternates(canonicalPath)}
      />
      <div className={styles.kidsRoot} dir={isArabic ? 'rtl' : 'ltr'}>
        {/* Persistent Explorer Top Bar */}
        <header className={styles.topBar}>
          <div className={styles.brandGroup}>
            <CrescentIslandIcon size={30} />
            <div>
              <div className={styles.brandTitle}>
                {isArabic ? 'QuranAI.live — جزر القرآن' : 'QuranAI.live · Crescent Islands'}
              </div>
              <div className={styles.brandSub}>{displayName}</div>
            </div>
          </div>

          <div className={styles.statPills}>
            <span className={styles.statPill}>⭐ {rewards.totalStars}</span>
            <span className={styles.statPill}>🔥 {rewards.streakDays}</span>
            <Link href="/quran" className={styles.exitBtn}>
              {isArabic ? 'الوضع العادي' : 'Normal Mode'}
            </Link>
            <button
              type="button"
              className={styles.exitBtn}
              onClick={() =>
                router.push(router.asPath, router.asPath, {
                  locale: isArabic ? 'en' : 'ar',
                })
              }
              title={isArabic ? 'Switch to English' : 'التبديل إلى العربية'}
            >
              {isArabic ? 'EN' : 'عربي'}
            </button>
            <Link
              href="/about-us"
              className={styles.exitBtn}
              title={isArabic ? 'عن المشروع والخصوصية' : 'About, Privacy & Credits'}
            >
              {isArabic ? 'عن المشروع' : 'About'}
            </Link>
          </div>
        </header>

        {/* Active Tab Surface */}
        <main className={styles.mainArea}>
          {activeTab === KidsModeTab.ISLANDS && (
            <KidsProgressIslands
              rewards={rewards}
              isArabic={isArabic}
              returnEvent={returnEvent}
              onDismissReturnEvent={() => kidsSettingsStore.consumeReturnEvent()}
              onLaunchLesson={handleLaunchLesson}
              onOpenSurahAnalysis={handleOpenSurahAnalysis}
            />
          )}

          {activeTab === KidsModeTab.REWARDS && (
            <KidsRewardsVault
              rewards={rewards}
              displayName={displayName}
              isArabic={isArabic}
              onPracticeSurah={(surah) =>
                handleLaunchLesson(surah, 1, KidsLessonLaunchMode.LISTEN_AND_REPEAT)
              }
            />
          )}

          {activeTab === KidsModeTab.MY_SPACE && (
            <KidsMySpace
              displayName={displayName}
              settings={settings}
              analysisSummaries={analysisSummaries}
              initialExpandedSurah={expandedAnalysisSurah}
              isArabic={isArabic}
              onPracticeAyah={(surah, ayah) =>
                handleLaunchLesson(surah, ayah, KidsLessonLaunchMode.LISTEN_AND_REPEAT)
              }
            />
          )}
        </main>

        {/* Floating 3-Tab Kids Bottom Dock */}
        <nav className={styles.bottomDock} aria-label="Kids Mode Navigation">
          <div className={styles.bottomDockInner}>
            <button
              type="button"
              className={classNames(styles.dockTabBtn, {
                [styles.dockTabBtnActive]: activeTab === KidsModeTab.ISLANDS,
              })}
              onClick={() => setActiveTab(KidsModeTab.ISLANDS)}
            >
              <span>🏝️</span>
              <span>{isArabic ? 'الجزر' : 'Islands'}</span>
            </button>
            <button
              type="button"
              className={classNames(styles.dockTabBtn, {
                [styles.dockTabBtnActive]: activeTab === KidsModeTab.REWARDS,
              })}
              onClick={() => setActiveTab(KidsModeTab.REWARDS)}
            >
              <span>🏅</span>
              <span>{isArabic ? 'الجوائز' : 'Rewards'}</span>
            </button>
            <button
              type="button"
              className={classNames(styles.dockTabBtn, {
                [styles.dockTabBtnActive]: activeTab === KidsModeTab.MY_SPACE,
              })}
              onClick={() => setActiveTab(KidsModeTab.MY_SPACE)}
            >
              <span>⚙️</span>
              <span>{isArabic ? 'مساحتي' : 'My Space'}</span>
            </button>
          </div>
        </nav>
      </div>
    </>
  );
};

export default KidsModeShell;
