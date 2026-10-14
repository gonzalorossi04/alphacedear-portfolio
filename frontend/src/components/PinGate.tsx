// src/components/PinGate.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Delete } from 'lucide-react';

interface PinGateProps {
  children: React.ReactNode;
}

const PIN_STORAGE_KEY = 'alphacedear_pin_unlocked';
const DEFAULT_PIN = import.meta.env.VITE_APP_PIN || '080504';

export const PinGate: React.FC<PinGateProps> = ({ children }) => {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PIN_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [pin, setPin] = useState<string>('');
  const [error, setError] = useState<boolean>(false);
  const [shake, setShake] = useState<boolean>(false);

  const checkPin = useCallback((enteredPin: string) => {
    if (enteredPin === DEFAULT_PIN) {
      try {
        localStorage.setItem(PIN_STORAGE_KEY, 'true');
      } catch {}
      setIsUnlocked(true);
      setError(false);
    } else {
      setError(true);
      setShake(true);
      setTimeout(() => setShake(false), 500);
      setTimeout(() => setPin(''), 600);
    }
  }, []);

  const handleKeyPress = useCallback((val: string) => {
    setError(false);
    setPin((prev) => {
      if (prev.length >= 6) return prev;
      const next = prev + val;
      if (next.length === 6) {
        setTimeout(() => checkPin(next), 50);
      }
      return next;
    });
  }, [checkPin]);

  const handleDelete = useCallback(() => {
    setError(false);
    setPin((prev) => prev.slice(0, -1));
  }, []);

  useEffect(() => {
    if (isUnlocked) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleKeyPress(e.key);
      } else if (e.key === 'Backspace') {
        handleDelete();
      } else if (e.key === 'Escape') {
        setPin('');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUnlocked, handleKeyPress, handleDelete]);

  if (isUnlocked) {
    return <>{children}</>;
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F4F6F9] text-[#0F172A] p-4 select-none">
      <div className="w-full max-w-sm flex flex-col items-center bg-white border border-[#E2E8F0] p-8 rounded-3xl shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)] relative z-10">
        <div className="w-14 h-14 rounded-2xl bg-[#0052FF]/10 border border-[#0052FF]/20 flex items-center justify-center mb-4">
          <Lock className="w-6 h-6 text-[#0052FF]" />
        </div>

        <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] mb-1">
          Portfolio
        </h1>
        <p className="text-xs text-[#64748B] mb-6 font-medium">
          PIN de Acceso
        </p>

        {/* PIN Dots Display */}
        <div
          className={`flex items-center gap-3 mb-8 transition-transform ${
            shake ? 'animate-shake' : ''
          }`}
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = pin.length > idx;
            return (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full transition-all duration-200 ${
                  error
                    ? 'bg-[#E11D48] scale-110 shadow-sm shadow-[#E11D48]/30'
                    : filled
                    ? 'bg-[#0052FF] scale-110 shadow-sm shadow-[#0052FF]/30'
                    : 'bg-slate-200'
                }`}
              />
            );
          })}
        </div>

        {/* Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              onClick={() => handleKeyPress(num.toString())}
              className="h-14 rounded-2xl border border-[#E2E8F0] bg-slate-50/70 hover:bg-slate-100/90 active:scale-95 text-lg font-bold text-[#0F172A] font-mono transition-all flex items-center justify-center shadow-sm"
            >
              {num}
            </button>
          ))}
          <div className="h-14" />
          <button
            onClick={() => handleKeyPress('0')}
            className="h-14 rounded-2xl border border-[#E2E8F0] bg-slate-50/70 hover:bg-slate-100/90 active:scale-95 text-lg font-bold text-[#0F172A] font-mono transition-all flex items-center justify-center shadow-sm"
          >
            0
          </button>
          <button
            onClick={handleDelete}
            className="h-14 rounded-2xl border border-[#E2E8F0] bg-slate-50/70 hover:bg-slate-100/90 active:scale-95 text-[#64748B] hover:text-[#0F172A] transition-all flex items-center justify-center shadow-sm"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
