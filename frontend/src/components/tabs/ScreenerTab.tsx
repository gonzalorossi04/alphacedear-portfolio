// src/components/tabs/ScreenerTab.tsx
import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ScreenerResponse } from '../../types';
import { StockLogo } from '../common/StockLogo';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { formatMoney, formatPct } from '../../utils/formatters';

interface ScreenerTabProps {
  data: ScreenerResponse | null;
  loading: boolean;
  onSelectAsset: (ticker: string) => void;
}

export const ScreenerTab: React.FC<ScreenerTabProps> = ({
  data,
  loading,
  onSelectAsset,
}) => {
  if (loading || !data) {
    return <LoadingSpinner />;
  }

  // Strictly Top 10 Opportunities
  const top10 = (data.top_10 && data.top_10.length > 0)
    ? data.top_10.slice(0, 10)
    : data.assets.slice(0, 10);

  return (
    <div className="pt-5 mt-2 md:pt-7 space-y-5 font-sans">
      {/* ── HEADER MINIMALISTA ── */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-extrabold tracking-tight text-[#0F172A]">
          10 Oportunidades
        </h2>
        <span className="inline-flex items-center rounded-full bg-[#0052FF]/10 px-2.5 py-0.5 text-xs font-extrabold text-[#0052FF] tabular-nums">
          Top 10
        </span>
      </div>

      {/* ── TABLA RANKING BLANCO MATE MULTI-FACTOR ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#EDEFF4] text-[#64748B] border-b border-[#D8DEE6] uppercase text-xs tracking-wider font-extrabold">
              <tr>
                <th className="py-3.5 px-4 w-12 text-center">#</th>
                <th className="py-3.5 px-4">Activo</th>
                <th className="py-3.5 px-4 text-right">Precio USD</th>
                <th className="py-3.5 px-4 text-right">Hoy %</th>
                <th className="py-3.5 px-4 text-right">Upside %</th>
                <th className="py-3.5 px-4 text-center">Setup Técnico</th>
                <th className="py-3.5 px-4 text-right">Score</th>
                <th className="py-3.5 px-4 text-right w-20">360°</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8DEE6]">
              {top10.map((asset, index) => {
                const cleanTicker = (asset.ticker_usd || asset.ticker_ba).replace(/\.BA$/i, '').toUpperCase();
                const dayChange = asset.day_change_pct ?? 0;
                const isDayPos = dayChange >= 0;
                const score = asset.opportunity_score ?? asset.hybrid_score ?? 0;
                const upsideVal = asset.upside_pct ?? 15;
                const catalystLabel = asset.catalyst || asset.sector || 'Oportunidad';
                const setupLabel = asset.setup_label || (asset.rsi && asset.rsi <= 40 ? 'Acumulación RSI' : 'Soporte Dinámico');

                return (
                  <tr
                    key={cleanTicker}
                    onClick={() => onSelectAsset(cleanTicker)}
                    className="hover:bg-[#EDEFF4] transition-colors cursor-pointer group"
                  >
                    {/* 1. Rank */}
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EDEFF4] group-hover:bg-[#0052FF]/10 text-xs font-extrabold text-[#0F172A] group-hover:text-[#0052FF] tabular-nums transition-colors">
                        #{index + 1}
                      </span>
                    </td>

                    {/* 2. Activo con StockLogo, Ticker y Etiqueta Breve de Tesis/Catalizador */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <StockLogo ticker={cleanTicker} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-[#0F172A] text-[16px] md:text-[17px] group-hover:text-[#0052FF] transition-colors leading-tight">
                              {cleanTicker}
                            </span>
                            <span className="inline-flex items-center rounded-md bg-[#0052FF]/10 px-2 py-0.5 text-[11px] font-bold text-[#0052FF] leading-tight">
                              {catalystLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] font-semibold truncate max-w-[200px] mt-0.5">
                            {asset.company_name}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* 3. Precio USD (Formato Argentino 1.000,00) */}
                    <td className="py-3.5 px-4 text-right font-extrabold text-[#0F172A] tabular-nums text-[16px] md:text-[17px] whitespace-nowrap">
                      {formatMoney(asset.price_usd, false, 'USD')}
                    </td>

                    {/* 4. Hoy % (Formato Argentino +X,XX%) */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[16px] md:text-[17px] font-extrabold tabular-nums ${
                        isDayPos
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}>
                        {formatPct(dayChange, true, 2)}
                      </span>
                    </td>

                    {/* 5. Upside / Fair Value % */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="inline-flex items-center rounded-md bg-[#ECFDF5] px-2.5 py-0.5 text-[16px] md:text-[17px] font-extrabold text-[#059669] tabular-nums">
                        +{formatPct(upsideVal, false, 1)}
                      </span>
                    </td>

                    {/* 6. Setup Técnico Compacto */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span className="inline-flex items-center rounded-lg bg-[#EDEFF4] px-2.5 py-1 text-xs font-extrabold text-[#0F172A] border border-[#D8DEE6]">
                        {setupLabel}
                      </span>
                    </td>

                    {/* 7. Score (/100) */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="inline-flex items-baseline justify-end gap-0.5 text-[16px] md:text-[17px] font-extrabold text-[#0052FF] tabular-nums">
                        <span>{score.toFixed(0)}</span>
                        <span className="text-[11px] font-bold text-[#64748B]">/100</span>
                      </span>
                    </td>

                    {/* 8. Botón 360° */}
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAsset(cleanTicker);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#EDEFF4] hover:bg-[#0052FF]/10 hover:text-[#0052FF] px-2.5 py-1 text-xs font-extrabold text-[#0F172A] transition-colors"
                      >
                        <span>360°</span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-[#0052FF]" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
