import React from 'react';

import classNames from 'classnames';

import styles from './GlowingMicButton.module.scss';

export type MicOrbMode = 'ready' | 'downloading' | 'warming' | 'listening' | 'error';

interface GlowingMicButtonProps {
  mode: MicOrbMode;
  voiceEnergy?: number; // 0..1 when listening & voice active
  downloadPercent?: number;
  size?: number;
  ariaLabel: string;
  onClick: () => void;
}

/**
 * Tactile press-to-start microphone control matching Android's `TasmeeBottomRecordingBarView`:
 * the circular button housing stays a steady matte dark circle (`#0F172A`), while **only the
 * microphone glyph itself glows** incandescent emerald when listening / voice-active.
 */
const GlowingMicButton: React.FC<GlowingMicButtonProps> = ({
  mode,
  voiceEnergy = 0,
  downloadPercent = 0,
  size = 56,
  ariaLabel,
  onClick,
}) => {
  const isListening = mode === 'listening';
  const isError = mode === 'error';
  const isDownloading = mode === 'downloading';
  const isWarming = mode === 'warming';

  const clampedEnergy = Math.max(0, Math.min(1, voiceEnergy));
  const glowRadius1 = isListening ? 4 + clampedEnergy * 6 : 0;
  const glowRadius2 = isListening ? 10 + clampedEnergy * 12 : 0;

  let glyphStroke = '#CBD5E1'; // calm silver when ready
  let glyphFill = 'rgba(203, 213, 225, 0.16)';
  let glyphFilter = 'none';

  if (isListening) {
    glyphStroke = clampedEnergy > 0.35 ? '#ECFDF5' : '#34D399';
    glyphFill = clampedEnergy > 0.35 ? 'rgba(110, 231, 183, 0.55)' : 'rgba(16, 185, 129, 0.35)';
    glyphFilter = `drop-shadow(0 0 ${glowRadius1}px rgba(110, 231, 183, 0.95)) drop-shadow(0 0 ${glowRadius2}px rgba(16, 185, 129, 0.85))`;
  } else if (isError) {
    glyphStroke = '#FCA5A5';
    glyphFill = 'rgba(239, 68, 68, 0.28)';
    glyphFilter = 'drop-shadow(0 0 6px rgba(239, 68, 68, 0.7))';
  }

  const ringSize = size + 8;
  const ringRadius = (ringSize - 6) / 2;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(100, downloadPercent)) / 100);

  return (
    <button
      type="button"
      className={classNames(styles.micButton, {
        [styles.micButtonListening]: isListening,
        [styles.micButtonError]: isError,
      })}
      style={{ width: size, height: size }}
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={isListening}
    >
      {(isDownloading || isWarming) && (
        <svg
          width={ringSize}
          height={ringSize}
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          className={classNames(styles.progressRing, { [styles.warmingSpinner]: isWarming })}
          aria-hidden="true"
        >
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={ringRadius}
            fill="none"
            stroke="rgba(52, 211, 153, 0.2)"
            strokeWidth="3"
          />
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={ringRadius}
            fill="none"
            stroke="#34D399"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={isWarming ? circumference * 0.72 : dashOffset}
          />
        </svg>
      )}

      {isDownloading ? (
        <span className={styles.downloadLabel}>{Math.round(downloadPercent)}%</span>
      ) : (
        <svg
          width={Math.round(size * 0.48)}
          height={Math.round(size * 0.48)}
          viewBox="0 0 24 24"
          fill="none"
          className={styles.micGlyphSvg}
          style={{
            filter: glyphFilter,
            transform: isListening ? `scale(${1 + clampedEnergy * 0.08})` : 'scale(1)',
          }}
          aria-hidden="true"
        >
          <rect
            x="8.5"
            y="3"
            width="7"
            height="11"
            rx="3.5"
            fill={glyphFill}
            stroke={glyphStroke}
            strokeWidth="1.9"
          />
          <path
            d="M5.5 11.2C5.5 14.8 8.4 17.5 12 17.5C15.6 17.5 18.5 14.8 18.5 11.2"
            stroke={glyphStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M12 17.5V21M9 21H15"
            stroke={glyphStroke}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      )}
    </button>
  );
};

export default GlowingMicButton;
