/* eslint-disable max-lines, i18next/no-literal-string */
import React from 'react';

import * as Tabs from '@radix-ui/react-tabs';
import Link from 'next/link';
import { useRouter } from 'next/router';
import useTranslation from 'next-translate/useTranslation';
import { useDispatch, useSelector } from 'react-redux';

import QuranFontSection from './QuranFontSection';
import styles from './SettingTabs.module.scss';
import TranslationSection from './TranslationSection';
import VersePreview from './VersePreview';
import WordByWordSection from './WordByWordSection';

import CrescentIslandIcon from '@/components/QuranAI/CrescentIslandIcon';
import { detectVisibleVerseInDom, parseVerseKeyCoords } from '@/quranai/teacher/tasmeeNavigation';
import { setIsSettingsDrawerOpen, SettingsTab } from '@/redux/slices/navbar';
import {
  openTasmeeReady,
  selectMemorization,
  setHiddenModeEnabled,
  setMemorizationOptionsOpen,
} from '@/redux/slices/QuranReader/memorization';
import { selectLastReadVerseKey } from '@/redux/slices/QuranReader/readingTracker';

type SettingTabsProps = {
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab, shouldLog?: boolean) => void;
};

const SettingTabs = ({ activeTab = SettingsTab.Arabic, onTabChange }: SettingTabsProps) => {
  const { t, lang } = useTranslation('common');
  const isArabic = lang.startsWith('ar');
  const router = useRouter();
  const dispatch = useDispatch();
  const memorization = useSelector(selectMemorization);
  const lastRead = useSelector(selectLastReadVerseKey);

  const handleOpenLiveRecitation = () => {
    const domVisible = detectVisibleVerseInDom();
    const fallback = parseVerseKeyCoords(lastRead?.verseKey) || { surah: 1, ayah: 1 };
    const target = domVisible || fallback;
    dispatch(setIsSettingsDrawerOpen(false));
    dispatch(openTasmeeReady(target));
    // If settings drawer was opened outside QuranReader (e.g. /quran home), navigate directly to the Surah
    if (!domVisible) {
      const targetUrl =
        target.ayah > 1 ? `/${target.surah}?startingVerse=${target.ayah}` : `/${target.surah}`;
      router.push(targetUrl).catch(() => undefined);
    }
  };

  const handleOpenMemorizationOptions = () => {
    dispatch(setIsSettingsDrawerOpen(false));
    dispatch(setMemorizationOptionsOpen(true));
  };

  const tabs = [
    { id: SettingsTab.Arabic, label: t('quran-reader:arabic') },
    { id: SettingsTab.Translation, label: t('translation') },
    { id: SettingsTab.WBW, label: t('common:wbw') },
  ];

  return (
    <Tabs.Root
      className={styles.root}
      value={activeTab}
      onValueChange={(value) => onTabChange?.(value as SettingsTab)}
    >
      <Tabs.List className={styles.list} aria-label="Settings tabs">
        {tabs.map((tab) => (
          <Tabs.Trigger className={styles.trigger} key={tab.id} value={tab.id} data-testid={tab.id}>
            {tab.label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <div className={styles.scrollableArea}>
        <div className={styles.versePreviewContainer}>
          <VersePreview />
        </div>
        {tabs.map((tab) => (
          <Tabs.Content className={styles.content} key={tab.id} value={tab.id}>
            {tab.id === SettingsTab.Arabic && (
              <>
                <div
                  style={{
                    border: '1px solid var(--color-borders-hairline)',
                    borderRadius: 14,
                    padding: 12,
                    marginBottom: 14,
                    background: 'var(--color-background-alternative-faint)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: '0.02em' }}>
                    {isArabic
                      ? 'الحفظ والتسميع بالذكاء الاصطناعي'
                      : 'AI Memorization & Live Recitation'}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button
                      type="button"
                      onClick={handleOpenLiveRecitation}
                      style={{
                        flex: '1 1 auto',
                        padding: '7px 11px',
                        borderRadius: 10,
                        border: 'none',
                        background: '#0f766e',
                        color: '#fff',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      🎙 {isArabic ? 'التسميع الحي' : "Live Recitation (Tasmee')"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        dispatch(setHiddenModeEnabled(!memorization.isHiddenModeEnabled))
                      }
                      style={{
                        padding: '7px 11px',
                        borderRadius: 10,
                        border: '1px solid var(--color-borders-hairline)',
                        background: memorization.isHiddenModeEnabled
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'var(--color-background-elevated)',
                        color: 'var(--color-text-default)',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {(() => {
                        if (memorization.isHiddenModeEnabled) {
                          return isArabic ? 'إظهار النص' : 'Show Text';
                        }
                        return isArabic ? 'إخفاء النص' : 'Hide Text';
                      })()}
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenMemorizationOptions}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--color-borders-hairline)',
                        background: 'var(--color-background-elevated)',
                        color: 'var(--color-text-default)',
                        fontSize: 12.5,
                        cursor: 'pointer',
                      }}
                    >
                      {isArabic ? 'خيارات' : 'Options'}
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Link
                      href="/"
                      onClick={() => dispatch(setIsSettingsDrawerOpen(false))}
                      style={{
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '6px 10px',
                        borderRadius: 10,
                        border: '1px solid rgba(14, 165, 233, 0.35)',
                        background: 'rgba(14, 165, 233, 0.08)',
                        color: 'var(--color-text-default)',
                        fontSize: 12,
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      <CrescentIslandIcon size={16} />
                      <span>{isArabic ? 'وضع الأطفال' : 'Kids Mode'}</span>
                    </Link>
                    <Link
                      href="/flashcards"
                      onClick={() => dispatch(setIsSettingsDrawerOpen(false))}
                      style={{
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 5,
                        padding: '6px 10px',
                        borderRadius: 10,
                        border: '1px solid var(--color-borders-hairline)',
                        background: 'var(--color-background-elevated)',
                        color: 'var(--color-text-default)',
                        fontSize: 12,
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      <span>🗂️</span>
                      <span>{isArabic ? 'بطاقات الحفظ' : 'Flashcards'}</span>
                    </Link>
                  </div>
                </div>
                <QuranFontSection />
              </>
            )}
            {tab.id === SettingsTab.Translation && <TranslationSection />}
            {tab.id === SettingsTab.WBW && <WordByWordSection />}
          </Tabs.Content>
        ))}
      </div>
    </Tabs.Root>
  );
};

export default SettingTabs;
