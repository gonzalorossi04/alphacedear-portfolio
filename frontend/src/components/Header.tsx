// src/components/Header.tsx
import React from 'react';
import { 
  Briefcase, 
  BarChart2, 
  Cpu, 
  TrendingUp, 
  RefreshCw 
} from 'lucide-react';

interface HeaderProps {
  activeTab: 'portfolio' | 'screener' | 'deepdive' | 'swing';
  setActiveTab: (tab: 'portfolio' | 'screener' | 'deepdive' | 'swing') => void;
  medianCcl: number;
  backendOnline: boolean;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  medianCcl,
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

  const tickerItems = [
    { name: 'S&P 500 (SPY)', value: '582.40', change: '+0.38%', isPos: true },
    { name: 'Nasdaq 100 (QQQ)', value: '497.10', change: '+0.52%', isPos: true },
    { 
      name: 'Dólar CCL', 
      value: `$${(medianCcl && medianCcl > 0 ? medianCcl : 1626).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`, 
      change: '+0.25%', 
      isPos: true 
    },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#0B0E14]/95 backdrop-blur-md">
      {/* ── CINTA DE MERCADO (YAHOO FINANCE / TRADINGVIEW TICKER TAPE) ── */}
      <div className="flex h-7 items-center overflow-x-auto border-b border-white/[0.04] bg-[#0E121A] px-4 text-[11px] no-scrollbar">
        <div className="flex items-center gap-6 whitespace-nowrap">
          {tickerItems.map((item, idx) => (
            <div key={idx} className="flex items-center gap-1.5 font-medium">
              <span className="text-[#64748B]">{item.name}:</span>
              <span className="font-semibold text-[#F8FAFC] tabular-nums">{item.value}</span>
              <span className={`flex items-center text-[10px] font-bold tabular-nums ${item.isPos ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                {item.isPos ? '▲' : '▼'} {item.change}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* ── BARRA PRINCIPAL DE LA TERMINAL ── */}
      <div className="flex h-14 items-center justify-between px-4 sm:px-6">
        {/* Logo e Identidad */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2962FF]/15 border border-[#2962FF]/40 text-[#2962FF] font-mono font-bold text-lg shadow-sm">
            α
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">
                AlphaCEDEAR <span className="text-[#2962FF]">Pro</span>
              </span>
              <span className="rounded-md bg-[#131722] border border-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#64748B]">
                TERMINAL
              </span>
            </div>
            <p className="text-[10px] text-[#64748B] -mt-0.5">
              TradingView Analytics • Valuación Bimoneda • SMC Scanner
            </p>
          </div>
        </div>

        {/* Controles de Estado y Refresh */}
        <div className="flex items-center gap-3">
          {/* Badge CCL Mediana */}
          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-white/[0.06] bg-[#131722] px-3 py-1 text-xs">
            <span className="text-[11px] text-[#64748B] uppercase tracking-wider">CCL:</span>
            <span className="font-bold text-[#10B981] tabular-nums">
              ${(medianCcl && medianCcl > 0 ? medianCcl : 1626).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-[10px] text-[#64748B]">ARS/USD</span>
          </div>

          {/* Estado Backend */}
          <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-[#131722] px-2.5 py-1 text-xs">
            {backendOnline ? (
              <>
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]"></span>
                </span>
                <span className="text-[#94A3B8] text-[11px]">API Online</span>
              </>
            ) : (
              <>
                <span className="h-2 w-2 rounded-full bg-[#F43F5E]"></span>
                <span className="text-[#F43F5E] text-[11px]">Desconectado</span>
              </>
            )}
          </div>

          {/* Botón Refresh en tiempo real */}
          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center gap-2 rounded-lg border border-[#2962FF]/40 bg-[#2962FF]/15 hover:bg-[#2962FF]/25 px-3 py-1.5 text-xs font-semibold text-[#2962FF] transition-all active:scale-95 disabled:opacity-50 shadow-sm"
            title="Recargar datos forzando consulta en vivo a yfinance (refresh=true)"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* ── BARRA DE PESTAÑAS (SEGMENTED PILL NAV) ── */}
      <div className="hidden md:flex items-center border-t border-white/[0.04] bg-[#0E121A] px-4 sm:px-6">
        <nav className="flex space-x-1 sm:space-x-2 py-1.5 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[#2962FF] text-white shadow-md shadow-[#2962FF]/25'
                    : 'text-[#64748B] hover:bg-[#131722] hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-[#64748B]'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
