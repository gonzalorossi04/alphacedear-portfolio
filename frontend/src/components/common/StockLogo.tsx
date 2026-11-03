// src/components/common/StockLogo.tsx
import React, { useState } from 'react';

interface StockLogoProps {
  ticker: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const StockLogo: React.FC<StockLogoProps> = ({ ticker, size = 'md', className = '' }) => {
  const cleanTicker = ticker ? ticker.replace(/\.BA$/i, '').trim().toUpperCase() : '';
  const [attempt, setAttempt] = useState<1 | 2 | 3>(1);

  const sizeClasses = {
    sm: 'w-7 h-7 text-[10px]',
    md: 'w-9 h-9 text-xs',
    lg: 'w-12 h-12 text-sm',
  }[size];

  const handleError = () => {
    if (attempt === 1) {
      setAttempt(2);
    } else if (attempt === 2) {
      setAttempt(3);
    }
  };

  const initials = cleanTicker.slice(0, 3) || 'CED';

  if (!cleanTicker || attempt === 3) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg font-extrabold font-sans bg-[#EDEFF4] text-[#0F172A] border border-[#D8DEE6] select-none shadow-sm ${sizeClasses} ${className}`}
      >
        {initials}
      </div>
    );
  }

  const src =
    attempt === 1
      ? `https://assets.parqet.com/logos/symbol/${cleanTicker}?format=png`
      : `https://financialmodelingprep.com/image-stock/${cleanTicker}.png`;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg bg-[#F7F8FA] border border-[#D8DEE6] shadow-sm flex items-center justify-center [&_svg]:w-full [&_svg]:h-full [&_svg]:object-cover ${sizeClasses} ${className}`}
    >
      <img
        src={src}
        alt={cleanTicker}
        loading="lazy"
        onError={handleError}
        className="w-full h-full object-cover block"
      />
    </div>
  );
};
