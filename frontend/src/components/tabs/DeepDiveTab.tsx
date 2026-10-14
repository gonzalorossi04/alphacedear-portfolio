// src/components/tabs/DeepDiveTab.tsx
import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Building2, 
  Users, 
  Newspaper, 
  ExternalLink
} from 'lucide-react';
import { Asset360Response } from '../../types';
import { fetchAsset360 } from '../../services/api';
import { TradingViewChart } from '../common/TradingViewChart';
import { StockLogo } from '../common/StockLogo';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface DeepDiveTabProps {
  initialTicker: string;
  onSelectTicker: (ticker: string) => void;
  availableTickers: Array<{ ticker_ba: string; ticker_usd: string; name: string }>;
}

export const DeepDiveTab: React.FC<DeepDiveTabProps> = ({
  initialTicker,
  onSelectTicker,
  availableTickers,
}) => {
  const [selectedTicker, setSelectedTicker] = useState(initialTicker || 'NVDA');
  const [searchInput, setSearchInput] = useState('');
  const [data, setData] = useState<Asset360Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);

    fetchAsset360(selectedTicker, '5y', '1d')
      .then((res) => {
        if (isMounted) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || 'Error cargando activo');
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedTicker]);

  const handleTickerChange = (ticker: string) => {
    const clean = ticker.trim().toUpperCase();
    setSelectedTicker(clean);
    onSelectTicker(clean);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    handleTickerChange(searchInput.trim());
    setSearchInput('');
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error || !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-4 text-center font-sans">
        <div className="text-[#E11D48] text-sm font-bold">
          {error || 'No se encontraron datos'}
        </div>
        <button
          onClick={() => handleTickerChange('NVDA')}
          className="rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#EDEFF4] shadow-sm transition-all"
        >
          Volver a NVDA
        </button>
      </div>
    );
  }

  const { company_name, sector, valuation, score, earnings, smart_money, news, chart_candles } = data;

  return (
    <div className="space-y-6 font-sans">
      {/* ── SELECTOR UNIVERSAL DE ACTIVO Y ENCABEZADO BLANCO MATE ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#F7F8FA] border border-[#D8DEE6] p-4 sm:p-5 rounded-2xl shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
        <div className="flex items-center gap-3">
          <StockLogo ticker={data.usd_ticker} size="lg" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">{data.usd_ticker}</h2>
              <span className="text-xs text-[#64748B] bg-[#EDEFF4] px-2.5 py-0.5 rounded-lg font-bold">
                {data.ba_symbol}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#64748B] font-medium">{company_name} • {sector}</p>
          </div>
        </div>

        {/* Buscador Universal (Sin Dropdown) */}
        <div className="flex items-center gap-2.5">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                type="text"
                placeholder="Buscar (ej. AAPL, PBR)..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-52 sm:w-60 rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] pl-8 pr-3 py-1.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#0052FF] focus:bg-[#F7F8FA] focus:outline-none transition-all font-bold"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#0052FF] hover:bg-[#0042D0] px-4 py-1.5 text-xs font-extrabold text-white transition-all shadow-sm"
            >
              Buscar
            </button>
          </form>
        </div>
      </div>

      {/* ── KPI GRID: VALUACIÓN Y SCORE (Mismo tamaño y jerarquía que Pestaña 1) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* 1. Precio y Fair Value */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">PRECIO USA VS FAIR VALUE</span>
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#EDEFF4] text-[#0052FF]">
              USD
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
              ${(valuation?.current_price_usd ?? 0).toFixed(2)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs tabular-nums">
            <span className="text-[#64748B] font-semibold">Fair Value:</span>
            <span className="font-extrabold text-[#0F172A]">
              ${typeof valuation?.composite_fair_value_usd === 'number' ? valuation.composite_fair_value_usd.toFixed(2) : '—'}
            </span>
            {typeof valuation?.upside_potential_pct === 'number' && (
              <span className={`text-[11px] font-extrabold ${
                valuation.upside_potential_pct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
              }`}>
                ({valuation.upside_potential_pct < 0 ? `-${Math.abs(valuation.upside_potential_pct).toFixed(1)}%` : `+${valuation.upside_potential_pct.toFixed(1)}%`})
              </span>
            )}
          </div>
        </div>

        {/* 2. VALUACIÓN */}
        {(() => {
          const valStatus = valuation?.valuation_status || 'EN PRECIO JUSTO';
          const isCheap = valStatus.includes('SUBVALUAD') || valStatus.includes('BARAT');
          const isExp = valStatus.includes('SOBREVALUAD') || valStatus.includes('CAR');
          const upside = valuation?.upside_potential_pct ?? 0;
          return (
            <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">VALUACIÓN</span>
                <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                  isCheap
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : isExp
                    ? 'bg-[#FFF1F2] text-[#E11D48]'
                    : 'bg-[#FFFBEB] text-[#D97706]'
                }`}>
                  {valStatus}
                </span>
              </div>
              <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
                ${typeof valuation?.composite_fair_value_usd === 'number' ? valuation.composite_fair_value_usd.toFixed(2) : '—'}
              </div>
              <div className="mt-2 text-xs font-semibold text-[#64748B] tabular-nums">
                Upside: <span className={`font-extrabold ${upside >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                  {upside < 0 ? `-${Math.abs(upside).toFixed(1)}%` : `+${upside.toFixed(1)}%`}
                </span> • Margen: {(valuation?.margin_of_safety_pct ?? 0).toFixed(1)}%
              </div>
            </div>
          );
        })()}

        {/* 3. SCORE DE OPORTUNIDAD */}
        {(() => {
          const scoreVal = score?.hybrid_score ?? 0;
          const sig = score?.signal || 'NEUTRAL';
          const isBull = scoreVal >= 65 || sig.includes('COMPRA') || sig.includes('BUY');
          const isBear = scoreVal <= 35 || sig.includes('VENTA') || sig.includes('SELL');
          return (
            <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
              <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">SCORE DE OPORTUNIDAD</span>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-2xl sm:text-3xl font-sans font-extrabold tracking-tight tabular-nums text-[#0052FF]">
                  {scoreVal.toFixed(0)}/100
                </span>
                <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                  isBull
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : isBear
                    ? 'bg-[#FFF1F2] text-[#E11D48]'
                    : 'bg-[#FFFBEB] text-[#D97706]'
                }`}>
                  {sig}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#64748B] block mt-2 tabular-nums">
                F: {score?.fundamental_pts ?? 0}/50 • T: {score?.technical_pts ?? 0}/50
              </span>
            </div>
          );
        })()}

        {/* 4. Máximo 52 Semanas */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">MÁXIMO 52 SEMANAS</span>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {(() => {
              const dd = valuation?.drawdown_52w_pct ?? 0;
              return dd < 0 ? `-${Math.abs(dd).toFixed(1)}%` : `${dd.toFixed(1)}%`;
            })()}
          </div>
          <span className="text-xs font-semibold text-[#64748B] block mt-2">
            Distancia a pico anual
          </span>
        </div>
      </div>

      {/* ── GRÁFICO INTERACTIVO TRADINGVIEW ── */}
      <TradingViewChart
        candles={chart_candles}
        ticker={data.usd_ticker}
        height={480}
      />

      {/* ── BALANCES & SMART MONEY ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Balances & Earnings */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#0052FF]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Reportes Trimestrales (Últimos 4 Trimestres)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EDEFF4] text-[#64748B] text-xs uppercase font-extrabold border-b border-[#D8DEE6]">
                <tr>
                  <th className="py-2.5 px-3">Trimestre</th>
                  <th className="py-2.5 px-3">EPS Est.</th>
                  <th className="py-2.5 px-3">EPS Real</th>
                  <th className="py-2.5 px-3">Sorpresa</th>
                  <th className="py-2.5 px-3">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DEE6]">
                {earnings.last_4_quarters.map((q, idx) => (
                  <tr key={idx} className="hover:bg-[#EDEFF4] transition-colors">
                    <td className="py-2.5 px-3 font-bold text-[#0F172A]">{q.quarter}</td>
                    <td className="py-2.5 px-3 text-[#64748B] tabular-nums font-semibold">{q.eps_estimate ?? '—'}</td>
                    <td className="py-2.5 px-3 font-bold text-[#0F172A] tabular-nums">{q.eps_actual ?? '—'}</td>
                    <td className="py-2.5 px-3 tabular-nums font-extrabold">
                      {q.surprise_pct !== null && q.surprise_pct !== undefined ? (
                        <span className={q.surprise_pct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                          {q.surprise_pct >= 0 ? '+' : ''}{q.surprise_pct.toFixed(1)}%
                        </span>
                      ) : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                        q.beat_miss === 'BEAT'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : q.beat_miss === 'MISS'
                          ? 'bg-[#FFF1F2] text-[#E11D48]'
                          : 'bg-[#EDEFF4] text-[#64748B]'
                      }`}>
                        {q.beat_miss}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Smart Money & Superinversores */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#0052FF]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Smart Money & Fondos 13F
            </h3>
          </div>
          <div className="space-y-3">
            <div>
              <span className="text-xs font-semibold text-[#64748B]">Superinversores Posicionados:</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(smart_money?.superinvestors_13f ?? []).length > 0 ? (
                  (smart_money?.superinvestors_13f ?? []).map((inv, idx) => (
                    <span key={idx} className="rounded-lg border border-[#D8DEE6] bg-[#EDEFF4] px-2.5 py-1 text-xs font-extrabold text-[#0F172A]">
                      ★ {inv}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#94A3B8]">Sin superinversores clave registrados</span>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[#D8DEE6]">
              <span className="text-xs font-semibold text-[#64748B]">Top Fondos Institucionales:</span>
              <div className="mt-1.5 space-y-1.5">
                {(smart_money?.top10_funds ?? []).slice(0, 5).map((fund, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs py-1.5 px-3 rounded-xl bg-[#EDEFF4]">
                    <span className="font-bold text-[#0F172A] truncate max-w-[200px]">{fund.holder}</span>
                    <span className="font-extrabold text-[#64748B] tabular-nums">{(fund.pct_out ?? 0).toFixed(2)}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── NOTICIAS CON SENTIMIENTO ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-[#0052FF]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Flujo de Noticias y Sentimiento
            </h3>
          </div>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
            news?.sentiment_summary?.flow === 'ALCISTA' ? 'bg-[#ECFDF5] text-[#059669]' :
            news?.sentiment_summary?.flow === 'BAJISTA' ? 'bg-[#FFF1F2] text-[#E11D48]' :
            'bg-[#EDEFF4] text-[#64748B]'
          }`}>
            Flujo: {news?.sentiment_summary?.flow || 'NEUTRAL'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(news?.articles ?? []).map((item, idx) => (
            <div key={idx} className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-4 flex flex-col justify-between space-y-2">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                    item.sentiment === 'ALCISTA' ? 'bg-[#ECFDF5] text-[#059669]' :
                    item.sentiment === 'BAJISTA' ? 'bg-[#FFF1F2] text-[#E11D48]' :
                    'bg-[#D8DEE6] text-[#64748B]'
                  }`}>
                    {item.sentiment}
                  </span>
                  <span className="text-[10px] font-semibold text-[#94A3B8]">{item.published}</span>
                </div>
                <h4 className="text-xs font-bold text-[#0F172A] line-clamp-2">{item.title}</h4>
                <p className="text-[11px] text-[#64748B] line-clamp-2 mt-1">{item.summary}</p>
              </div>
              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0052FF] hover:underline pt-1"
                >
                  Leer fuente <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
