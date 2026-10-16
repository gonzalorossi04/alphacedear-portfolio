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
import { StockLogo } from '../common/StockLogo';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { formatMoney, formatPct } from '../../utils/formatters';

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
    return <LoadingSpinner />;
  }

  const { long_opportunities, short_opportunities } = data;

  const filteredLongs = long_opportunities.filter((s) => s.conviction >= minConviction);
  const filteredShorts = short_opportunities.filter((s) => s.conviction >= minConviction);

  return (
    <div className="pt-5 mt-2 md:pt-7 space-y-6 font-sans">
      {/* ── ENCABEZADO Y FILTROS BLANCO MATE ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Zap className="h-5 w-5 text-[#0052FF]" />
          <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A]">
            Swing Trading Desk
          </h2>
        </div>

        {/* Filtro de Convicción */}
        <div className="flex items-center gap-2.5 rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] px-3.5 py-1.5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] text-xs font-semibold">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#64748B]" />
          <span className="text-[#64748B]">Convicción:</span>
          <select
            value={minConviction}
            onChange={(e) => setMinConviction(Number(e.target.value))}
            className="rounded-lg bg-[#EDEFF4] px-2 py-0.5 text-[#0F172A] font-extrabold border border-[#D8DEE6] focus:outline-none focus:border-[#0052FF]"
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
          <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#059669]">
              <TrendingUp className="h-4 w-4" />
              <span>LONG ({filteredLongs.length})</span>
            </div>
            <span className="text-xs font-extrabold text-[#059669] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full">
              Demanda & Sweeps
            </span>
          </div>

          {filteredLongs.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F8FA] p-6 text-center text-xs font-semibold text-[#64748B]">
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
          <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#E11D48]">
              <TrendingDown className="h-4 w-4" />
              <span>SHORT ({filteredShorts.length})</span>
            </div>
            <span className="text-xs font-extrabold text-[#E11D48] bg-[#FFF1F2] px-2.5 py-0.5 rounded-full">
              Oferta & Cobertura
            </span>
          </div>

          {filteredShorts.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F8FA] p-6 text-center text-xs font-semibold text-[#64748B]">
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
  const cleanTicker = (setup.ticker_usd || setup.ticker_ba || 'ASSET').replace(/\.BA$/i, '').toUpperCase();

  return (
    <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] hover:border-[#0052FF]/40 transition-all text-xs font-sans">
      {/* Cabecera del Setup con StockLogo */}
      <div className="flex items-start justify-between gap-2 border-b border-[#D8DEE6] pb-3 mb-3">
        <div className="flex items-center gap-3">
          <StockLogo ticker={cleanTicker} size="md" />
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-[#0F172A] text-base">{cleanTicker}</span>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                  isLong 
                    ? 'bg-[#ECFDF5] text-[#059669]' 
                    : 'bg-[#FFF1F2] text-[#E11D48]'
                }`}
              >
                {setup.direction}
              </span>
            </div>
            <p className="text-[#64748B] font-semibold text-xs mt-0.5">{setup.setup_name}</p>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[10px] font-bold text-[#64748B] uppercase">Convicción</div>
          <div
            className={`font-extrabold text-base tabular-nums ${
              (setup.conviction ?? 0) >= 75
                ? 'text-[#059669]'
                : (setup.conviction ?? 0) >= 60
                ? 'text-[#0052FF]'
                : 'text-[#64748B]'
            }`}
          >
            {(setup.conviction ?? 0).toFixed(0)}%
          </div>
        </div>
      </div>

      {/* Caja de Plan Operativo */}
      <div className="rounded-xl bg-[#EDEFF4] p-3 border border-[#D8DEE6] mb-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[#64748B] font-extrabold uppercase tracking-wider">
          <span className="flex items-center gap-1.5 text-[#0F172A]">
            <Target className="h-3.5 w-3.5 text-[#0052FF]" />
            Plan Operativo (ATR {(setup.atr14 ?? 0).toFixed(2)})
          </span>
          <span className="text-[#0F172A] tabular-nums">
            R:R <strong className="text-[#0052FF] text-xs">{(setup.risk_reward ?? 0).toFixed(2)}</strong>
          </span>
        </div>

        <div className="grid grid-cols-4 gap-2 text-center text-xs tabular-nums">
          <div className="rounded-lg bg-[#F7F8FA] p-2 border border-[#D8DEE6]">
            <div className="text-[9px] font-bold text-[#64748B] uppercase">Entrada</div>
            <div className="font-extrabold text-[#0F172A]">{formatMoney(setup.entry_price, false, 'USD')}</div>
          </div>
          <div className="rounded-lg bg-[#FFF1F2] p-2 border border-[#FECDD3]">
            <div className="text-[9px] font-bold text-[#E11D48] uppercase">Stop</div>
            <div className="font-extrabold text-[#E11D48]">{formatMoney(setup.stop_loss, false, 'USD')}</div>
          </div>
          <div className="rounded-lg bg-[#ECFDF5] p-2 border border-[#A7F3D0]">
            <div className="text-[9px] font-bold text-[#059669] uppercase">TP 1</div>
            <div className="font-extrabold text-[#059669]">{formatMoney(setup.take_profit1, false, 'USD')}</div>
          </div>
          <div className="rounded-lg bg-[#ECFDF5] p-2 border border-[#A7F3D0]">
            <div className="text-[9px] font-bold text-[#059669] uppercase">TP 2</div>
            <div className="font-extrabold text-[#059669]">{formatMoney(setup.take_profit2, false, 'USD')}</div>
          </div>
        </div>
      </div>

      {/* Confluencias y Notas */}
      {(setup.notes ?? []).length > 0 && (
        <div className="space-y-1 text-xs text-[#64748B] mb-3">
          {(setup.notes ?? []).slice(0, 3).map((n, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-[#94A3B8]"></span>
              <span className="truncate">{n}</span>
            </div>
          ))}
        </div>
      )}

      {/* Botón Ver Gráfico en Deep Dive */}
      <button
        onClick={() => onSelectAsset(cleanTicker)}
        className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] hover:bg-[#EDEFF4] hover:border-[#0052FF]/30 py-2 text-xs font-bold text-[#0F172A] transition-all shadow-sm active:scale-98"
      >
        <span>Abrir en 360°</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-[#0052FF]" />
      </button>
    </div>
  );
};
