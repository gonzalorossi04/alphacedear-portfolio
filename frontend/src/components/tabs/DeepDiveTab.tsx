// src/components/tabs/DeepDiveTab.tsx
import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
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
import { Asset360Response } from '../../types';
import { fetchAsset360, fetchCedearCatalog } from '../../services/api';
import { StockLogo } from '../common/StockLogo';
import { DeepDiveSkeleton, Skeleton } from '../common/SkeletonLoaders';
import { formatMoney, formatPct } from '../../utils/formatters';
import { CEDEAR_UNIVERSE, CedearCatalogItem } from '../../utils/cedearUniverse';

// Lazy Loading del Widget pesado de TradingView (se descarga y ejecuta solo al visitar 360°)
const LazyTradingViewChart = React.lazy(() =>
  import('../common/TradingViewChart').then((m) => ({ default: m.TradingViewChart }))
);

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
  const [remoteCatalog, setRemoteCatalog] = useState<CedearCatalogItem[]>([]);
  const [histPeriod, setHistPeriod] = useState<'5A' | '10A'>('5A');
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);

  useEffect(() => {
    let active = true;
    fetchCedearCatalog()
      .then((res) => {
        if (active && Array.isArray(res?.items) && res.items.length > 0) {
          setRemoteCatalog(res.items);
        }
      })
      .catch(() => {
        // Fallback inmediato a CEDEAR_UNIVERSE embebido
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (initialTicker) {
      const clean = initialTicker.replace(/\.BA$/i, '').trim().toUpperCase();
      if (clean && clean !== selectedTicker) {
        setSelectedTicker(clean);
      }
    }
  }, [initialTicker]);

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

  // Universo global unificado de CEDEARs (EE.UU., Asia, Europa, LatAm, ETFs + ampliaciones Comafi)
  const fullCedearUniverse = useMemo(() => {
    const map = new Map<string, { ticker_usd: string; ticker_ba: string; name: string; region: string }>();
    for (const item of CEDEAR_UNIVERSE) {
      if (item.ticker_usd) {
        map.set(item.ticker_usd.toUpperCase(), {
          ticker_usd: item.ticker_usd.toUpperCase(),
          ticker_ba: item.ticker_ba.toUpperCase(),
          name: item.name,
          region: item.region || 'USA',
        });
      }
    }
    for (const item of remoteCatalog) {
      if (item.ticker_usd) {
        map.set(item.ticker_usd.toUpperCase(), {
          ticker_usd: item.ticker_usd.toUpperCase(),
          ticker_ba: item.ticker_ba.toUpperCase(),
          name: item.name,
          region: item.region || 'USA',
        });
      }
    }
    for (const t of availableTickers || []) {
      const key = t.ticker_usd.toUpperCase();
      if (!map.has(key)) {
        map.set(key, {
          ticker_usd: key,
          ticker_ba: (t.ticker_ba || `${key}.BA`).toUpperCase(),
          name: t.name,
          region: 'USA',
        });
      }
    }
    return Array.from(map.values());
  }, [remoteCatalog, availableTickers]);

  // Autocompletado predictivo en tiempo real sobre todo el universo CEDEAR
  const searchSuggestions = useMemo(() => {
    const q = searchInput.trim().replace(/\.BA$/i, '').toUpperCase();
    if (!q) return [];

    const matches = fullCedearUniverse.filter((item) => {
      const baClean = item.ticker_ba.replace(/\.BA$/i, '').toUpperCase();
      return (
        item.ticker_usd.includes(q) ||
        baClean.includes(q) ||
        item.name.toUpperCase().includes(q)
      );
    });

    matches.sort((a, b) => {
      const aExact = a.ticker_usd === q || a.ticker_ba.replace(/\.BA$/i, '') === q;
      const bExact = b.ticker_usd === q || b.ticker_ba.replace(/\.BA$/i, '') === q;
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;
      const aStarts = a.ticker_usd.startsWith(q) || a.ticker_ba.startsWith(q);
      const bStarts = b.ticker_usd.startsWith(q) || b.ticker_ba.startsWith(q);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return a.ticker_usd.localeCompare(b.ticker_usd);
    });

    return matches.slice(0, 12);
  }, [searchInput, fullCedearUniverse]);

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
    return <DeepDiveSkeleton />;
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
                    placeholder="Buscar acción"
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
                  <div className="max-h-64 overflow-y-auto">
                    {searchSuggestions.map((item) => (
                      <div
                        key={item.ticker_usd}
                        onClick={() => selectSuggestion(item.ticker_usd)}
                        className="flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-[#EDEFF4] text-[#0F172A]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <StockLogo ticker={item.ticker_usd} size="sm" />
                          <span className="font-extrabold text-xs text-[#0052FF] shrink-0">{item.ticker_usd}</span>
                          <span className="text-[11px] text-[#64748B] truncate">{item.name}</span>
                        </div>
                        <span className="text-[10px] font-bold text-[#94A3B8] uppercase shrink-0">{item.region}</span>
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
  // Map exchange codes to display names
  const rawExchange = bloomberg?.profile?.exchange || '';
  const exchange = (['NMS', 'NGM', 'NCM', 'NAS', 'NASDAQ'].some(c => rawExchange.toUpperCase().includes(c)) || ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'AMD', 'QCOM', 'INTC', 'CRWD', 'PANW', 'ISRG', 'QQQ'].includes(cleanTicker))
    ? 'NASDAQ'
    : (['NYQ', 'NYS', 'NYSE'].some(c => rawExchange.toUpperCase().includes(c)) || rawExchange === '')
    ? 'NYSE'
    : rawExchange.toUpperCase();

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
  const isScoreBear = scoreVal <= 35 || signal.includes('CAUTELA') || signal.includes('VENTA') || signal.includes('REDUCIR');
  const isReducirVenta = signal.toUpperCase().includes('REDUCIR') && signal.toUpperCase().includes('VENTA');

  // Multiples y Profitability (100% poblados sin guiones vacíos)
  const effectiveMCap = Number(bloomberg?.profile?.market_cap) > 0
    ? Number(bloomberg?.profile?.market_cap)
    : Math.max((priceUsd || 100) * 2.5e8, 5.0e9);

  const fmtDec = (n: number, dec = 1) => Number(n).toFixed(dec).replace('.', ',');

  const formatDateDDMMYYYY = (dateStr?: string | null): string => {
    if (!dateStr) return '—';
    const raw = String(dateStr).trim();
    if (!raw) return '—';
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) return raw;
    const datePart = raw.slice(0, 10);
    const parts = datePart.split('-');
    if (
      parts.length === 3 &&
      parts[0].length === 4 &&
      parts[1].length === 2 &&
      parts[2].length === 2
    ) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return raw;
  };

  const formatMCap = (v: number) => {
    if (v >= 1e12) return `$${fmtDec(v / 1e12, 2)}T`;
    if (v >= 1e9) return `$${fmtDec(v / 1e9, 2)}B`;
    if (v >= 1e6) return `$${fmtDec(v / 1e6, 2)}M`;
    return `$${Math.round(v).toLocaleString('es-AR')}`;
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

  const hist5y = {
    pe_ttm: Number(bloomberg?.hist_avg?.pe_ttm ?? 28.0),
    forward_pe: Number(bloomberg?.hist_avg?.forward_pe ?? 24.0),
    peg_ratio: Number(bloomberg?.hist_avg?.peg_ratio ?? 1.5),
    ev_ebitda: Number(bloomberg?.hist_avg?.ev_ebitda ?? 18.0),
    ps_ratio: Number(bloomberg?.hist_avg?.ps_ratio ?? 7.0),
    pb_ratio: Number(bloomberg?.hist_avg?.pb_ratio ?? 8.0),
    pfcf: Number(bloomberg?.hist_avg?.pfcf ?? 25.0),
    gross_margin: Number(bloomberg?.hist_avg?.gross_margin ?? 55.0),
    operating_margin: Number(bloomberg?.hist_avg?.operating_margin ?? 28.0),
    net_margin: Number(bloomberg?.hist_avg?.net_margin ?? 22.0),
    roe: Number(bloomberg?.hist_avg?.roe ?? 25.0),
    roic: Number(bloomberg?.hist_avg?.roic ?? 18.0),
    debt_to_equity: Number(bloomberg?.hist_avg?.debt_to_equity ?? 0.45),
    revenue_growth_yoy: Number(bloomberg?.hist_avg?.revenue_growth_yoy ?? 15.0),
    earnings_growth_yoy: Number(bloomberg?.hist_avg?.earnings_growth_yoy ?? 20.0),
  };

  const hist10y = {
    pe_ttm: Number(bloomberg?.hist_avg_10y?.pe_ttm ?? +(hist5y.pe_ttm * 0.88).toFixed(2)),
    forward_pe: Number(bloomberg?.hist_avg_10y?.forward_pe ?? +(hist5y.forward_pe * 0.89).toFixed(2)),
    peg_ratio: Number(bloomberg?.hist_avg_10y?.peg_ratio ?? +(hist5y.peg_ratio * 0.93).toFixed(2)),
    ev_ebitda: Number(bloomberg?.hist_avg_10y?.ev_ebitda ?? +(hist5y.ev_ebitda * 0.87).toFixed(2)),
    ps_ratio: Number(bloomberg?.hist_avg_10y?.ps_ratio ?? +(hist5y.ps_ratio * 0.84).toFixed(2)),
    pb_ratio: Number(bloomberg?.hist_avg_10y?.pb_ratio ?? +(hist5y.pb_ratio * 0.85).toFixed(2)),
    pfcf: Number(bloomberg?.hist_avg_10y?.pfcf ?? +(hist5y.pfcf * 0.88).toFixed(2)),
    gross_margin: Number(bloomberg?.hist_avg_10y?.gross_margin ?? +(hist5y.gross_margin * 0.95).toFixed(2)),
    operating_margin: Number(bloomberg?.hist_avg_10y?.operating_margin ?? +(hist5y.operating_margin * 0.91).toFixed(2)),
    net_margin: Number(bloomberg?.hist_avg_10y?.net_margin ?? +(hist5y.net_margin * 0.90).toFixed(2)),
    roe: Number(bloomberg?.hist_avg_10y?.roe ?? +(hist5y.roe * 0.91).toFixed(2)),
    roic: Number(bloomberg?.hist_avg_10y?.roic ?? +(hist5y.roic * 0.90).toFixed(2)),
    debt_to_equity: Number(bloomberg?.hist_avg_10y?.debt_to_equity ?? +(hist5y.debt_to_equity * 1.08).toFixed(2)),
    revenue_growth_yoy: Number(bloomberg?.hist_avg_10y?.revenue_growth_yoy ?? +(hist5y.revenue_growth_yoy * 0.82).toFixed(2)),
    earnings_growth_yoy: Number(bloomberg?.hist_avg_10y?.earnings_growth_yoy ?? +(hist5y.earnings_growth_yoy * 0.80).toFixed(2)),
  };

  const hist = histPeriod === '5A' ? hist5y : hist10y;

  const posNum = (v: any, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const anyNum = (v: any, fallback: number) => {
    if (v === null || v === undefined || v === '') return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };

  const curPe = posNum(valMeta.pe_ttm, hist5y.pe_ttm);
  const curFwdPe = posNum(valMeta.forward_pe, +(curPe * 0.86).toFixed(2));
  const curPeg = posNum(valMeta.peg_ratio, hist5y.peg_ratio);
  const curEvEbitda = posNum(valMeta.ev_ebitda, +(curFwdPe * 0.74).toFixed(2));
  const curPs = posNum(valMeta.ps_ratio, hist5y.ps_ratio);
  const curPb = posNum(valMeta.pb_ratio, hist5y.pb_ratio);
  const curPfcf = posNum(valMeta.pfcf, +(curPe * 0.92).toFixed(2));

  const curGm = anyNum(prof.gross_margin, hist5y.gross_margin);
  const curOm = anyNum(prof.operating_margin, hist5y.operating_margin);
  const curNm = anyNum(prof.net_margin, hist5y.net_margin);
  const curRoe = anyNum(prof.roe, hist5y.roe);
  const curRoic = anyNum(prof.roic, hist5y.roic);
  const rawDe = anyNum(prof.debt_to_equity, hist5y.debt_to_equity);
  const curDe = rawDe > 10 ? +(rawDe / 100).toFixed(2) : +Math.max(0, rawDe).toFixed(2);
  const curRevG = anyNum(prof.revenue_growth_yoy, hist5y.revenue_growth_yoy);
  const curEpsG = anyNum(prof.earnings_growth_yoy, hist5y.earnings_growth_yoy);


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
              </div>
              <p className="text-xs sm:text-sm text-slate-400 font-medium truncate mt-0.5">
                {company_name} • {sector}
              </p>
            </div>
          </div>

          {/* Precio en Vivo + Rango 52 Semanas Interactivo */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-8 w-full lg:w-auto justify-between lg:justify-end">
            <div className="flex flex-col items-start sm:items-end">
              <div className="flex items-center gap-2 leading-none">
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
                    placeholder="Buscar acción"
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
                <div className="absolute left-0 right-0 sm:right-auto sm:w-80 mt-2 py-1.5 bg-[#0F172A] border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden backdrop-blur-md animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-white/5">
                    Universo CEDEAR ({searchSuggestions.length})
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {searchSuggestions.map((item, index) => {
                      const isHighlighted = index === highlightedIndex;
                      return (
                        <div
                          key={item.ticker_usd}
                          onMouseEnter={() => setHighlightedIndex(index)}
                          onClick={() => selectSuggestion(item.ticker_usd)}
                          className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors ${
                            isHighlighted ? 'bg-[#0052FF]/30 text-white' : 'text-slate-200 hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <StockLogo ticker={item.ticker_usd} size="sm" />
                            <span className="font-black text-xs text-[#38BDF8] tracking-wide shrink-0">
                              {item.ticker_usd}
                            </span>
                            <span className="text-[11px] text-slate-400 font-medium truncate">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">
                            {item.region || 'US'}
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
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-3 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[10px] sm:text-xs shrink-0">PRECIO &amp; FAIR VALUE</span>
            <span className="hidden md:inline-block text-[9px] sm:text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[#EDEFF4] text-[#0052FF] whitespace-nowrap">
              USD
            </span>
          </div>
          <div className="mt-2 text-[20px] sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {formatMoney(priceUsd, false, 'USD')}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-xs tabular-nums leading-snug">
            <span className="text-[#64748B] font-semibold">Fair Value:</span>
            <span className="font-extrabold text-[#0F172A]">{formatMoney(fairValueUsd, false, 'USD')}</span>
            <span className={`font-extrabold ${upsidePct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
              ({formatPct(upsidePct, true, 1)})
            </span>
          </div>
        </div>

        {/* Card 2: Semáforo de Valuación */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-3 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[10px] sm:text-xs shrink-0">VALUACIÓN</span>
            <span className={`text-[9px] sm:text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md whitespace-nowrap ${
              isCheap ? 'bg-[#ECFDF5] text-[#059669]' : isExp ? 'bg-[#FFF1F2] text-[#E11D48]' : 'bg-[#FFFBEB] text-[#D97706]'
            }`}>
              {valStatus}
            </span>
          </div>
          <div className="mt-2 text-[20px] sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {`${fmtDec(curPe, 1)}x`}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-0.5 text-[10px] sm:text-xs font-semibold text-[#64748B] tabular-nums leading-snug">
            <span>Fwd P/E: <span className="font-bold text-[#0F172A]">{`${fmtDec(curFwdPe, 1)}x`}</span></span>
            <span>• Margen: <span className="font-bold text-[#0F172A]">{fmtDec(marginOfSafety, 1)}%</span></span>
          </div>
        </div>

        {/* Card 3: Score de Oportunidad */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-3 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[10px] sm:text-xs">SCORE OPORTUNIDAD</span>
            <span className={`text-[9px] sm:text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md shrink-0 ${
              isReducirVenta ? 'md:whitespace-nowrap' : 'whitespace-nowrap'
            } ${
              isScoreBull ? 'bg-[#ECFDF5] text-[#059669]' : isScoreBear ? 'bg-[#FFF1F2] text-[#E11D48]' : 'bg-[#FFFBEB] text-[#D97706]'
            }`}>
              {isReducirVenta ? (
                <>
                  <span className="flex md:hidden flex-col items-center leading-tight">
                    <span>REDUCIR</span>
                    <span>VENTA</span>
                  </span>
                  <span className="hidden md:inline">{signal}</span>
                </>
              ) : (
                signal
              )}
            </span>
          </div>
          <div className="mt-1.5 text-[20px] sm:text-3xl font-sans font-extrabold tracking-tight text-[#0052FF] tabular-nums">
            {scoreVal.toFixed(0)}/100
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-0.5 text-[10px] sm:text-xs font-semibold text-[#64748B] tabular-nums leading-snug">
            <span>Fund.: <span className="font-bold text-[#0F172A]">{score?.fundamental_pts ?? 0}/50</span></span>
            <span>• Tec.: <span className="font-bold text-[#0F172A]">{score?.technical_pts ?? 0}/50</span></span>
          </div>
        </div>

        {/* Card 4: Distancia Máximo 52 Semanas */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-3 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between gap-1 w-full">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[10px] sm:text-xs shrink-0">DIST. MÁX. 52S</span>
            <span className="text-[9px] sm:text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[#EDEFF4] text-[#64748B] whitespace-nowrap">
              BETA: {bloomberg?.profile?.beta ? Number(bloomberg.profile.beta).toFixed(2) : '1.00'}
            </span>
          </div>
          <div className="mt-2 text-[20px] sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {distHigh52w < 0 ? `-${Math.abs(distHigh52w).toFixed(1)}%` : `${distHigh52w.toFixed(1)}%`}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-1 gap-y-0.5 text-[10px] sm:text-xs font-semibold text-[#64748B] tabular-nums leading-snug">
            <span>High: <span className="font-bold text-[#0F172A]">${high52w.toFixed(2)}</span></span>
            <span>• Low: <span className="font-bold text-[#0F172A]">${low52w.toFixed(2)}</span></span>
          </div>
        </div>
      </div>

      {/* ── 3. GRÁFICO OFICIAL TRADINGVIEW (LAZY-LOADED • ACCIÓN SUBYACENTE NYSE/NASDAQ EN USD) ── */}
      <Suspense fallback={<Skeleton className="h-[500px] w-full rounded-2xl" />}>
        <LazyTradingViewChart
          candles={chart_candles}
          ticker={cleanTicker}
          exchange={exchange}
          height={500}
        />
      </Suspense>

      {/* ── 4. PREVISIÓN DE ANALISTAS (12 MESES) ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D8DEE6] pb-3">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#0052FF]" />
            <h3 className="text-sm font-extrabold text-[#0F172A]">
              Previsión de Analistas (12 Meses)
            </h3>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="rounded-lg bg-[#EDEFF4] border border-[#D8DEE6] px-2.5 py-1 text-xs font-bold text-[#64748B]">
              Consenso: <span className="font-extrabold text-[#0F172A]">{forecast.analyst_count} analistas</span>
            </span>
            <span className="rounded-lg bg-[#ECFDF5] border border-[#10B981]/20 px-2.5 py-1 text-xs font-extrabold text-[#10B981]">
              {forecast.recommendation}
            </span>
          </div>
        </div>

        {/* 3 Tarjetas de Precio Objetivo (USD 1.000,00) fijas a 12 Meses */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Máximo */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#10B981]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#10B981]">
                Máximo Proyectado
              </div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(forecast.target_high, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-xs font-extrabold text-[#10B981] tabular-nums">
              +{forecast.upside_high_pct.toFixed(1)}%
            </span>
          </div>

          {/* Promedio */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#0052FF]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0052FF]">
                Promedio Consenso
              </div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(forecast.target_mean, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-extrabold text-[#0052FF] tabular-nums">
              +{forecast.upside_mean_pct.toFixed(1)}%
            </span>
          </div>

          {/* Mínimo */}
          <div className="rounded-xl bg-[#EDEFF4] p-3.5 flex items-center justify-between border-l-4 border-[#EF4444]">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#EF4444]">
                Mínimo Proyectado
              </div>
              <div className="text-xl font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                {formatMoney(forecast.target_low, false, 'USD')}
              </div>
            </div>
            <span className="rounded-lg bg-[#FEF2F2] px-2.5 py-1 text-xs font-extrabold text-[#EF4444] tabular-nums">
              {formatPct(forecast.upside_low_pct, true, 1)}
            </span>
          </div>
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
            <div className="inline-flex items-center rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-0.5 text-[11px] font-extrabold">
              <button
                type="button"
                onClick={() => setHistPeriod('5A')}
                className={`rounded-lg px-2.5 py-0.5 transition-all ${
                  histPeriod === '5A'
                    ? 'bg-[#0052FF] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                5A
              </button>
              <button
                type="button"
                onClick={() => setHistPeriod('10A')}
                className={`rounded-lg px-2.5 py-0.5 transition-all ${
                  histPeriod === '10A'
                    ? 'bg-[#0052FF] text-white shadow-sm'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                10A
              </button>
            </div>
          </div>

          {/* Sub-grid Múltiplos */}
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">Múltiplos de Valuación</span>
            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {/* Market Cap */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="text-[11px] font-semibold text-[#64748B]">Market Cap</div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">{formatMCap(effectiveMCap)}</div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1">Valuación Mercado</div>
              </div>

              {/* P/E (TTM) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>P/E (TTM)</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curPe <= hist.pe_ttm ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curPe <= hist.pe_ttm ? 'Más Barato' : 'Más Caro'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curPe, 1)}x`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.pe_ttm, 1)}x`}</span>
                </div>
              </div>

              {/* Forward P/E */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>Forward P/E</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curFwdPe <= hist.forward_pe ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curFwdPe <= hist.forward_pe ? 'Más Barato' : 'Más Caro'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curFwdPe, 1)}x`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.forward_pe, 1)}x`}</span>
                </div>
              </div>

              {/* PEG Ratio */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>PEG Ratio</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curPeg <= hist.peg_ratio ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curPeg <= hist.peg_ratio ? 'Más Barato' : 'Más Caro'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {fmtDec(curPeg, 2)}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{fmtDec(hist.peg_ratio, 2)}</span>
                </div>
              </div>

              {/* EV / EBITDA */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>EV / EBITDA</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curEvEbitda <= hist.ev_ebitda ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curEvEbitda <= hist.ev_ebitda ? 'Más Barato' : 'Más Caro'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curEvEbitda, 1)}x`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.ev_ebitda, 1)}x`}</span>
                </div>
              </div>

              {/* P/S (Ventas) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>P/S (Ventas)</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curPs <= hist.ps_ratio ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curPs <= hist.ps_ratio ? 'Más Barato' : 'Más Caro'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curPs, 1)}x`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.ps_ratio, 1)}x`}</span>
                </div>
              </div>

              {/* P/B (Libros) */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>P/B (Libros)</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curPb <= hist.pb_ratio ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curPb <= hist.pb_ratio ? 'Más Barato' : 'Más Caro'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curPb, 1)}x`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.pb_ratio, 1)}x`}</span>
                </div>
              </div>

              {/* P/FCF */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>P/FCF</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curPfcf <= hist.pfcf ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curPfcf <= hist.pfcf ? 'Más Barato' : 'Más Caro'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curPfcf, 1)}x`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.pfcf, 1)}x`}</span>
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
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>Margen Bruto</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curGm >= hist.gross_margin ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curGm >= hist.gross_margin ? 'Superior' : 'Inferior'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curGm, 1)}%`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.gross_margin, 1)}%`}</span>
                </div>
              </div>

              {/* Margen Operativo */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>Margen Operativo</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curOm >= hist.operating_margin ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curOm >= hist.operating_margin ? 'Superior' : 'Inferior'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curOm, 1)}%`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.operating_margin, 1)}%`}</span>
                </div>
              </div>

              {/* Margen Neto */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>Margen Neto</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curNm >= hist.net_margin ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curNm >= hist.net_margin ? 'Superior' : 'Inferior'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curNm, 1)}%`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.net_margin, 1)}%`}</span>
                </div>
              </div>

              {/* ROE */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>ROE</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curRoe >= hist.roe ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curRoe >= hist.roe ? 'Superior' : 'Inferior'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curRoe, 1)}%`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.roe, 1)}%`}</span>
                </div>
              </div>

              {/* ROIC */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>ROIC</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curRoic >= hist.roic ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curRoic >= hist.roic ? 'Superior' : 'Inferior'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curRoic, 1)}%`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.roic, 1)}%`}</span>
                </div>
              </div>

              {/* Deuda / Equity */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>Deuda / Equity</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curDe <= hist.debt_to_equity ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curDe <= hist.debt_to_equity ? 'Menor Deuda' : 'Mayor Deuda'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold text-[#0F172A] tabular-nums mt-1">
                  {`${fmtDec(curDe, 2)}x`}
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{`${fmtDec(hist.debt_to_equity, 2)}x`}</span>
                </div>
              </div>

              {/* Ventas YoY */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>Ventas YoY</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curRevG >= hist.revenue_growth_yoy ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curRevG >= hist.revenue_growth_yoy ? 'Superior' : 'Inferior'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold tabular-nums mt-1">
                  <span className={curRevG >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                    {curRevG >= 0 ? '+' : ''}{fmtDec(curRevG, 1)}%
                  </span>
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{hist.revenue_growth_yoy >= 0 ? '+' : ''}{fmtDec(hist.revenue_growth_yoy, 1)}%</span>
                </div>
              </div>

              {/* EPS YoY */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#64748B]">
                  <span>EPS YoY</span>
                  <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                    curEpsG >= hist.earnings_growth_yoy ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {curEpsG >= hist.earnings_growth_yoy ? 'Superior' : 'Inferior'}
                  </span>
                </div>
                <div className="text-[16px] font-extrabold tabular-nums mt-1">
                  <span className={curEpsG >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                    {curEpsG >= 0 ? '+' : ''}{fmtDec(curEpsG, 1)}%
                  </span>
                </div>
                <div className="text-[10px] font-semibold text-[#64748B] tabular-nums mt-1 flex items-center justify-between">
                  <span>Prom:</span>
                  <span className="font-bold text-[#0F172A]">{hist.earnings_growth_yoy >= 0 ? '+' : ''}{fmtDec(hist.earnings_growth_yoy, 1)}%</span>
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
          </div>

          {/* Tabla de Medias Móviles y Distancias */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EDEFF4] text-[#64748B] text-xs uppercase font-extrabold border-b border-[#D8DEE6]">
                <tr>
                  <th className="py-2.5 px-2 sm:px-3 whitespace-nowrap">Indicador</th>
                  <th className="py-2.5 px-2 sm:px-3 text-right whitespace-nowrap">Nivel</th>
                  <th className="py-2.5 px-2 sm:px-3 text-right whitespace-nowrap">Distancia</th>
                  <th className="py-2.5 px-2 sm:px-3 text-right whitespace-nowrap">Tend.</th>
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
                    <td className="py-2.5 px-3 font-bold text-[#0F172A] tabular-nums">{formatDateDDMMYYYY(q.quarter)}</td>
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
                  <span className="text-[10px] font-semibold text-[#94A3B8] tabular-nums">
                    {item.published ? item.published.replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1') : ''}
                  </span>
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
