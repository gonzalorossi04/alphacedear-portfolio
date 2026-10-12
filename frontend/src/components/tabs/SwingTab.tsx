// src/components/tabs/SwingTab.tsx
import React, { useState } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  Zap, 
  Target, 
  ArrowUpRight, 
  SlidersHorizontal 
} from 'lucide-react';
import { SwingResponse, SwingSetup } from '../../types';

interface SwingTabProps {
  data: SwingResponse | null;
  loading: boolean;
  onSelectAsset: (ticker: string) => void;
}

export const SwingTab: React.FC<SwingTabProps> = ({
  data,
  loading,
  onSelectAsset,
}) => {
  const [minConviction, setMinConviction] = useState<number>(50);

  if (loading || !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3 font-mono text-[#64748B]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2962FF] border-t-transparent" />
        <span className="text-sm">Escaneando setups Smart Money Concepts (Order Blocks, FVGs, Sweeps)...</span>
      </div>
    );
  }

  const { scanned_assets, long_opportunities, short_opportunities } = data;

  const filteredLongs = long_opportunities.filter((s) => s.conviction >= minConviction);
  const filteredShorts = short_opportunities.filter((s) => s.conviction >= minConviction);

  return (
    <div className="space-y-6 p-4 sm:p-6 text-[#F8FAFC]">
      {/* ── ENCABEZADO Y FILTROS BENTO ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        <div>
          <h2 className="text-xl font-bold font-mono text-white flex items-center gap-2">
            <Zap className="h-5 w-5 text-amber-400" />
            Swing Trading Desk (SMC & Acción del Precio)
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Escáner 100% técnico sobre subyacentes USA ({scanned_assets} activos analizados • R:R &ge; 1.8)
          </p>
        </div>

        {/* Filtro de Convicción */}
        <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#131722] px-3.5 py-1.5 font-mono text-xs">
          <SlidersHorizontal className="h-4 w-4 text-[#64748B]" />
          <span className="text-[#64748B]">Convicción Mínima:</span>
          <select
            value={minConviction}
            onChange={(e) => setMinConviction(Number(e.target.value))}
            className="rounded-lg bg-[#0E121A] px-2 py-0.5 text-white font-bold border border-white/[0.08] focus:outline-none focus:border-[#2962FF]"
          >
            <option value={40}>&ge; 40%</option>
            <option value={50}>&ge; 50%</option>
            <option value={60}>&ge; 60%</option>
            <option value={70}>&ge; 70%</option>
          </select>
        </div>
      </div>

      {/* ── TABLERO EN 2 COLUMNAS (LONGS & SHORTS) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* COLUMNA 1: OPORTUNIDADES LONG */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#10B981]/30 pb-2">
            <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#10B981]">
              <TrendingUp className="h-5 w-5" />
              <span>Oportunidades LONG ({filteredLongs.length})</span>
            </div>
            <span className="text-[11px] font-mono text-[#64748B]">Demanda • Sweeps Alcistas • FVGs</span>
          </div>

          {filteredLongs.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#131722]/40 p-6 text-center font-mono text-xs text-[#64748B]">
              No hay oportunidades LONG activas con convicción &ge; {minConviction}%
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLongs.map((setup, idx) => (
                <SetupCard key={idx} setup={setup} onSelectAsset={onSelectAsset} />
              ))}
            </div>
          )}
        </div>

        {/* COLUMNA 2: OPORTUNIDADES SHORT */}
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#F43F5E]/30 pb-2">
            <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#F43F5E]">
              <TrendingDown className="h-5 w-5" />
              <span>Oportunidades SHORT ({filteredShorts.length})</span>
            </div>
            <span className="text-[11px] font-mono text-[#64748B]">Oferta • Sweeps Bajistas • Cobertura</span>
          </div>

          {filteredShorts.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-white/[0.08] bg-[#131722]/40 p-6 text-center font-mono text-xs text-[#64748B]">
              No hay oportunidades SHORT activas con convicción &ge; {minConviction}%
            </div>
          ) : (
            <div className="space-y-3">
              {filteredShorts.map((setup, idx) => (
                <SetupCard key={idx} setup={setup} onSelectAsset={onSelectAsset} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Tarjeta Individual de Setup Operativo
const SetupCard: React.FC<{
  setup: SwingSetup;
  onSelectAsset: (ticker: string) => void;
}> = ({ setup, onSelectAsset }) => {
  const isLong = setup.direction === 'LONG';
  const ticker = setup.ticker_usd || setup.ticker_ba || 'ASSET';
  const initials = ticker.slice(0, 2);

  return (
    <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-4 shadow-sm hover:border-[#2962FF]/50 transition-all font-mono text-xs">
      {/* Cabecera del Setup con Avatar */}
      <div className="flex items-start justify-between gap-2 border-b border-white/[0.04] pb-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#2962FF]/15 border border-[#2962FF]/30 text-[#2962FF] font-mono font-bold flex items-center justify-center text-xs shrink-0">
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-white text-base">{ticker}</span>
              {setup.ticker_ba && (
                <span className="text-[11px] text-[#64748B]">({setup.ticker_ba})</span>
              )}
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  isLong 
                    ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30' 
                    : 'bg-[#F43F5E]/15 text-[#F43F5E] border border-[#F43F5E]/30'
                }`}
              >
                {setup.direction}
              </span>
            </div>
            <p className="text-[#94A3B8] font-semibold text-xs mt-0.5">{setup.setup_name}</p>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] text-[#64748B]">Convicción</div>
          <div
            className={`font-bold text-sm tabular-nums ${
              (setup.conviction ?? 0) >= 75
                ? 'text-[#10B981]'
                : (setup.conviction ?? 0) >= 60
                ? 'text-amber-400'
                : 'text-[#94A3B8]'
            }`}
          >
            {(setup.conviction ?? 0).toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Caja de Plan Operativo Automatizado */}
      <div className="rounded-xl bg-[#0E121A] p-3 border border-white/[0.04] mb-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[#64748B] font-bold uppercase tracking-wider">
          <span className="flex items-center gap-1.5 text-[#F8FAFC]">
            <Target className="h-3.5 w-3.5 text-amber-400" />
            Plan Operativo (ATR {(setup.atr14 ?? 0).toFixed(2)})
          </span>
          <span className="text-[#10B981] tabular-nums">
            Ratio R:R: <strong className="text-white text-xs">{(setup.risk_reward ?? 0).toFixed(2)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center text-xs tabular-nums">
          <div className="rounded-lg bg-[#131722] p-1.5 border border-white/[0.04]">
            <div className="text-[9px] text-[#64748B] uppercase">Entrada</div>
            <div className="font-bold text-white">${(setup.entry_price ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-lg bg-[#F43F5E]/10 p-1.5 border border-[#F43F5E]/20">
            <div className="text-[9px] text-[#F43F5E] uppercase">Stop Loss</div>
            <div className="font-bold text-[#F43F5E]">${(setup.stop_loss ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-lg bg-[#10B981]/10 p-1.5 border border-[#10B981]/20">
            <div className="text-[9px] text-[#10B981] uppercase">TP 1</div>
            <div className="font-bold text-[#10B981]">${(setup.take_profit1 ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-lg bg-[#10B981]/15 p-1.5 border border-[#10B981]/30">
            <div className="text-[9px] text-[#10B981] uppercase">TP 2</div>
            <div className="font-bold text-[#10B981]">${(setup.take_profit2 ?? 0).toFixed(2)}</div>
          </div>
        </div>
      </div>

      {/* Confluencias y Notas Técnicas */}
      {(setup.notes ?? []).length > 0 && (
        <div className="space-y-1 text-[11px] text-[#64748B] mb-3">
          {(setup.notes ?? []).slice(0, 3).map((n, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-[#64748B]"></span>
              <span className="truncate">{n}</span>
            </div>
          ))}
        </div>
      )}

      {/* Botón Ver Gráfico en Deep Dive */}
      <button
        onClick={() => onSelectAsset(ticker)}
        className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0E121A] hover:bg-white/[0.06] hover:border-[#2962FF] py-2 text-xs text-[#94A3B8] hover:text-white transition-all shadow-sm active:scale-98"
      >
        <span>Abrir Gráfico en Deep Dive 360°</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-[#2962FF]" />
      </button>
    </div>
  );
};
