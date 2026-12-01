/* eslint-disable max-lines */
import React from 'react';

import classNames from 'classnames';
import useTranslation from 'next-translate/useTranslation';
import { useDispatch, useSelector } from 'react-redux';

import PinnedVersesBar from '../PinnedVersesBar';
import ReadingModeToggle from '../ReadingPreferenceSwitcher/ReadingModeToggle';
import TajweedColors from '../TajweedBar/TajweedBar';

import ChapterNavigation from './components/ChapterNavigation';
import MobileReadingTabs from './components/MobileReadingTabs';
import PageInfo from './components/PageInfo';
import ProgressBar from './components/ProgressBar';
import SettingsButton from './components/SettingsButton';
import useContextMenuState from './hooks/useContextMenuState';
import styles from './styles/ContextMenu.module.scss';

import useIsMobile from '@/hooks/useIsMobile';
import { SwitcherContext } from '@/hooks/useReadingPreferenceSwitcher';
import {
  selectMemorization,
  setMemorizationOptionsOpen,
} from '@/redux/slices/QuranReader/memorization';
import { selectShowTajweedRules } from '@/redux/slices/QuranReader/styles';
import { TestId } from '@/tests/test-ids';
import { Mushaf } from '@/types/QuranReader';
import { getChapterNumberFromKey } from '@/utils/verse';

/**
 * ContextMenu component for the Quran reader
 * Displays chapter navigation, reading preferences, and page information
 * @returns {JSX.Element|null} React component that renders the context menu UI with navigation, preferences, and page info, or null if data isn't loaded
 */
const ContextMenu: React.FC = (): JSX.Element | null => {
  const {
    // State
    isSidebarNavigationVisible,
    showNavbar,
    isSideBarVisible,
    mushaf,
    verseKey,
    isTranslationMode,

    // Data
    chapterData,
    juzNumber,
    localizedHizb,
    pageNumber,
    progress,

    // Translations
    t,

    // Event handlers
    handleSidebarToggle,
  } = useContextMenuState();

  const dispatch = useDispatch();
  const { lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const memorization = useSelector(selectMemorization);
  const isMobileView = useIsMobile();
  const showTajweedRules = useSelector(selectShowTajweedRules);

  // Early return if no verse key (SSR or first render)
  if (!verseKey || !chapterData) {
    return null;
  }

  const isMobileScrolledView = !showNavbar && isMobileView;
  const isNotMobileOrScrolledView = !showNavbar || !isMobileView;

  return (
    <div
      data-testid={TestId.HEADER}
      data-isvisible={!isMobileScrolledView}
      className={classNames(styles.container, {
        [styles.visibleContainer]: showNavbar,
        [styles.withVisibleBanner]: showNavbar,
        [styles.withVisibleSideBar]: isSideBarVisible,
      })}
    >
      {/* Page Information Section as its own row on mobile scrolled view */}
      {isMobileScrolledView && (
        <div className={classNames(styles.section, styles.pageInfoSection)}>
          <div className={styles.row}>
            <p className={styles.alignCenter} />
            <PageInfo
              juzNumber={juzNumber}
              hizbNumber={localizedHizb}
              pageNumber={pageNumber}
              containerClassName={styles.pageInfoCustomContainerMobileScrolled}
              t={t}
            />
          </div>
        </div>
      )}

      <div
        className={classNames(styles.sectionsContainer, {
          [styles.sectionsContainerMobileExpanded]: isMobileScrolledView,
        })}
      >
        {/* Chapter Navigation Section */}
        <div className={styles.section}>
          <div className={classNames(styles.row, { [styles.mobileNavRow]: showNavbar })}>
            <ChapterNavigation
              chapterName={chapterData.transliteratedName}
              isSidebarNavigationVisible={isSidebarNavigationVisible}
              onToggleSidebar={handleSidebarToggle}
              chapterNumber={getChapterNumberFromKey(verseKey)}
            />
            {/* Settings button for mobile when navbar is visible */}
            {showNavbar && <SettingsButton className={styles.mobileSettingsButton} />}
          </div>
        </div>

        {/* Page Information Section (default, not mobile scrolled view) */}
        {!isMobileScrolledView && (
          <div className={classNames(styles.section, styles.pageInfoSectionDesktop)}>
            <div className={styles.row}>
              <p className={styles.alignCenter} />
              <PageInfo
                juzNumber={juzNumber}
                hizbNumber={localizedHizb}
                pageNumber={pageNumber}
                containerClassName={styles.pageInfoCustomContainer}
                t={t}
              />
            </div>
          </div>
        )}

        {/* Reading Preference Section */}
        <div
          className={classNames(styles.section, styles.readingPreferenceSection, {
            [styles.hideReadingPreferenceSectionOnMobile]: showNavbar,
          })}
        >
          <div className={styles.readingPreferenceContainer}>
            <button
              type="button"
              onClick={() => dispatch(setMemorizationOptionsOpen(true))}
              aria-label={isArabic ? 'خيارات الحفظ والتسميع' : 'Memorization & Live Recitation'}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 34,
                padding: '0 12px',
                borderRadius: 9999,
                border:
                  memorization.isHiddenModeEnabled || memorization.tasmee.isEnabled
                    ? '1px solid #10b981'
                    : '1px solid var(--color-borders-hairline)',
                background:
                  memorization.isHiddenModeEnabled || memorization.tasmee.isEnabled
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'var(--color-background-elevated)',
                color:
                  memorization.isHiddenModeEnabled || memorization.tasmee.isEnabled
                    ? '#059669'
                    : 'var(--color-text-default)',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
                marginInlineEnd: 8,
                whiteSpace: 'nowrap',
              }}
            >
              <span aria-hidden="true">🎙</span>
              {!isMobileScrolledView && (
                <span>{isArabic ? 'الحفظ والتسميع' : 'Memorize & Recite'}</span>
              )}
            </button>
            <ReadingModeToggle
              isIconsOnly={isMobileScrolledView}
              context={SwitcherContext.ContextMenu}
            />
            {(!isMobileView || !showNavbar) && (
              <SettingsButton className={styles.settingsNextToSwitcher} />
            )}
          </div>
        </div>
      </div>

      {/* Mobile-specific tabs for switching between reading preferences
      Appears only on mobile breakpoints when the navbar is visible */}
      {showNavbar && <MobileReadingTabs t={t} />}

      {isNotMobileOrScrolledView && <ProgressBar progress={progress} />}
      <PinnedVersesBar />
      {mushaf === Mushaf.QCFTajweedV4 && !isTranslationMode && showTajweedRules && (
        <TajweedColors />
      )}
    </div>
  );
};

export default ContextMenu;
