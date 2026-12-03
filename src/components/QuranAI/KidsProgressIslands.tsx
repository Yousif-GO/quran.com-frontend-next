import React, { useMemo, useState } from 'react';

import classNames from 'classnames';

import styles from './KidsMode.module.scss';

import {
  buildFullQuranJuzNodes,
  buildSurahJourneyPlan,
  SurahJourneyNode,
} from '@/quranai/stores/surahJourney';
import {
  JourneyNodeStatus,
  KidsLessonLaunchMode,
  KidsReturnEvent,
  KidsRewardsState,
  SURAH_BADGE_META,
  SurahBadgeTier,
  SurahJourneyScope,
} from '@/quranai/types';

interface KidsProgressIslandsProps {
  rewards: KidsRewardsState;
  isArabic: boolean;
  returnEvent: KidsReturnEvent | null;
  onDismissReturnEvent: () => void;
  onLaunchLesson: (surah: number, ayah: number, mode: KidsLessonLaunchMode) => void;
  onOpenSurahAnalysis: (surah: number) => void;
}

const KidsProgressIslands: React.FC<KidsProgressIslandsProps> = ({
  rewards,
  isArabic,
  returnEvent,
  onDismissReturnEvent,
  onLaunchLesson,
  onOpenSurahAnalysis,
}) => {
  const [scope, setScope] = useState<SurahJourneyScope>(SurahJourneyScope.JUZ_AMMA);
  const [selectedJuz, setSelectedJuz] = useState<number | null>(null);
  const [launchSheetNode, setLaunchSheetNode] = useState<SurahJourneyNode | null>(null);

  const surahPlan = useMemo(
    () => buildSurahJourneyPlan(scope, rewards, selectedJuz),
    [scope, rewards, selectedJuz],
  );

  const juzNodes = useMemo(() => buildFullQuranJuzNodes(rewards), [rewards]);

  const show30JuzGrid = scope === SurahJourneyScope.FULL_QURAN && selectedJuz === null;

  return (
    <div>
      {returnEvent && (
        <div className={styles.welcomeRibbon} role="status">
          <div className={styles.ribbonText}>
            ⛵{' '}
            {isArabic
              ? `أهلاً بعودتك من سورة ${returnEvent.surahNameAr}! ${
                  returnEvent.starsEarnedThisSession > 0
                    ? `كسبت ${returnEvent.starsEarnedThisSession} نجمة جديدة ⭐`
                    : 'واصل رحلتك عبر الجزر'
                }`
              : `Welcome back from Surah ${returnEvent.surahNameAr}! ${
                  returnEvent.starsEarnedThisSession > 0
                    ? `You earned +${returnEvent.starsEarnedThisSession} stars ⭐`
                    : 'Ready for your next island!'
                }`}
          </div>
          <button
            type="button"
            className={styles.ribbonDismiss}
            onClick={onDismissReturnEvent}
            aria-label={isArabic ? 'إغلاق' : 'Dismiss'}
          >
            ×
          </button>
        </div>
      )}

      {/* Archipelago Sea Switcher */}
      <div className={styles.scopeBar}>
        <div className={styles.segmentedTabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={scope === SurahJourneyScope.JUZ_AMMA}
            className={classNames(styles.segBtn, {
              [styles.segBtnActive]: scope === SurahJourneyScope.JUZ_AMMA,
            })}
            onClick={() => {
              setScope(SurahJourneyScope.JUZ_AMMA);
              setSelectedJuz(null);
            }}
          >
            {isArabic ? 'جزء عمّ' : "Juz 'Amma"}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === SurahJourneyScope.JUZ_TABARAK}
            className={classNames(styles.segBtn, {
              [styles.segBtnActive]: scope === SurahJourneyScope.JUZ_TABARAK,
            })}
            onClick={() => {
              setScope(SurahJourneyScope.JUZ_TABARAK);
              setSelectedJuz(null);
            }}
          >
            {isArabic ? 'جزء تبارك' : 'Juz 29'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={scope === SurahJourneyScope.FULL_QURAN}
            className={classNames(styles.segBtn, {
              [styles.segBtnActive]: scope === SurahJourneyScope.FULL_QURAN,
            })}
            onClick={() => {
              setScope(SurahJourneyScope.FULL_QURAN);
              setSelectedJuz(null);
            }}
          >
            {isArabic ? 'القرآن كاملاً (٣٠ جزءاً)' : 'All 30 Juz Seas'}
          </button>
        </div>

        {selectedJuz !== null && (
          <button type="button" className={styles.exitBtn} onClick={() => setSelectedJuz(null)}>
            ← {isArabic ? 'العودة لكل الأجزاء' : 'All 30 Juz'}
          </button>
        )}
      </div>

      {/* Journey Progress Header */}
      {!show30JuzGrid && (
        <div className={styles.progressSummaryCard}>
          <div style={{ flex: '1 1 200px', minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800 }}>
              🏝️ {isArabic ? surahPlan.titleAr : surahPlan.titleEn}
            </div>
            <div style={{ fontSize: 12.5, opacity: 0.78, marginTop: 2 }}>
              {isArabic
                ? `${surahPlan.completedSurahCount} من ${surahPlan.nodes.length} جزيرة مكتملة · ${surahPlan.badgedSurahCount} وسام`
                : `${surahPlan.completedSurahCount} of ${surahPlan.nodes.length} islands completed · ${surahPlan.badgedSurahCount} medallions`}
            </div>
            <div className={styles.progressTrack}>
              <div
                className={styles.progressFill}
                style={{ width: `${surahPlan.progressPercent}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            className={styles.segBtnActive}
            style={{
              border: 'none',
              borderRadius: 9999,
              padding: '10px 18px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
            onClick={() =>
              onLaunchLesson(
                surahPlan.nextRecommendedSurah,
                1,
                KidsLessonLaunchMode.LISTEN_AND_REPEAT,
              )
            }
          >
            ⛵ {isArabic ? 'أكمل الرحلة' : 'Sail to Next Island'}
          </button>
        </div>
      )}

      {/* 30-Juz Seas Overview Grid */}
      {show30JuzGrid ? (
        <div className={styles.juzGrid}>
          {juzNodes.map((node) => {
            const tierMeta = SURAH_BADGE_META[node.bestTierInJuz];
            return (
              <button
                key={node.juzSpec.juzNumber}
                type="button"
                className={styles.juzCard}
                onClick={() => setSelectedJuz(node.juzSpec.juzNumber)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#0ea5e9' }}>
                    {isArabic ? `الجزء ${node.juzSpec.juzNumber}` : `Juz ${node.juzSpec.juzNumber}`}
                  </span>
                  <span>{node.bestTierInJuz !== SurahBadgeTier.NONE ? tierMeta.emoji : '🏝️'}</span>
                </div>
                <div
                  style={{
                    fontSize: 18,
                    fontWeight: 700,
                    fontFamily: 'var(--font-family-kitab, serif)',
                  }}
                >
                  {node.juzSpec.nameAr}
                </div>
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  {node.completedSurahs}/{node.totalSurahs} {isArabic ? 'سور' : 'Surahs'} · ⭐{' '}
                  {node.totalStarsInJuz}
                </div>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{ width: `${Math.round(node.progressFraction * 100)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* Winding Stepping-Stone Archipelago Trail */
        <div className={styles.archipelagoTrail}>
          {surahPlan.trailItems.map((item) => {
            if (item.type === 'gate') {
              const { gate } = item;
              return (
                <div
                  key={item.key}
                  className={classNames(styles.milestoneGate, {
                    [styles.milestoneGateUnlocked]: gate.isUnlocked,
                  })}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 24 }}>{gate.emoji}</span>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800 }}>
                        {isArabic ? gate.titleAr : gate.titleEn}
                      </div>
                      <div style={{ fontSize: 12, opacity: 0.8 }}>
                        {isArabic ? gate.subtitleAr : gate.subtitleEn}
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 800 }}>
                    {gate.isUnlocked ? '✓' : `${gate.currentCount}/${gate.requiredCount}`}
                  </span>
                </div>
              );
            }

            const { node } = item;
            const zigzag = node.stepIndex % 4;
            const offsetClass =
              zigzag === 1 ? styles.islandOffsetLeft : zigzag === 3 ? styles.islandOffsetRight : '';

            const isReturnedHere = returnEvent?.surah === node.surahNumber;
            const hasBoat =
              isReturnedHere ||
              (!returnEvent && node.surahNumber === surahPlan.nextRecommendedSurah);
            const tierMeta = node.badge ? SURAH_BADGE_META[node.badge.tier] : null;

            return (
              <div key={item.key} className={styles.islandRow}>
                <button
                  type="button"
                  onClick={() => setLaunchSheetNode(node)}
                  className={classNames(styles.islandButton, offsetClass, {
                    [styles.islandUpcoming]: node.status === JourneyNodeStatus.UPCOMING,
                    [styles.islandNextUp]:
                      node.status === JourneyNodeStatus.NEXT_UP ||
                      node.status === JourneyNodeStatus.IN_PROGRESS,
                    [styles.islandDiamond]: node.badge?.tier === SurahBadgeTier.DIAMOND,
                    [styles.islandReturnedPulse]: isReturnedHere,
                  })}
                >
                  {hasBoat && (
                    <span className={styles.explorerBoat} aria-hidden="true">
                      ⛵
                    </span>
                  )}
                  <span className={styles.islandSurahAr}>{node.surahNameAr}</span>
                  <span className={styles.islandSurahEn}>
                    {node.surahNumber}. {node.surahNameEn}
                  </span>
                  <span className={styles.islandMeta}>
                    {tierMeta
                      ? `${tierMeta.emoji} ${node.badge?.bestAccuracyPercent}%`
                      : `${node.masteredAyat}/${node.totalAyat} · ⭐ ${node.starsEarned}`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Island Launch Sheet Modal */}
      {launchSheetNode && (
        <div
          className={styles.modalBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLaunchSheetNode(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className={styles.launchSheet}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 800,
                    fontFamily: 'var(--font-family-kitab, serif)',
                  }}
                >
                  🏝️ {launchSheetNode.surahNameAr}
                </div>
                <div style={{ fontSize: 13, opacity: 0.75 }}>
                  {launchSheetNode.surahNumber}. {launchSheetNode.surahNameEn} ·{' '}
                  {launchSheetNode.totalAyat} {isArabic ? 'آية' : 'Ayat'}
                </div>
              </div>
              <button
                type="button"
                className={styles.exitBtn}
                onClick={() => setLaunchSheetNode(null)}
                aria-label={isArabic ? 'إغلاق' : 'Close'}
              >
                ×
              </button>
            </div>

            <button
              type="button"
              className={styles.launchBtnPrimary}
              onClick={() => {
                const target = launchSheetNode;
                setLaunchSheetNode(null);
                onLaunchLesson(target.surahNumber, 1, KidsLessonLaunchMode.LISTEN_AND_REPEAT);
              }}
            >
              <span>
                🎧 {isArabic ? 'استمع وردد مع الشيخ' : 'Listen & Repeat (Teacher Session)'}
              </span>
              <span>→</span>
            </button>

            <button
              type="button"
              className={styles.launchBtnSecondary}
              onClick={() => {
                const target = launchSheetNode;
                setLaunchSheetNode(null);
                onLaunchLesson(target.surahNumber, 1, KidsLessonLaunchMode.RECITE_NOW);
              }}
            >
              <span>🎙 {isArabic ? 'سمّع الآن من حفظك' : 'Recite Now (From Memory)'}</span>
              <span>→</span>
            </button>

            <button
              type="button"
              className={styles.launchBtnSecondary}
              style={{
                borderColor: 'rgba(245, 158, 11, 0.45)',
                background: 'rgba(245, 158, 11, 0.08)',
              }}
              onClick={() => {
                const surahNum = launchSheetNode.surahNumber;
                setLaunchSheetNode(null);
                onOpenSurahAnalysis(surahNum);
              }}
            >
              <span>🔍 {isArabic ? 'مراجعة الكلمات الصعبة في السورة' : 'Review Tricky Words'}</span>
              <span>→</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default KidsProgressIslands;
