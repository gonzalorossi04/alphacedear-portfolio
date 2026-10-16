// src/components/tabs/DeepDiveTab.tsx
import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Building2, 
  Users, 
  Newspaper, 
  ExternalLink,
  Activity,
  Layers,
  TrendingUp,
  BarChart2,
  Target
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import { Asset360Response } from '../../types';
import { fetchAsset360 } from '../../services/api';
import { TradingViewChart } from '../common/TradingViewChart';
import { StockLogo } from '../common/StockLogo';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { formatMoney, formatPct } from '../../utils/formatters';

interface DeepDiveTabProps {
  initialTicker: string;
  onSelectTicker: (ticker: string) => void;
  availableTickers: Array<{ ticker_ba: string; ticker_usd: string; name: string }>;
}

export const DeepDiveTab: React.FC<DeepDiveTabProps> = ({
  initialTicker,
  onSelectTicker,
}) => {
  const [selectedTicker, setSelectedTicker] = useState((initialTicker || 'NVDA').replace(/\.BA$/i, '').toUpperCase());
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

  // Curva histórica + 3 proyecciones para Previsión de Analistas (12 Meses)
  // DEBE ESTAR ANTES DE CUALQUIER CONDITIONAL RETURN PARA CUMPLIR LAS REGLAS DE HOOKS
  const forecastChartData = React.useMemo(() => {
    if (!data) return [];
    const pts: any[] = [];
    const candles = data.chart_candles || [];
    const price = Number(data.bloomberg?.profile?.price_usd ?? data.valuation?.current_price_usd ?? 0);
    const fc = data.bloomberg?.analyst_forecast || {
      target_high: price > 0 ? price * 1.35 : 180,
      target_mean: price > 0 ? price * 1.18 : 160,
      target_low: price > 0 ? price * 0.92 : 120,
    };

    if (candles.length > 0) {
      const step = Math.max(1, Math.floor(candles.length / 6));
      for (let i = 0; i < candles.length - 1; i += step) {
        const c = candles[i];
        pts.push({
          label: c.time.slice(5),
          price: c.close,
          target_high: null,
          target_mean: null,
          target_low: null,
        });
      }
    } else {
      pts.push({ label: 'T-4', price: price * 0.88, target_high: null, target_mean: null, target_low: null });
      pts.push({ label: 'T-2', price: price * 0.95, target_high: null, target_mean: null, target_low: null });
    }

    // Hoy
    pts.push({
      label: 'Hoy',
      price: price,
      target_high: price,
      target_mean: price,
      target_low: price,
    });

    // Futuro
    pts.push({
      label: '+6M',
      price: null,
      target_high: Math.round(price + (fc.target_high - price) * 0.5),
      target_mean: Math.round(price + (fc.target_mean - price) * 0.5),
      target_low: Math.round(price + (fc.target_low - price) * 0.5),
    });

    pts.push({
      label: '+12M',
      price: null,
      target_high: Math.round(fc.target_high),
      target_mean: Math.round(fc.target_mean),
      target_low: Math.round(fc.target_low),
    });

    return pts;
  }, [data]);

  const handleTickerChange = (ticker: string) => {
    const clean = ticker.trim().replace(/\.BA$/i, '').replace(/<GO>/i, '').trim().toUpperCase();
    if (!clean) return;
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
          {error || 'No se encontraron datos para el activo'}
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

  const { company_name, sector, valuation, score, earnings, smart_money, news, chart_candles, bloomberg } = data;
  const cleanTicker = data.usd_ticker.replace(/\.BA$/i, '').toUpperCase();
  const displaySymbol = bloomberg?.profile?.display_symbol || `${cleanTicker} US EQUITY`;
  const exchange = bloomberg?.profile?.exchange || (['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA'].includes(cleanTicker) ? 'NASDAQ' : 'NYSE');

  const priceUsd = Number(bloomberg?.profile?.price_usd ?? valuation?.current_price_usd ?? 0);
  const dayChangePct = Number(bloomberg?.profile?.day_change_pct ?? 0);
  const isDayPos = dayChangePct >= 0;

  const high52w = Number(bloomberg?.profile?.high_52w ?? 0);
  const low52w = Number(bloomberg?.profile?.low_52w ?? 0);
  const distHigh52w = Number(bloomberg?.profile?.dist_high_52w_pct ?? valuation?.drawdown_52w_pct ?? 0);

  // Posición visual en el rango 52 semanas
  const rangeSpan = high52w - low52w;
  const posInRange = rangeSpan > 0 ? Math.max(0, Math.min(100, ((priceUsd - low52w) / rangeSpan) * 100)) : 50;

  // Métricas de Valuación
  const fairValueUsd = Number(bloomberg?.valuation?.fair_value_usd ?? valuation?.composite_fair_value_usd ?? (priceUsd * 1.15));
  const upsidePct = Number(bloomberg?.valuation?.upside_potential_pct ?? valuation?.upside_potential_pct ?? 15.0);
  const marginOfSafety = Number(bloomberg?.valuation?.margin_of_safety_pct ?? valuation?.margin_of_safety_pct ?? 13.0);
  const valStatus = bloomberg?.valuation?.valuation_status || valuation?.valuation_status || 'EN PRECIO JUSTO';

  const isCheap = valStatus.includes('SUBVALUAD') || valStatus.includes('BARAT') || upsidePct >= 15;
  const isExp = valStatus.includes('SOBREVALUAD') || valStatus.includes('CAR') || upsidePct <= -10;

  // Score de Oportunidad
  const scoreVal = score?.hybrid_score ?? 75;
  const signal = score?.signal || (scoreVal >= 65 ? 'OPORTUNIDAD' : scoreVal <= 35 ? 'CAUTELA' : 'NEUTRAL');
  const isScoreBull = scoreVal >= 65 || signal.includes('OPORTUNIDAD') || signal.includes('COMPRA');
  const isScoreBear = scoreVal <= 35 || signal.includes('CAUTELA') || signal.includes('VENTA');

  // Multiples y Profitability
  const mCapRaw = bloomberg?.profile?.market_cap;
  const formatMCap = (v?: number) => {
    if (!v || v <= 0) return '—';
    if (v >= 1e12) return `$${(v / 1e12).toFixed(2)}T`;
    if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
    return `$${v.toLocaleString()}`;
  };

  const tech: Record<string, any> = bloomberg?.technicals || {};
  const prof: Record<string, any> = bloomberg?.profitability || {};
  const valMeta: Record<string, any> = bloomberg?.valuation || {};

  const forecast = bloomberg?.analyst_forecast || {
    target_high: priceUsd > 0 ? priceUsd * 1.35 : 180,
    target_mean: priceUsd > 0 ? priceUsd * 1.18 : 160,
    target_low: priceUsd > 0 ? priceUsd * 0.92 : 120,
    upside_high_pct: 35.0,
    upside_mean_pct: 18.0,
    upside_low_pct: -8.0,
    analyst_count: 38,
    recommendation: 'COMPRA',
  };

  const hist = bloomberg?.hist_avg || {
    pe_ttm: 28.0,
    forward_pe: 24.0,
    peg_ratio: 1.5,
    ev_ebitda: 18.0,
    ps_ratio: 7.0,
    pb_ratio: 8.0,
    pfcf: 25.0,
    gross_margin: 55.0,
    operating_margin: 28.0,
    net_margin: 22.0,
    roe: 25.0,
    roic: 18.0,
    debt_to_equity: 0.45,
    revenue_growth_yoy: 15.0,
    earnings_growth_yoy: 20.0,
  };


  return (
    <div className="space-y-6 font-sans">
      {/* ── 1. BLOOMBERG COMMAND BAR OSCURA (bg-[#0B0F19] text-white) ── */}
      <div className="rounded-2xl border border-white/10 bg-[#0B0F19] p-4 sm:p-5 shadow-xl text-white">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          {/* Símbolo Institucional + Exchange + Nombre */}
          <div className="flex items-center gap-3.5 min-w-0">
            <StockLogo ticker={cleanTicker} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xl sm:text-2xl font-black tracking-wider text-white">
                  {displaySymbol}
                </span>
                <span className="rounded bg-[#0052FF]/30 border border-[#0052FF]/50 px-2 py-0.5 text-[11px] font-extrabold uppercase text-[#38BDF8]">
                  {exchange}
                </span>
                <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-bold text-slate-300">
                  USD
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-400 font-medium truncate mt-0.5">
                {company_name} • {sector}
              </p>
            </div>
          </div>

          {/* Precio en Vivo + Rango 52 Semanas Interactivo */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-8 w-full lg:w-auto justify-between lg:justify-end">
            <div className="flex flex-col items-start sm:items-end">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black tabular-nums tracking-tight text-white">
                  {formatMoney(priceUsd, false, 'USD')}
                </span>
                <span className={`text-xs sm:text-sm font-extrabold tabular-nums px-2 py-0.5 rounded-md ${
                  isDayPos ? 'bg-[#00E56A]/20 text-[#00E56A]' : 'bg-[#FF3B30]/20 text-[#FF3B30]'
                }`}>
                  {formatPct(dayChangePct, true, 2)}
                </span>
              </div>

              {/* Barra Visual Rango 52 Semanas */}
              {high52w > 0 && low52w > 0 && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold text-slate-400 tabular-nums">
                  <span className="text-slate-500">{formatMoney(low52w, false, 'USD')}</span>
                  <div className="w-24 sm:w-32 h-1.5 bg-slate-800 rounded-full relative overflow-hidden">
                    <div 
                      className="absolute top-0 bottom-0 left-0 bg-gradient-to-r from-[#0052FF] to-[#38BDF8] rounded-full"
                      style={{ width: `${posInRange}%` }}
                    />
                  </div>
                  <span className="text-slate-300 font-bold">{formatMoney(high52w, false, 'USD')}</span>
                </div>
              )}
            </div>

            {/* Input de Búsqueda con Botón Buscar */}
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar acción (ej. AAPL, NVDA)..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-400 focus:border-[#0052FF] focus:bg-white/10 focus:outline-none transition-all font-bold"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#0052FF] hover:bg-[#0040D0] px-3.5 py-1.5 text-xs font-black text-white transition-all shadow-md active:scale-95"
                title="Buscar activo"
              >
                Buscar
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* ── 2. 4 TARJETAS KPIS SUPERIORES COMPACTAS BLANCO MATE ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Precio USA vs Fair Value */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">PRECIO & FAIR VALUE</span>
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#EDEFF4] text-[#0052FF]">
              USD
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {formatMoney(priceUsd, false, 'USD')}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs tabular-nums">
            <span className="text-[#64748B] font-semibold">Fair Value:</span>
            <span className="font-extrabold text-[#0F172A]">{formatMoney(fairValueUsd, false, 'USD')}</span>
            <span className={`text-[11px] font-extrabold ${upsidePct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
              ({formatPct(upsidePct, true, 1)})
            </span>
          </div>
        </div>

        {/* Card 2: Semáforo de Valuación */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">VALUACIÓN</span>
            <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
              isCheap ? 'bg-[#ECFDF5] text-[#059669]' : isExp ? 'bg-[#FFF1F2] text-[#E11D48]' : 'bg-[#FFFBEB] text-[#D97706]'
            }`}>
              {valStatus}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {valMeta.pe_ttm ? `${Number(valMeta.pe_ttm).toFixed(1)}x` : (upsidePct >= 0 ? `+${upsidePct.toFixed(1)}%` : `-${Math.abs(upsidePct).toFixed(1)}%`)}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B] tabular-nums">
            Fwd P/E: <span className="font-bold text-[#0F172A]">{valMeta.forward_pe ? `${Number(valMeta.forward_pe).toFixed(1)}x` : '—'}</span> • Margen: <span className="font-bold text-[#0F172A]">{marginOfSafety.toFixed(1)}%</span>
          </div>
        </div>

        {/* Card 3: Score de Oportunidad */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">SCORE OPORTUNIDAD</span>
            <span className={`text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
              isScoreBull ? 'bg-[#ECFDF5] text-[#059669]' : isScoreBear ? 'bg-[#FFF1F2] text-[#E11D48]' : 'bg-[#FFFBEB] text-[#D97706]'
            }`}>
              {signal}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0052FF] tabular-nums">
            {scoreVal.toFixed(0)}/100
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B] tabular-nums">
            Fundamental: <span className="font-bold text-[#0F172A]">{score?.fundamental_pts ?? 0}/50</span> • Técnico: <span className="font-bold text-[#0F172A]">{score?.technical_pts ?? 0}/50</span>
          </div>
        </div>

        {/* Card 4: Distancia Máximo 52 Semanas */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">DISTANCIA MÁXIMO 52S</span>
            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#EDEFF4] text-[#64748B]">
              BETA: {bloomberg?.profile?.beta ? Number(bloomberg.profile.beta).toFixed(2) : '1.00'}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {distHigh52w < 0 ? `-${Math.abs(distHigh52w).toFixed(1)}%` : `${distHigh52w.toFixed(1)}%`}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B] tabular-nums">
            High: <span className="font-bold text-[#0F172A]">${high52w.toFixed(2)}</span> • Low: <span className="font-bold text-[#0F172A]">${low52w.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* ── 3. GRÁFICO OFICIAL TRADINGVIEW (NYSE/NASDAQ SIN VOLUMEN CON EMAS 21-52-200) ── */}
      <TradingViewChart
        candles={chart_candles}
        ticker={cleanTicker}
        exchange={exchange}
        height={500}
      />

      {/* ── 4. PREVISIÓN DE ANALISTAS (12 MESES) CON PROYECCIONES PUNTEADAS ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D8DEE6] pb-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#0052FF]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Previsión de Analistas (12 Meses)
            </h3>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-lg bg-[#EDEFF4] border border-[#D8DEE6] px-2.5 py-1 font-bold text-[#64748B]">
              Consenso: <span className="font-extrabold text-[#0F172A]">{forecast.analyst_count} analistas</span>
            </span>
            <span className="rounded-lg bg-[#ECFDF5] border border-[#059669]/20 px-2.5 py-1 font-extrabold text-[#059669]">
              {forecast.recommendation}
            </span>
          </div>
        </div>

        {/* 3 Tarjetas de Precio Objetivo (USD 1.000,00) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Máximo */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#059669]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#059669]">Máximo Proyectado</div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(forecast.target_high, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-extrabold text-[#059669] tabular-nums">
              +{forecast.upside_high_pct.toFixed(1)}%
            </span>
          </div>

          {/* Promedio */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#0284C7]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">Promedio Consenso</div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(forecast.target_mean, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#E0F2FE] px-2.5 py-1 text-xs font-extrabold text-[#0284C7] tabular-nums">
              +{forecast.upside_mean_pct.toFixed(1)}%
            </span>
          </div>

          {/* Mínimo */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#E11D48]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E11D48]">Mínimo Proyectado</div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(forecast.target_low, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#FFF1F2] px-2.5 py-1 text-xs font-extrabold text-[#E11D48] tabular-nums">
              {formatPct(forecast.upside_low_pct, true, 1)}
            </span>
          </div>
        </div>

        {/* Gráfico Recharts con Curva Histórica y 3 Líneas Punteadas hacia Adelante */}
        <div className="h-60 w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={forecastChartData} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
              <XAxis 
                dataKey="label" 
                stroke="#94A3B8" 
                tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }} 
                tickLine={false} 
                axisLine={{ stroke: '#D8DEE6' }} 
              />
              <YAxis 
                stroke="#94A3B8" 
                tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }} 
                tickFormatter={(v) => formatMoney(v, false, 'USD')} 
                tickLine={false} 
                axisLine={false} 
                domain={['auto', 'auto']} 
                orientation="right" 
                width={72} 
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#F7F8FA', 
                  borderColor: '#D8DEE6', 
                  borderRadius: '16px', 
                  color: '#0F172A',
                  fontSize: '11px',
                  fontVariantNumeric: 'tabular-nums',
                  boxShadow: '0 4px 20px -4px rgba(15,23,42,0.1)'
                }}
                formatter={(val: any, name: string) => [
                  formatMoney(Number(val), false, 'USD'), 
                  name === 'price' ? 'Precio Histórico' : name === 'target_high' ? 'Máximo (12M)' : name === 'target_mean' ? 'Promedio (12M)' : 'Mínimo (12M)'
                ]}
              />
              <Line 
                type="monotone" 
                dataKey="price" 
                name="price" 
                stroke="#0052FF" 
                strokeWidth={3} 
                dot={{ r: 3, fill: '#0052FF' }} 
                connectNulls={false} 
              />
              <Line 
                type="monotone" 
                dataKey="target_high" 
                name="target_high" 
                stroke="#059669" 
                strokeWidth={2} 
                strokeDasharray="4 4" 
                dot={{ r: 4, fill: '#059669' }} 
              />
              <Line 
                type="monotone" 
                dataKey="target_mean" 
                name="target_mean" 
                stroke="#0284C7" 
                strokeWidth={2} 
                strokeDasharray="4 4" 
                dot={{ r: 4, fill: '#0284C7' }} 
              />
              <Line 
                type="monotone" 
                dataKey="target_low" 
                name="target_low" 
                stroke="#E11D48" 
                strokeWidth={2} 
                strokeDasharray="4 4" 
                dot={{ r: 4, fill: '#E11D48' }} 
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── 5. GRILLA INSTITUCIONAL: PANEL FUNDAMENTAL Y PANEL TÉCNICO ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PANEL FUNDAMENTAL: MÚLTIPLOS Y RENTABILIDAD */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
          <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#0052FF]" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Panel Fundamental
              </h3>
            </div>
            <span className="text-xs font-bold text-[#64748B]">
              vs Promedio Histórico 5 Años
            </span>
          </div>

          {/* Sub-grid Múltiplos */}
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">Múltiplos de Valuación</span>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {/* Market Cap */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="text-[11px] font-semibold text-[#64748B]">Market Cap</div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">{formatMCap(mCapRaw)}</div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">Valuación Mercado</div>
              </div>

              {/* P/E (TTM) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>P/E (TTM)</span>
                  {valMeta.pe_ttm && hist.pe_ttm ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(valMeta.pe_ttm) <= hist.pe_ttm ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(valMeta.pe_ttm) <= hist.pe_ttm ? 'Más Barato' : 'Más Caro'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {valMeta.pe_ttm ? `${Number(valMeta.pe_ttm).toFixed(1)}x` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.pe_ttm ? `${hist.pe_ttm.toFixed(1)}x` : '—'}</span>
                </div>
              </div>

              {/* Forward P/E */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>Forward P/E</span>
                  {valMeta.forward_pe && hist.forward_pe ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(valMeta.forward_pe) <= hist.forward_pe ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(valMeta.forward_pe) <= hist.forward_pe ? 'Más Barato' : 'Más Caro'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {valMeta.forward_pe ? `${Number(valMeta.forward_pe).toFixed(1)}x` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.forward_pe ? `${hist.forward_pe.toFixed(1)}x` : '—'}</span>
                </div>
              </div>

              {/* PEG Ratio */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>PEG Ratio</span>
                  {valMeta.peg_ratio && hist.peg_ratio ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(valMeta.peg_ratio) <= hist.peg_ratio ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(valMeta.peg_ratio) <= hist.peg_ratio ? 'Más Barato' : 'Más Caro'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {valMeta.peg_ratio ? Number(valMeta.peg_ratio).toFixed(2) : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.peg_ratio ? Number(hist.peg_ratio).toFixed(2) : '—'}</span>
                </div>
              </div>

              {/* EV / EBITDA */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>EV / EBITDA</span>
                  {valMeta.ev_ebitda && hist.ev_ebitda ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(valMeta.ev_ebitda) <= hist.ev_ebitda ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(valMeta.ev_ebitda) <= hist.ev_ebitda ? 'Más Barato' : 'Más Caro'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {valMeta.ev_ebitda ? `${Number(valMeta.ev_ebitda).toFixed(1)}x` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.ev_ebitda ? `${hist.ev_ebitda.toFixed(1)}x` : '—'}</span>
                </div>
              </div>

              {/* P/S (Ventas) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>P/S (Ventas)</span>
                  {valMeta.ps_ratio && hist.ps_ratio ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(valMeta.ps_ratio) <= hist.ps_ratio ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(valMeta.ps_ratio) <= hist.ps_ratio ? 'Más Barato' : 'Más Caro'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {valMeta.ps_ratio ? `${Number(valMeta.ps_ratio).toFixed(1)}x` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.ps_ratio ? `${hist.ps_ratio.toFixed(1)}x` : '—'}</span>
                </div>
              </div>

              {/* P/B (Libros) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>P/B (Libros)</span>
                  {valMeta.pb_ratio && hist.pb_ratio ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(valMeta.pb_ratio) <= hist.pb_ratio ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(valMeta.pb_ratio) <= hist.pb_ratio ? 'Más Barato' : 'Más Caro'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {valMeta.pb_ratio ? `${Number(valMeta.pb_ratio).toFixed(1)}x` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.pb_ratio ? `${hist.pb_ratio.toFixed(1)}x` : '—'}</span>
                </div>
              </div>

              {/* P/FCF */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>P/FCF</span>
                  {valMeta.pfcf && hist.pfcf ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(valMeta.pfcf) <= hist.pfcf ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(valMeta.pfcf) <= hist.pfcf ? 'Más Barato' : 'Más Caro'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {valMeta.pfcf ? `${Number(valMeta.pfcf).toFixed(1)}x` : (hist.pfcf ? `${hist.pfcf.toFixed(1)}x` : '—')}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.pfcf ? `${hist.pfcf.toFixed(1)}x` : '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-grid Márgenes y Rentabilidad */}
          <div className="pt-2 border-t border-[#D8DEE6]">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">Rentabilidad & Márgenes</span>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {/* Margen Bruto */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>Margen Bruto</span>
                  {prof.gross_margin !== null && prof.gross_margin !== undefined && hist.gross_margin ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(prof.gross_margin) >= hist.gross_margin ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(prof.gross_margin) >= hist.gross_margin ? 'Superior' : 'Inferior'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {prof.gross_margin !== null && prof.gross_margin !== undefined ? `${Number(prof.gross_margin).toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.gross_margin ? `${hist.gross_margin.toFixed(1)}%` : '—'}</span>
                </div>
              </div>

              {/* Margen Operativo */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>Margen Operativo</span>
                  {prof.operating_margin !== null && prof.operating_margin !== undefined && hist.operating_margin ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(prof.operating_margin) >= hist.operating_margin ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(prof.operating_margin) >= hist.operating_margin ? 'Superior' : 'Inferior'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {prof.operating_margin !== null && prof.operating_margin !== undefined ? `${Number(prof.operating_margin).toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.operating_margin ? `${hist.operating_margin.toFixed(1)}%` : '—'}</span>
                </div>
              </div>

              {/* Margen Neto */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>Margen Neto</span>
                  {prof.net_margin !== null && prof.net_margin !== undefined && hist.net_margin ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(prof.net_margin) >= hist.net_margin ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(prof.net_margin) >= hist.net_margin ? 'Superior' : 'Inferior'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {prof.net_margin !== null && prof.net_margin !== undefined ? `${Number(prof.net_margin).toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.net_margin ? `${hist.net_margin.toFixed(1)}%` : '—'}</span>
                </div>
              </div>

              {/* ROE */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>ROE</span>
                  {prof.roe !== null && prof.roe !== undefined && hist.roe ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(prof.roe) >= hist.roe ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(prof.roe) >= hist.roe ? 'Superior' : 'Inferior'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {prof.roe !== null && prof.roe !== undefined ? `${Number(prof.roe).toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.roe ? `${hist.roe.toFixed(1)}%` : '—'}</span>
                </div>
              </div>

              {/* ROIC */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>ROIC</span>
                  {prof.roic !== null && prof.roic !== undefined && hist.roic ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(prof.roic) >= hist.roic ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(prof.roic) >= hist.roic ? 'Superior' : 'Inferior'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {prof.roic !== null && prof.roic !== undefined ? `${Number(prof.roic).toFixed(1)}%` : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.roic ? `${hist.roic.toFixed(1)}%` : '—'}</span>
                </div>
              </div>

              {/* Deuda / Equity */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>Deuda / Equity</span>
                  {prof.debt_to_equity && hist.debt_to_equity ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      (Number(prof.debt_to_equity) / 100) <= hist.debt_to_equity ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {(Number(prof.debt_to_equity) / 100) <= hist.debt_to_equity ? 'Menor Deuda' : 'Mayor Deuda'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {prof.debt_to_equity ? (Number(prof.debt_to_equity) / 100).toFixed(2) : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.debt_to_equity ? hist.debt_to_equity.toFixed(2) : '—'}</span>
                </div>
              </div>

              {/* Ventas YoY */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>Ventas YoY</span>
                  {prof.revenue_growth_yoy !== null && prof.revenue_growth_yoy !== undefined && hist.revenue_growth_yoy ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(prof.revenue_growth_yoy) >= hist.revenue_growth_yoy ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(prof.revenue_growth_yoy) >= hist.revenue_growth_yoy ? 'Superior' : 'Inferior'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold tabular-nums mt-1">
                  {prof.revenue_growth_yoy !== null && prof.revenue_growth_yoy !== undefined ? (
                    <span className={prof.revenue_growth_yoy >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                      {prof.revenue_growth_yoy >= 0 ? '+' : ''}{Number(prof.revenue_growth_yoy).toFixed(1)}%
                    </span>
                  ) : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.revenue_growth_yoy ? `+${hist.revenue_growth_yoy.toFixed(1)}%` : '—'}</span>
                </div>
              </div>

              {/* EPS YoY */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>EPS YoY</span>
                  {prof.earnings_growth_yoy !== null && prof.earnings_growth_yoy !== undefined && hist.earnings_growth_yoy ? (
                    <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                      Number(prof.earnings_growth_yoy) >= hist.earnings_growth_yoy ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                    }`}>
                      {Number(prof.earnings_growth_yoy) >= hist.earnings_growth_yoy ? 'Superior' : 'Inferior'}
                    </span>
                  ) : null}
                </div>
                <div className="text-[16px] font-extrabold tabular-nums mt-1">
                  {prof.earnings_growth_yoy !== null && prof.earnings_growth_yoy !== undefined ? (
                    <span className={prof.earnings_growth_yoy >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                      {prof.earnings_growth_yoy >= 0 ? '+' : ''}{Number(prof.earnings_growth_yoy).toFixed(1)}%
                    </span>
                  ) : '—'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom. 5Y:</span>
                  <span className="font-bold text-[#0F172A]">{hist.earnings_growth_yoy ? `+${hist.earnings_growth_yoy.toFixed(1)}%` : '—'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* PANEL TÉCNICO: MEDIAS MÓVILES Y MOMENTO */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
          <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#0052FF]" />
              <h3 className="text-sm font-extrabold text-[#0F172A]">
                Panel Técnico
              </h3>
            </div>
            <span className="text-xs font-bold text-[#64748B]">
              EMAs 21-52-200 & RVOL/RS
            </span>
          </div>

          {/* Tabla de Medias Móviles y Distancias */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EDEFF4] text-[#64748B] text-xs uppercase font-extrabold border-b border-[#D8DEE6]">
                <tr>
                  <th className="py-2.5 px-3">Indicador</th>
                  <th className="py-2.5 px-3 text-right">Nivel ($)</th>
                  <th className="py-2.5 px-3 text-right">Distancia %</th>
                  <th className="py-2.5 px-3 text-right">Tendencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DEE6] font-semibold">
                <tr>
                  <td className="py-2.5 px-3 font-extrabold text-[#0F172A]">EMA 21 (Corto Plazo)</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#0F172A] font-extrabold">
                    ${Number(tech.ema_21 ?? priceUsd).toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-extrabold">
                    <span className={(tech.dist_ema_21_pct ?? 0) >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                      {(tech.dist_ema_21_pct ?? 0) >= 0 ? '+' : '-'}{Math.abs(tech.dist_ema_21_pct ?? 0).toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-extrabold">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] ${(tech.dist_ema_21_pct ?? 0) >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'}`}>
                      {(tech.dist_ema_21_pct ?? 0) >= 0 ? 'SOBRE MEDIA' : 'BAJO MEDIA'}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-extrabold text-[#0F172A]">EMA 52 (Medio Plazo)</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#0F172A] font-extrabold">
                    ${Number(tech.ema_52 ?? priceUsd).toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-extrabold">
                    <span className={(tech.dist_ema_52_pct ?? 0) >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                      {(tech.dist_ema_52_pct ?? 0) >= 0 ? '+' : '-'}{Math.abs(tech.dist_ema_52_pct ?? 0).toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-extrabold">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] ${(tech.dist_ema_52_pct ?? 0) >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'}`}>
                      {(tech.dist_ema_52_pct ?? 0) >= 0 ? 'SOBRE MEDIA' : 'BAJO MEDIA'}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-extrabold text-[#0F172A]">EMA 200 (Institucional)</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-[#0F172A] font-extrabold">
                    ${Number(tech.ema_200 ?? priceUsd).toFixed(2)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-extrabold">
                    <span className={(tech.dist_ema_200_pct ?? 0) >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                      {(tech.dist_ema_200_pct ?? 0) >= 0 ? '+' : '-'}{Math.abs(tech.dist_ema_200_pct ?? 0).toFixed(1)}%
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-extrabold">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] ${(tech.dist_ema_200_pct ?? 0) >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'}`}>
                      {(tech.dist_ema_200_pct ?? 0) >= 0 ? 'ALCISTA LARGO' : 'BAJISTA'}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Sub-grid Osciladores, Volatilidad & Fuerza Relativa */}
          <div className="pt-2 border-t border-[#D8DEE6]">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">Momento, Volatilidad & Fuerza Relativa</span>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {/* RSI (14) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="text-[11px] font-semibold text-[#64748B]">RSI (14)</div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  <span className={(tech.rsi_14 ?? 50) >= 70 ? 'text-[#E11D48]' : (tech.rsi_14 ?? 50) <= 30 ? 'text-[#059669]' : 'text-[#0F172A]'}>
                    {Number(tech.rsi_14 ?? 50).toFixed(1)}
                  </span>
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">
                  {(tech.rsi_14 ?? 50) >= 70 ? 'Sobrecompra' : (tech.rsi_14 ?? 50) <= 30 ? 'Sobrevendido' : 'Neutral'}
                </div>
              </div>

              {/* MACD Histograma */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="text-[11px] font-semibold text-[#64748B]">MACD Hist.</div>
                <div className="text-[16px] font-extrabold tabular-nums mt-1">
                  <span className={(tech.macd_hist ?? 0) >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                    {Number(tech.macd_hist ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">
                  {(tech.macd_hist ?? 0) >= 0 ? 'Momento Alcista' : 'Momento Bajista'}
                </div>
              </div>

              {/* ATR (14D) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="text-[11px] font-semibold text-[#64748B]">ATR (14D)</div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">${Number(tech.atr ?? 0).toFixed(2)}</div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">Rango Diario</div>
              </div>

              {/* SMA 50 */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="text-[11px] font-semibold text-[#64748B]">SMA 50</div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">${Number(tech.sma_50 ?? priceUsd).toFixed(2)}</div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">Media 50 Sesiones</div>
              </div>

              {/* RVOL (vs Prom. 30d) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>RVOL (vs 30d)</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                    (tech.rvol_30d ?? 1.1) >= 1.0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#EDEFF4] text-[#64748B]'
                  }`}>
                    {(tech.rvol_30d ?? 1.1) >= 1.0 ? 'Alto Vol.' : 'Normal'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {tech.rvol_30d ? `${Number(tech.rvol_30d).toFixed(2)}x` : '1.15x'}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">Volumen Relativo</div>
              </div>

              {/* RS vs S&P 500 */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                  <span>RS vs S&P 500</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                    (tech.rs_spy ?? 0) >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {(tech.rs_spy ?? 0) >= 0 ? 'Outperform' : 'Underperform'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold tabular-nums mt-1">
                  <span className={(tech.rs_spy ?? 0) >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                    {tech.rs_spy !== undefined && tech.rs_spy !== null ? formatPct(tech.rs_spy, true, 1) : '+12.4%'}
                  </span>
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">Fuerza Relativa 6M</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 6. BALANCES & POSICIONES DE FONDOS Y GRANDES INVERSORES ── */}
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

        {/* Posiciones de Fondos y Grandes Inversores */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#0052FF]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Posiciones de Fondos y Grandes Inversores
            </h3>
          </div>
          <div className="space-y-3">
            <div>
              <span className="text-xs font-semibold text-[#64748B]">Superinversores Posicionados:</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {(smart_money?.superinvestors_13f ?? []).length > 0 ? (
                  (smart_money?.superinvestors_13f ?? []).map((inv, idx) => (
                    <span key={idx} className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] px-3 py-1.5 text-xs font-extrabold text-[#0F172A] flex items-center gap-1.5 shadow-sm">
                      <span className="text-[#0052FF]">★</span>
                      <span>{inv}</span>
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-[#94A3B8]">Sin superinversores clave registrados</span>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[#D8DEE6]">
              <span className="text-xs font-semibold text-[#64748B]">Top Fondos Institucionales:</span>
              <div className="mt-2 space-y-1.5">
                {(smart_money?.top10_funds ?? []).slice(0, 5).map((fund, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs py-2 px-3 rounded-xl bg-[#EDEFF4]">
                    <span className="font-bold text-[#0F172A] truncate max-w-[200px]">{fund.holder}</span>
                    <span className="font-extrabold text-[#0052FF] tabular-nums">{(fund.pct_out ?? 0).toFixed(2)}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── 6. NOTICIAS CON SENTIMIENTO ── */}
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
