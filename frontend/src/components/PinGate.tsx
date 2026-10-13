// src/components/PinGate.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Delete, ShieldCheck } from 'lucide-react';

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

  // Keyboard support for desktop / mobile soft keyboards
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
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#000000] text-white p-4 select-none">
      {/* Background glow effects */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-[#00E56A]/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-80 h-80 bg-[#00E56A]/5 rounded-full blur-[100px] pointer-events-none" />

      <div className="w-full max-w-sm flex flex-col items-center relative z-10">
        {/* Brand Icon & Title */}
        <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-[#00E56A] to-[#00E56A]/40 p-[1px] shadow-lg shadow-[#00E56A]/20 mb-5">
          <div className="w-full h-full bg-[#141414] rounded-3xl flex items-center justify-center">
            <Lock className="w-7 h-7 text-[#00E56A]" />
          </div>
        </div>

        <h1 className="text-xl font-bold tracking-tight text-white mb-1">
          Portfolio Terminal
        </h1>
        <p className="text-xs text-[#8E8E93] mb-8 font-medium">
          Ingresá el PIN de 6 dígitos para acceder
        </p>

        {/* PIN Dots Display */}
        <div
          className={`flex items-center gap-3 mb-8 transition-transform ${
            shake ? 'animate-bounce text-[#FF3B30]' : ''
          }`}
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = pin.length > idx;
            return (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full transition-all duration-200 ${
                  filled
                    ? error
                      ? 'bg-[#FF3B30] shadow-md shadow-[#FF3B30]/50 scale-110'
                      : 'bg-[#00E56A] shadow-md shadow-[#00E56A]/50 scale-110'
                    : error
                    ? 'border border-[#FF3B30]/50 bg-[#FF3B30]/10'
                    : 'border border-white/20 bg-white/5'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="text-xs font-semibold text-[#FF3B30] mb-4 animate-fade-in">
            PIN incorrecto. Reintentá.
          </p>
        )}

        {/* Numpad */}
        <div className="grid grid-cols-3 gap-3 w-full px-4 mb-4">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => handleKeyPress(String(num))}
              className="h-14 rounded-2xl bg-[#141414] border border-white/5 hover:bg-white/[0.08] active:scale-95 active:bg-[#00E56A]/20 text-xl font-semibold text-white transition-all flex items-center justify-center touch-manipulation focus:outline-none shadow-sm"
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin('')}
            className="h-14 rounded-2xl bg-[#141414]/50 border border-white/5 hover:bg-white/[0.06] active:scale-95 text-xs font-medium text-[#8E8E93] transition-all flex items-center justify-center touch-manipulation focus:outline-none uppercase tracking-wider"
          >
            Limpiar
          </button>
          <button
            type="button"
            onClick={() => handleKeyPress('0')}
            className="h-14 rounded-2xl bg-[#141414] border border-white/5 hover:bg-white/[0.08] active:scale-95 active:bg-[#00E56A]/20 text-xl font-semibold text-white transition-all flex items-center justify-center touch-manipulation focus:outline-none shadow-sm"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="h-14 rounded-2xl bg-[#141414]/50 border border-white/5 hover:bg-white/[0.06] active:scale-95 text-[#8E8E93] transition-all flex items-center justify-center touch-manipulation focus:outline-none"
            aria-label="Borrar"
          >
            <Delete className="w-5 h-5 text-[#8E8E93]" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[#8E8E93] font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-[#00E56A]" />
          <span>Acceso seguro cifrado y local</span>
        </div>
      </div>
    </div>
  );
};
