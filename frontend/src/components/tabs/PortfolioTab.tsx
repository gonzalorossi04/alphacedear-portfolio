// src/components/tabs/PortfolioTab.tsx
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '../../store/useAppStore';
import { 
  PlusCircle, 
  Trash2, 
  Pencil,
  Calendar,
  Search,
  UploadCloud, 
  ChevronDown, 
  ChevronUp, 
  TrendingUp, 
  Layers, 
  X, 
  AlertCircle, 
  BarChart3, 
  ArrowUpDown,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Bell,
  BarChart2,
  PieChart as PieChartIcon
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  CartesianGrid,
  XAxis, 
  YAxis, 
  Tooltip,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { PortfolioResponse, PerformanceResponse, MonthlyReturnItem, YearlyReturnItem, Transaction, SectorExposureItem } from '../../types';
import { addTransaction, updateTransaction, deleteTransaction, fetchPortfolio, fetchPerformance, fetchCedearCatalog } from '../../services/api';
import { StockLogo } from '../common/StockLogo';
import { PortfolioSkeleton, ChartSkeleton } from '../common/SkeletonLoaders';
import { formatMoney, formatPct, formatQuantity } from '../../utils/formatters';
import { CEDEAR_UNIVERSE, CedearCatalogItem } from '../../utils/cedearUniverse';
import { usePageVisibility } from '../../utils/usePageVisibility';

interface PortfolioTabProps {
  data: PortfolioResponse | null;
  loading: boolean;
  selectedPortfolioId: string;
  onSelectPortfolio: (id: string) => void;
  onUploadCsv: (file: File) => void;
  onSelectAsset: (ticker: string) => void;
  onReload: () => void;
}

export const PortfolioTab: React.FC<PortfolioTabProps> = ({
  data,
  loading,
  selectedPortfolioId,
  onSelectPortfolio,
  onUploadCsv,
  onSelectAsset,
  onReload,
}) => {
  const queryClient = useQueryClient();

  // Estado persistido con Zustand
  const currency = useAppStore((s) => s.currency);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const timeframe = useAppStore((s) => s.timeframe);
  const setTimeframe = useAppStore((s) => s.setTimeframe);
  const compareMode = useAppStore((s) => s.compareMode);
  const setCompareMode = useAppStore((s) => s.setCompareMode);
  const rendimientoView = useAppStore((s) => s.rendimientoView);
  const setRendimientoView = useAppStore((s) => s.setRendimientoView);
  const isPrivateMode = useAppStore((s) => s.isPrivateMode);
  const togglePrivateMode = useAppStore((s) => s.togglePrivateMode);
  const showToast = useAppStore((s) => s.showToast);

  const [hoveredBar, setHoveredBar] = useState<MonthlyReturnItem | YearlyReturnItem | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [showTransactions, setShowTransactions] = useState(false);

  // Ordenamiento interactivo de posiciones (por defecto por % de cartera descendente)
  const [sortField, setSortField] = useState<string | null>('weight');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Modal para agregar o editar transacción manual
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<number | null>(null);
  const [submittingTx, setSubmittingTx] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [isTickerDropdownOpen, setIsTickerDropdownOpen] = useState(false);
  const [highlightedTickerIdx, setHighlightedTickerIdx] = useState(-1);
  const [remoteCatalog, setRemoteCatalog] = useState<CedearCatalogItem[]>([]);
  const tickerDropdownRef = useRef<HTMLDivElement>(null);
  const txDateInputRef = useRef<HTMLInputElement>(null);
  const isPageVisible = usePageVisibility();
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let active = true;
    fetchCedearCatalog()
      .then((res) => {
        if (active && Array.isArray(res?.items) && res.items.length > 0) {
          setRemoteCatalog(res.items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (tickerDropdownRef.current && !tickerDropdownRef.current.contains(event.target as Node)) {
        setIsTickerDropdownOpen(false);
        setHighlightedTickerIdx(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [formData, setFormData] = useState({
    symbol: '',
    trade_date: new Date().toISOString().split('T')[0],
    transaction_type: 'BUY' as 'BUY' | 'SELL',
    quantity: '1',
    purchase_price: '',
    commission: '0',
    comment: '',
  });

  // Normaliza YYYYMMDD o YYYY-MM-DD a YYYY-MM-DD para <input type="date">
  const normalizeIsoDate = (raw: string): string => {
    if (!raw) return new Date().toISOString().split('T')[0];
    const clean = raw.trim();
    if (/^\d{8}$/.test(clean)) {
      return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
    }
    if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
      return clean.slice(0, 10);
    }
    return new Date().toISOString().split('T')[0];
  };

  // Formato visual estricto dd/mm/aaaa (idéntico a FinanceTab)
  const formatTxDateDisplay = (rawDate: string): string => {
    if (!rawDate) return '';
    const iso = normalizeIsoDate(rawDate);
    const parts = iso.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return rawDate;
  };

  // Formato compacto móvil dd/mm/yy para Historial de Transacciones (< 768px)
  const formatTxDateShort = (rawDate: string): string => {
    if (!rawDate) return '';
    const iso = normalizeIsoDate(rawDate);
    const parts = iso.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0].slice(-2)}`;
    return rawDate;
  };

  // Universo consolidado estrictamente restringido a CEDEARs autorizados en Argentina (BYMA / Comafi)
  const authorizedCedearCatalog = useMemo(() => {
    const byUsd = new Map<string, CedearCatalogItem>();
    for (const item of CEDEAR_UNIVERSE) {
      if (item.ticker_usd && item.ticker_ba) {
        byUsd.set(item.ticker_usd.toUpperCase(), item);
      }
    }
    for (const item of remoteCatalog) {
      if (item.ticker_usd && item.ticker_ba) {
        byUsd.set(item.ticker_usd.toUpperCase(), item);
      }
    }
    return Array.from(byUsd.values());
  }, [remoteCatalog]);

  // Buscador predictivo de CEDEARs para el modal manual (restringido a BYMA / Comafi, NO autocompleta precio)
  const modalTickerSuggestions = useMemo(() => {
    const q = formData.symbol.trim().replace(/\.BA$/i, '').toUpperCase();
    const universe = authorizedCedearCatalog;
    if (!q) return universe.slice(0, 10);

    const matches = universe.filter((item) => {
      const baClean = item.ticker_ba.replace(/\.BA$/i, '').toUpperCase();
      return (
        item.ticker_usd.toUpperCase().includes(q) ||
        baClean.includes(q) ||
        item.name.toUpperCase().includes(q)
      );
    });

    matches.sort((a, b) => {
      const aExact = a.ticker_usd.toUpperCase() === q || a.ticker_ba.replace(/\.BA$/i, '').toUpperCase() === q;
      const bExact = b.ticker_usd.toUpperCase() === q || b.ticker_ba.replace(/\.BA$/i, '').toUpperCase() === q;
      if (aExact && !bExact) return -1;
      if (!aExact && bExact) return 1;
      const aStarts = a.ticker_usd.toUpperCase().startsWith(q) || a.ticker_ba.toUpperCase().startsWith(q);
      const bStarts = b.ticker_usd.toUpperCase().startsWith(q) || b.ticker_ba.toUpperCase().startsWith(q);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return a.ticker_usd.localeCompare(b.ticker_usd);
    });

    return matches.slice(0, 10);
  }, [formData.symbol, authorizedCedearCatalog]);

  const openNewTransactionModal = () => {
    setEditingTxId(null);
    setTxError(null);
    setFormData({
      symbol: '',
      trade_date: new Date().toISOString().split('T')[0],
      transaction_type: 'BUY',
      quantity: '1',
      purchase_price: '',
      commission: '0',
      comment: '',
    });
    setIsTickerDropdownOpen(false);
    setHighlightedTickerIdx(-1);
    setIsModalOpen(true);
  };

  const openEditTransactionModal = (tx: Transaction) => {
    setEditingTxId(tx.id);
    setTxError(null);
    setFormData({
      symbol: tx.symbol.replace(/\.BA$/i, '').toUpperCase(),
      trade_date: normalizeIsoDate(tx.trade_date),
      transaction_type: tx.transaction_type,
      quantity: String(tx.quantity),
      purchase_price: String(tx.purchase_price),
      commission: String(tx.commission ?? 0),
      comment: tx.comment ?? '',
    });
    setIsTickerDropdownOpen(false);
    setHighlightedTickerIdx(-1);
    setIsModalOpen(true);
  };

  // Performance histórica reactiva (empalme en vivo desde caché RAM del servidor)
  const perfCurrency = currency === 'ARS' ? 'ARS' : 'Dólar Contado con Liqui';
  const { data: performanceData = null, isLoading: loadingPerf } = useQuery<PerformanceResponse | null>({
    queryKey: ['performance', selectedPortfolioId, timeframe, perfCurrency],
    queryFn: () => fetchPerformance(
      selectedPortfolioId, 
      timeframe, 
      perfCurrency, 
      false
    ),
    staleTime: 10000,
    refetchInterval: isPageVisible ? 15000 : false,
  });

  // Años dinámicos por portfolio
  const availableYears = useMemo(() => {
    return performanceData?.available_years || [new Date().getFullYear()];
  }, [performanceData]);

  useEffect(() => {
    if (availableYears.length > 0 && rendimientoView !== 'Todo') {
      const yrNum = parseInt(rendimientoView, 10);
      if (!isNaN(yrNum) && !availableYears.includes(yrNum)) {
        setRendimientoView(String(availableYears[0]));
      }
    }
  }, [availableYears, rendimientoView, setRendimientoView]);

  // Extraer datos con fallbacks seguros
  const kpi = data?.kpi || ({} as any);
  const open_positions = data?.open_positions || [];
  const closed_positions = data?.closed_positions || [];
  const transactions = data?.transactions || [];

  // Micro-interacción Price Flash tipográfico puro (transición 400ms sin fondos ni cajas)
  const prevPricesRef = useRef<Record<string, number>>({});
  const [priceFlashes, setPriceFlashes] = useState<Record<string, 'up' | 'down'>>({});

  useEffect(() => {
    if (!open_positions || open_positions.length === 0) return;
    const updates: Record<string, 'up' | 'down'> = {};
    for (const pos of open_positions) {
      const livePrice = Number(pos.current_price_usd || pos.current_price_ars || 0);
      if (livePrice <= 0) continue;
      const prev = prevPricesRef.current[pos.symbol_ba];
      if (prev !== undefined && Math.abs(livePrice - prev) > 1e-5) {
        updates[pos.symbol_ba] = livePrice > prev ? 'up' : 'down';
      }
      prevPricesRef.current[pos.symbol_ba] = livePrice;
    }
    const keys = Object.keys(updates);
    if (keys.length === 0) return;

    setPriceFlashes((curr) => ({ ...curr, ...updates }));
    const timer = setTimeout(() => {
      setPriceFlashes((curr) => {
        const next = { ...curr };
        for (const k of keys) delete next[k];
        return next;
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [open_positions]);

  // Formateadores numéricos centralizados con regla estricta: USD 1.000,00 (2 dec), ARS 1.000 (0 dec), signo '-' explícito
  const maskMoney = (val: number | undefined | null, showPlus = false, forceCurrency?: 'ARS' | 'USD') => {
    if (isPrivateMode) return '••••••';
    return formatMoney(val, showPlus, forceCurrency, currency);
  };

  const maskQty = (val: number | undefined | null) => {
    if (isPrivateMode) return '••••••';
    return formatQuantity(val);
  };

  const fmt = (val: number | undefined | null) => maskMoney(val, false);

  const formatKpiDayPct = (val: number | undefined | null) => {
    if (typeof val !== 'number' || isNaN(val)) return '0,0%';
    const abs = Math.abs(val);
    const rounded1 = Math.round(abs * 10) / 10;
    if (abs > 0.00001 && (abs < 0.1 || rounded1 === 0)) {
      return formatPct(val, true, 2);
    }
    return formatPct(val, true, 1);
  };

  // KPIs principales
  const currentVal = currency === 'ARS' ? (kpi?.total_value_ars ?? 0) : (kpi?.total_value_usd_ccl ?? kpi?.total_value_usd ?? 0);
  const currentCost = currency === 'ARS' ? (kpi?.total_cost_ars ?? 0) : (kpi?.total_cost_usd_ccl ?? kpi?.total_cost_usd ?? 0);
  const unrealizedPnl = currency === 'ARS' ? (kpi?.unrealized_pnl_ars ?? 0) : (kpi?.unrealized_pnl_usd_ccl ?? kpi?.unrealized_pnl_usd ?? 0);
  const unrealizedPct = currency === 'ARS' ? (kpi?.unrealized_pct_ars ?? 0) : (kpi?.unrealized_pct_usd_ccl ?? kpi?.unrealized_pct_usd ?? 0);
  const dayChangeVal = currency === 'ARS' ? (kpi?.day_change_ars ?? 0) : (kpi?.day_change_usd ?? 0);
  const dayChangePct = kpi?.day_change_pct ?? 0;
  const realizedPnl = currency === 'ARS' 
    ? (kpi?.realized_pnl_ars ?? 0) 
    : (kpi?.realized_pnl_usd_ccl ?? (kpi?.median_ccl ? (kpi.realized_pnl_ars ?? 0) / kpi.median_ccl : 0));
  const totalPnl = currency === 'ARS' 
    ? (kpi?.total_pnl_ars ?? (unrealizedPnl + realizedPnl))
    : (kpi?.total_pnl_usd_ccl ?? (unrealizedPnl + realizedPnl));
  const totalReturnPct = currency === 'ARS'
    ? (kpi?.total_return_pct_ars ?? (currentCost > 0 ? (totalPnl / currentCost) * 100 : 0))
    : (kpi?.total_return_pct_usd_ccl ?? (currentCost > 0 ? (totalPnl / currentCost) * 100 : 0));

  // Ordenamiento interactivo de posiciones
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'desc' ? 'asc' : 'desc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const sortedOpenPositions = useMemo(() => {
    if (!open_positions || open_positions.length === 0) return [];
    if (!sortField) return open_positions;
    return [...open_positions].sort((a, b) => {
      let aVal = 0;
      let bVal = 0;

      if (sortField === 'weight' || sortField === 'current_value') {
        aVal = currency === 'ARS' ? (a.current_value_ars ?? 0) : (a.current_value_usd_ccl ?? a.current_value_usd ?? 0);
        bVal = currency === 'ARS' ? (b.current_value_ars ?? 0) : (b.current_value_usd_ccl ?? b.current_value_usd ?? 0);
      } else if (sortField === 'open_qty') {
        aVal = a.open_qty ?? 0;
        bVal = b.open_qty ?? 0;
      } else if (sortField === 'ppc') {
        aVal = currency === 'ARS' ? (a.ppc_ars ?? 0) : (a.ppc_cedear_usd ?? 0);
        bVal = currency === 'ARS' ? (b.ppc_ars ?? 0) : (b.ppc_cedear_usd ?? 0);
      } else if (sortField === 'current_price') {
        aVal = currency === 'ARS' ? (a.current_price_ars ?? 0) : (a.price_cedear_usd ?? 0);
        bVal = currency === 'ARS' ? (b.current_price_ars ?? 0) : (b.price_cedear_usd ?? 0);
      } else if (sortField === 'day_change_pct') {
        aVal = a.day_change_pct ?? 0;
        bVal = b.day_change_pct ?? 0;
      } else if (sortField === 'pnl_pct') {
        aVal = currency === 'ARS' ? (a.unrealized_pct_ars ?? 0) : (a.unrealized_pct_usd_ccl ?? a.unrealized_pct_usd ?? 0);
        bVal = currency === 'ARS' ? (b.unrealized_pct_ars ?? 0) : (b.unrealized_pct_usd_ccl ?? b.unrealized_pct_usd ?? 0);
      } else if (sortField === 'unrealized_pnl') {
        aVal = currency === 'ARS' ? (a.unrealized_pnl_ars ?? 0) : (a.unrealized_pnl_usd_ccl ?? a.unrealized_pnl_usd ?? 0);
        bVal = currency === 'ARS' ? (b.unrealized_pnl_ars ?? 0) : (b.unrealized_pnl_usd_ccl ?? b.unrealized_pnl_usd ?? 0);
      }
      return sortDirection === 'desc' ? bVal - aVal : aVal - bVal;
    });
  }, [open_positions, sortField, sortDirection, currency]);

  // Detección de serie temporal multi-año exclusiva para ALL
  const isMultiYearAll = useMemo(() => {
    if (timeframe !== 'ALL' || !performanceData?.series || performanceData.series.length === 0) return false;
    const years = new Set(performanceData.series.map(s => s.date?.slice(0, 4)).filter(Boolean));
    return years.size > 1;
  }, [timeframe, performanceData?.series]);

  // Eje X sin meses repetidos ni meses iniciales parciales superpuestos ("MayJun")
  const xTicks = useMemo(() => {
    if (!performanceData?.series || performanceData.series.length === 0) return [];
    const seenMonths = new Set<string>();
    const ticksWithMeta: { date: string; seriesIndex: number; day: number }[] = [];

    performanceData.series.forEach((pt, sIdx) => {
      if (!pt.date) return;
      const ym = pt.date.slice(0, 7); // 'YYYY-MM'
      if (!seenMonths.has(ym)) {
        seenMonths.add(ym);
        const day = parseInt(pt.date.slice(8, 10), 10) || 1;
        ticksWithMeta.push({ date: pt.date, seriesIndex: sIdx, day });
      }
    });

    if (ticksWithMeta.length === 0) return [];

    // Si el primer mes es un mes inicial parcial demasiado cerca del siguiente mes
    // (ej. serie empezó después del día 15 del mes o hay menos de 10 ruedas hasta el siguiente mes),
    // se descarta para evitar que se superpongan en el eje X ("MayJun").
    let filteredTicks = ticksWithMeta;
    if (ticksWithMeta.length > 1) {
      const pointsInFirstMonth = ticksWithMeta[1].seriesIndex - ticksWithMeta[0].seriesIndex;
      const startsLate = ticksWithMeta[0].day > 15;
      if (pointsInFirstMonth < 10 || startsLate) {
        filteredTicks = ticksWithMeta.slice(1);
      }
    }

    return filteredTicks.map(t => t.date);
  }, [performanceData?.series]);

  // Eje X adaptado: saltos inteligentes con distancia visual SIEMPRE equidistante
  // NUNCA forzar el último mes si no cae en el paso regular (evita empalmes "Sep Oct")
  const effectiveXTicks = useMemo(() => {
    if (xTicks.length === 0) return xTicks;

    // Desktop ALL multi-año: paso regular cada 2 o 3 meses
    if (!isMobile && isMultiYearAll && xTicks.length > 8) {
      const step = xTicks.length > 20 ? 3 : 2;
      return xTicks.filter((_, idx) => idx % step === 0);
    }

    // Mobile (Galaxy S24 y similares): paso regular estricto (máximo 4-5 etiquetas)
    if (isMobile && xTicks.length > 4) {
      const step = Math.ceil(xTicks.length / 4);
      return xTicks.filter((_, idx) => idx % step === 0);
    }

    // Desktop YTD (sin años intermedios): mostrar todos los meses para sincronizarse con las columnas mensuales del gráfico derecho
    if (!isMobile && !isMultiYearAll) {
      return xTicks;
    }

    return xTicks;
  }, [xTicks, isMobile, isMultiYearAll]);

  // Agrupación jerárquica de meses por año para renderizar el año una sola vez centrado
  const yearGroups = useMemo(() => {
    const groups: Record<string, { year: string; indices: number[]; centerIndex: number; startIndex: number; endIndex: number }> = {};
    effectiveXTicks.forEach((tickDate, idx) => {
      const yr = tickDate.slice(0, 4);
      if (!groups[yr]) {
        groups[yr] = { year: yr, indices: [], centerIndex: 0, startIndex: idx, endIndex: idx };
      }
      groups[yr].indices.push(idx);
      groups[yr].endIndex = idx;
    });

    Object.values(groups).forEach(g => {
      g.centerIndex = g.indices[Math.floor(g.indices.length / 2)];
    });

    return groups;
  }, [effectiveXTicks]);

  // Dominio y Ticks del Eje Y derecho: Adaptativo Automático (Sin forzar 0%)
  const yAxisConfig = useMemo(() => {
    if (!performanceData?.series || performanceData.series.length === 0) {
      return { domain: [-5, 5] as [number, number], ticks: [-5, 0, 5] };
    }

    let minVal = Infinity;
    let maxVal = -Infinity;

    for (const pt of performanceData.series) {
      if (typeof pt.return_pct === 'number' && !isNaN(pt.return_pct)) {
        minVal = Math.min(minVal, pt.return_pct);
        maxVal = Math.max(maxVal, pt.return_pct);
      }
      if ((compareMode === 'spy' || compareMode === 'todos') && typeof pt.benchmark_spy_pct === 'number' && !isNaN(pt.benchmark_spy_pct)) {
        minVal = Math.min(minVal, pt.benchmark_spy_pct);
        maxVal = Math.max(maxVal, pt.benchmark_spy_pct);
      }
      if ((compareMode === 'qqq' || compareMode === 'todos') && typeof pt.benchmark_qqq_pct === 'number' && !isNaN(pt.benchmark_qqq_pct)) {
        minVal = Math.min(minVal, pt.benchmark_qqq_pct);
        maxVal = Math.max(maxVal, pt.benchmark_qqq_pct);
      }
    }

    if (!isFinite(minVal) || !isFinite(maxVal) || minVal === maxVal) {
      return { domain: [-5, 5] as [number, number], ticks: [-5, 0, 5] };
    }

    // Amplitud real de la serie visible seleccionada (YTD o ALL)
    const range = maxVal - minVal;
    const candidateSteps = [2, 4, 5, 8, 10, 15, 20, 25];

    let bestFit: { step: number; floor: number; ceil: number; ticks: number[] } | null = null;
    let closestFit: { step: number; floor: number; ceil: number; ticks: number[] } | null = null;

    for (const step of candidateSteps) {
      const floorTick = Math.floor(minVal / step) * step;
      const ceilTick = Math.ceil(maxVal / step) * step;
      const count = Math.round((ceilTick - floorTick) / step) + 1;

      const ticks: number[] = [];
      for (let v = floorTick; v <= ceilTick + 0.001; v += step) {
        ticks.push(Math.round(v));
      }

      if (count >= 4 && count <= 6) {
        bestFit = { step, floor: floorTick, ceil: ceilTick, ticks };
        break;
      }

      if (!closestFit || Math.abs(count - 5) < Math.abs(closestFit.ticks.length - 5)) {
        closestFit = { step, floor: floorTick, ceil: ceilTick, ticks };
      }
    }

    const fit = bestFit || closestFit || { step: 5, floor: Math.floor(minVal / 5) * 5, ceil: Math.ceil(maxVal / 5) * 5, ticks: [] };
    if (fit.ticks.length === 0) {
      for (let v = fit.floor; v <= fit.ceil + 0.001; v += fit.step) {
        fit.ticks.push(Math.round(v));
      }
    }

    return {
      domain: [fit.floor, fit.ceil] as [number, number],
      ticks: fit.ticks,
    };
  }, [performanceData?.series, compareMode]);

  // Custom tick para Eje Y derecho (width=32): positivos sin '+', '0%' visible y signos '%' alineados sobre la misma vertical
  const renderCustomYAxisTick = useCallback((props: any) => {
    const { x, y, payload } = props;
    const raw = Math.round(Number(payload?.value ?? 0));
    const label = `${raw}%`;
    return (
      <text
        x={x + 24}
        y={y}
        dy={4}
        textAnchor="end"
        fill="#64748B"
        fontSize={11}
        fontWeight={700}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {label}
      </text>
    );
  }, []);

  // Custom tick para el Eje X: sincronizado en altura y línea base con el gráfico mensual de la derecha
  const renderCustomXAxisTick = useCallback((props: any) => {
    const { x, y, payload, index } = props;
    const dateStr = payload?.value;
    if (!dateStr) return <g />;

    const m = parseInt(dateStr.slice(5, 7), 10);
    const mNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const monthName = mNames[m - 1] || '';
    const yearStr = dateStr.slice(0, 4);

    if (!isMultiYearAll || isMobile) {
      return (
        <g transform={`translate(${x},${y})`}>
          <text
            x={0}
            y={14}
            textAnchor="middle"
            fill="#64748B"
            fontSize={isMobile ? 9 : 10}
            fontWeight={700}
          >
            {monthName}
          </text>
        </g>
      );
    }

    const group = yearGroups[yearStr];
    const isYearStart = group && group.startIndex === index && index > 0;
    const isYearCenter = group && group.centerIndex === index;

    return (
      <g transform={`translate(${x},${y})`}>
        {/* Delimitador vertical sutil entre años */}
        {isYearStart && (
          <line
            x1={-14}
            y1={-2}
            x2={-14}
            y2={26}
            stroke="#CBD5E1"
            strokeWidth={1.5}
            strokeDasharray="2 2"
          />
        )}

        {/* Nivel 1 (superior): Abreviatura del mes */}
        <text
          x={0}
          y={10}
          textAnchor="middle"
          fill="#64748B"
          fontSize={10}
          fontWeight={700}
        >
          {monthName}
        </text>

        {/* Nivel 2 (inferior): Año calendario renderizado una sola vez centrado como contenedor */}
        {isYearCenter && (
          <g>
            <rect
              x={-18}
              y={17}
              width={36}
              height={15}
              rx={4}
              fill="#EDEFF4"
              stroke="#CBD5E1"
              strokeWidth={0.8}
            />
            <text
              x={0}
              y={28}
              textAnchor="middle"
              fill="#0F172A"
              fontSize={10}
              fontWeight={900}
              className="tabular-nums select-none"
            >
              {yearStr}
            </text>
          </g>
        )}
      </g>
    );
  }, [isMultiYearAll, yearGroups]);

  // Datos para gráfico de columnas estilo eToro ("Rendimiento")
  const barDataItems = useMemo(() => {
    if (!performanceData) return [];
    if (rendimientoView === 'Todo') {
      if (performanceData.yearly_returns && performanceData.yearly_returns.length > 0) {
        return performanceData.yearly_returns;
      }
      return performanceData.monthly_returns || [];
    }
    const allMonths = performanceData.monthly_returns || [];
    const targetYr = parseInt(rendimientoView, 10);
    if (!isNaN(targetYr)) {
      return allMonths.filter(m => m.year === targetYr);
    }
    return allMonths;
  }, [performanceData, rendimientoView]);

  // Retorno dinámico del gráfico eToro según el año seleccionado o 'Todo'
  const dynamicRendimientoAcc = useMemo(() => {
    if (!performanceData) return 0;
    if (rendimientoView === 'Todo') {
      if (performanceData.yearly_returns && performanceData.yearly_returns.length > 0) {
        const compound = performanceData.yearly_returns.reduce(
          (acc, y) => acc * (1 + (y.portfolio ?? y.return_pct ?? 0) / 100),
          1.0
        );
        return (compound - 1) * 100;
      }
      return performanceData.period_return_pct ?? 0;
    }
    const yr = parseInt(rendimientoView, 10);
    const yrItem = performanceData.yearly_returns?.find(y => y.year === yr);
    if (yrItem && typeof (yrItem.portfolio ?? yrItem.return_pct) === 'number') {
      return yrItem.portfolio ?? yrItem.return_pct;
    }
    const yearMonths = (performanceData.monthly_returns || []).filter(m => m.year === yr);
    if (yearMonths.length > 0) {
      const compound = yearMonths.reduce(
        (acc, m) => acc * (1 + (m.portfolio ?? m.return_pct ?? 0) / 100),
        1.0
      );
      return (compound - 1) * 100;
    }
    return 0;
  }, [performanceData, rendimientoView]);

  // Eje Y simétrico centrado en 0% para el gráfico eToro
  const maxBarAbs = useMemo(() => {
    if (!barDataItems || barDataItems.length === 0) return 10;
    const maxVal = Math.max(
      ...barDataItems.map(b => Math.abs(b?.portfolio ?? b?.return_pct ?? 0))
    );
    return Math.max(8, Math.ceil(maxVal * 1.15));
  }, [barDataItems]);

  // Detector de próximos balances en cartera abierta (0 a 5 días hábiles inclusive)
  const upcomingEarningsItems = useMemo<string[]>(() => {
    if (!open_positions || open_positions.length === 0) return [];

    const upcoming = open_positions
      .filter(
        (pos) =>
          typeof pos.earnings_business_days === 'number' &&
          pos.earnings_business_days >= 0 &&
          pos.earnings_business_days <= 5 &&
          Boolean(pos.next_earnings_date)
      )
      .sort((a, b) => (a.earnings_business_days ?? 99) - (b.earnings_business_days ?? 99));

    if (upcoming.length === 0) return [];

    const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    return upcoming.map((pos) => {
      const ticker = (pos.underlying_usd || pos.symbol_ba.replace(/\.BA$/i, '')).toUpperCase();
      const iso = String(pos.next_earnings_date).slice(0, 10);
      const [yr, mo, dy] = iso.split('-').map(Number);
      let dateLabel = iso;
      if (yr && mo && dy) {
        const dt = new Date(yr, mo - 1, dy);
        const wd = weekdays[dt.getDay()];
        const dd = String(dy).padStart(2, '0');
        const mm = String(mo).padStart(2, '0');
        dateLabel = `${wd} ${dd}/${mm}`;
      }
      const bdays = pos.earnings_business_days ?? 0;
      const bdaysLabel =
        bdays === 0
          ? 'hoy'
          : bdays === 1
          ? 'en 1 día hábil'
          : `en ${bdays} días hábiles`;

      return `${ticker} el ${dateLabel} (${bdaysLabel})`;
    });
  }, [open_positions]);

  // Exposición sectorial consolidada (desde /api/portfolio o fallback local sobre posiciones abiertas sin liquidez)
  const sectorExposureItems = useMemo<SectorExposureItem[]>(() => {
    if (Array.isArray(data?.sector_exposure) && data!.sector_exposure.length > 0) {
      return data!.sector_exposure.map((item) => ({
        ...item,
        weight_pct: Number(item.weight_pct ?? item.percentage ?? 0),
      }));
    }
    if (!open_positions || open_positions.length === 0) return [];

    const liquidityKeys = new Set(['CASH', 'LIQUIDEZ', 'CAUCION', 'MONEY_MARKET', 'FCI_MM', 'EFECTIVO']);
    const mapMacro = (raw: string, typeStr: string): string | null => {
      const u = (raw || '').trim().toUpperCase();
      const t = (typeStr || '').trim().toUpperCase();
      if (liquidityKeys.has(u) || liquidityKeys.has(t)) return null;
      if (t === 'ETF' || u.includes('ETF')) return 'Índices / ETFs';
      if (t === 'BOND' || u.includes('BOND')) return 'Renta Fija';
      if (u.includes('REIT') || u.includes('REAL ESTATE')) return 'Inmobiliario';
      if (u.includes('PHARMA') || u.includes('BIOTECH') || u.includes('HEALTH') || u.includes('MEDICAL')) return 'Salud';
      if (u.includes('OIL') || u.includes('GAS') || u.includes('ENERGY') || u.includes('SOLAR') || u.includes('UTILITIES') || u.includes('NUCLEAR')) return 'Energía';
      if (u.includes('BANK') || u.includes('FINTECH') || u.includes('PAYMENT') || u.includes('INSURANCE') || u.includes('BROKER') || u.includes('FINANC')) return 'Finanzas';
      if (u.includes('MINING') || u.includes('GOLD') || u.includes('STEEL') || u.includes('CHEMICAL') || u.includes('LITHIUM')) return 'Materiales';
      if (u.includes('TELECOM') || u.includes('STREAMING') || u.includes('MEDIA') || u.includes('GAMING')) return 'Comunicaciones';
      if (u.includes('BIG TECH') || u.includes('SEMIS') || u.includes('SOFTWARE') || u.includes('CLOUD') || u.includes('AI') || u.includes('HARDWARE') || u.includes('SECURITY')) return 'Tecnología';
      if (u.includes('RETAIL') || u.includes('E-COMMERCE') || u.includes('BEVERAGE') || u.includes('FOOD') || u.includes('AUTO') || u.includes('TRAVEL') || u.includes('CONSUMER')) return 'Consumo';
      if (u.includes('AEROSPACE') || u.includes('DEFENSE') || u.includes('INDUSTRIAL') || u.includes('LOGISTICS') || u.includes('MACHINERY')) return 'Industria';
      return raw || 'Otros';
    };

    const buckets: Record<string, number> = {};
    let total = 0;
    for (const pos of open_positions) {
      const sec = mapMacro(pos.sector, pos.asset_type);
      if (!sec) continue;
      const val = Number(pos.current_value_usd_ccl ?? pos.current_value_usd ?? pos.current_value_ars ?? 0);
      if (val <= 0) continue;
      buckets[sec] = (buckets[sec] || 0) + val;
      total += val;
    }
    if (total <= 0) return [];
    return Object.entries(buckets)
      .map(([sector, val]) => ({
        sector,
        weight_pct: Number(((val / total) * 100).toFixed(2)),
      }))
      .sort((a, b) => b.weight_pct - a.weight_pct);
  }, [data?.sector_exposure, open_positions]);

  const handleSaveTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingTx(true);
    setTxError(null);
    try {
      const rawSym = formData.symbol.toUpperCase().trim();
      if (!rawSym) {
        throw new Error('Selecciona o escribe un CEDEAR autorizado');
      }
      const qtyNum = Number(String(formData.quantity).replace(',', '.'));
      const priceNum = Number(String(formData.purchase_price).replace(',', '.'));
      if (!isFinite(qtyNum) || qtyNum <= 0) {
        throw new Error('Ingresa una cantidad mayor a 0');
      }
      if (!isFinite(priceNum) || priceNum <= 0) {
        throw new Error('Ingresa un precio unitario mayor a 0');
      }

      const aliasMap: Record<string, string> = {
        'BRK.B': 'BRK-B',
        'BRKB': 'BRK-B',
        'GOOG': 'GOOGL',
        'YPFD': 'YPF',
        'PAMP': 'PAM',
        'PAMPB': 'PAM',
        'TGSU2': 'TGS',
        'CRES': 'CRESY',
        'IRSA': 'IRS',
        'TECO2': 'TEO',
        'TXAR': 'TX',
      };
      const cleanLookup = rawSym.replace(/\.BA$/i, '');
      const canonicalLookup = aliasMap[cleanLookup] || cleanLookup;
      const matched = authorizedCedearCatalog.find(
        (c) =>
          c.ticker_usd.toUpperCase() === cleanLookup ||
          c.ticker_usd.toUpperCase() === canonicalLookup ||
          c.ticker_ba.replace(/\.BA$/i, '').toUpperCase() === cleanLookup
      );
      if (!matched) {
        throw new Error(
          'El activo no pertenece al universo de CEDEARs autorizados en Argentina (BYMA / Comafi).'
        );
      }
      const symbolFormatted = matched.ticker_ba.toUpperCase();

      const payload = {
        portfolio_id: selectedPortfolioId,
        symbol: symbolFormatted,
        trade_date: formData.trade_date,
        transaction_type: formData.transaction_type,
        quantity: qtyNum,
        purchase_price: priceNum,
        commission: Number(formData.commission || 0),
        comment: formData.comment || undefined,
      };

      const wasEditing = editingTxId !== null;
      if (wasEditing) {
        await updateTransaction(editingTxId, payload);
      } else {
        await addTransaction(payload);
      }

      setIsModalOpen(false);
      setEditingTxId(null);
      const updated = await fetchPortfolio(selectedPortfolioId, true);
      queryClient.setQueryData(['portfolio', selectedPortfolioId], updated);
      queryClient.invalidateQueries({ queryKey: ['portfolio', selectedPortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['performance', selectedPortfolioId] });
      showToast('Operación registrada con éxito');
    } catch (err: any) {
      setTxError(err.message || 'Error al guardar la operación');
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleDeleteTransaction = async (txId: number) => {
    if (!window.confirm(`¿Eliminar transacción #${txId}?`)) return;
    try {
      await deleteTransaction(txId, selectedPortfolioId);
      const updated = await fetchPortfolio(selectedPortfolioId, true);
      queryClient.setQueryData(['portfolio', selectedPortfolioId], updated);
      queryClient.invalidateQueries({ queryKey: ['portfolio', selectedPortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['performance', selectedPortfolioId] });
      showToast('Movimiento eliminado');
    } catch (err: any) {
      showToast(err.message || 'Error al eliminar movimiento');
    }
  };

  // Skeleton Loader estructurado en carga inicial
  if (loading && !data) {
    return <PortfolioSkeleton />;
  }

  // Métricas Doble Benchmark Header
  const portFinal = performanceData?.period_return_pct ?? 0;
  const spyFinal = performanceData?.benchmark_spy_pct ?? null;
  const qqqFinal = performanceData?.benchmark_qqq_pct ?? null;
  const rawPortfolioBeta = data?.portfolio_beta ?? data?.summary?.portfolio_beta ?? kpi?.portfolio_beta;
  const portfolioBeta =
    typeof rawPortfolioBeta === 'number' && !isNaN(rawPortfolioBeta)
      ? rawPortfolioBeta.toFixed(2)
      : undefined;

  const rawMaxDrawdown = Number(data?.summary?.max_drawdown ?? kpi?.max_drawdown ?? 0);
  const safeMaxDrawdown = Number.isFinite(rawMaxDrawdown) ? rawMaxDrawdown : 0;
  const maxDrawdown = safeMaxDrawdown.toFixed(1);
  const isMaxDdNeg = safeMaxDrawdown < 0;

  const rawSortino = Number(data?.summary?.sortino_ratio ?? kpi?.sortino_ratio ?? 0);
  const safeSortino = Number.isFinite(rawSortino) ? rawSortino : 0;
  const sortinoRatio = safeSortino.toFixed(2);

  const sectorColors = [
    '#0052FF',
    '#0EA5E9',
    '#10B981',
    '#6366F1',
    '#F59E0B',
    '#EC4899',
    '#14B8A6',
    '#8B5CF6',
    '#F43F5E',
    '#64748B',
  ];

  return (
    <div className="space-y-6 text-[#0F172A] font-sans">
      {/* ── BARRA SUPERIOR: SELECTOR DE PORTAFOLIO, AGREGAR TX Y SELECTOR DE MONEDA ── */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-[#D8DEE6] pb-4">
        {/* Selector de Portafolio y Botón + Agregar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-1 text-xs shadow-sm">
            <button
              onClick={() => onSelectPortfolio('portfolio_1')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-bold transition-all ${
                selectedPortfolioId === 'portfolio_1'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Principal</span>
            </button>
            <button
              onClick={() => onSelectPortfolio('portfolio_2')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-bold transition-all ${
                selectedPortfolioId === 'portfolio_2'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>Secundario</span>
            </button>
          </div>

          <button
            onClick={openNewTransactionModal}
            className="flex items-center gap-1.5 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] hover:bg-[#EDEFF4] px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-sm transition-all"
          >
            <PlusCircle className="h-3.5 w-3.5 text-[#0052FF]" />
            <span>Operar</span>
          </button>
        </div>

        {/* Toggle Moneda (ARS / USD), Píldoras BETA / Max DD / Sortino y Modo Privacidad */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 md:gap-2.5 max-w-full">
          {/* Desktop (>= 768px): Píldoras BETA, Max DD y Sortino junto al ícono de visibilidad */}
          <div className="hidden md:flex items-center gap-2 tabular-nums">
            <div
              className="bg-[#F7F8FA] border border-[#D8DEE6] px-2.5 py-1 rounded-lg text-xs font-bold text-[#0F172A] flex items-center gap-1 shadow-sm"
              title="Beta ponderado de la cartera vs S&P 500"
            >
              <span className="text-[#64748B] text-[10px] font-semibold uppercase">BETA</span>
              <span>{portfolioBeta ?? '1.00'}</span>
            </div>

            <div
              className="bg-[#F7F8FA] border border-[#D8DEE6] px-2.5 py-1 rounded-lg text-xs font-bold text-[#0F172A] flex items-center gap-1 shadow-sm"
              title="Máxima caída porcentual histórica desde un pico (TWR)"
            >
              <span className="text-[#64748B] text-[10px] font-semibold uppercase">Max DD</span>
              <span className={isMaxDdNeg ? 'text-[#E11D48]' : ''}>{maxDrawdown}%</span>
            </div>

            <div
              className="bg-[#F7F8FA] border border-[#D8DEE6] px-2.5 py-1 rounded-lg text-xs font-bold text-[#0F172A] flex items-center gap-1 shadow-sm"
              title="Ratio de Sortino anualizado (volatilidad de retornos negativos)"
            >
              <span className="text-[#64748B] text-[10px] font-semibold uppercase">Sortino</span>
              <span>{sortinoRatio}</span>
            </div>
          </div>

          <button
            onClick={togglePrivateMode}
            className={`flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] hover:bg-[#EDEFF4] transition-all shadow-sm shrink-0 ${
              isPrivateMode ? 'text-[#0052FF] border-[#0052FF]/30' : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
            title={isPrivateMode ? "Mostrar valores" : "Ocultar valores"}
          >
            {isPrivateMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>

          <div className="flex items-center rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-1 text-xs shadow-sm shrink-0">
            <button
              onClick={() => setCurrency('ARS')}
              className={`rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-1.5 font-extrabold transition-all ${
                currency === 'ARS'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              ARS
            </button>
            <button
              onClick={() => setCurrency('USD')}
              className={`rounded-xl px-2.5 sm:px-3.5 py-1 sm:py-1.5 font-extrabold transition-all ${
                currency === 'USD'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              USD
            </button>
          </div>

          {/* Mobile (< 768px): Píldoras compactas BETA, Max DD y Sortino junto al selector de moneda sin desbordar */}
          <div className="flex md:hidden flex-wrap items-center gap-1.5 tabular-nums min-w-0">
            <div
              className="bg-[#F7F8FA] border border-[#D8DEE6] text-[11px] px-2 py-0.5 rounded-lg font-bold text-[#0F172A] flex items-center gap-1 shadow-sm whitespace-nowrap"
              title="Beta ponderado de la cartera vs S&P 500"
            >
              <span className="text-[#64748B] text-[10px] font-semibold uppercase">BETA</span>
              <span>{portfolioBeta ?? '1.00'}</span>
            </div>

            <div
              className="bg-[#F7F8FA] border border-[#D8DEE6] text-[11px] px-2 py-0.5 rounded-lg font-bold text-[#0F172A] flex items-center gap-1 shadow-sm whitespace-nowrap"
              title="Máxima caída porcentual histórica desde un pico (TWR)"
            >
              <span className="text-[#64748B] text-[10px] font-semibold uppercase">Max DD</span>
              <span className={isMaxDdNeg ? 'text-[#E11D48]' : ''}>{maxDrawdown}%</span>
            </div>

            <div
              className="bg-[#F7F8FA] border border-[#D8DEE6] text-[11px] px-2 py-0.5 rounded-lg font-bold text-[#0F172A] flex items-center gap-1 shadow-sm whitespace-nowrap"
              title="Ratio de Sortino anualizado"
            >
              <span className="text-[#64748B] text-[10px] font-semibold uppercase">Sortino</span>
              <span>{sortinoRatio}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── BENTO CARDS SUPERIORES: 5 TARJETAS KPIS BLANCO MATE (AUDITADAS PARA S24 360px-412px) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-4">
        {/* 1. Valor Total */}
        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[11px] sm:text-xs truncate">VALOR TOTAL</span>
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#EDEFF4] text-[#0052FF] shrink-0">
              {currency}
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-2xl sm:text-2xl xl:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums truncate">
            {maskMoney(currentVal)}
          </div>
          <div className="mt-1.5 sm:mt-2 text-xs font-semibold text-[#64748B] truncate">
            {open_positions.length} posiciones activas
          </div>
        </div>

        {/* 2. Costo Invertido */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[11px] sm:text-xs truncate">COSTO INVERTIDO</span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl xl:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums truncate">
            {maskMoney(currentCost)}
          </div>
          <div className="mt-1.5 sm:mt-2 text-xs font-semibold text-[#64748B] truncate">
            Base histórica
          </div>
        </div>

        {/* 3. P&L Abierto */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[11px] sm:text-xs truncate">P&L Abierto</span>
            <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md tabular-nums shrink-0 ${
              unrealizedPnl >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {formatPct(unrealizedPct)}
            </span>
          </div>
          <div className={`mt-2.5 sm:mt-3 text-lg sm:text-2xl xl:text-3xl font-sans font-extrabold tracking-tight tabular-nums truncate ${
            unrealizedPnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {maskMoney(unrealizedPnl, true)}
          </div>
          <div className="mt-1.5 sm:mt-2 text-xs font-semibold text-[#64748B] truncate">
            Posiciones actuales
          </div>
        </div>

        {/* 4. HOY */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[11px] sm:text-xs truncate">HOY</span>
            <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md tabular-nums shrink-0 ${
              dayChangeVal >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {formatKpiDayPct(dayChangePct)}
            </span>
          </div>
          <div className={`mt-2.5 sm:mt-3 text-lg sm:text-2xl xl:text-3xl font-sans font-extrabold tracking-tight tabular-nums truncate ${
            dayChangeVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {maskMoney(dayChangeVal, true)}
          </div>
          <div className="mt-1.5 sm:mt-2 text-xs font-semibold text-[#64748B] truncate">
            Rueda actual
          </div>
        </div>

        {/* 5. P&L Total */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-3.5 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-[11px] sm:text-xs truncate">P&L TOTAL</span>
            <span className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-md tabular-nums shrink-0 ${
              totalPnl >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {formatPct(totalReturnPct)}
            </span>
          </div>
          <div className={`mt-2.5 sm:mt-3 text-lg sm:text-2xl xl:text-3xl font-sans font-extrabold tracking-tight tabular-nums truncate ${
            totalPnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {maskMoney(totalPnl, true)}
          </div>
          <div className="mt-1.5 sm:mt-2 text-xs font-semibold text-[#64748B] truncate">
            Abierto + Realizado
          </div>
        </div>
      </div>

      {/* ── BENTO GRID: CURVA TWR (60%) / GRÁFICO eToro (40%) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* COLUMNA 1 (60%): EVOLUCIÓN TWR EXCLUSIVA YTD Y ALL */}
        <div className="lg:col-span-3 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div>
            {/* Fila Superior: Título + Botones (h-9) */}
            <div className="h-9 flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0052FF]" />
                <span>Retorno Acumulado</span>
              </h3>

              {/* Timeframes Exclusivos YTD y ALL (h-8) */}
              <div className="flex h-8 items-center rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-0.5 text-xs font-bold">
                {(['YTD', 'ALL'] as const).map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`h-full rounded-lg px-3 flex items-center transition-all ${
                      timeframe === tf
                        ? 'bg-[#0052FF] text-white shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            {/* Línea Divisoria Gris */}
            <div className="border-b border-[#E2E8F0]/80 w-full" />

            {/* Fila Inferior (min-h-[36px]) */}
            <div className="min-h-[36px] flex flex-wrap items-center justify-between gap-2 mt-3 mb-2">
              <div className="flex items-center gap-1.5 text-xs">
                <div className="flex rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-0.5 text-xs font-bold">
                  <button
                    onClick={() => setCompareMode('todos')}
                    className={`rounded-lg px-2.5 py-1 transition-all ${
                      compareMode === 'todos'
                        ? 'bg-[#0052FF] text-white shadow-sm font-extrabold'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Todos
                  </button>
                  <button
                    onClick={() => setCompareMode('spy')}
                    className={`rounded-lg px-2.5 py-1 transition-all ${
                      compareMode === 'spy'
                        ? 'bg-[#0052FF] text-white shadow-sm font-extrabold'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    vs S&P 500
                  </button>
                  <button
                    onClick={() => setCompareMode('qqq')}
                    className={`rounded-lg px-2.5 py-1 transition-all ${
                      compareMode === 'qqq'
                        ? 'bg-[#0052FF] text-white shadow-sm font-extrabold'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    vs QQQ
                  </button>
                </div>
              </div>

              {performanceData && (
                <div className="flex items-center gap-3 text-xs tabular-nums font-bold">
                  <div>
                    <span className="text-[13px] font-bold text-[#64748B]">Portfolio: </span>
                    <span className={`text-[13px] sm:text-[14px] font-extrabold tabular-nums ${portFinal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                      {formatPct(portFinal, true, 2)}
                    </span>
                  </div>
                  {typeof spyFinal === 'number' && (compareMode === 'spy' || compareMode === 'todos') && (
                    <div>
                      <span className="text-[13px] font-bold text-[#64748B]">S&P 500: </span>
                      <span className="text-[13px] sm:text-[14px] font-extrabold text-[#64748B] tabular-nums">
                        {formatPct(spyFinal, true, 2)}
                      </span>
                    </div>
                  )}
                  {typeof qqqFinal === 'number' && (compareMode === 'qqq' || compareMode === 'todos') && (
                    <div>
                      <span className="text-[13px] font-bold text-[#64748B]">QQQ: </span>
                      <span className="text-[13px] sm:text-[14px] font-extrabold text-[#0284C7] tabular-nums">
                        {formatPct(qqqFinal, true, 2)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Gráfico Recharts TWR (Eje Y restaurado width=50, margen derecho limpio y Eje X sincronizado) */}
          <div className="h-60 w-full">
            {loadingPerf ? (
              <ChartSkeleton heightClass="h-full" />
            ) : performanceData && performanceData.series && performanceData.series.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={performanceData.series} margin={{ bottom: 16, right: 16, top: 12, left: 8 }}>
                  <CartesianGrid horizontal={true} vertical={false} stroke="#E2E8F0" strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="date" 
                    ticks={effectiveXTicks}
                    stroke="#94A3B8" 
                    height={(isMultiYearAll && !isMobile) ? 36 : 24}
                    tick={renderCustomXAxisTick}
                    interval={0}
                    tickLine={false}
                    axisLine={false}
                    padding={{ left: 10, right: 14 }}
                  />
                  <YAxis 
                    stroke="#94A3B8" 
                    tick={renderCustomYAxisTick}
                    tickLine={false}
                    axisLine={false}
                    domain={yAxisConfig.domain}
                    ticks={yAxisConfig.ticks}
                    orientation="right"
                    width={32}
                    mirror={false}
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
                    labelStyle={{
                      fontWeight: 800,
                      color: '#0F172A',
                      marginBottom: '4px',
                    }}
                    labelFormatter={(label: any) => {
                      const iso = String(label ?? '').slice(0, 10);
                      const parts = iso.split('-');
                      if (parts.length === 3) {
                        return `${parts[2]}/${parts[1]}/${parts[0]}`;
                      }
                      return String(label ?? '');
                    }}
                    formatter={(val: any, name: string) => [
                      `${Number(val).toFixed(2)}%`, 
                      name === 'return_pct' ? 'Portfolio' : name === 'benchmark_spy_pct' ? 'S&P 500 (SPY)' : 'Nasdaq 100 (QQQ)'
                    ]}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="return_pct" 
                    name="return_pct"
                    stroke="#0052FF" 
                    strokeWidth={3} 
                    dot={false}
                    isAnimationActive={false}
                  />
                  {(compareMode === 'spy' || compareMode === 'todos') && (
                    <Line 
                      type="monotone" 
                      dataKey="benchmark_spy_pct" 
                      name="benchmark_spy_pct"
                      stroke="#94A3B8" 
                      strokeWidth={1.5} 
                      dot={false}
                      strokeDasharray="4 4"
                      isAnimationActive={false}
                    />
                  )}
                  {(compareMode === 'qqq' || compareMode === 'todos') && (
                    <Line 
                      type="monotone" 
                      dataKey="benchmark_qqq_pct" 
                      name="benchmark_qqq_pct"
                      stroke="#38BDF8" 
                      strokeWidth={1.5} 
                      dot={false}
                      strokeDasharray="2 2"
                      isAnimationActive={false}
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                —
              </div>
            )}
          </div>
        </div>

        {/* COLUMNA 2 (40%): GRÁFICO eToro ("Rendimiento") - Con comparativa SPY/QQQ en hover */}
        <div className="lg:col-span-2 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div>
            {/* Fila Superior: Título + Selector (h-9) */}
            <div className="h-9 flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0052FF]" />
                <span>Rendimiento</span>
              </h3>

              {/* Selector Desplegable Redondeado Estilo eToro (h-8) */}
              <div className="relative h-8 flex items-center">
                <select
                  value={rendimientoView}
                  onChange={(e) => setRendimientoView(e.target.value)}
                  className="h-8 appearance-none rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] pl-3 pr-7 text-xs font-extrabold text-[#0F172A] focus:outline-none focus:border-[#0052FF] cursor-pointer transition-colors"
                >
                  <option value="Todo">Todo</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-2.5 h-3.5 w-3.5 text-[#64748B] pointer-events-none" />
              </div>
            </div>

            {/* Línea Divisoria Gris */}
            <div className="border-b border-[#E2E8F0]/80 w-full" />

            {/* Fila Inferior (min-h-[36px]) */}
            <div className="min-h-[36px] flex items-center justify-between mt-3 mb-2">
              {hoveredBar ? (
                <>
                  <span className="text-[13px] font-bold text-[#64748B]">{hoveredBar.label}</span>
                  <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                    <div>
                      <span className="text-[13px] font-bold text-[#64748B]">Port: </span>
                      <span className={`text-[13px] sm:text-[14px] font-extrabold tabular-nums ${
                        (hoveredBar.portfolio ?? hoveredBar.return_pct ?? 0) >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                      }`}>
                        {formatPct(hoveredBar.portfolio ?? hoveredBar.return_pct, true, 2)}
                      </span>
                    </div>
                    {typeof (hoveredBar.sp500 ?? hoveredBar.spy_pct) === 'number' && (
                      <div>
                        <span className="text-[13px] font-bold text-[#64748B]">SPY: </span>
                        <span className="text-[13px] sm:text-[14px] font-extrabold text-[#64748B] tabular-nums">
                          {formatPct(hoveredBar.sp500 ?? hoveredBar.spy_pct, true, 2)}
                        </span>
                      </div>
                    )}
                    {typeof (hoveredBar.nasdaq ?? hoveredBar.qqq_pct) === 'number' && (
                      <div>
                        <span className="text-[13px] font-bold text-[#64748B]">QQQ: </span>
                        <span className="text-[13px] sm:text-[14px] font-extrabold text-[#0284C7] tabular-nums">
                          {formatPct(hoveredBar.nasdaq ?? hoveredBar.qqq_pct, true, 2)}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between w-full">
                  <span className="text-[13px] font-bold text-[#64748B]">
                    {rendimientoView === 'Todo' ? 'Retorno Total Acumulado' : `Retorno ${rendimientoView}`}
                  </span>
                  <span className={`text-[13px] sm:text-[14px] font-extrabold tabular-nums ${
                    dynamicRendimientoAcc >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                  }`}>
                    {formatPct(dynamicRendimientoAcc, true, 2)}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* ── GRÁFICO DE PISTAS VERTICALES CON BARRAS ESTILO eTORO (SINCRONIZADO CON LINECHART) ── */}
          <div className="h-60 w-full flex items-stretch pt-[12px] pb-[32px] pl-2">
            {/* Contenedor de Columnas con Pistas Verticales */}
            <div className="flex-1 h-full flex items-stretch gap-1.5 z-10 relative border-b border-[#D8DEE6]">
              {barDataItems.map((bar, idx) => {
                const retPort = bar.portfolio ?? bar.return_pct ?? 0;
                const hPort = Math.min(100, (Math.abs(retPort) / maxBarAbs) * 100);

                return (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredBar(bar)}
                    onMouseLeave={() => setHoveredBar(null)}
                    onClick={() => setHoveredBar(hoveredBar === bar ? null : bar)}
                    className="flex-1 relative flex flex-col items-center group cursor-pointer"
                  >
                    {/* Pista Vertical Fondo sutil eToro */}
                    <div className="w-full h-full bg-[#EDEFF4]/70 rounded-lg relative flex flex-col items-center overflow-hidden">
                      {/* Mitad Superior (>0%) */}
                      <div className="h-[50%] w-full flex items-end justify-center">
                        {retPort >= 0 && (
                          <div 
                            style={{ height: `${hPort}%` }} 
                            className="w-3 sm:w-5 rounded-t-md bg-gradient-to-b from-[#5B9A5F] to-[#3F7443] transition-all group-hover:brightness-110 shadow-sm" 
                          />
                        )}
                      </div>

                      {/* Mitad Inferior (<0%) */}
                      <div className="h-[50%] w-full flex items-start justify-center">
                        {retPort < 0 && (
                          <div 
                            style={{ height: `${hPort}%` }} 
                            className="w-3 sm:w-5 rounded-b-md bg-gradient-to-b from-[#B24040] to-[#892C2C] transition-all group-hover:brightness-110 shadow-sm" 
                          />
                        )}
                      </div>
                    </div>

                    {/* Label del Mes / Año en la exacta línea base del Eje X de LineChart */}
                    <div className="absolute top-full pt-[4px] leading-[12px] text-[10px] font-bold text-[#64748B] truncate max-w-[36px] text-center select-none">
                      {bar.label.split(' ')[0]}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Eje Y derecho con ancho exacto 48px alineado con LineChart */}
            <div className="w-[48px] pr-4 pl-1 shrink-0 text-right text-[11px] font-bold text-[#64748B] tabular-nums flex flex-col justify-between select-none pointer-events-none">
              <span className="-mt-1.5">{maxBarAbs}%</span>
              <span>0%</span>
              <span className="-mb-1.5">-{maxBarAbs}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── TARJETA BLANCO MATE: EXPOSICIÓN SECTORIAL (DONUT RECHARTS + LEYENDA DE PUNTOS CIRCULARES) ── */}
      {sectorExposureItems.length > 0 && (
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
          <div className="flex items-center justify-between border-b border-[#E2E8F0]/80 pb-3 mb-4">
            <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-[#0052FF]" />
              <span>Exposición Sectorial</span>
            </h3>
            <span className="text-[11px] font-semibold text-[#64748B]">
              Capital invertido
            </span>
          </div>

          <div className="flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10">
            {/* Gráfico Donut Recharts (innerRadius=60, outerRadius=80, Tooltip #000000 sin bordes) */}
            <div className="w-48 h-48 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sectorExposureItems}
                    dataKey="weight_pct"
                    nameKey="sector"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {sectorExposureItems.map((entry, idx) => (
                      <Cell
                        key={`sector-cell-${entry.sector}`}
                        fill={sectorColors[idx % sectorColors.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#000000',
                      border: 'none',
                      borderRadius: '10px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                      fontWeight: 700,
                      padding: '8px 12px',
                      boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
                    }}
                    itemStyle={{
                      color: '#FFFFFF',
                      fontWeight: 700,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                    formatter={(val: any, name: any) => [
                      `${Number(val).toFixed(1).replace('.', ',')}%`,
                      String(name),
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Leyenda Minimalista con Puntos Circulares (sin <Legend /> por defecto) */}
            <div className="w-full flex-1 max-w-xl grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-0.5 text-xs">
              {sectorExposureItems.map((item, idx) => {
                const dotColor = sectorColors[idx % sectorColors.length];
                return (
                  <div
                    key={item.sector}
                    className="flex items-center justify-between py-1 border-b border-[#E2E8F0]/50 last:border-b-0 sm:last:border-b"
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: dotColor }}
                      />
                      <span className="text-[#334155] font-semibold truncate">
                        {item.sector}
                      </span>
                    </div>
                    <span className="text-[#0F172A] font-bold tabular-nums shrink-0">
                      {item.weight_pct.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── AVISO SUTIL DE BALANCES PRÓXIMOS + TABLA DE POSICIONES ABIERTAS ── */}
      <div>
        {upcomingEarningsItems.length > 0 && (
          <div className="bg-[#F7F8FA] border border-[#D8DEE6] rounded-xl px-4 py-3 mb-3 flex flex-col gap-1.5 text-xs md:text-sm font-semibold text-[#0F172A]">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-500 shrink-0" />
              <BarChart2 className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="font-extrabold">Próximos balances en cartera:</span>
            </div>
            <ul className="pl-6 space-y-1">
              {upcomingEarningsItems.map((item, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-snug">
                  <span className="text-[#64748B] font-extrabold select-none">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] overflow-hidden font-sans">
        {/* Encabezado de la Tabla */}
        <div className="flex items-center justify-between p-4 border-b border-[#D8DEE6]">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#0F172A]">Posiciones</h3>
            <span className="text-xs font-extrabold px-2 py-0.5 rounded-md bg-[#EDEFF4] text-[#64748B]">
              {sortedOpenPositions.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Input File para CSV */}
            <label className="touch-manipulation flex items-center gap-1.5 rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] px-3 py-1.5 text-xs font-bold text-[#0F172A] cursor-pointer transition-all">
              <UploadCloud className="h-3.5 w-3.5 text-[#0052FF]" />
              <span className="hidden sm:inline">Importar CSV</span>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadCsv(file);
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* ── VISTA CELULAR (<768px): 3 COLUMNAS PROLIJAS (S24 360px-412px) CON PRICE FLASH TIPOGRÁFICO PURO ── */}
        <div className="block md:hidden divide-y divide-[#D8DEE6]">
          {sortedOpenPositions.map((pos) => {
            const cleanTicker = pos.symbol_ba.replace(/\.BA$/i, '');
            const posVal = currency === 'ARS' ? (pos.current_value_ars ?? 0) : (pos.current_value_usd_ccl ?? pos.current_value_usd ?? 0);
            const currPrice = currency === 'ARS' ? (pos.current_price_ars ?? 0) : (pos.price_cedear_usd ?? 0);
            const dayPct = pos.day_change_pct ?? 0;
            const pnlVal = currency === 'ARS' ? (pos.unrealized_pnl_ars ?? 0) : (pos.unrealized_pnl_usd_ccl ?? pos.unrealized_pnl_usd ?? 0);
            const pnlPct = currency === 'ARS' ? (pos.unrealized_pct_ars ?? 0) : (pos.unrealized_pct_usd_ccl ?? pos.unrealized_pct_usd ?? 0);
            const posWeight = currentVal > 0 ? (posVal / currentVal) * 100 : 0;
            const flash = priceFlashes[pos.symbol_ba];
            const quoteColorCls =
              flash === 'up'
                ? 'text-emerald-500'
                : flash === 'down'
                ? 'text-rose-500'
                : 'text-[#0F172A]';
            const dayVarColorCls =
              flash === 'up'
                ? 'text-emerald-500'
                : flash === 'down'
                ? 'text-rose-500'
                : dayPct >= 0
                ? 'text-[#059669]'
                : 'text-[#E11D48]';

            return (
              <div
                key={pos.symbol_ba}
                onClick={() => onSelectAsset(cleanTicker)}
                className="touch-manipulation grid grid-cols-3 items-center gap-1.5 px-3 py-3 hover:bg-[#EDEFF4] active:bg-[#D8DEE6] transition-colors cursor-pointer overflow-hidden"
              >
                {/* 1. Activo */}
                <div className="flex items-center gap-2 min-w-0 overflow-hidden">
                  <StockLogo ticker={pos.symbol_ba} size="md" />
                  <div className="min-w-0 overflow-hidden">
                    <div className="font-extrabold text-[#0F172A] text-[15px] sm:text-[16px] tracking-tight truncate leading-tight">
                      {cleanTicker}
                    </div>
                    <div className="text-[12px] text-[#64748B] font-semibold tabular-nums truncate leading-tight">
                      {posWeight.toFixed(1)}%
                    </div>
                  </div>
                </div>

                {/* 2. Hoy (En Vivo) - Estructurado en 3 renglones con Price Flash Tipográfico Puro */}
                <div className="flex flex-col items-end justify-center min-w-0 overflow-hidden text-right">
                  {/* Renglón 1: Precio Actual */}
                  <div className={`text-[14px] sm:text-[15px] font-extrabold tabular-nums tracking-tight leading-5 truncate max-w-full transition-colors duration-400 ease-out ${quoteColorCls}`}>
                    {maskMoney(currPrice)}
                  </div>
                  {/* Renglón 2: Cambio Diario Regular */}
                  <div className="text-[13px] font-bold tabular-nums leading-5 truncate max-w-full">
                    <span className={`transition-colors duration-400 ease-out ${dayVarColorCls}`}>
                      {formatPct(dayPct, true, 2)}
                    </span>
                  </div>
                  {/* Renglón 3: Pre-Market (☀️) / Post-Market (🌙) con píldora translúcida y color dinámico */}
                  <div className="min-h-[20px] flex items-center justify-end text-right max-w-full">
                    {pos.market_session && pos.market_session !== 'REGULAR' && pos.extended_change_pct !== null && pos.extended_change_pct !== undefined ? (
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[12px] leading-none tabular-nums ${
                          pos.market_session === 'PRE' ? 'bg-amber-500/10' : 'bg-blue-500/10'
                        }`}
                      >
                        {pos.market_session === 'PRE' ? (
                          <Sun className="w-3 h-3 text-amber-500 fill-amber-500/20 shrink-0" />
                        ) : (
                          <Moon className="w-3 h-3 text-blue-500 fill-blue-500/20 shrink-0" />
                        )}
                        <span className={pos.extended_change_pct >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                          {formatPct(pos.extended_change_pct, true, 2)}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-block h-5" />
                    )}
                  </div>
                </div>

                {/* 3. Total - Estructurado en 3 renglones con truncado controlado */}
                <div className="flex flex-col items-end justify-center min-w-0 overflow-hidden text-right">
                  {/* Renglón 1: Valor Total */}
                  <div className="text-[14px] sm:text-[15px] font-extrabold text-[#0F172A] tabular-nums tracking-tight leading-5 truncate max-w-full">
                    {maskMoney(posVal)}
                  </div>
                  {/* Renglón 2: Ganancia/Pérdida en dinero */}
                  <div className="text-[12px] font-extrabold tabular-nums leading-4 truncate max-w-full">
                    <span className={pnlVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                      {maskMoney(pnlVal, true)}
                    </span>
                  </div>
                  {/* Renglón 3: Porcentaje de ganancia/pérdida */}
                  <div className="h-4 flex items-center justify-end text-[11px] font-bold tabular-nums leading-4 truncate max-w-full">
                    <span className={pnlPct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}>
                      ({formatPct(pnlPct, true, 1)})
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── VISTA ESCRITORIO (>=768px): 7 COLUMNAS SIMÉTRICAS CON PRICE FLASH TIPOGRÁFICO PURO ── */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse table-fixed">
            <colgroup>
              <col className="w-[14.28%]" />
              <col className="w-[14.28%]" />
              <col className="w-[14.28%]" />
              <col className="w-[14.28%]" />
              <col className="w-[14.28%]" />
              <col className="w-[14.28%]" />
              <col className="w-[14.28%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-[#D8DEE6] bg-[#EDEFF4] text-xs uppercase font-extrabold text-[#64748B]">
                <th onClick={() => handleSort('weight')} className="touch-manipulation py-3.5 px-3 cursor-pointer hover:text-[#0F172A] overflow-hidden">
                  <div className="flex items-center gap-1 truncate"><span>Activo</span><ArrowUpDown className="h-3.5 w-3.5 shrink-0" /></div>
                </th>
                <th onClick={() => handleSort('open_qty')} className="touch-manipulation py-3.5 px-3 text-right cursor-pointer hover:text-[#0F172A] overflow-hidden">
                  <div className="flex items-center justify-end gap-1 truncate"><span>Cantidad</span><ArrowUpDown className="h-3.5 w-3.5 shrink-0" /></div>
                </th>
                <th onClick={() => handleSort('ppc')} className="touch-manipulation py-3.5 px-3 text-right cursor-pointer hover:text-[#0F172A] overflow-hidden">
                  <div className="flex items-center justify-end gap-1 truncate"><span>PPC</span><ArrowUpDown className="h-3.5 w-3.5 shrink-0" /></div>
                </th>
                <th onClick={() => handleSort('current_price')} className="touch-manipulation py-3.5 px-3 text-right cursor-pointer hover:text-[#0F172A] overflow-hidden">
                  <div className="flex items-center justify-end gap-1 truncate"><span>Hoy</span><ArrowUpDown className="h-3.5 w-3.5 shrink-0" /></div>
                </th>
                <th onClick={() => handleSort('pnl_pct')} className="touch-manipulation py-3.5 px-3 text-right cursor-pointer hover:text-[#0F172A] overflow-hidden">
                  <div className="flex items-center justify-end gap-1 truncate"><span>Ganancia / Pérdida %</span><ArrowUpDown className="h-3.5 w-3.5 shrink-0" /></div>
                </th>
                <th onClick={() => handleSort('unrealized_pnl')} className="touch-manipulation py-3.5 px-3 text-right cursor-pointer hover:text-[#0F172A] overflow-hidden">
                  <div className="flex items-center justify-end gap-1 truncate"><span>Ganancia / Pérdida $</span><ArrowUpDown className="h-3.5 w-3.5 shrink-0" /></div>
                </th>
                <th onClick={() => handleSort('current_value')} className="touch-manipulation py-3.5 px-3 text-right cursor-pointer hover:text-[#0F172A] overflow-hidden">
                  <div className="flex items-center justify-end gap-1 truncate"><span>Total</span><ArrowUpDown className="h-3.5 w-3.5 shrink-0" /></div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8DEE6]">
              {sortedOpenPositions.map((pos) => {
                const cleanTicker = pos.symbol_ba.replace(/\.BA$/i, '');
                const posVal = currency === 'ARS' ? (pos.current_value_ars ?? 0) : (pos.current_value_usd_ccl ?? pos.current_value_usd ?? 0);
                const ppcVal = currency === 'ARS' ? (pos.ppc_ars ?? 0) : (pos.ppc_cedear_usd ?? 0);
                const currPrice = currency === 'ARS' ? (pos.current_price_ars ?? 0) : (pos.price_cedear_usd ?? 0);
                const dayPct = pos.day_change_pct ?? 0;
                const pnlVal = currency === 'ARS' ? (pos.unrealized_pnl_ars ?? 0) : (pos.unrealized_pnl_usd_ccl ?? pos.unrealized_pnl_usd ?? 0);
                const pnlPct = currency === 'ARS' ? (pos.unrealized_pct_ars ?? 0) : (pos.unrealized_pct_usd_ccl ?? pos.unrealized_pct_usd ?? 0);
                const posWeight = currentVal > 0 ? (posVal / currentVal) * 100 : 0;
                const flash = priceFlashes[pos.symbol_ba];
                const quoteColorCls =
                  flash === 'up'
                    ? 'text-emerald-500'
                    : flash === 'down'
                    ? 'text-rose-500'
                    : 'text-[#0F172A]';
                const dayVarColorCls =
                  flash === 'up'
                    ? 'text-emerald-500'
                    : flash === 'down'
                    ? 'text-rose-500'
                    : dayPct >= 0
                    ? 'text-[#059669]'
                    : 'text-[#E11D48]';

                return (
                  <tr 
                    key={pos.symbol_ba}
                    onClick={() => onSelectAsset(cleanTicker)}
                    className="touch-manipulation hover:bg-[#EDEFF4] transition-colors cursor-pointer"
                  >
                    {/* 1. ACTIVO */}
                    <td className="py-3.5 px-3 overflow-hidden">
                      <div className="flex items-center gap-3 min-w-0">
                        <StockLogo ticker={pos.symbol_ba} size="md" />
                        <div className="min-w-0 overflow-hidden">
                          <div className="font-extrabold text-[#0F172A] text-[16px] md:text-[17px] tracking-tight truncate">{cleanTicker}</div>
                          <div className="text-[13px] md:text-[14px] text-[#64748B] font-semibold tabular-nums truncate">{posWeight.toFixed(1)}%</div>
                        </div>
                      </div>
                    </td>
                    {/* 2. CANTIDAD */}
                    <td className="py-3.5 px-3 text-right font-extrabold text-[#0F172A] text-[16px] md:text-[17px] tabular-nums overflow-hidden truncate">
                      {maskQty(pos.open_qty)}
                    </td>
                    {/* 3. PPC */}
                    <td className="py-3.5 px-3 text-right font-extrabold text-[#0F172A] text-[16px] md:text-[17px] tabular-nums overflow-hidden truncate">
                      {maskMoney(ppcVal)}
                    </td>
                    {/* 4. HOY */}
                    <td className="py-3.5 px-3 text-right overflow-hidden">
                      <div className="inline-flex flex-col items-end max-w-full">
                        <div className={`font-extrabold text-[16px] md:text-[17px] tabular-nums truncate max-w-full transition-colors duration-400 ease-out ${quoteColorCls}`}>
                          {maskMoney(currPrice)}
                        </div>
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          <span className={`text-[13px] sm:text-[14px] font-bold tabular-nums transition-colors duration-400 ease-out ${dayVarColorCls}`}>
                            {formatPct(dayPct, true, 2)}
                          </span>
                          {pos.market_session && pos.market_session !== 'REGULAR' && pos.extended_change_pct !== null && pos.extended_change_pct !== undefined && (
                            <span
                              className={`inline-flex items-center gap-1 text-xs tabular-nums px-1.5 py-0.5 rounded-md ${
                                pos.market_session === 'PRE' ? 'bg-amber-500/10' : 'bg-blue-500/10'
                              }`}
                              title={pos.market_session === 'PRE' ? 'Pre-Market' : 'Post-Market'}
                            >
                              {pos.market_session === 'PRE' ? (
                                <Sun className="w-3 h-3 text-amber-500 fill-amber-500/20 shrink-0" />
                              ) : (
                                <Moon className="w-3 h-3 text-blue-500 fill-blue-500/20 shrink-0" />
                              )}
                              <span className={pos.extended_change_pct >= 0 ? 'text-emerald-600 font-bold' : 'text-rose-600 font-bold'}>
                                {formatPct(pos.extended_change_pct, true, 2)}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    {/* 5. GANANCIA / PÉRDIDA % */}
                    <td className="py-3.5 px-3 text-right overflow-hidden">
                      <span className={`inline-block font-extrabold text-[16px] md:text-[17px] tabular-nums truncate max-w-full ${
                        pnlPct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                      }`}>
                        {formatPct(pnlPct)}
                      </span>
                    </td>
                    {/* 6. GANANCIA / PÉRDIDA $ */}
                    <td className="py-3.5 px-3 text-right overflow-hidden">
                      <span className={`inline-block font-extrabold text-[16px] md:text-[17px] tabular-nums truncate max-w-full ${
                        pnlVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                      }`}>
                        {maskMoney(pnlVal, true)}
                      </span>
                    </td>
                    {/* 7. TOTAL */}
                    <td className="py-3.5 px-3 text-right font-extrabold text-[#0F172A] text-[16px] md:text-[17px] tabular-nums overflow-hidden truncate">
                      {maskMoney(posVal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      </div>

      {/* ── SECCIONES COLAPSABLES: POSICIONES CERRADAS E HISTORIAL ── */}
      <div className="space-y-3">
        {/* Toggle Cerradas */}
        {closed_positions.length > 0 && (
          <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] overflow-hidden shadow-sm">
            <button
              onClick={() => setShowClosed(!showClosed)}
              className="w-full flex items-center justify-between p-4 text-xs font-bold text-[#0F172A] hover:bg-[#EDEFF4] transition-colors"
            >
              <span>Posiciones Cerradas ({closed_positions.length})</span>
              {showClosed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showClosed && (
              <div className="p-4 border-t border-[#D8DEE6] overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D8DEE6] text-xs text-[#64748B] font-extrabold">
                      <th className="py-2.5">Activo</th>
                      <th className="py-2.5 text-right">P&L Realizado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8DEE6]">
                    {closed_positions.map((cp) => {
                      const pnl = currency === 'ARS' ? cp.realized_pnl_ars : (cp.realized_pnl_usd ?? cp.realized_pnl_usd_ccl ?? 0);
                      const pnlPct = currency === 'ARS' ? (cp.realized_pct_ars ?? 0) : (cp.realized_pct_usd ?? 0);
                      return (
                        <tr key={cp.symbol_ba} className="hover:bg-[#EDEFF4]">
                          <td className="py-2.5 font-bold text-[#0F172A] text-[15px]">{cp.symbol_ba}</td>
                          <td className={`py-2.5 text-right font-extrabold text-[15px] tabular-nums ${pnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                            {maskMoney(pnl, true)} ({formatPct(pnlPct)})
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Toggle Transacciones */}
        {transactions.length > 0 && (
          <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] overflow-hidden shadow-sm">
            <button
              onClick={() => setShowTransactions(!showTransactions)}
              className="w-full flex items-center justify-between p-4 text-xs font-bold text-[#0F172A] hover:bg-[#EDEFF4] transition-colors"
            >
              <span>Historial de Transacciones ({transactions.length})</span>
              {showTransactions ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showTransactions && (
              <div className="p-4 border-t border-[#D8DEE6] overflow-x-auto max-h-96">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#D8DEE6] text-xs text-[#64748B] font-extrabold">
                      <th className="py-2.5">Fecha</th>
                      <th className="py-2.5">Activo</th>
                      <th className="py-2.5">Tipo</th>
                      <th className="py-2.5 text-center">Cantidad</th>
                      <th className="py-2.5 text-right">Precio</th>
                      <th className="py-2.5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8DEE6]">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#EDEFF4]">
                        <td className="py-2.5 text-[#64748B] tabular-nums whitespace-nowrap">
                          <span className="md:hidden">{formatTxDateShort(tx.trade_date)}</span>
                          <span className="hidden md:inline">{formatTxDateDisplay(tx.trade_date)}</span>
                        </td>
                        <td className="py-2.5 font-bold text-[#0F172A]">{tx.symbol}</td>
                        <td className="py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            tx.transaction_type === 'BUY' ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                          }`}>
                            {tx.transaction_type}
                          </span>
                        </td>
                        <td className="py-2.5 text-center font-bold tabular-nums text-[#0F172A]">{tx.quantity}</td>
                        <td className="py-2.5 text-right font-bold tabular-nums text-[#0F172A]">${tx.purchase_price.toLocaleString('es-AR')}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              onClick={() => openEditTransactionModal(tx)}
                              className="p-1 text-[#64748B] hover:text-[#0052FF] transition-colors"
                              title="Editar operación"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteTransaction(tx.id)}
                              className="p-1 text-[#64748B] hover:text-[#E11D48] transition-colors"
                              title="Eliminar"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── MODAL AGREGAR / EDITAR TRANSACCIÓN MANUAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#D8DEE6] bg-[#F7F8FA] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3 mb-4">
              <h3 className="text-base font-extrabold text-[#0F172A]">
                {editingTxId !== null ? 'Editar Operación' : 'Registrar Operación'}
              </h3>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingTxId(null);
                }}
                className="p-1 rounded-xl text-[#64748B] hover:bg-[#EDEFF4] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {txError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{txError}</span>
              </div>
            )}

            <form onSubmit={handleSaveTransaction} className="space-y-4 text-xs font-bold">
              {/* Buscador Predictivo restringido al universo oficial de CEDEARs (BYMA / Comafi) */}
              <div ref={tickerDropdownRef} className="relative">
                <label className="text-[#64748B] block mb-1">Ticket</label>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8] pointer-events-none" />
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    placeholder="Buscar"
                    value={formData.symbol}
                    onFocus={() => setIsTickerDropdownOpen(true)}
                    onChange={(e) => {
                      // Estrictamente actualiza symbol sin tocar purchase_price
                      setFormData((prev) => ({ ...prev, symbol: e.target.value }));
                      setIsTickerDropdownOpen(true);
                      setHighlightedTickerIdx(-1);
                    }}
                    onKeyDown={(e) => {
                      if (!isTickerDropdownOpen || modalTickerSuggestions.length === 0) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setHighlightedTickerIdx((prev) =>
                          prev < modalTickerSuggestions.length - 1 ? prev + 1 : 0
                        );
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setHighlightedTickerIdx((prev) =>
                          prev > 0 ? prev - 1 : modalTickerSuggestions.length - 1
                        );
                      } else if (e.key === 'Enter' && highlightedTickerIdx >= 0) {
                        e.preventDefault();
                        const chosen = modalTickerSuggestions[highlightedTickerIdx];
                        if (chosen) {
                          setFormData((prev) => ({
                            ...prev,
                            symbol: chosen.ticker_usd.toUpperCase(),
                          }));
                          setIsTickerDropdownOpen(false);
                          setHighlightedTickerIdx(-1);
                        }
                      } else if (e.key === 'Escape') {
                        setIsTickerDropdownOpen(false);
                        setHighlightedTickerIdx(-1);
                      }
                    }}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white pl-9 pr-3 py-2 text-sm text-[#0F172A] placeholder-[#94A3B8] font-bold focus:border-[#0052FF] focus:outline-none"
                  />
                </div>

                {isTickerDropdownOpen && modalTickerSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 py-1 bg-white border border-[#D8DEE6] rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto">
                    {modalTickerSuggestions.map((item, idx) => {
                      const isHighlighted = idx === highlightedTickerIdx;
                      return (
                        <div
                          key={item.ticker_ba}
                          onMouseEnter={() => setHighlightedTickerIdx(idx)}
                          onClick={() => {
                            // Estrictamente asigna ticker sin pre-completar precio de mercado
                            setFormData((prev) => ({
                              ...prev,
                              symbol: item.ticker_usd.toUpperCase(),
                            }));
                            setIsTickerDropdownOpen(false);
                            setHighlightedTickerIdx(-1);
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer transition-colors ${
                            isHighlighted ? 'bg-[#EDEFF4]' : 'hover:bg-[#F7F8FA]'
                          }`}
                        >
                          <StockLogo ticker={item.ticker_usd} size="sm" />
                          <span className="font-extrabold text-xs text-[#0F172A] shrink-0">
                            {item.ticker_usd}
                          </span>
                          <span className="text-xs font-medium text-[#64748B] truncate flex-1">
                            {item.name}
                          </span>
                          <span className="rounded bg-[#EDEFF4] px-1.5 py-0.5 text-[10px] font-bold text-[#64748B] shrink-0">
                            CEDEAR {item.ratio}:1
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Selector de Fecha idéntico a FinanceTab: dd/mm/aaaa + showPicker() */}
                <div>
                  <label className="text-[#64748B] block mb-1">Fecha</label>
                  <div
                    onClick={() => {
                      try {
                        txDateInputRef.current?.showPicker();
                      } catch {
                        txDateInputRef.current?.focus();
                      }
                    }}
                    className="relative flex items-center justify-between w-full rounded-xl border border-[#D8DEE6] bg-white hover:border-[#0052FF] px-3 py-2 cursor-pointer transition-all group"
                  >
                    <span className="text-sm font-bold text-[#0F172A] tabular-nums select-none">
                      {formatTxDateDisplay(formData.trade_date)}
                    </span>
                    <Calendar className="h-4 w-4 text-[#64748B] group-hover:text-[#0052FF] transition-colors pointer-events-none" />
                    <input
                      ref={txDateInputRef}
                      type="date"
                      value={formData.trade_date}
                      onChange={(e) => setFormData({ ...formData, trade_date: e.target.value })}
                      required
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[#64748B] block mb-1">Tipo de Operación</label>
                  <select
                    value={formData.transaction_type}
                    onChange={(e) => setFormData({ ...formData, transaction_type: e.target.value as 'BUY' | 'SELL' })}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white px-3 py-2 text-sm text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none"
                  >
                    <option value="BUY">COMPRA (BUY)</option>
                    <option value="SELL">VENTA (SELL)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[#64748B] block mb-1">Cantidad</label>
                  <input
                    type="number"
                    step="any"
                    min="0.00001"
                    required
                    placeholder="ej. 10"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white px-3 py-2 text-sm text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[#64748B] block mb-1">Precio (ARS)</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    placeholder="-"
                    value={formData.purchase_price}
                    onChange={(e) => setFormData({ ...formData, purchase_price: e.target.value })}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white px-3 py-2 text-sm text-[#0F172A] font-bold placeholder-[#94A3B8] focus:border-[#0052FF] focus:outline-none tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingTxId(null);
                  }}
                  className="rounded-xl border border-[#D8DEE6] bg-white px-4 py-2 text-xs font-bold text-[#64748B] hover:bg-[#EDEFF4]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingTx}
                  className="rounded-xl bg-[#0052FF] hover:bg-[#0042D0] px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
                >
                  {submittingTx ? 'Guardando...' : editingTxId !== null ? 'Guardar Cambios' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
