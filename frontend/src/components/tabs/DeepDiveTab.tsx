// src/components/tabs/DeepDiveTab.tsx
import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Building2, 
  Users, 
  Newspaper, 
  ExternalLink, 
  Sparkles,
  ArrowUpRight
} from 'lucide-react';
import { Asset360Response } from '../../types';
import { fetchAsset360 } from '../../services/api';
import { TradingViewChart } from '../common/TradingViewChart';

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
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3 font-mono text-[#64748B]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2962FF] border-t-transparent" />
        <span className="text-sm">Analizando inteligencia 360° para {selectedTicker}...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-4 text-center font-mono">
        <div className="text-[#F43F5E] text-sm">❌ {error || 'No se encontraron datos'}</div>
        <button
          onClick={() => handleTickerChange('NVDA')}
          className="rounded-xl border border-white/[0.06] bg-[#131722] px-4 py-2 text-xs text-white hover:bg-white/[0.04]"
        >
          Volver a NVDA
        </button>
      </div>
    );
  }

  const { company_name, sector, valuation, score, earnings, smart_money, news, chart_candles } = data;
  const initials = data.usd_ticker.slice(0, 2);

  return (
    <div className="space-y-6 p-4 sm:p-6 text-[#F8FAFC]">
      {/* ── SELECTOR UNIVERSAL DE ACTIVO Y ENCABEZADO BENTO ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#131722] border border-white/[0.06] p-4 rounded-xl shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#2962FF]/15 border border-[#2962FF]/30 text-[#2962FF] font-mono font-bold text-xl shadow-inner">
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-white tracking-tight">{data.usd_ticker}</h2>
              <span className="text-xs text-[#64748B] border border-white/[0.08] px-2 py-0.5 rounded font-mono">
                CEDEAR: {data.ba_symbol}
              </span>
            </div>
            <p className="text-xs text-[#64748B]">{company_name} • {sector}</p>
          </div>
        </div>

        {/* Buscador Universal + Dropdown rápido */}
        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
              <input
                type="text"
                placeholder="Buscar (ej. AAPL, PBR, GGAL)..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-48 rounded-xl border border-white/[0.06] bg-[#0E121A] pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#64748B] focus:border-[#2962FF] focus:outline-none font-mono"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#2962FF] hover:bg-[#1E4BD8] px-3 py-1.5 text-xs font-bold text-white transition-all shadow-sm"
            >
              Cargar
            </button>
          </form>

          {/* Desplegable de favoritos */}
          <select
            value={selectedTicker}
            onChange={(e) => handleTickerChange(e.target.value)}
            className="rounded-xl border border-white/[0.06] bg-[#0E121A] px-3 py-1.5 text-xs font-semibold text-white focus:border-[#2962FF] focus:outline-none"
          >
            {availableTickers.map((t) => (
              <option key={t.ticker_usd} value={t.ticker_usd}>
                {t.ticker_usd} - {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── GRÁFICO OFICIAL AVANZADO TRADINGVIEW CON DIBUJO Y 5 AÑOS ── */}
      <div className="rounded-xl border border-white/[0.06] bg-[#131722] overflow-hidden shadow-sm">
        <TradingViewChart
          candles={chart_candles}
          ticker={data.usd_ticker}
          height={500}
        />
      </div>

      {/* ── KPI GRID: VALUACIÓN Y SCORE 50/50 ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Precio y Fair Value */}
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-4 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">Precio USA vs. Fair Value</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tabular-nums">${(valuation?.current_price_usd ?? 0).toFixed(2)}</span>
            <span className="text-xs text-[#64748B]">USD</span>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs tabular-nums">
            <span className="text-[#64748B]">Fair Value:</span>
            <span className="font-bold text-white">${typeof valuation?.composite_fair_value_usd === 'number' ? valuation.composite_fair_value_usd.toFixed(2) : '—'}</span>
            <span className={`text-[10px] font-bold ${(valuation?.upside_potential_pct ?? 0) >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
              ({(valuation?.upside_potential_pct ?? 0) >= 0 ? '+' : ''}{(valuation?.upside_potential_pct ?? 0).toFixed(1)}%)
            </span>
          </div>
        </div>

        {/* Estado de Valuación */}
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-4 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">Diagnóstico de Valuación</span>
          <div className="mt-2">
            <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-bold ${
              valuation?.valuation_status === 'SUBVALUADO'
                ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                : valuation?.valuation_status === 'SOBREVALUADO'
                ? 'bg-[#F43F5E]/15 text-[#F43F5E] border border-[#F43F5E]/30'
                : 'bg-white/[0.06] text-[#94A3B8] border border-white/[0.08]'
            }`}>
              {valuation?.valuation_status || 'EN PRECIO JUSTO'}
            </span>
          </div>
          <span className="text-[11px] text-[#64748B] block mt-1.5 tabular-nums">
            Margen de Seguridad: {(valuation?.margin_of_safety_pct ?? 0).toFixed(1)}%
          </span>
        </div>

        {/* Score Cuantitativo 50/50 */}
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-4 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">Score Cuantitativo 50/50</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className={`text-2xl font-bold tabular-nums ${
              (score?.hybrid_score ?? 0) >= 80 ? 'text-[#10B981]' :
              (score?.hybrid_score ?? 0) >= 65 ? 'text-[#2962FF]' :
              (score?.hybrid_score ?? 0) >= 45 ? 'text-[#FF9800]' : 'text-[#F43F5E]'
            }`}>
              {(score?.hybrid_score ?? 0).toFixed(0)}/100
            </span>
            <span className="text-xs font-bold text-[#64748B]">{score?.signal || 'NEUTRAL'}</span>
          </div>
          <span className="text-[11px] text-[#64748B] block mt-1 tabular-nums">
            Fundamental: {score?.fundamental_pts ?? 0}/50 • Técnico: {score?.technical_pts ?? 0}/50
          </span>
        </div>

        {/* Drawdown y Consenso */}
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-4 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">Máximo 52 Semanas</span>
          <div className="mt-1 text-2xl font-bold text-white tabular-nums">
            {(valuation?.drawdown_52w_pct ?? 0).toFixed(1)}%
          </div>
          <span className="text-[11px] text-[#64748B] block">
            Distancia respecto a máximos anuales
          </span>
        </div>
      </div>

      {/* ── BALANCES, GUIDANCE Y SMART MONEY ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Balances & Earnings */}
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#2962FF]" />
            Reportes Trimestrales (Últimos 4 Trimestres)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E121A] text-[#64748B] text-[10px] uppercase">
                <tr>
                  <th className="py-2 px-3">Trimestre</th>
                  <th className="py-2 px-3">EPS Estimado</th>
                  <th className="py-2 px-3">EPS Real</th>
                  <th className="py-2 px-3">Sorpresa</th>
                  <th className="py-2 px-3">Resultado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {earnings.last_4_quarters.map((q, idx) => (
                  <tr key={idx} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 font-semibold text-white">{q.quarter}</td>
                    <td className="py-2.5 px-3 text-[#64748B] tabular-nums">{q.eps_estimate ?? '—'}</td>
                    <td className="py-2.5 px-3 font-medium text-white tabular-nums">{q.eps_actual ?? '—'}</td>
                    <td className="py-2.5 px-3 tabular-nums">
                      {q.surprise_pct !== null && q.surprise_pct !== undefined ? (
                        <span className={`font-bold ${q.surprise_pct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                          {q.surprise_pct >= 0 ? '+' : ''}{q.surprise_pct.toFixed(1)}%
                        </span>
                      ) : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        q.beat_miss === 'BEAT' ? 'bg-[#10B981]/15 text-[#10B981]' :
                        q.beat_miss === 'MISS' ? 'bg-[#F43F5E]/15 text-[#F43F5E]' :
                        'bg-white/[0.06] text-[#64748B]'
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
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-5 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Users className="h-4 w-4 text-[#2962FF]" />
            Smart Money & Grandes Fondos (13F)
          </h3>
          <div className="space-y-3">
            <div>
              <span className="text-xs text-[#64748B]">Superinversores Posicionados:</span>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {(smart_money?.superinvestors_13f ?? []).length > 0 ? (
                  (smart_money?.superinvestors_13f ?? []).map((inv, idx) => (
                    <span key={idx} className="rounded-md border border-white/[0.08] bg-[#0E121A] px-2 py-1 text-xs font-semibold text-white">
                      ★ {inv}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#64748B] italic">Sin superinversores clave registrados en este activo</span>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-white/[0.06]">
              <span className="text-xs text-[#64748B]">Top 5 Fondos Institucionales:</span>
              <div className="mt-1 space-y-1.5">
                {(smart_money?.top10_funds ?? []).slice(0, 5).map((fund, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-[#0E121A]">
                    <span className="font-medium text-white truncate max-w-[200px]">{fund.holder}</span>
                    <span className="font-bold text-[#64748B] tabular-nums">{(fund.pct_out ?? 0).toFixed(2)}% capital</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── NOTICIAS CON SENTIMIENTO ── */}
      <div className="rounded-xl border border-white/[0.06] bg-[#131722] p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-[#2962FF]" />
            Flujo de Noticias y Análisis de Sentimiento
          </h3>
          <span className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
            news?.sentiment_summary?.flow === 'ALCISTA' ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30' :
            news?.sentiment_summary?.flow === 'BAJISTA' ? 'bg-[#F43F5E]/15 text-[#F43F5E] border border-[#F43F5E]/30' :
            'bg-white/[0.06] text-[#64748B]'
          }`}>
            Flujo: {news?.sentiment_summary?.flow || 'NEUTRAL'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(news?.articles ?? []).map((item, idx) => (
            <div key={idx} className="rounded-xl border border-white/[0.06] bg-[#0E121A] p-3 flex flex-col justify-between space-y-2">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                    item.sentiment === 'ALCISTA' ? 'bg-[#10B981]/15 text-[#10B981]' :
                    item.sentiment === 'BAJISTA' ? 'bg-[#F43F5E]/15 text-[#F43F5E]' :
                    'bg-white/[0.06] text-[#64748B]'
                  }`}>
                    {item.sentiment}
                  </span>
                  <span className="text-[10px] text-[#64748B]">{item.published}</span>
                </div>
                <h4 className="text-xs font-semibold text-white line-clamp-2">{item.title}</h4>
                <p className="text-[11px] text-[#64748B] line-clamp-2 mt-1">{item.summary}</p>
              </div>
              {item.url && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2962FF] hover:underline pt-1"
                >
                  Leer fuente <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
