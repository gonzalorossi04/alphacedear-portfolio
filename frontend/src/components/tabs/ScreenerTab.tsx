// src/components/tabs/ScreenerTab.tsx
import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ScreenerResponse } from '../../types';
import { StockLogo } from '../common/StockLogo';
import { LoadingSpinner } from '../common/LoadingSpinner';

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

      {/* ── TABLA RANKING BLANCO MATE ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
        {/* Vista Desktop / Tablet */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EDEFF4] text-[#64748B] border-b border-[#D8DEE6] uppercase text-xs tracking-wider font-extrabold">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Activo</th>
                <th className="py-3 px-3">Empresa / Sector</th>
                <th className="py-3 px-3">Precio USD</th>
                <th className="py-3 px-3">Hoy %</th>
                <th className="py-3 px-3">Score</th>
                <th className="py-3 px-3">RSI</th>
                <th className="py-3 px-3">Dist. SMA 200</th>
                <th className="py-3 px-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8DEE6]">
              {top10.map((asset, index) => {
                const cleanTicker = (asset.ticker_usd || asset.ticker_ba).replace(/\.BA$/i, '').toUpperCase();
                const dayChange = asset.day_change_pct ?? 0;
                const isDayPos = dayChange >= 0;
                const score = asset.opportunity_score ?? asset.hybrid_score ?? 0;
                const rsi = asset.rsi ?? 50;
                const distSma200 = asset.dist_sma200_pct;

                return (
                  <tr
                    key={cleanTicker}
                    onClick={() => onSelectAsset(cleanTicker)}
                    className="hover:bg-[#EDEFF4] transition-colors cursor-pointer group"
                  >
                    {/* Rank */}
                    <td className="py-3.5 px-4 font-bold text-[#64748B] tabular-nums">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#EDEFF4] text-xs font-extrabold text-[#0F172A]">
                        #{index + 1}
                      </span>
                    </td>

                    {/* Activo con StockLogo sin sufijo .BA */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <StockLogo ticker={cleanTicker} size="sm" />
                        <div>
                          <div className="font-extrabold text-[#0F172A] text-[16px] md:text-[17px] group-hover:text-[#0052FF] transition-colors">
                            {cleanTicker}
                          </div>
                          <span className="text-[13px] md:text-[14px] text-[#64748B] font-semibold">
                            {asset.company_name}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Empresa y Sector */}
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#0F172A] text-xs max-w-[170px] truncate" title={asset.company_name}>
                        {asset.company_name}
                      </div>
                      <span className="text-xs text-[#64748B]">{asset.sector}</span>
                    </td>

                    {/* Precio USD (2 decimales) */}
                    <td className="py-3.5 px-3 font-extrabold text-[#0F172A] tabular-nums text-[16px] md:text-[17px]">
                      ${(asset.price_usd ?? 0).toFixed(2)}
                    </td>

                    {/* Cambio Hoy */}
                    <td className="py-3.5 px-3">
                      <span className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[16px] md:text-[17px] font-extrabold tabular-nums ${
                        isDayPos
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}>
                        {dayChange < 0 ? `-${Math.abs(dayChange).toFixed(2)}%` : `+${dayChange.toFixed(2)}%`}
                      </span>
                    </td>

                    {/* Score */}
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center rounded-md bg-[#0052FF]/10 px-2.5 py-0.5 text-[16px] md:text-[17px] font-extrabold text-[#0052FF] tabular-nums">
                        {score.toFixed(0)}
                      </span>
                    </td>

                    {/* RSI */}
                    <td className="py-3.5 px-3 font-extrabold tabular-nums text-[16px] md:text-[17px]">
                      <span className={rsi <= 35 ? 'text-[#059669]' : rsi >= 70 ? 'text-[#E11D48]' : 'text-[#64748B]'}>
                        {rsi.toFixed(1)}
                      </span>
                    </td>

                    {/* Dist. SMA 200 */}
                    <td className="py-3.5 px-3 font-extrabold tabular-nums text-[16px] md:text-[17px]">
                      {distSma200 !== undefined && distSma200 !== null ? (
                        <span className={distSma200 >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                          {distSma200 < 0 ? `-${Math.abs(distSma200).toFixed(1)}%` : `+${distSma200.toFixed(1)}%`}
                        </span>
                      ) : (
                        <span className="text-[#94A3B8]">—</span>
                      )}
                    </td>

                    {/* Acción */}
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
