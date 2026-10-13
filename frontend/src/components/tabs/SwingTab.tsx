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
      <div className="flex h-96 flex-col items-center justify-center gap-3 font-mono text-[#8E8E93]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#00E56A] border-t-transparent" />
        <span className="text-sm">Escaneando setups Smart Money Concepts (Order Blocks, FVGs, Sweeps)...</span>
      </div>
    );
  }

  const { scanned_assets, long_opportunities, short_opportunities } = data;

  const filteredLongs = long_opportunities.filter((s) => s.conviction >= minConviction);
  const filteredShorts = short_opportunities.filter((s) => s.conviction >= minConviction);

  return (
    <div className="space-y-6 p-4 sm:p-6 text-white bg-[#000000]">
      {/* ── ENCABEZADO Y FILTROS BENTO ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
        <div>
          <h2 className="text-xl font-bold font-mono text-white flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#00E56A]" />
            Swing Trading Desk (SMC & Acción del Precio)
          </h2>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Escáner 100% técnico sobre subyacentes USA ({scanned_assets} activos analizados • R:R &ge; 1.8)
          </p>
        </div>

        {/* Filtro de Convicción */}
        <div className="flex items-center gap-3 rounded-2xl border border-white/5 bg-[#141414] px-4 py-2 font-mono text-xs">
          <SlidersHorizontal className="h-4 w-4 text-[#8E8E93]" />
          <span className="text-[#8E8E93]">Convicción Mínima:</span>
          <select
            value={minConviction}
            onChange={(e) => setMinConviction(Number(e.target.value))}
            className="rounded-xl bg-[#0A0A0A] px-2.5 py-1 text-white font-bold border border-white/10 focus:outline-none focus:border-[#00E56A]"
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
          <div className="flex items-center justify-between border-b border-[#00E56A]/30 pb-2">
            <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#00E56A]">
              <TrendingUp className="h-5 w-5" />
              <span>Oportunidades LONG ({filteredLongs.length})</span>
            </div>
            <span className="text-[11px] font-mono text-[#8E8E93]">Demanda • Sweeps Alcistas • FVGs</span>
          </div>

          {filteredLongs.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-3xl border border-dashed border-white/10 bg-[#141414]/50 p-6 text-center font-mono text-xs text-[#8E8E93]">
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
          <div className="flex items-center justify-between border-b border-[#FF3B30]/30 pb-2">
            <div className="flex items-center gap-2 font-mono text-sm font-bold text-[#FF3B30]">
              <TrendingDown className="h-5 w-5" />
              <span>Oportunidades SHORT ({filteredShorts.length})</span>
            </div>
            <span className="text-[11px] font-mono text-[#8E8E93]">Oferta • Sweeps Bajistas • Cobertura</span>
          </div>

          {filteredShorts.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-3xl border border-dashed border-white/10 bg-[#141414]/50 p-6 text-center font-mono text-xs text-[#8E8E93]">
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
    <div className="rounded-3xl border border-white/5 bg-[#141414] p-5 shadow-sm hover:border-[#00E56A]/40 transition-all font-mono text-xs">
      {/* Cabecera del Setup con Avatar */}
      <div className="flex items-start justify-between gap-2 border-b border-white/5 pb-3 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-2xl bg-[#00E56A]/10 border border-[#00E56A]/20 text-[#00E56A] font-mono font-bold flex items-center justify-center text-xs shrink-0">
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-white text-base">{ticker}</span>
              {setup.ticker_ba && (
                <span className="text-[11px] text-[#8E8E93]">({setup.ticker_ba})</span>
              )}
              <span
                className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                  isLong 
                    ? 'bg-[#00E56A]/15 text-[#00E56A] border border-[#00E56A]/30' 
                    : 'bg-[#FF3B30]/15 text-[#FF3B30] border border-[#FF3B30]/30'
                }`}
              >
                {setup.direction}
              </span>
            </div>
            <p className="text-[#8E8E93] font-semibold text-xs mt-0.5">{setup.setup_name}</p>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] text-[#8E8E93]">Convicción</div>
          <div
            className={`font-bold text-base tabular-nums ${
              (setup.conviction ?? 0) >= 75
                ? 'text-[#00E56A]'
                : (setup.conviction ?? 0) >= 60
                ? 'text-amber-400'
                : 'text-[#8E8E93]'
            }`}
          >
            {(setup.conviction ?? 0).toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Caja de Plan Operativo Automatizado */}
      <div className="rounded-2xl bg-[#0A0A0A] p-3.5 border border-white/5 mb-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[#8E8E93] font-bold uppercase tracking-wider">
          <span className="flex items-center gap-1.5 text-white">
            <Target className="h-3.5 w-3.5 text-[#00E56A]" />
            Plan Operativo (ATR {(setup.atr14 ?? 0).toFixed(2)})
          </span>
          <span className="text-[#00E56A] tabular-nums">
            Ratio R:R: <strong className="text-white text-xs">{(setup.risk_reward ?? 0).toFixed(2)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center text-xs tabular-nums">
          <div className="rounded-xl bg-[#141414] p-2 border border-white/5">
            <div className="text-[9px] text-[#8E8E93] uppercase">Entrada</div>
            <div className="font-bold text-white">${(setup.entry_price ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-xl bg-[#FF3B30]/10 p-2 border border-[#FF3B30]/20">
            <div className="text-[9px] text-[#FF3B30] uppercase">Stop Loss</div>
            <div className="font-bold text-[#FF3B30]">${(setup.stop_loss ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-xl bg-[#00E56A]/10 p-2 border border-[#00E56A]/20">
            <div className="text-[9px] text-[#00E56A] uppercase">TP 1</div>
            <div className="font-bold text-[#00E56A]">${(setup.take_profit1 ?? 0).toFixed(2)}</div>
          </div>
          <div className="rounded-xl bg-[#00E56A]/15 p-2 border border-[#00E56A]/30">
            <div className="text-[9px] text-[#00E56A] uppercase">TP 2</div>
            <div className="font-bold text-[#00E56A]">${(setup.take_profit2 ?? 0).toFixed(2)}</div>
          </div>
        </div>
      </div>

      {/* Confluencias y Notas Técnicas */}
      {(setup.notes ?? []).length > 0 && (
        <div className="space-y-1 text-[11px] text-[#8E8E93] mb-3">
          {(setup.notes ?? []).slice(0, 3).map((n, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-[#8E8E93]"></span>
              <span className="truncate">{n}</span>
            </div>
          ))}
        </div>
      )}

      {/* Botón Ver Gráfico en Deep Dive */}
      <button
        onClick={() => onSelectAsset(ticker)}
        className="w-full flex items-center justify-center gap-1.5 rounded-2xl border border-white/5 bg-[#1E1E1E] hover:bg-white/10 hover:border-[#00E56A]/50 py-2.5 text-xs font-semibold text-[#8E8E93] hover:text-white transition-all shadow-sm active:scale-98"
      >
        <span>Abrir Gráfico en Deep Dive 360°</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-[#00E56A]" />
      </button>
    </div>
  );
};
