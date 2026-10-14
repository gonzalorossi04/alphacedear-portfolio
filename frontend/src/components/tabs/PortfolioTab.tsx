// src/components/tabs/PortfolioTab.tsx
import React, { useState, useMemo, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '../../store/useAppStore';
import { 
  PlusCircle, 
  Trash2, 
  UploadCloud, 
  ChevronDown, 
  ChevronUp, 
  ArrowUpRight, 
  TrendingUp, 
  TrendingDown, 
  Layers, 
  Briefcase,
  X,
  CheckCircle2,
  AlertCircle,
  BarChart3,
  Calendar,
  ArrowUpDown
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip 
} from 'recharts';
import { PortfolioResponse, PerformanceResponse, Transaction, MonthlyReturnItem, YearlyReturnItem } from '../../types';
import { addTransaction, deleteTransaction, fetchPerformance } from '../../services/api';
import { StockLogo } from '../common/StockLogo';
import { LoadingSpinner } from '../common/LoadingSpinner';

interface PortfolioTabProps {
  data: PortfolioResponse | null;
  loading: boolean;
  selectedPortfolioId: string;
  onSelectPortfolio: (id: string) => void;
  onUploadCsv: (file: File) => void;
  onSelectAsset: (ticker: string) => void;
  onReload: () => void;
}

type CompareMode = 'solo' | 'spy' | 'qqq' | 'todos';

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
  const customStartDate = useAppStore((s) => s.customStartDate) || '';
  const setCustomStartDate = useAppStore((s) => s.setCustomStartDate);
  const customEndDate = useAppStore((s) => s.customEndDate) || '';
  const setCustomEndDate = useAppStore((s) => s.setCustomEndDate);
  const compareMode = useAppStore((s) => s.compareMode);
  const setCompareMode = useAppStore((s) => s.setCompareMode);
  const rendimientoView = useAppStore((s) => s.rendimientoView);
  const setRendimientoView = useAppStore((s) => s.setRendimientoView);

  const [hoveredBar, setHoveredBar] = useState<MonthlyReturnItem | YearlyReturnItem | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [showTransactions, setShowTransactions] = useState(false);

  // Ordenamiento interactivo de posiciones
  const [sortField, setSortField] = useState<string | null>('current_value');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Modal para agregar transacción manual
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submittingTx, setSubmittingTx] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    symbol: 'NVDA.BA',
    trade_date: new Date().toISOString().slice(0, 10).replace(/-/g, ''),
    transaction_type: 'BUY' as 'BUY' | 'SELL',
    quantity: 1,
    purchase_price: 15000,
    commission: 0,
    comment: '',
  });

  // Performance histórica reactiva
  const perfCurrency = currency === 'ARS' ? 'ARS' : 'Dólar Contado con Liqui';
  const { data: performanceData = null, isLoading: loadingPerf } = useQuery<PerformanceResponse | null>({
    queryKey: ['performance', selectedPortfolioId, timeframe, perfCurrency, customStartDate, customEndDate],
    queryFn: () => fetchPerformance(
      selectedPortfolioId, 
      timeframe, 
      perfCurrency, 
      false, 
      timeframe === 'CUSTOM' ? customStartDate : undefined, 
      timeframe === 'CUSTOM' ? customEndDate : undefined
    ),
    staleTime: 15000,
  });

  // Años dinámicos por portfolio
  const availableYears = useMemo(() => {
    return performanceData?.available_years || [new Date().getFullYear()];
  }, [performanceData]);

  useEffect(() => {
    if (availableYears.length > 0 && rendimientoView !== 'Todo' && rendimientoView !== 'year') {
      const yrNum = parseInt(rendimientoView, 10);
      if (!isNaN(yrNum) && !availableYears.includes(yrNum)) {
        setRendimientoView(String(availableYears[0]));
      }
    }
  }, [availableYears, rendimientoView, setRendimientoView]);

  const rendimientoOptions = useMemo(() => {
    return ['Todo', ...availableYears.map(String), 'year'];
  }, [availableYears]);

  // Extraer datos con fallbacks seguros
  const kpi = data?.kpi || ({} as any);
  const open_positions = data?.open_positions || [];
  const closed_positions = data?.closed_positions || [];
  const transactions = data?.transactions || [];

  // Formateador numérico
  const fmt = (val: number | undefined | null) => {
    if (typeof val !== 'number' || isNaN(val)) return '$0';
    return (
      '$' +
      Math.abs(val).toLocaleString('es-AR', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })
    );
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

      if (sortField === 'open_qty') {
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
      } else if (sortField === 'current_value') {
        aVal = currency === 'ARS' ? (a.current_value_ars ?? 0) : (a.current_value_usd_ccl ?? a.current_value_usd ?? 0);
        bVal = currency === 'ARS' ? (b.current_value_ars ?? 0) : (b.current_value_usd_ccl ?? b.current_value_usd ?? 0);
      } else if (sortField === 'unrealized_pnl') {
        aVal = currency === 'ARS' ? (a.unrealized_pnl_ars ?? 0) : (a.unrealized_pnl_usd_ccl ?? a.unrealized_pnl_usd ?? 0);
        bVal = currency === 'ARS' ? (b.unrealized_pnl_ars ?? 0) : (b.unrealized_pnl_usd_ccl ?? b.unrealized_pnl_usd ?? 0);
      }
      return sortDirection === 'desc' ? bVal - aVal : aVal - bVal;
    });
  }, [open_positions, sortField, sortDirection, currency]);

  // Segmentos de años para eje X jerárquico TWR
  const yearSegments = useMemo(() => {
    if (!performanceData?.series || performanceData.series.length === 0) return [];
    const series = performanceData.series;
    const total = series.length;
    const segs: { year: number; count: number; widthPct: number }[] = [];

    series.forEach((pt) => {
      const yr = parseInt(pt.date.slice(0, 4), 10);
      const last = segs[segs.length - 1];
      if (!last || last.year !== yr) {
        segs.push({ year: yr, count: 1, widthPct: 0 });
      } else {
        last.count += 1;
      }
    });

    segs.forEach(s => {
      s.widthPct = Math.round((s.count / (total || 1)) * 1000) / 10;
    });
    return segs;
  }, [performanceData]);

  // Datos para gráfico de columnas mes a mes
  const barDataItems = useMemo(() => {
    if (!performanceData) return [];
    if (rendimientoView === 'year') {
      return performanceData.yearly_returns || [];
    }
    const allMonths = performanceData.monthly_returns || [];
    if (rendimientoView === 'Todo') return allMonths;
    const targetYr = parseInt(rendimientoView, 10);
    if (!isNaN(targetYr)) {
      return allMonths.filter(m => m.year === targetYr);
    }
    return allMonths;
  }, [performanceData, rendimientoView]);

  // Eje Y simétrico centrado en 0%
  const maxBarAbs = useMemo(() => {
    if (!barDataItems || barDataItems.length === 0) return 10;
    const maxVal = Math.max(
      ...barDataItems.flatMap(b => [
        Math.abs(b?.portfolio ?? b?.return_pct ?? 0),
        Math.abs(b?.sp500 ?? b?.spy_pct ?? 0),
        Math.abs(b?.nasdaq ?? b?.qqq_pct ?? 0),
      ])
    );
    return Math.max(10, Math.ceil(maxVal * 1.15));
  }, [barDataItems]);

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingTx(true);
    setTxError(null);
    try {
      const sym = formData.symbol.toUpperCase().trim();
      const symbolFormatted = sym.endsWith('.BA') ? sym : `${sym}.BA`;
      await addTransaction({
        portfolio_id: selectedPortfolioId,
        symbol: symbolFormatted,
        trade_date: formData.trade_date,
        transaction_type: formData.transaction_type,
        quantity: Number(formData.quantity),
        purchase_price: Number(formData.purchase_price),
        commission: Number(formData.commission || 0),
        comment: formData.comment || undefined,
      });
      setIsModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['portfolio', selectedPortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['performance', selectedPortfolioId] });
      onReload();
    } catch (err: any) {
      setTxError(err.message || 'Error al guardar la transacción');
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleDeleteTransaction = async (txId: number) => {
    if (!window.confirm(`¿Eliminar transacción #${txId}?`)) return;
    try {
      await deleteTransaction(txId, selectedPortfolioId);
      queryClient.invalidateQueries({ queryKey: ['portfolio', selectedPortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['performance', selectedPortfolioId] });
      onReload();
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  // Solo Spinner si aún no hay datos cargados
  if (loading && !data) {
    return <LoadingSpinner className="h-96" />;
  }

  // Métricas Doble Benchmark Header
  const portFinal = performanceData?.period_return_pct ?? 0;
  const spyFinal = performanceData?.benchmark_spy_pct ?? null;
  const qqqFinal = performanceData?.benchmark_qqq_pct ?? null;
  const alphaSpy = performanceData?.alpha_sp500 ?? performanceData?.alpha_spy_pct ?? null;
  const alphaQqq = performanceData?.alpha_nasdaq ?? performanceData?.alpha_qqq_pct ?? null;

  return (
    <div className="space-y-6 p-4 sm:p-6 text-[#0F172A] bg-[#F4F6F9]">
      {/* ── BARRA SUPERIOR: SELECTOR DE PORTAFOLIO, AGREGAR TX Y SELECTOR DE MONEDA ── */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        {/* Selector de Portafolio y Botón + Agregar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-2xl border border-[#E2E8F0] bg-white p-1 text-xs shadow-sm">
            <button
              onClick={() => onSelectPortfolio('portfolio_1')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-bold transition-all ${
                selectedPortfolioId === 'portfolio_1'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Portfolio Principal</span>
            </button>
            <button
              onClick={() => onSelectPortfolio('portfolio_2')}
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-bold transition-all ${
                selectedPortfolioId === 'portfolio_2'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Portfolio Secundario</span>
            </button>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 rounded-2xl bg-[#0052FF] text-white px-3.5 py-1.5 text-xs font-bold hover:bg-[#0052FF]/90 transition-all shadow-sm active:scale-95"
          >
            <PlusCircle className="h-4 w-4" />
            <span>+ Agregar</span>
          </button>
        </div>

        {/* Selector de Moneda */}
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-2xl border border-[#E2E8F0] bg-white p-1 text-xs font-semibold shadow-sm">
            <button
              onClick={() => setCurrency('ARS')}
              className={`rounded-xl px-3.5 py-1.5 transition-all ${
                currency === 'ARS'
                  ? 'bg-[#0052FF] text-white font-bold shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              ARS ($)
            </button>
            <button
              onClick={() => setCurrency('USD')}
              className={`rounded-xl px-3.5 py-1.5 transition-all ${
                currency === 'USD'
                  ? 'bg-[#0052FF] text-white font-bold shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              USD (CCL)
            </button>
          </div>
        </div>
      </div>

      {/* ── BENTO GRID: KPIS PRINCIPALES (TARJETAS BLANCAS COCOS) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        {/* 1. Valor Total */}
        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">Valor Total</span>
            <span className="text-[10px] font-mono font-bold text-[#0052FF]">{currency}</span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {fmt(currentVal)}
          </div>
          <div className="mt-2 text-[11px] font-semibold text-[#64748B]">
            {open_positions.length} posiciones activas
          </div>
        </div>

        {/* 2. Costo Total */}
        <div className="col-span-1 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <span className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">Costo Invertido</span>
          <div className="mt-3 text-xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {fmt(currentCost)}
          </div>
          <div className="mt-2 text-[11px] font-semibold text-[#64748B]">
            Base histórica
          </div>
        </div>

        {/* 3. Ganancia No Realizada (Abierto) */}
        <div className="col-span-1 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">Ganancia Abierta</span>
            <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md tabular-nums ${
              unrealizedPnl >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {unrealizedPct >= 0 ? '+' : ''}{(unrealizedPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className={`mt-3 text-xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${
            unrealizedPnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {unrealizedPnl >= 0 ? '+' : ''}{fmt(unrealizedPnl)}
          </div>
          <div className="mt-2 text-[11px] font-semibold text-[#64748B]">
            Posiciones actuales
          </div>
        </div>

        {/* 4. Variación Hoy (En Vivo) */}
        <div className="col-span-1 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">Hoy (En Vivo)</span>
            <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md tabular-nums ${
              dayChangeVal >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {dayChangePct >= 0 ? '+' : ''}{(dayChangePct ?? 0).toFixed(2)}%
            </span>
          </div>
          <div className={`mt-3 text-xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${
            dayChangeVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {dayChangeVal >= 0 ? '+' : ''}{fmt(dayChangeVal)}
          </div>
          <div className="mt-2 text-[11px] font-semibold text-[#64748B]">
            Rueda actual
          </div>
        </div>

        {/* 5. P&L Total */}
        <div className="col-span-1 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold tracking-wider text-[#64748B] uppercase">P&L Total</span>
            <span className={`text-[10px] font-extrabold px-1.5 py-0.2 rounded-md tabular-nums ${
              totalPnl >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {totalReturnPct >= 0 ? '+' : ''}{(totalReturnPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className={`mt-3 text-xl sm:text-3xl font-extrabold tracking-tight tabular-nums ${
            totalPnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {totalPnl >= 0 ? '+' : ''}{fmt(totalPnl)}
          </div>
          <div className="mt-2 text-[11px] font-semibold text-[#64748B]">
            Abierto + Realizado
          </div>
        </div>
      </div>

      {/* ── BENTO GRID: CURVA TWR (60%) / COLUMNAS RENDIMIENTO (40%) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* COLUMNA 1 (60%): EVOLUCIÓN TWR EXCLUSIVA YTD, ALL, CUSTOM */}
        <div className="lg:col-span-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3 mb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0052FF]" />
                Retorno Acumulado TWR vs. Índices
              </h3>

              {/* Timeframes Exclusivos YTD, ALL y Personalizado */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex rounded-xl border border-[#E2E8F0] bg-slate-50 p-0.5 text-xs font-mono font-bold">
                  {(['YTD', 'ALL', 'CUSTOM'] as const).map((tf) => (
                    <button
                      key={tf}
                      onClick={() => setTimeframe(tf)}
                      className={`rounded-lg px-3 py-1 transition-all ${
                        timeframe === tf
                          ? 'bg-[#0052FF] text-white shadow-sm'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      {tf === 'CUSTOM' ? 'Personalizado' : tf}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Inputs de Fecha para rango Personalizado (CUSTOM) */}
            {timeframe === 'CUSTOM' && (
              <div className="flex flex-wrap items-center gap-2 mb-3 bg-slate-50 border border-[#E2E8F0] p-2.5 rounded-xl text-xs">
                <span className="text-[#64748B] font-semibold">Desde:</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-xs text-[#0F172A] font-mono focus:border-[#0052FF] focus:outline-none"
                />
                <span className="text-[#64748B] font-semibold">Hasta:</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-xs text-[#0F172A] font-mono focus:border-[#0052FF] focus:outline-none"
                />
              </div>
            )}

            {/* Selector de Comparación y Resumen */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-1.5 text-xs">
                <div className="flex rounded-xl border border-[#E2E8F0] bg-slate-50 p-0.5 text-[11px] font-semibold">
                  <button
                    onClick={() => setCompareMode('solo')}
                    className={`rounded-lg px-2.5 py-0.5 transition-all ${compareMode === 'solo' ? 'bg-white text-[#0F172A] shadow-sm font-bold' : 'text-[#64748B] hover:text-[#0F172A]'}`}
                  >
                    Solo
                  </button>
                  <button
                    onClick={() => setCompareMode('spy')}
                    className={`rounded-lg px-2.5 py-0.5 transition-all ${compareMode === 'spy' ? 'bg-[#0052FF]/10 text-[#0052FF] font-bold' : 'text-[#64748B] hover:text-[#0F172A]'}`}
                  >
                    vs SPY
                  </button>
                  <button
                    onClick={() => setCompareMode('qqq')}
                    className={`rounded-lg px-2.5 py-0.5 transition-all ${compareMode === 'qqq' ? 'bg-[#0052FF]/10 text-[#0052FF] font-bold' : 'text-[#64748B] hover:text-[#0F172A]'}`}
                  >
                    vs QQQ
                  </button>
                  <button
                    onClick={() => setCompareMode('todos')}
                    className={`rounded-lg px-2.5 py-0.5 transition-all ${compareMode === 'todos' ? 'bg-[#0052FF]/10 text-[#0052FF] font-bold' : 'text-[#64748B] hover:text-[#0F172A]'}`}
                  >
                    Todos
                  </button>
                </div>
              </div>

              {performanceData && (
                <div className="flex items-center gap-3 text-xs tabular-nums font-mono">
                  <div>
                    <span className="text-[#64748B]">Portfolio: </span>
                    <span className={`font-bold ${portFinal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                      {portFinal >= 0 ? '+' : ''}{portFinal.toFixed(2)}%
                    </span>
                  </div>
                  {typeof spyFinal === 'number' && compareMode !== 'solo' && (
                    <div>
                      <span className="text-[#64748B]">SPY: </span>
                      <span className="font-bold text-[#64748B]">
                        {spyFinal >= 0 ? '+' : ''}{spyFinal.toFixed(2)}%
                      </span>
                    </div>
                  )}
                  {typeof qqqFinal === 'number' && (compareMode === 'qqq' || compareMode === 'todos') && (
                    <div>
                      <span className="text-[#64748B]">QQQ: </span>
                      <span className="font-bold text-[#0284C7]">
                        {qqqFinal >= 0 ? '+' : ''}{qqqFinal.toFixed(2)}%
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Gráfico Recharts TWR */}
          <div className="h-60 w-full pt-1">
            {loadingPerf ? (
              <LoadingSpinner className="h-full" />
            ) : performanceData && performanceData.series && performanceData.series.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={performanceData.series}>
                  <XAxis 
                    dataKey="date" 
                    stroke="#94A3B8" 
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    tickFormatter={(d) => {
                      const m = parseInt(d.slice(5, 7), 10);
                      const mNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
                      return mNames[m - 1] || d;
                    }}
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                  />
                  <YAxis 
                    stroke="#94A3B8" 
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    tickFormatter={(v) => `${v}%`}
                    tickLine={false}
                    axisLine={false}
                    domain={['auto', 'auto']}
                    orientation="right"
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#FFFFFF', 
                      borderColor: '#E2E8F0', 
                      borderRadius: '16px', 
                      color: '#0F172A',
                      fontSize: '11px',
                      fontVariantNumeric: 'tabular-nums',
                      boxShadow: '0 4px 20px -4px rgba(15,23,42,0.1)'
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

          {/* Eje X Jerárquico de Años */}
          {yearSegments.length > 0 && (
            <div className="flex w-full border-t border-[#E2E8F0] mt-1 pt-1 text-[10px] font-mono text-[#64748B]">
              {yearSegments.map((seg, idx) => (
                <div 
                  key={seg.year} 
                  style={{ width: `${seg.widthPct}%` }}
                  className={`flex items-center justify-center relative py-0.5 ${idx > 0 ? 'border-l border-[#E2E8F0]' : ''}`}
                >
                  <span className="font-bold text-[#64748B]">{seg.year}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* COLUMNA 2 (40%): GRÁFICO MES A MES CON AÑOS DINÁMICOS Y DOBLE BENCHMARK */}
        <div className="lg:col-span-2 rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0052FF]" />
                Rendimiento Mes a Mes
              </h3>

              {/* Selector de Años Dinámicos */}
              <div className="flex rounded-xl border border-[#E2E8F0] bg-slate-50 p-0.5 text-[10px] font-mono font-bold">
                {rendimientoOptions.map((v) => (
                  <button
                    key={v}
                    onClick={() => setRendimientoView(v)}
                    className={`rounded-lg px-2 py-0.5 transition-all ${
                      rendimientoView === v
                        ? 'bg-[#0052FF] text-white shadow-sm'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {v === 'Todo' ? 'Todo' : v === 'year' ? 'Año' : v}
                  </button>
                ))}
              </div>
            </div>

            {/* Tarjetas Comparativas Compactas Doble Benchmark */}
            <div className="grid grid-cols-3 gap-2 mb-3">
              {/* Mi Cartera */}
              <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/50 p-2 text-center">
                <span className="text-[10px] font-semibold text-[#64748B] block">Cartera</span>
                <span className={`text-xs font-extrabold tabular-nums font-mono ${portFinal >= 0 ? 'text-[#0052FF]' : 'text-[#E11D48]'}`}>
                  {portFinal >= 0 ? '+' : ''}{portFinal.toFixed(1)}%
                </span>
              </div>

              {/* S&P 500 */}
              <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/50 p-2 text-center">
                <div className="flex items-center justify-center gap-1">
                  <span className="text-[10px] font-semibold text-[#64748B]">S&P 500</span>
                  {alphaSpy !== null && (
                    <span className={`text-[9px] font-bold px-1 rounded ${alphaSpy >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'}`}>
                      α {alphaSpy >= 0 ? '+' : ''}{alphaSpy.toFixed(1)}
                    </span>
                  )}
                </div>
                <span className="text-xs font-extrabold tabular-nums font-mono text-[#64748B]">
                  {spyFinal !== null ? `${spyFinal >= 0 ? '+' : ''}${spyFinal.toFixed(1)}%` : '—'}
                </span>
              </div>

              {/* Nasdaq 100 */}
              <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/50 p-2 text-center">
                <div className="flex items-center justify-center gap-1">
                  <span className="text-[10px] font-semibold text-[#64748B]">Nasdaq</span>
                  {alphaQqq !== null && (
                    <span className={`text-[9px] font-bold px-1 rounded ${alphaQqq >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'}`}>
                      α {alphaQqq >= 0 ? '+' : ''}{alphaQqq.toFixed(1)}
                    </span>
                  )}
                </div>
                <span className="text-xs font-extrabold tabular-nums font-mono text-[#0284C7]">
                  {qqqFinal !== null ? `${qqqFinal >= 0 ? '+' : ''}${qqqFinal.toFixed(1)}%` : '—'}
                </span>
              </div>
            </div>

            {/* Hover Tooltip / Stats */}
            <div className="h-5 flex items-center justify-between text-xs tabular-nums mb-1 font-mono">
              {hoveredBar ? (
                <>
                  <span className="font-bold text-[#0F172A]">{hoveredBar.label}</span>
                  <div className="flex items-center gap-2">
                    <span className={`font-extrabold ${(hoveredBar.portfolio ?? hoveredBar.return_pct ?? 0) >= 0 ? 'text-[#0052FF]' : 'text-[#E11D48]'}`}>
                      P: {(hoveredBar.portfolio ?? hoveredBar.return_pct ?? 0) >= 0 ? '+' : ''}{(hoveredBar.portfolio ?? hoveredBar.return_pct ?? 0).toFixed(1)}%
                    </span>
                    <span className="text-[10px] text-[#64748B]">
                      SPY: {(hoveredBar.sp500 ?? hoveredBar.spy_pct ?? 0) >= 0 ? '+' : ''}{(hoveredBar.sp500 ?? hoveredBar.spy_pct ?? 0).toFixed(1)}%
                    </span>
                    <span className="text-[10px] text-[#0284C7]">
                      QQQ: {(hoveredBar.nasdaq ?? hoveredBar.qqq_pct ?? 0) >= 0 ? '+' : ''}{(hoveredBar.nasdaq ?? hoveredBar.qqq_pct ?? 0).toFixed(1)}%
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-3 text-[10px] text-[#64748B]">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#0052FF]" /> Cartera</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#94A3B8]" /> S&P 500</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#38BDF8]" /> Nasdaq 100</span>
                </div>
              )}
            </div>
          </div>

          {/* Gráfico de Columnas Triples (Cartera vs SPY vs QQQ) */}
          <div className="relative h-52 w-full flex items-center pt-2">
            {/* Eje Y a la derecha */}
            <div className="absolute right-0 top-0 bottom-6 flex flex-col justify-between text-[10px] font-mono text-[#64748B] pointer-events-none pr-1">
              <span>+{maxBarAbs}%</span>
              <span>0%</span>
              <span>-{maxBarAbs}%</span>
            </div>

            {/* Línea horizontal central 0% */}
            <div className="absolute left-0 right-7 top-[50%] -translate-y-1/2 border-b border-slate-200 z-0" />

            {/* Contenedor de Barras */}
            <div className="w-[calc(100%-28px)] h-[calc(100%-24px)] flex items-stretch gap-1 z-10">
              {barDataItems.map((bar, idx) => {
                const retPort = bar.portfolio ?? bar.return_pct ?? 0;
                const retSpy  = bar.sp500 ?? bar.spy_pct ?? 0;
                const retQqq  = bar.nasdaq ?? bar.qqq_pct ?? 0;

                const hPort = Math.min(100, (Math.abs(retPort) / maxBarAbs) * 100);
                const hSpy  = Math.min(100, (Math.abs(retSpy)  / maxBarAbs) * 100);
                const hQqq  = Math.min(100, (Math.abs(retQqq)  / maxBarAbs) * 100);

                return (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredBar(bar)}
                    onMouseLeave={() => setHoveredBar(null)}
                    className="flex-1 relative flex flex-col items-center group cursor-pointer"
                  >
                    {/* Mitad Superior (>0%) */}
                    <div className="h-[50%] w-full flex items-end justify-center gap-0.5">
                      {retPort >= 0 && (
                        <div style={{ height: `${hPort}%` }} className="w-2 sm:w-2.5 rounded-t-sm bg-[#0052FF] transition-all group-hover:brightness-110" />
                      )}
                      {retSpy >= 0 && (
                        <div style={{ height: `${hSpy}%` }} className="w-1.5 rounded-t-sm bg-[#94A3B8] transition-all" />
                      )}
                      {retQqq >= 0 && (
                        <div style={{ height: `${hQqq}%` }} className="w-1.5 rounded-t-sm bg-[#38BDF8] transition-all" />
                      )}
                    </div>

                    {/* Mitad Inferior (<0%) */}
                    <div className="h-[50%] w-full flex items-start justify-center gap-0.5">
                      {retPort < 0 && (
                        <div style={{ height: `${hPort}%` }} className="w-2 sm:w-2.5 rounded-b-sm bg-[#E11D48] transition-all group-hover:brightness-110" />
                      )}
                      {retSpy < 0 && (
                        <div style={{ height: `${hSpy}%` }} className="w-1.5 rounded-b-sm bg-[#94A3B8] transition-all" />
                      )}
                      {retQqq < 0 && (
                        <div style={{ height: `${hQqq}%` }} className="w-1.5 rounded-b-sm bg-[#38BDF8] transition-all" />
                      )}
                    </div>

                    {/* Label del Mes */}
                    <div className="absolute -bottom-5 text-[9px] font-mono text-[#64748B] truncate max-w-[28px] text-center">
                      {bar.label.split(' ')[0]}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ── TABLA DE POSICIONES ABIERTAS ── */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] overflow-hidden">
        {/* Encabezado de la Tabla */}
        <div className="flex items-center justify-between p-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold text-[#0F172A]">Posiciones</h3>
            <span className="text-xs font-bold font-mono px-2 py-0.5 rounded-md bg-slate-100 text-[#64748B]">
              {sortedOpenPositions.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Input File para CSV */}
            <label className="flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-[#0F172A] cursor-pointer transition-all">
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

        {/* ── VISTA CELULAR (<768px): 3 COLUMNAS LIMPIAS SIN SCROLL HORIZONTAL ── */}
        <div className="block md:hidden divide-y divide-[#E2E8F0]">
          {sortedOpenPositions.map((pos) => {
            const cleanTicker = pos.symbol_ba.replace(/\.BA$/i, '');
            const posVal = currency === 'ARS' ? (pos.current_value_ars ?? 0) : (pos.current_value_usd_ccl ?? pos.current_value_usd ?? 0);
            const currPrice = currency === 'ARS' ? (pos.current_price_ars ?? 0) : (pos.price_cedear_usd ?? 0);
            const dayPct = pos.day_change_pct ?? 0;
            const pnlVal = currency === 'ARS' ? (pos.unrealized_pnl_ars ?? 0) : (pos.unrealized_pnl_usd_ccl ?? pos.unrealized_pnl_usd ?? 0);
            const pnlPct = currency === 'ARS' ? (pos.unrealized_pct_ars ?? 0) : (pos.unrealized_pct_usd_ccl ?? pos.unrealized_pct_usd ?? 0);
            const posWeight = currentVal > 0 ? (posVal / currentVal) * 100 : 0;

            return (
              <div
                key={pos.symbol_ba}
                onClick={() => onSelectAsset(cleanTicker)}
                className="grid grid-cols-3 items-center p-3.5 hover:bg-slate-50/80 active:bg-slate-100 transition-colors cursor-pointer"
              >
                {/* 1. Activo */}
                <div className="flex items-center gap-2.5 min-w-0 pr-1">
                  <StockLogo ticker={pos.symbol_ba} size="sm" />
                  <div className="min-w-0">
                    <div className="font-extrabold text-[#0F172A] text-xs font-mono truncate">{cleanTicker}</div>
                    <div className="text-[10px] text-[#64748B] font-semibold tabular-nums">{posWeight.toFixed(1)}% de cartera</div>
                  </div>
                </div>

                {/* 2. Hoy (En Vivo) */}
                <div className="text-right px-1">
                  <div className="text-xs font-extrabold text-[#0F172A] tabular-nums font-mono">{fmt(currPrice)}</div>
                  <span className={`inline-block text-[10px] font-extrabold px-1.5 py-0.2 rounded-md tabular-nums ${
                    dayPct >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {dayPct >= 0 ? '+' : ''}{dayPct.toFixed(2)}%
                  </span>
                </div>

                {/* 3. Total */}
                <div className="text-right pl-1">
                  <div className="text-xs font-extrabold text-[#0F172A] tabular-nums font-mono">{fmt(posVal)}</div>
                  <div className={`text-[10px] font-extrabold tabular-nums ${pnlVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                    {pnlVal >= 0 ? '+' : ''}{fmt(pnlVal)} ({pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(1)}%)
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── VISTA ESCRITORIO (>=768px): TABLA COMPLETA CON LOGOTIPOS ── */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-slate-50 text-[10px] uppercase font-bold text-[#64748B]">
                <th className="py-3 px-4">Activo</th>
                <th onClick={() => handleSort('open_qty')} className="py-3 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Cantidad</span><ArrowUpDown className="h-3 w-3" /></div>
                </th>
                <th onClick={() => handleSort('ppc')} className="py-3 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>PPC</span><ArrowUpDown className="h-3 w-3" /></div>
                </th>
                <th onClick={() => handleSort('current_price')} className="py-3 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Actual</span><ArrowUpDown className="h-3 w-3" /></div>
                </th>
                <th onClick={() => handleSort('day_change_pct')} className="py-3 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Hoy</span><ArrowUpDown className="h-3 w-3" /></div>
                </th>
                <th onClick={() => handleSort('unrealized_pnl')} className="py-3 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Ganancia / Pérdida</span><ArrowUpDown className="h-3 w-3" /></div>
                </th>
                <th onClick={() => handleSort('current_value')} className="py-3 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Total</span><ArrowUpDown className="h-3 w-3" /></div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs font-mono">
              {sortedOpenPositions.map((pos) => {
                const cleanTicker = pos.symbol_ba.replace(/\.BA$/i, '');
                const posVal = currency === 'ARS' ? (pos.current_value_ars ?? 0) : (pos.current_value_usd_ccl ?? pos.current_value_usd ?? 0);
                const ppcVal = currency === 'ARS' ? (pos.ppc_ars ?? 0) : (pos.ppc_cedear_usd ?? 0);
                const currPrice = currency === 'ARS' ? (pos.current_price_ars ?? 0) : (pos.price_cedear_usd ?? 0);
                const dayPct = pos.day_change_pct ?? 0;
                const pnlVal = currency === 'ARS' ? (pos.unrealized_pnl_ars ?? 0) : (pos.unrealized_pnl_usd_ccl ?? pos.unrealized_pnl_usd ?? 0);
                const pnlPct = currency === 'ARS' ? (pos.unrealized_pct_ars ?? 0) : (pos.unrealized_pct_usd_ccl ?? pos.unrealized_pct_usd ?? 0);

                return (
                  <tr 
                    key={pos.symbol_ba}
                    onClick={() => onSelectAsset(cleanTicker)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <StockLogo ticker={pos.symbol_ba} size="md" />
                        <div>
                          <div className="font-extrabold text-[#0F172A] text-xs">{cleanTicker}</div>
                          <div className="text-[10px] text-[#64748B] font-sans font-medium">{pos.symbol_ba}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-[#0F172A]">
                      {pos.open_qty.toLocaleString('es-AR')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-[#64748B]">
                      {fmt(ppcVal)}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-[#0F172A]">
                      {fmt(currPrice)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <span className={`inline-block text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                        dayPct >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}>
                        {dayPct >= 0 ? '+' : ''}{dayPct.toFixed(2)}%
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className={`font-extrabold ${pnlVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                        {pnlVal >= 0 ? '+' : ''}{fmt(pnlVal)}
                      </div>
                      <div className={`text-[10px] font-bold ${pnlPct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                        {pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(1)}%
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-[#0F172A] text-sm">
                      {fmt(posVal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── SECCIONES COLAPSABLES: POSICIONES CERRADAS E HISTORIAL ── */}
      <div className="space-y-3">
        {/* Toggle Cerradas */}
        {closed_positions.length > 0 && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden shadow-sm">
            <button
              onClick={() => setShowClosed(!showClosed)}
              className="w-full flex items-center justify-between p-4 text-xs font-bold text-[#0F172A] hover:bg-slate-50 transition-colors"
            >
              <span>Posiciones Cerradas ({closed_positions.length})</span>
              {showClosed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showClosed && (
              <div className="p-4 border-t border-[#E2E8F0] overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[10px] text-[#64748B] font-bold">
                      <th className="py-2">Activo</th>
                      <th className="py-2 text-right">P&L Realizado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {closed_positions.map((cp) => {
                      const pnl = currency === 'ARS' ? cp.realized_pnl_ars : (cp.realized_pnl_usd ?? cp.realized_pnl_usd_ccl ?? 0);
                      return (
                        <tr key={cp.symbol_ba} className="hover:bg-slate-50">
                          <td className="py-2 font-bold text-[#0F172A]">{cp.symbol_ba}</td>
                          <td className={`py-2 text-right font-extrabold ${pnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                            {pnl >= 0 ? '+' : ''}{fmt(pnl)}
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
          <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden shadow-sm">
            <button
              onClick={() => setShowTransactions(!showTransactions)}
              className="w-full flex items-center justify-between p-4 text-xs font-bold text-[#0F172A] hover:bg-slate-50 transition-colors"
            >
              <span>Historial de Transacciones ({transactions.length})</span>
              {showTransactions ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showTransactions && (
              <div className="p-4 border-t border-[#E2E8F0] overflow-x-auto max-h-96">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[10px] text-[#64748B] font-bold">
                      <th className="py-2">Fecha</th>
                      <th className="py-2">Tipo</th>
                      <th className="py-2">Símbolo</th>
                      <th className="py-2 text-right">Cantidad</th>
                      <th className="py-2 text-right">Precio</th>
                      <th className="py-2 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {transactions.map((tx: any) => (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="py-2 text-[#64748B]">{tx.trade_date}</td>
                        <td className="py-2">
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${tx.transaction_type === 'BUY' ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'}`}>
                            {tx.transaction_type}
                          </span>
                        </td>
                        <td className="py-2 font-bold text-[#0F172A]">{tx.symbol}</td>
                        <td className="py-2 text-right text-[#0F172A] font-semibold">{tx.quantity}</td>
                        <td className="py-2 text-right text-[#0F172A] font-semibold">{fmt(tx.purchase_price)}</td>
                        <td className="py-2 text-right">
                          <button
                            onClick={() => handleDeleteTransaction(tx.id)}
                            className="text-[#64748B] hover:text-[#E11D48] transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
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

      {/* ── MODAL AGREGAR TRANSACCIÓN (COCOS LIGHT MODE) ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-4">
              <h3 className="text-sm font-extrabold text-[#0F172A]">Nueva Transacción</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-[#64748B] hover:text-[#0F172A]">
                <X className="h-4 w-4" />
              </button>
            </div>

            {txError && (
              <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                {txError}
              </div>
            )}

            <form onSubmit={handleCreateTransaction} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-[#64748B] mb-1">Símbolo (ej. NVDA o NVDA.BA)</label>
                <input
                  type="text"
                  required
                  value={formData.symbol}
                  onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[#0F172A] font-mono focus:border-[#0052FF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#64748B] mb-1">Tipo</label>
                  <select
                    value={formData.transaction_type}
                    onChange={(e) => setFormData({ ...formData, transaction_type: e.target.value as any })}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[#0F172A] focus:border-[#0052FF] focus:outline-none"
                  >
                    <option value="BUY">BUY (Compra)</option>
                    <option value="SELL">SELL (Venta)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#64748B] mb-1">Fecha (YYYYMMDD)</label>
                  <input
                    type="text"
                    required
                    value={formData.trade_date}
                    onChange={(e) => setFormData({ ...formData, trade_date: e.target.value })}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[#0F172A] font-mono focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[#64748B] mb-1">Cantidad</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[#0F172A] font-mono focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[#64748B] mb-1">Precio Unitario ARS</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formData.purchase_price}
                    onChange={(e) => setFormData({ ...formData, purchase_price: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-slate-50 px-3 py-2 text-[#0F172A] font-mono focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 font-bold text-[#64748B] hover:text-[#0F172A]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingTx}
                  className="rounded-xl bg-[#0052FF] hover:bg-[#0052FF]/90 px-4 py-2 font-bold text-white shadow-sm"
                >
                  {submittingTx ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
