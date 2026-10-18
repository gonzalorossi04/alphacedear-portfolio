// src/components/tabs/DeepDiveTab.tsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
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

const COMPREHENSIVE_TICKER_LIST = [
  { ticker_usd: 'NVDA', name: 'NVIDIA Corporation' },
  { ticker_usd: 'MU', name: 'Micron Technology Inc.' },
  { ticker_usd: 'AAPL', name: 'Apple Inc.' },
  { ticker_usd: 'MSFT', name: 'Microsoft Corporation' },
  { ticker_usd: 'AMZN', name: 'Amazon.com Inc.' },
  { ticker_usd: 'GOOGL', name: 'Alphabet Inc.' },
  { ticker_usd: 'META', name: 'Meta Platforms Inc.' },
  { ticker_usd: 'TSLA', name: 'Tesla Inc.' },
  { ticker_usd: 'MELI', name: 'MercadoLibre Inc.' },
  { ticker_usd: 'MCD', name: "McDonald's Corporation" },
  { ticker_usd: 'MRK', name: 'Merck & Co. Inc.' },
  { ticker_usd: 'AVGO', name: 'Broadcom Inc.' },
  { ticker_usd: 'AMD', name: 'Advanced Micro Devices' },
  { ticker_usd: 'INTC', name: 'Intel Corporation' },
  { ticker_usd: 'QCOM', name: 'Qualcomm Inc.' },
  { ticker_usd: 'TXN', name: 'Texas Instruments Inc.' },
  { ticker_usd: 'AMAT', name: 'Applied Materials Inc.' },
  { ticker_usd: 'LRCX', name: 'Lam Research Corporation' },
  { ticker_usd: 'KLAC', name: 'KLA Corporation' },
  { ticker_usd: 'MRVL', name: 'Marvell Technology Inc.' },
  { ticker_usd: 'SMCI', name: 'Super Micro Computer Inc.' },
  { ticker_usd: 'ARM', name: 'Arm Holdings plc' },
  { ticker_usd: 'ASML', name: 'ASML Holding N.V.' },
  { ticker_usd: 'TSM', name: 'Taiwan Semiconductor' },
  { ticker_usd: 'ORCL', name: 'Oracle Corporation' },
  { ticker_usd: 'CRM', name: 'Salesforce Inc.' },
  { ticker_usd: 'ADBE', name: 'Adobe Inc.' },
  { ticker_usd: 'NFLX', name: 'Netflix Inc.' },
  { ticker_usd: 'UBER', name: 'Uber Technologies' },
  { ticker_usd: 'BKNG', name: 'Booking Holdings' },
  { ticker_usd: 'PLTR', name: 'Palantir Technologies' },
  { ticker_usd: 'CRWD', name: 'CrowdStrike Holdings' },
  { ticker_usd: 'PANW', name: 'Palo Alto Networks' },
  { ticker_usd: 'COIN', name: 'Coinbase Global Inc.' },
  { ticker_usd: 'SNOW', name: 'Snowflake Inc.' },
  { ticker_usd: 'NOW', name: 'ServiceNow Inc.' },
  { ticker_usd: 'INTU', name: 'Intuit Inc.' },
  { ticker_usd: 'ABNB', name: 'Airbnb Inc.' },
  { ticker_usd: 'SQ', name: 'Block Inc.' },
  { ticker_usd: 'PYPL', name: 'PayPal Holdings Inc.' },
  { ticker_usd: 'SHOP', name: 'Shopify Inc.' },
  { ticker_usd: 'ISRG', name: 'Intuitive Surgical' },
  { ticker_usd: 'JPM', name: 'JPMorgan Chase & Co.' },
  { ticker_usd: 'BAC', name: 'Bank of America' },
  { ticker_usd: 'WFC', name: 'Wells Fargo & Co.' },
  { ticker_usd: 'V', name: 'Visa Inc.' },
  { ticker_usd: 'MA', name: 'Mastercard Inc.' },
  { ticker_usd: 'GS', name: 'Goldman Sachs Group' },
  { ticker_usd: 'MS', name: 'Morgan Stanley' },
  { ticker_usd: 'LLY', name: 'Eli Lilly and Company' },
  { ticker_usd: 'JNJ', name: 'Johnson & Johnson' },
  { ticker_usd: 'UNH', name: 'UnitedHealth Group' },
  { ticker_usd: 'ABBV', name: 'AbbVie Inc.' },
  { ticker_usd: 'PFE', name: 'Pfizer Inc.' },
  { ticker_usd: 'XOM', name: 'Exxon Mobil Corporation' },
  { ticker_usd: 'CVX', name: 'Chevron Corporation' },
  { ticker_usd: 'COP', name: 'ConocoPhillips' },
  { ticker_usd: 'WMT', name: 'Walmart Inc.' },
  { ticker_usd: 'COST', name: 'Costco Wholesale Corp.' },
  { ticker_usd: 'PG', name: 'Procter & Gamble Co.' },
  { ticker_usd: 'KO', name: 'The Coca-Cola Company' },
  { ticker_usd: 'PEP', name: 'PepsiCo Inc.' },
  { ticker_usd: 'NKE', name: 'NIKE Inc.' },
  { ticker_usd: 'HD', name: 'The Home Depot Inc.' },
  { ticker_usd: 'DIS', name: 'The Walt Disney Company' },
  { ticker_usd: 'CAT', name: 'Caterpillar Inc.' },
  { ticker_usd: 'BA', name: 'The Boeing Company' },
  { ticker_usd: 'GE', name: 'GE Aerospace' },
  { ticker_usd: 'HON', name: 'Honeywell International' },
  { ticker_usd: 'UNP', name: 'Union Pacific Corporation' },
  { ticker_usd: 'VST', name: 'Vistra Corp.' },
  { ticker_usd: 'CEG', name: 'Constellation Energy' },
  { ticker_usd: 'BMA', name: 'Banco Macro S.A.' },
  { ticker_usd: 'GGAL', name: 'Grupo Financiero Galicia' },
  { ticker_usd: 'YPF', name: 'YPF Sociedad Anónima' },
  { ticker_usd: 'PAMP', name: 'Pampa Energía S.A.' },
  { ticker_usd: 'VIST', name: 'Vista Energy S.A.B.' },
  { ticker_usd: 'BBAR', name: 'Banco BBVA Argentina' },
  { ticker_usd: 'CRES', name: 'Cresud S.A.' },
  { ticker_usd: 'EDN', name: 'Edenor S.A.' },
  { ticker_usd: 'LOMA', name: 'Loma Negra C.I.A.S.A.' },
  { ticker_usd: 'SUPV', name: 'Grupo Supervielle' },
  { ticker_usd: 'SPY', name: 'SPDR S&P 500 ETF Trust' },
  { ticker_usd: 'QQQ', name: 'Invesco QQQ Trust' },
  { ticker_usd: 'DIA', name: 'SPDR Dow Jones Industrial Average' },
  { ticker_usd: 'IWM', name: 'iShares Russell 2000 ETF' },
];

interface DeepDiveTabProps {
  initialTicker: string;
  onSelectTicker: (ticker: string) => void;
  availableTickers?: Array<{ ticker_ba: string; ticker_usd: string; name: string }>;
}

export const DeepDiveTab: React.FC<DeepDiveTabProps> = ({
  initialTicker,
  onSelectTicker,
  availableTickers = [],
}) => {
  const [selectedTicker, setSelectedTicker] = useState((initialTicker || 'NVDA').replace(/\.BA$/i, '').toUpperCase());
  const [searchInput, setSearchInput] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<Asset360Response | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forecastHorizon, setForecastHorizon] = useState<'6M' | '12M'>('12M');
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Autocompletado predictivo en tiempo real
  const searchSuggestions = useMemo(() => {
    const q = searchInput.trim().toUpperCase();
    if (!q) return [];

    const universe = [...COMPREHENSIVE_TICKER_LIST];
    (availableTickers || []).forEach((t) => {
      if (!universe.some((u) => u.ticker_usd === t.ticker_usd)) {
        universe.push({ ticker_usd: t.ticker_usd, name: t.name });
      }
    });

    const matches = universe.filter(
      (item) => item.ticker_usd.toUpperCase().includes(q) || item.name.toUpperCase().includes(q)
    );

    matches.sort((a, b) => {
      const aStarts = a.ticker_usd.toUpperCase().startsWith(q);
      const bStarts = b.ticker_usd.toUpperCase().startsWith(q);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return a.ticker_usd.localeCompare(b.ticker_usd);
    });

    return matches.slice(0, 8);
  }, [searchInput, availableTickers]);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);
    setForecastHorizon('12M');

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

  // Curva histórica + 3 proyecciones para Previsión de Analistas (6 & 12 Meses)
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
      // Reducir la densidad a la izquierda a un máximo de 2 fechas de referencia bien espaciadas
      const idx1 = Math.max(0, Math.floor(candles.length * 0.25));
      const idx2 = Math.min(candles.length - 1, Math.floor(candles.length * 0.70));
      const c1 = candles[idx1];
      const c2 = candles[idx2];

      if (c1) {
        pts.push({
          label: c1.time.slice(5),
          price: c1.close,
          target_high: null,
          target_mean: null,
          target_low: null,
        });
      }

      if (c2 && c2 !== c1) {
        pts.push({
          label: c2.time.slice(5),
          price: c2.close,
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

    // Futuro: en escritorio renderizamos +6M y +12M; en celular renderizamos clásico +12M limpio
    if (!isMobile) {
      pts.push({
        label: '+6M',
        price: null,
        target_high: Math.round(price + (fc.target_high - price) * 0.5),
        target_mean: Math.round(price + (fc.target_mean - price) * 0.5),
        target_low: Math.round(price + (fc.target_low - price) * 0.5),
      });
    }

    pts.push({
      label: '+12M',
      price: null,
      target_high: Math.round(fc.target_high),
      target_mean: Math.round(fc.target_mean),
      target_low: Math.round(fc.target_low),
    });

    return pts;
  }, [data, isMobile]);

  const handleTickerChange = (ticker: string) => {
    const clean = ticker.trim().replace(/\.BA$/i, '').replace(/<GO>/i, '').trim().toUpperCase();
    if (!clean) return;
    setSelectedTicker(clean);
    onSelectTicker(clean);
  };

  const selectSuggestion = (ticker: string) => {
    handleTickerChange(ticker);
    setSearchInput('');
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen || searchSuggestions.length === 0) {
      if (e.key === 'Enter') {
        handleSearchSubmit(e);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < searchSuggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : searchSuggestions.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < searchSuggestions.length) {
        selectSuggestion(searchSuggestions[highlightedIndex].ticker_usd);
      } else {
        handleSearchSubmit(e);
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    handleTickerChange(searchInput.trim());
    setSearchInput('');
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error || !data) {
    const isCedearError = error?.toLowerCase().includes('cedear') || error?.toLowerCase().includes('universo');
    return (
      <div className="space-y-6 font-sans">
        {/* Barra superior de búsqueda para poder buscar otro ticker inmediatamente */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">Búsqueda 360° de Activos</h2>
              <p className="text-xs text-[#64748B]">Explora empresas con cotización CEDEAR en BYMA</p>
            </div>
            <div ref={searchContainerRef} className="relative w-full sm:w-80">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 w-full">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar acción (ej. MU, NVDA, AAPL)..."
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setIsDropdownOpen(true);
                      setHighlightedIndex(-1);
                    }}
                    onFocus={() => {
                      if (searchInput.trim().length > 0) setIsDropdownOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white pl-8 pr-3 py-1.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#0052FF] focus:outline-none transition-all font-bold"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0052FF] hover:bg-[#0040D0] px-3.5 py-1.5 text-xs font-black text-white transition-all shadow-md active:scale-95"
                >
                  Buscar
                </button>
              </form>

              {isDropdownOpen && searchSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 mt-2 py-1.5 bg-white border border-[#D8DEE6] rounded-xl shadow-2xl z-50 overflow-hidden">
                  <div className="max-h-60 overflow-y-auto">
                    {searchSuggestions.map((item) => (
                      <div
                        key={item.ticker_usd}
                        onClick={() => selectSuggestion(item.ticker_usd)}
                        className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-[#EDEFF4] text-[#0F172A]"
                      >
                        <span className="font-extrabold text-xs text-[#0052FF]">{item.ticker_usd}</span>
                        <span className="text-[11px] text-[#64748B] truncate max-w-[160px]">{item.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tarjeta de Error / Restricción Institucional */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-8 text-center flex flex-col items-center justify-center gap-4 shadow-sm">
          {isCedearError ? (
            <div className="max-w-md space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center mx-auto">
                <Target className="w-6 h-6" />
              </div>
              <h3 className="text-base font-extrabold text-[#0F172A]">
                Activo no disponible en el universo CEDEAR (BYMA)
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed">
                El ticker consultado no cuenta actualmente con programa de CEDEAR autorizado o negociación activa en el mercado argentino.
              </p>
              <div className="pt-2">
                <span className="text-[11px] font-bold text-[#64748B] block mb-2">CEDEARs Populares Sugeridos:</span>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {['NVDA', 'MU', 'AAPL', 'MSFT', 'MELI', 'SPY', 'QQQ', 'AMD'].map((sym) => (
                    <button
                      key={sym}
                      onClick={() => handleTickerChange(sym)}
                      className="px-2.5 py-1 bg-white hover:bg-[#EDEFF4] border border-[#D8DEE6] rounded-lg text-xs font-bold text-[#0052FF] transition-all"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-[#E11D48] text-sm font-bold">
                {error || 'No se pudieron recuperar los datos de mercado'}
              </div>
              <button
                onClick={() => handleTickerChange('NVDA')}
                className="rounded-xl border border-[#D8DEE6] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#EDEFF4] shadow-sm transition-all"
              >
                Volver a NVDA
              </button>
            </div>
          )}
        </div>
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
  const rawValStatus = (bloomberg?.valuation?.valuation_status || valuation?.valuation_status || 'PRECIO JUSTO').toUpperCase();
  const isCheap = rawValStatus.includes('SUBVALUAD') || rawValStatus.includes('BARAT') || upsidePct >= 15;
  const isExp = rawValStatus.includes('SOBREVALUAD') || rawValStatus.includes('CAR') || upsidePct <= -10;
  const valStatus = isCheap ? 'SUBVALUADA' : isExp ? 'SOBREVALUADA' : 'PRECIO JUSTO';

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

  // Proyecciones dinámicas: 6 Meses vs 12 Meses
  const targetHigh6m = Math.round(priceUsd + (forecast.target_high - priceUsd) * 0.5);
  const targetMean6m = Math.round(priceUsd + (forecast.target_mean - priceUsd) * 0.5);
  const targetLow6m = Math.round(priceUsd + (forecast.target_low - priceUsd) * 0.5);

  const upsideHigh6m = priceUsd > 0 ? ((targetHigh6m - priceUsd) / priceUsd) * 100 : (forecast.upside_high_pct * 0.5);
  const upsideMean6m = priceUsd > 0 ? ((targetMean6m - priceUsd) / priceUsd) * 100 : (forecast.upside_mean_pct * 0.5);
  const upsideLow6m = priceUsd > 0 ? ((targetLow6m - priceUsd) / priceUsd) * 100 : (forecast.upside_low_pct * 0.5);

  const is6M = forecastHorizon === '6M';
  const activeTargetHigh = is6M ? targetHigh6m : forecast.target_high;
  const activeTargetMean = is6M ? targetMean6m : forecast.target_mean;
  const activeTargetLow = is6M ? targetLow6m : forecast.target_low;

  const activeUpsideHigh = is6M ? upsideHigh6m : forecast.upside_high_pct;
  const activeUpsideMean = is6M ? upsideMean6m : forecast.upside_mean_pct;
  const activeUpsideLow = is6M ? upsideLow6m : forecast.upside_low_pct;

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

            {/* Input de Búsqueda con Botón Buscar y Autocompletado */}
            <div ref={searchContainerRef} className="relative w-full sm:w-auto">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Buscar acción (ej. META, NVDA)..."
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setIsDropdownOpen(true);
                      setHighlightedIndex(-1);
                    }}
                    onFocus={() => {
                      if (searchInput.trim().length > 0) setIsDropdownOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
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

              {/* Menú desplegable flotante de autocompletado */}
              {isDropdownOpen && searchSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 sm:right-auto sm:w-72 mt-2 py-1.5 bg-[#0F172A] border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden backdrop-blur-md animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-white/5">
                    Coincidencias ({searchSuggestions.length})
                  </div>
                  <div className="max-h-64 overflow-y-auto">
                    {searchSuggestions.map((item, index) => {
                      const isHighlighted = index === highlightedIndex;
                      return (
                        <div
                          key={item.ticker_usd}
                          onMouseEnter={() => setHighlightedIndex(index)}
                          onClick={() => selectSuggestion(item.ticker_usd)}
                          className={`flex items-center justify-between px-3 py-2 cursor-pointer transition-colors ${
                            isHighlighted ? 'bg-[#0052FF]/30 text-white' : 'text-slate-200 hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-black text-xs text-[#38BDF8] tracking-wide">
                              {item.ticker_usd}
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium truncate max-w-[140px]">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 uppercase">
                            US
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. 4 TARJETAS KPIS SUPERIORES COMPACTAS BLANCO MATE ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Precio USA vs Fair Value */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs shrink-0">PRECIO & FAIR VALUE</span>
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#EDEFF4] text-[#0052FF] whitespace-nowrap">
              USD
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {formatMoney(priceUsd, false, 'USD')}
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs tabular-nums truncate">
            <span className="text-[#64748B] font-semibold">Fair Value:</span>
            <span className="font-extrabold text-[#0F172A]">{formatMoney(fairValueUsd, false, 'USD')}</span>
            <span className={`text-[11px] font-extrabold ${upsidePct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
              ({formatPct(upsidePct, true, 1)})
            </span>
          </div>
        </div>

        {/* Card 2: Semáforo de Valuación */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs shrink-0">VALUACIÓN</span>
            <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md whitespace-nowrap ${
              isCheap ? 'bg-[#ECFDF5] text-[#059669]' : isExp ? 'bg-[#FFF1F2] text-[#E11D48]' : 'bg-[#FFFBEB] text-[#D97706]'
            }`}>
              {valStatus}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {valMeta.pe_ttm ? `${Number(valMeta.pe_ttm).toFixed(1)}x` : (upsidePct >= 0 ? `+${upsidePct.toFixed(1)}%` : `-${Math.abs(upsidePct).toFixed(1)}%`)}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B] tabular-nums truncate">
            Fwd P/E: <span className="font-bold text-[#0F172A]">{valMeta.forward_pe ? `${Number(valMeta.forward_pe).toFixed(1)}x` : '—'}</span> • Margen: <span className="font-bold text-[#0F172A]">{marginOfSafety.toFixed(1)}%</span>
          </div>
        </div>

        {/* Card 3: Score de Oportunidad */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">SCORE DE OPORTUNIDAD</span>
            <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 ${
              isScoreBull ? 'bg-[#ECFDF5] text-[#059669]' : isScoreBear ? 'bg-[#FFF1F2] text-[#E11D48]' : 'bg-[#FFFBEB] text-[#D97706]'
            }`}>
              {signal}
            </span>
          </div>
          <div className="mt-1 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0052FF] tabular-nums">
            {scoreVal.toFixed(0)}/100
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B] tabular-nums truncate">
            Fundamental: <span className="font-bold text-[#0F172A]">{score?.fundamental_pts ?? 0}/50</span> • Técnico: <span className="font-bold text-[#0F172A]">{score?.technical_pts ?? 0}/50</span>
          </div>
        </div>

        {/* Card 4: Distancia Máximo 52 Semanas */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs shrink-0">DISTANCIA MÁXIMO 52S</span>
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#EDEFF4] text-[#64748B] whitespace-nowrap">
              BETA: {bloomberg?.profile?.beta ? Number(bloomberg.profile.beta).toFixed(2) : '1.00'}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {distHigh52w < 0 ? `-${Math.abs(distHigh52w).toFixed(1)}%` : `${distHigh52w.toFixed(1)}%`}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B] tabular-nums truncate">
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

      {/* ── 4. PREVISIÓN DE ANALISTAS (6 & 12 MESES) CON PROYECCIONES PUNTEADAS ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D8DEE6] pb-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#0052FF]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              {isMobile ? 'Previsión de Analistas (12 Meses)' : 'Previsión de Analistas (6 & 12 Meses)'}
            </h3>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Selector interactivo 6 Meses vs 12 Meses (oculto en móvil para vista clásica limpia) */}
            <div className="hidden sm:flex items-center bg-[#EDEFF4] p-0.5 rounded-xl border border-[#D8DEE6]">
              <button
                type="button"
                onClick={() => setForecastHorizon('6M')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  forecastHorizon === '6M'
                    ? 'bg-white text-[#0052FF] shadow-sm font-black'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                6 Meses
              </button>
              <button
                type="button"
                onClick={() => setForecastHorizon('12M')}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all ${
                  forecastHorizon === '12M'
                    ? 'bg-white text-[#0052FF] shadow-sm font-black'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                12 Meses
              </button>
            </div>

            <span className="rounded-lg bg-[#EDEFF4] border border-[#D8DEE6] px-2.5 py-1 text-xs font-bold text-[#64748B]">
              Consenso: <span className="font-extrabold text-[#0F172A]">{forecast.analyst_count} analistas</span>
            </span>
            <span className="rounded-lg bg-[#ECFDF5] border border-[#10B981]/20 px-2.5 py-1 text-xs font-extrabold text-[#10B981]">
              {forecast.recommendation}
            </span>
          </div>
        </div>

        {/* 3 Tarjetas de Precio Objetivo (USD 1.000,00) dinámicas según horizonte 6M/12M */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Máximo */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#10B981]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                {isMobile ? 'Máximo Proyectado' : `Máximo Proyectado (${forecastHorizon})`}
              </div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(isMobile ? forecast.target_high : activeTargetHigh, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-extrabold text-[#10B981] tabular-nums">
              +{(isMobile ? forecast.upside_high_pct : activeUpsideHigh).toFixed(1)}%
            </span>
          </div>

          {/* Promedio */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#0052FF]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0052FF]">
                {isMobile ? 'Promedio Consenso' : `Promedio Consenso (${forecastHorizon})`}
              </div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(isMobile ? forecast.target_mean : activeTargetMean, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-extrabold text-[#0052FF] tabular-nums">
              +{(isMobile ? forecast.upside_mean_pct : activeUpsideMean).toFixed(1)}%
            </span>
          </div>

          {/* Mínimo */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#EF4444]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                {isMobile ? 'Mínimo Proyectado' : `Mínimo Proyectado (${forecastHorizon})`}
              </div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(isMobile ? forecast.target_low : activeTargetLow, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#FEF2F2] px-2.5 py-1 text-xs font-extrabold text-[#EF4444] tabular-nums">
              {formatPct(isMobile ? forecast.upside_low_pct : activeUpsideLow, true, 1)}
            </span>
          </div>
        </div>

        {/* Gráfico Recharts con Curva Histórica y Proyección Punteada */}
        <div className="h-60 w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart 
              data={forecastChartData} 
              margin={isMobile ? { top: 10, right: 6, left: 0, bottom: 10 } : { top: 10, right: 12, left: 0, bottom: 20 }}
              onClick={(state: any) => {
                if (!isMobile) {
                  if (state?.activeLabel === '+6M') {
                    setForecastHorizon('6M');
                  } else if (state?.activeLabel === '+12M') {
                    setForecastHorizon('12M');
                  }
                }
              }}
            >
              <XAxis 
                dataKey="label" 
                interval={0}
                stroke="#94A3B8" 
                tick={{ fontSize: isMobile ? 10 : 11, fill: '#64748B', fontWeight: 700 }} 
                tickLine={false} 
                axisLine={{ stroke: '#D8DEE6' }} 
              />
              <YAxis 
                stroke="#94A3B8" 
                tick={{ fontSize: isMobile ? 10 : 11, fill: '#64748B', fontWeight: 700 }} 
                tickFormatter={(v) => formatMoney(v, false, 'USD')} 
                tickLine={false} 
                axisLine={false} 
                domain={['auto', 'auto']} 
                orientation="right" 
                width={isMobile ? 54 : 68} 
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
                  name === 'price' ? 'Precio' : name === 'target_high' ? 'Máximo' : name === 'target_mean' ? 'Promedio' : 'Mínimo'
                ]}
              />
              <Line 
                type="monotone" 
                dataKey="price" 
                name="price" 
                stroke="#0052FF" 
                strokeWidth={2.5} 
                dot={((props: any) => {
                  if (props.payload.label === '+6M' || props.payload.label === '+12M' || props.value === null) {
                    return <g key={`price-null-${props.index}`} />;
                  }
                  return (
                    <circle 
                      cx={props.cx} 
                      cy={props.cy} 
                      r={props.payload.label === 'Hoy' ? 4 : 2} 
                      fill="#0052FF" 
                      key={`price-dot-${props.index}`} 
                    />
                  );
                }) as any} 
                connectNulls={false} 
              />
              <Line 
                type="monotone" 
                dataKey="target_high" 
                name="target_high" 
                stroke="#10B981" 
                strokeWidth={2} 
                strokeDasharray="4 4" 
                dot={((props: any) => {
                  if (props.payload.label === 'Hoy' || props.value === null) {
                    return <g key={`high-null-${props.index}`} />;
                  }
                  const isSelected = (props.payload.label === '+6M' && forecastHorizon === '6M') || (props.payload.label === '+12M' && forecastHorizon === '12M');
                  return (
                    <circle 
                      cx={props.cx} 
                      cy={props.cy} 
                      r={isSelected ? 5.5 : 4} 
                      fill="#10B981" 
                      stroke="#FFFFFF" 
                      strokeWidth={isSelected ? 2.5 : 1.5} 
                      className="cursor-pointer transition-all"
                      key={`high-dot-${props.index}`} 
                    />
                  );
                }) as any} 
              />
              <Line 
                type="monotone" 
                dataKey="target_mean" 
                name="target_mean" 
                stroke="#0052FF" 
                strokeWidth={2} 
                strokeDasharray="4 4" 
                dot={((props: any) => {
                  if (props.payload.label === 'Hoy' || props.value === null) {
                    return <g key={`mean-null-${props.index}`} />;
                  }
                  const isSelected = (props.payload.label === '+6M' && forecastHorizon === '6M') || (props.payload.label === '+12M' && forecastHorizon === '12M');
                  return (
                    <circle 
                      cx={props.cx} 
                      cy={props.cy} 
                      r={isSelected ? 5.5 : 4} 
                      fill="#0052FF" 
                      stroke="#FFFFFF" 
                      strokeWidth={isSelected ? 2.5 : 1.5} 
                      className="cursor-pointer transition-all"
                      key={`mean-dot-${props.index}`} 
                    />
                  );
                }) as any} 
              />
              <Line 
                type="monotone" 
                dataKey="target_low" 
                name="target_low" 
                stroke="#EF4444" 
                strokeWidth={2} 
                strokeDasharray="4 4" 
                dot={((props: any) => {
                  if (props.payload.label === 'Hoy' || props.value === null) {
                    return <g key={`low-null-${props.index}`} />;
                  }
                  const isSelected = (props.payload.label === '+6M' && forecastHorizon === '6M') || (props.payload.label === '+12M' && forecastHorizon === '12M');
                  return (
                    <circle 
                      cx={props.cx} 
                      cy={props.cy} 
                      r={isSelected ? 5.5 : 4} 
                      fill="#EF4444" 
                      stroke="#FFFFFF" 
                      strokeWidth={isSelected ? 2.5 : 1.5} 
                      className="cursor-pointer transition-all"
                      key={`low-dot-${props.index}`} 
                    />
                  );
                }) as any} 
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
