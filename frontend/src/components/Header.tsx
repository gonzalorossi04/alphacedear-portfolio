// src/components/Header.tsx
import React from 'react';
import {
  Briefcase,
  BookOpen,
  Cpu,
  Bot,
  Wallet,
} from 'lucide-react';
import { AppLogo } from './common/AppLogo';
import { TabType } from '../store/useAppStore';

interface HeaderProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  medianCcl?: number;
  dolarOficial?: number;
  backendOnline: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  backendOnline,
}) => {
  const tabs = [
    { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
    { id: 'screener', label: 'Tesis de Inversión', icon: BookOpen },
    { id: 'deepdive', label: '360°', icon: Cpu },
    { id: 'swing', label: 'Trading', icon: Bot },
    { id: 'finance', label: 'Finanzas', icon: Wallet },
  ] as const;

  return (
    <header className="sticky top-0 z-50 border-b border-[#D8DEE6] bg-[#F7F8FA]/95 backdrop-blur-md shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] font-sans">
      {/* ── CABECERA SUPERIOR MINIMALISTA DE ALTO CONTRASTE (SIN MARQUEE) ── */}
      <div className="max-w-[1600px] w-full mx-auto flex h-14 items-center justify-between px-4 sm:px-6 gap-4">
        {/* Identidad de Marca */}
        <div className="flex items-center gap-3 shrink-0">
          <AppLogo size={34} />
          <span className="text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap">
            My Portfolio
          </span>
        </div>

        {/* Navegación Integrada en Escritorio */}
        <nav className="hidden md:flex items-center space-x-1 lg:space-x-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`touch-manipulation flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0052FF] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#EDEFF4]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Control de Estado Backend */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 rounded-full border border-[#D8DEE6] bg-[#EDEFF4] px-2.5 py-1 text-xs">
            {backendOnline ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#059669] opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#059669]"></span>
                </span>
                <span className="text-[#059669] text-[10px] font-bold">En vivo</span>
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-[#E11D48]"></span>
                <span className="text-[#E11D48] text-[10px] font-bold">Offline</span>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
