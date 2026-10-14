// src/components/common/LoadingSpinner.tsx
import React from 'react';

interface LoadingSpinnerProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ className = 'h-64', size = 'md' }) => {
  const sizeMap = {
    sm: 'w-5 h-5 border-2',
    md: 'w-8 h-8 border-[3px]',
    lg: 'w-12 h-12 border-4',
  }[size];

  return (
    <div className={`flex w-full items-center justify-center ${className}`}>
      <div className={`${sizeMap} rounded-full border-[#E2E8F0] border-t-[#0052FF] animate-spin`} />
    </div>
  );
};
