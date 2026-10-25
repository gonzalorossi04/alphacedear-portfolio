// src/components/Header.tsx
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  BarChart2,
  Cpu,
  Bot,
  Wallet,
  Search,
} from 'lucide-react';
import { fetchMarketSummary } from '../services/api';
import { AppLogo } from './common/AppLogo';
import { TabType } from '../store/useAppStore';
import { usePageVisibility } from '../utils/usePageVisibility';

interface HeaderProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  medianCcl?: number;
  dolarOficial?: number;
  backendOnline: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  onOpenGlobalSearch?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  backendOnline,
  onOpenGlobalSearch,
}) => {
  const tabs = [
    { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
    { id: 'screener', label: 'Oportunidades', icon: BarChart2 },
    { id: 'deepdive', label: '360°', icon: Cpu },
    { id: 'swing', label: 'Trading', icon: Bot },
    { id: 'finance', label: 'Finanzas', icon: Wallet },
  ] as const;

  const isPageVisible = usePageVisibility();

  // Consulta React Query para cotizaciones e indicadores de mercado en vivo
  const { data: marketData } = useQuery({
    queryKey: ['market-summary'],
    queryFn: fetchMarketSummary,
    refetchInterval: isPageVisible ? 8000 : false,
  });

  const spy = marketData?.spy || { name: 'S&P 500', change_pct: '+0.38%', is_pos: true };
  const qqq = marketData?.qqq || { name: 'QQQ', change_pct: '+0.52%', is_pos: true };
  const ccl = marketData?.ccl || { name: 'CCL', change_pct: '+0.42%', is_pos: true };
  const mep = marketData?.mep || { name: 'MEP', change_pct: '+0.31%', is_pos: true };
  const oficial = marketData?.oficial_bna || { name: 'Oficial', venta: 1535, change_pct: '+0.15%', is_pos: true };

  const formatChange = (chg: string | undefined | null, isPos: boolean) => {
    if (!chg) return '+0,00%';
    const clean = String(chg).trim().replace('.', ',');
    if (clean.startsWith('+') || clean.startsWith('-')) return clean;
    return isPos ? `+${clean}` : `-${clean}`;
  };

  // Ítems para el carrusel continuo (Marquee)
  const tickerItems = [
    { name: 'S&P 500', change: formatChange(spy.change_pct, spy.is_pos), isPos: spy.is_pos },
    { name: 'QQQ', change: formatChange(qqq.change_pct, qqq.is_pos), isPos: qqq.is_pos },
    { name: 'CCL', change: formatChange(ccl.change_pct, ccl.is_pos), isPos: ccl.is_pos },
    { name: 'MEP', change: formatChange(mep.change_pct, mep.is_pos), isPos: mep.is_pos },
    { name: 'Oficial', change: formatChange(oficial.change_pct, oficial.is_pos ?? true), isPos: oficial.is_pos ?? true },
  ];

  // Duplicar ítems para que el loop infinito nunca deje huecos vacíos
  const marqueeItems = [...tickerItems, ...tickerItems, ...tickerItems];

  return (
    <header className="sticky top-0 z-50 border-b border-[#D8DEE6] bg-[#F7F8FA]/95 backdrop-blur-md shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] font-sans">
      {/* ── BARRA PRINCIPAL: LOGO + MARQUEE CONTINUO + STATUS ONLINE ── */}
      <div className="flex h-16 items-center justify-between px-4 sm:px-6 gap-3">
        {/* Identidad de Marca "My Portfolio" */}
        <div className="flex items-center gap-3 shrink-0">
          <AppLogo size={36} />
          <span className="text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap">
            My Portfolio
          </span>
        </div>

        {/* ── BANNER CONTINUO (MARQUEE) SOLO VARIACIÓN PORCENTUAL ── */}
        <div className="flex-1 overflow-hidden relative mx-2 sm:mx-6 mask-fade">
          <div className="animate-marquee flex items-center gap-6 select-none py-1">
            {marqueeItems.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center gap-1.5 shrink-0 text-xs font-bold whitespace-nowrap"
              >
                <span className="text-[#64748B] text-[11px] font-semibold">{item.name}</span>
                <span
                  className={`text-[11px] font-extrabold px-1.5 py-0.5 rounded-md tabular-nums ${
                    item.isPos
                      ? 'bg-[#ECFDF5] text-[#059669]'
                      : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}
                >
                  {item.change}
                </span>
                <span className="text-[#CBD5E1] text-[10px] ml-1">•</span>
              </div>
            ))}
          </div>
        </div>

        {/* Buscador Rápido Ctrl+K + Control de Estado Backend */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenGlobalSearch && (
            <button
              type="button"
              onClick={onOpenGlobalSearch}
              title="Buscador rápido de CEDEARs (Ctrl + K)"
              className="touch-manipulation flex items-center gap-1.5 rounded-full border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] px-2.5 py-1 text-xs text-[#64748B] hover:text-[#0F172A] transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[10px] font-bold tracking-tight">Ctrl K</span>
            </button>
          )}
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

      {/* ── BARRA DE PESTAÑAS ESCRITORIO (SEGMENTED PILL NAV) ── */}
      <div className="hidden md:flex items-center border-t border-[#D8DEE6] bg-[#F7F8FA] px-4 sm:px-6">
        <nav className="flex space-x-1 sm:space-x-2 py-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`touch-manipulation flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all ${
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
      </div>
    </header>
  );
};
