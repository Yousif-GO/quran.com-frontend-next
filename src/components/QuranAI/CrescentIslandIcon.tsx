import React from 'react';

interface CrescentIslandIconProps {
  size?: number;
  className?: string;
}

/**
 * Crescent Island emblem representing Full Kids Mode (matches Android's `ic_kids_mode_24`).
 */
const CrescentIslandIcon: React.FC<CrescentIslandIconProps> = ({ size = 22, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Glowing golden crescent moon above the island */}
    <path
      d="M15.8 3.1C13.6 3.5 12 5.4 12 7.7C12 10.3 14.1 12.4 16.7 12.4C17.8 12.4 18.8 12 19.6 11.4C18.6 13.3 16.6 14.5 14.3 14.5C11 14.5 8.4 11.9 8.4 8.6C8.4 5.6 10.7 3.1 13.7 2.8C14.5 2.7 15.2 2.8 15.8 3.1Z"
      fill="#F59E0B"
    />
    {/* Small twinkling star */}
    <circle cx="17.8" cy="6.2" r="1.15" fill="#FDE68A" />
    {/* Emerald crescent island */}
    <path
      d="M4.2 17.5C6.1 14.4 9.1 13.2 12 13.2C14.9 13.2 17.9 14.4 19.8 17.5H4.2Z"
      fill="#10B981"
    />
    {/* Sea wave ribbon */}
    <path
      d="M2.8 19.6C4.8 18.5 6.8 18.5 8.8 19.6C10.8 20.7 13.2 20.7 15.2 19.6C17.2 18.5 19.2 18.5 21.2 19.6"
      stroke="#0EA5E9"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
  </svg>
);

export default CrescentIslandIcon;
