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
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="appLogoGradient" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0052FF" />
          <stop offset="1" stopColor="#38BDF8" />
        </linearGradient>
      </defs>
      {/* Fondo cuadrado redondeado con gradiente fintech */}
      <rect width="36" height="36" rx="10" fill="url(#appLogoGradient)" />
      
      {/* Barras ascendentes estilizadas en blanco puro */}
      <rect x="7" y="21" width="4.5" height="7" rx="1.5" fill="#FFFFFF" fillOpacity="0.85" />
      <rect x="13.5" y="16" width="4.5" height="12" rx="1.5" fill="#FFFFFF" fillOpacity="0.95" />
      <rect x="20" y="11" width="4.5" height="17" rx="1.5" fill="#FFFFFF" />

      {/* Flecha geométrica ascendente de crecimiento de capital */}
      <path
        d="M8 17.5L16 11.5L25.5 6M25.5 6H20.5M25.5 6V11"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
