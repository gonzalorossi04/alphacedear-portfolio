// src/utils/usePageVisibility.ts
import { useState, useEffect } from 'react';

/**
 * Smart Polling hook based on the Page Visibility API.
 * Returns `false` when the browser tab is hidden or mobile screen is locked
 * (`document.visibilityState === 'hidden'`), and `true` when visible.
 */
export function usePageVisibility(onVisible?: () => void): boolean {
  const [isVisible, setIsVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handleVisibilityChange = () => {
      const visible = document.visibilityState !== 'hidden';
      setIsVisible(visible);
      if (visible && onVisible) {
        onVisible();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [onVisible]);

  return isVisible;
}
