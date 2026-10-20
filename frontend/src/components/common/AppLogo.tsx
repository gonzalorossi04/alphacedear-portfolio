// src/components/common/AppLogo.tsx
import React from 'react';

interface AppLogoProps {
  className?: string;
  size?: number;
}

export const AppLogo: React.FC<AppLogoProps> = ({ className = 'w-9 h-9', size = 36 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <clipPath id="barsClip">
          <polygon points="0,0 100,0 100,47 64,47 54,57 45,48 22,71 0,71" />
        </clipPath>
      </defs>

      {/* Fondo Squircle Claro */}
      <rect x="2" y="2" width="96" height="96" rx="26" fill="#F2F4F7" stroke="#D8DEE6" strokeWidth={2} />

      {/* Las 3 Barras Ascendentes recortadas en diagonal */}
      <g clipPath="url(#barsClip)">
        <rect x="23" y="50" width="13.5" height="30" rx="3.5" fill="#E0362C" />
        <rect x="36.5" y="38" width="13.5" height="35" rx="3.5" fill="#F2B200" />
        <rect x="50" y="23" width="14" height="45" rx="3.5" fill="#009E49" />
      </g>

      {/* Flecha Quebrada Ascendente Azul */}
      <path
        d="M 26 75 L 45 56 L 54 65 L 64 55 L 58 49 L 77 49 L 77 68 L 71 62 L 54 79 L 45 70 L 38 75 Z"
        fill="#1E6CEB"
        stroke="#1E6CEB"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
};
