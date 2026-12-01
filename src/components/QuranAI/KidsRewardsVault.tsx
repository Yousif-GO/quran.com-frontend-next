import React, { useMemo, useState } from 'react';

import classNames from 'classnames';

import styles from './KidsMode.module.scss';

import { getLearnerRankForBadges, getNextLearnerRank } from '@/quranai/stores/rewardsStore';
import { getSurahNameEn } from '@/quranai/teacher/teacherRepository';
import { KidsRewardsState, SURAH_BADGE_META, SurahBadgeTier } from '@/quranai/types';

interface KidsRewardsVaultProps {
  rewards: KidsRewardsState;
  displayName: string;
  isArabic: boolean;
  onPracticeSurah: (surah: number) => void;
}

type TierFilter = 'ALL' | SurahBadgeTier.DIAMOND | SurahBadgeTier.GOLD | SurahBadgeTier.SILVER;

const KidsRewardsVault: React.FC<KidsRewardsVaultProps> = ({
  rewards,
  displayName,
  isArabic,
  onPracticeSurah,
}) => {
  const [subTab, setSubTab] = useState<'SURAH_BADGES' | 'MILESTONES'>('SURAH_BADGES');
  const [tierFilter, setTierFilter] = useState<TierFilter>('ALL');

  const earnedBadges = useMemo(
    () =>
      Object.values(rewards.surahBadges)
        .filter((b) => b.tier !== SurahBadgeTier.NONE)
        .sort(
          (a, b) =>
            SURAH_BADGE_META[b.tier].order - SURAH_BADGE_META[a.tier].order ||
            b.bestAccuracyPercent - a.bestAccuracyPercent ||
            a.surah - b.surah,
        ),
    [rewards.surahBadges],
  );

  const filteredBadges = useMemo(
    () => (tierFilter === 'ALL' ? earnedBadges : earnedBadges.filter((b) => b.tier === tierFilter)),
    [earnedBadges, tierFilter],
  );

  const rank = getLearnerRankForBadges(earnedBadges.length);
  const nextRank = getNextLearnerRank(rank);
  const diamondCount = earnedBadges.filter((b) => b.tier === SurahBadgeTier.DIAMOND).length;
  const goldCount = earnedBadges.filter((b) => b.tier === SurahBadgeTier.GOLD).length;
  const silverCount = earnedBadges.filter((b) => b.tier === SurahBadgeTier.SILVER).length;
  const avgAcc = earnedBadges.length
    ? Math.round(
        earnedBadges.reduce((acc, b) => acc + b.bestAccuracyPercent, 0) / earnedBadges.length,
      )
    : 0;

  return (
    <div>
      {/* Illuminated Learner Rank Hero */}
      <div
        className={styles.cardSurface}
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #0f766e 60%, #0284c7 100%)',
          color: '#ffffff',
          border: 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 58,
                height: 58,
                borderRadius: 9999,
                background: 'rgba(255,255,255,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 30,
              }}
            >
              {rank.emoji}
            </div>
            <div>
              <div style={{ fontSize: 19, fontWeight: 800 }}>{displayName}</div>
              <div style={{ fontSize: 13.5, opacity: 0.92, fontWeight: 600 }}>
                {isArabic ? rank.titleAr : rank.titleEn}
                {nextRank
                  ? ` · ${isArabic ? 'التالي:' : 'Next:'} ${
                      isArabic ? nextRank.titleAr : nextRank.titleEn
                    } (${earnedBadges.length}/${nextRank.minSurahBadges})`
                  : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <div
              className={styles.statPill}
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: 'none' }}
            >
              ⭐ {rewards.totalStars}
            </div>
            <div
              className={styles.statPill}
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: 'none' }}
            >
              🔥 {rewards.streakDays} {isArabic ? 'يوم' : 'days'}
            </div>
            <div
              className={styles.statPill}
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: 'none' }}
            >
              🎯 {avgAcc}%
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 14,
            marginTop: 14,
            fontSize: 13,
            fontWeight: 700,
            flexWrap: 'wrap',
          }}
        >
          <span>
            💎 {diamondCount} {isArabic ? 'ألماس (٩٧٪+)' : 'Diamond (97%+)'}
          </span>
          <span>
            🥇 {goldCount} {isArabic ? 'ذهبي (٩٠٪+)' : 'Gold (90%+)'}
          </span>
          <span>
            🥈 {silverCount} {isArabic ? 'فضي (٨٠٪+)' : 'Silver (80%+)'}
          </span>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className={styles.scopeBar}>
        <div className={styles.segmentedTabs}>
          <button
            type="button"
            className={classNames(styles.segBtn, {
              [styles.segBtnActive]: subTab === 'SURAH_BADGES',
            })}
            onClick={() => setSubTab('SURAH_BADGES')}
          >
            🏅{' '}
            {isArabic
              ? `أوسمة السور (${earnedBadges.length})`
              : `Surah Medallions (${earnedBadges.length})`}
          </button>
          <button
            type="button"
            className={classNames(styles.segBtn, {
              [styles.segBtnActive]: subTab === 'MILESTONES',
            })}
            onClick={() => setSubTab('MILESTONES')}
          >
            🌟 {isArabic ? 'الإنجازات' : 'Milestones'}
          </button>
        </div>

        {subTab === 'SURAH_BADGES' && (
          <div className={styles.segmentedTabs}>
            {(
              [
                'ALL',
                SurahBadgeTier.DIAMOND,
                SurahBadgeTier.GOLD,
                SurahBadgeTier.SILVER,
              ] as TierFilter[]
            ).map((tier) => (
              <button
                key={tier}
                type="button"
                className={classNames(styles.segBtn, {
                  [styles.segBtnActive]: tierFilter === tier,
                })}
                onClick={() => setTierFilter(tier)}
              >
                {tier === 'ALL' ? (isArabic ? 'الكل' : 'All') : SURAH_BADGE_META[tier].emoji}
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'SURAH_BADGES' ? (
        filteredBadges.length === 0 ? (
          <div className={styles.cardSurface} style={{ textAlign: 'center', padding: 32 }}>
            <div style={{ fontSize: 38, marginBottom: 8 }}>🏅</div>
            <div style={{ fontSize: 16, fontWeight: 800 }}>
              {isArabic ? 'لا توجد أوسمة سور بعد' : 'No Surah Medallions Yet'}
            </div>
            <p style={{ fontSize: 13.5, opacity: 0.78, maxWidth: 380, margin: '6px auto 0' }}>
              {isArabic
                ? 'أتمّ أي سورة بدقة ٨٠٪ فأكثر لتحصل على الهلال الفضي أو الفانوس الذهبي أو تاج الألماس!'
                : 'Complete any full Surah with 80%+ accuracy in Listen & Repeat to unlock Silver, Gold (90%+), or Diamond (97%+) medallions!'}
            </p>
          </div>
        ) : (
          <div className={styles.medallionGrid}>
            {filteredBadges.map((b) => {
              const meta = SURAH_BADGE_META[b.tier];
              return (
                <button
                  key={b.surah}
                  type="button"
                  className={styles.medallionCard}
                  style={{ cursor: 'pointer', color: 'inherit' }}
                  onClick={() => onPracticeSurah(b.surah)}
                >
                  <span style={{ fontSize: 34 }}>{meta.emoji}</span>
                  <div
                    style={{
                      fontSize: 18,
                      fontWeight: 800,
                      marginTop: 4,
                      fontFamily: 'var(--font-family-kitab, serif)',
                    }}
                  >
                    {b.surahNameAr}
                  </div>
                  <div style={{ fontSize: 12, opacity: 0.75 }}>{getSurahNameEn(b.surah)}</div>
                  <div
                    style={{
                      marginTop: 8,
                      padding: '3px 10px',
                      borderRadius: 9999,
                      background: 'rgba(16, 185, 129, 0.14)',
                      color: '#059669',
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                  >
                    {b.bestAccuracyPercent}% · {isArabic ? meta.titleAr : meta.titleEn}
                  </div>
                </button>
              );
            })}
          </div>
        )
      ) : (
        <div className={styles.juzGrid}>
          {rewards.milestoneBadges.map((m) => (
            <div
              key={m.id}
              className={styles.cardSurface}
              style={{
                marginBottom: 0,
                opacity: m.isUnlocked ? 1 : 0.72,
                borderColor: m.isUnlocked ? '#10b981' : undefined,
              }}
            >
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <span style={{ fontSize: 28 }}>{m.emoji}</span>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 800,
                    color: m.isUnlocked ? '#10b981' : '#64748b',
                  }}
                >
                  {m.isUnlocked
                    ? isArabic
                      ? 'مكتمل ✓'
                      : 'Unlocked ✓'
                    : `${m.progressCurrent}/${m.progressTarget}`}
                </span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, marginTop: 6 }}>
                {isArabic ? m.titleAr : m.titleEn}
              </div>
              <div style={{ fontSize: 12, opacity: 0.78, marginTop: 2 }}>
                {isArabic ? m.descriptionAr : m.descriptionEn}
              </div>
              <div className={styles.progressTrack}>
                <div
                  className={styles.progressFill}
                  style={{
                    width: `${Math.round(
                      (m.progressCurrent / Math.max(1, m.progressTarget)) * 100,
                    )}%`,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default KidsRewardsVault;
