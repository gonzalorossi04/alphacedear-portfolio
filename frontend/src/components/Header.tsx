// src/components/Header.tsx
import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  Briefcase, 
  BarChart2, 
  Cpu, 
  TrendingUp, 
  RefreshCw 
} from 'lucide-react';
import { fetchMarketSummary } from '../services/api';

interface HeaderProps {
  activeTab: 'portfolio' | 'screener' | 'deepdive' | 'swing';
  setActiveTab: (tab: 'portfolio' | 'screener' | 'deepdive' | 'swing') => void;
  medianCcl?: number;
  dolarOficial?: number;
  backendOnline: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  dolarOficial,
  backendOnline,
  isRefreshing,
  onRefresh,
}) => {
  const tabs = [
    { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
    { id: 'screener', label: 'Ranking de Acciones', icon: BarChart2 },
    { id: 'deepdive', label: 'Deep Dive 360°', icon: Cpu },
    { id: 'swing', label: 'Swing Scanner', icon: TrendingUp },
  ] as const;

  // Consulta React Query para cotizaciones en vivo (SPY, QQQ, Oficial BNA)
  const { data: marketData } = useQuery({
    queryKey: ['market-summary'],
    queryFn: fetchMarketSummary,
    refetchInterval: 10000,
  });

  const spy = marketData?.spy || { name: 'SPY', price: 585.20, change_pct: '+0.38%', is_pos: true };
  const qqq = marketData?.qqq || { name: 'QQQ', price: 498.40, change_pct: '+0.52%', is_pos: true };
  const oficialBnaVal = marketData?.oficial_bna?.venta || dolarOficial || 1020.50;

  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-[#000000]/95 backdrop-blur-md">
      {/* ── BARRA PRINCIPAL: LOGO + COTIZACIONES COMPACTAS + CONTROLES ── */}
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        {/* Identidad de Marca y Cotizaciones Integradas (Sin subtítulo largo) */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#00E56A]/15 border border-[#00E56A]/30 text-[#00E56A] font-mono font-bold text-lg shadow-sm">
            α
          </div>
          <div className="min-w-0">
            {/* Título de la Terminal */}
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
                AlphaCEDEAR <span className="text-[#00E56A]">Pro</span>
              </span>
              <span className="rounded-md bg-[#141414] border border-white/5 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[#8E8E93]">
                TERMINAL
              </span>
            </div>

            {/* Nueva Botonera de Cotizaciones (Reubica SPY, QQQ y Oficial BNA en el lugar del subtítulo) */}
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pt-0.5 text-xs font-mono">
              {/* SPY */}
              <div className="flex items-center gap-1 whitespace-nowrap shrink-0">
                <span className="text-[#8E8E93] text-[10px] font-medium">SPY:</span>
                <span className="text-white font-semibold tabular-nums text-[11px]">${spy.price.toFixed(2)}</span>
                <span className={`text-[10px] font-bold tabular-nums ${spy.is_pos ? 'text-[#00E56A]' : 'text-[#FF3B30]'}`}>
                  {spy.change_pct}
                </span>
              </div>

              <span className="text-white/10 text-[10px] shrink-0">•</span>

              {/* QQQ */}
              <div className="flex items-center gap-1 whitespace-nowrap shrink-0">
                <span className="text-[#8E8E93] text-[10px] font-medium">QQQ:</span>
                <span className="text-white font-semibold tabular-nums text-[11px]">${qqq.price.toFixed(2)}</span>
                <span className={`text-[10px] font-bold tabular-nums ${qqq.is_pos ? 'text-[#00E56A]' : 'text-[#FF3B30]'}`}>
                  {qqq.change_pct}
                </span>
              </div>

              <span className="text-white/10 text-[10px] shrink-0">•</span>

              {/* Dólar Oficial Minorista BNA */}
              <div className="flex items-center gap-1 whitespace-nowrap shrink-0">
                <span className="text-[#8E8E93] text-[10px] font-medium">Oficial BNA:</span>
                <span className="text-[#00E56A] font-bold tabular-nums text-[11px]">
                  ${oficialBnaVal.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Controles de Estado y Refresh */}
        <div className="flex items-center gap-2.5 shrink-0 pl-2">
          {/* Badge de Estado Backend */}
          <div className="flex items-center gap-1.5 rounded-2xl border border-white/5 bg-[#141414] px-2.5 py-1 text-xs">
            {backendOnline ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00E56A] opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00E56A]"></span>
                </span>
                <span className="text-[#8E8E93] text-[10px] font-medium">Online</span>
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-[#FF3B30]"></span>
                <span className="text-[#FF3B30] text-[10px] font-medium">Offline</span>
              </>
            )}
          </div>

          {/* Botón de Actualizar */}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-1.5 rounded-2xl border border-[#00E56A]/30 bg-[#00E56A]/10 hover:bg-[#00E56A]/20 px-3 py-1.5 text-xs font-semibold text-[#00E56A] transition-all active:scale-95 disabled:opacity-50"
            title="Recargar cotizaciones y portafolio en tiempo real"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* ── BARRA DE PESTAÑAS ESCRITORIO (SEGMENTED PILL NAV ESTILO COCOS) ── */}
      <div className="hidden md:flex items-center border-t border-white/5 bg-[#000000] px-4 sm:px-6">
        <nav className="flex space-x-1 sm:space-x-2 py-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-2xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#00E56A] text-black shadow-md shadow-[#00E56A]/20 font-bold'
                    : 'text-[#8E8E93] hover:bg-[#141414] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-black' : 'text-[#8E8E93]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
