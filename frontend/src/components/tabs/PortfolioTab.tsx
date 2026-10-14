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
  TrendingUp, 
  Layers, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  BarChart3, 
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
import { PortfolioResponse, PerformanceResponse, MonthlyReturnItem, YearlyReturnItem } from '../../types';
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

  // Eje X sin meses repetidos: ticks calculados con la primera fecha de cada mes único
  const xTicks = useMemo(() => {
    if (!performanceData?.series || performanceData.series.length === 0) return [];
    const seenMonths = new Set<string>();
    const ticks: string[] = [];
    for (const pt of performanceData.series) {
      if (!pt.date) continue;
      const ym = pt.date.slice(0, 7); // 'YYYY-MM'
      if (!seenMonths.has(ym)) {
        seenMonths.add(ym);
        ticks.push(pt.date);
      }
    }
    return ticks;
  }, [performanceData?.series]);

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

  // Eje Y simétrico centrado en 0% para el gráfico eToro
  const maxBarAbs = useMemo(() => {
    if (!barDataItems || barDataItems.length === 0) return 10;
    const maxVal = Math.max(
      ...barDataItems.map(b => Math.abs(b?.portfolio ?? b?.return_pct ?? 0))
    );
    return Math.max(8, Math.ceil(maxVal * 1.15));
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
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] hover:bg-[#EDEFF4] px-3.5 py-2 text-xs font-bold text-[#0F172A] shadow-sm transition-all"
          >
            <PlusCircle className="h-3.5 w-3.5 text-[#0052FF]" />
            <span>Operar</span>
          </button>
        </div>

        {/* Toggle Moneda (ARS / USD) */}
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-1 text-xs shadow-sm">
            <button
              onClick={() => setCurrency('ARS')}
              className={`rounded-xl px-3.5 py-1.5 font-extrabold transition-all ${
                currency === 'ARS'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              ARS
            </button>
            <button
              onClick={() => setCurrency('USD')}
              className={`rounded-xl px-3.5 py-1.5 font-extrabold transition-all ${
                currency === 'USD'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              USD
            </button>
          </div>
        </div>
      </div>

      {/* ── BENTO CARDS SUPERIORES: 5 TARJETAS KPIS BLANCO MATE ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* 1. Valor Total */}
        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">Valor Total</span>
            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#EDEFF4] text-[#0052FF]">
              {currency}
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {fmt(currentVal)}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B]">
            {open_positions.length} posiciones activas
          </div>
        </div>

        {/* 2. Costo Invertido */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">Costo Invertido</span>
          <div className="mt-3 text-xl sm:text-3xl font-sans font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {fmt(currentCost)}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B]">
            Base histórica
          </div>
        </div>

        {/* 3. Ganancia Abierta */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">Ganancia Abierta</span>
            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md tabular-nums ${
              unrealizedPnl >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {unrealizedPct >= 0 ? '+' : ''}{(unrealizedPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className={`mt-3 text-xl sm:text-3xl font-sans font-extrabold tracking-tight tabular-nums ${
            unrealizedPnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {unrealizedPnl >= 0 ? '+' : ''}{fmt(unrealizedPnl)}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B]">
            Posiciones actuales
          </div>
        </div>

        {/* 4. Variación Hoy (En Vivo) */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">Hoy (En Vivo)</span>
            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md tabular-nums ${
              dayChangeVal >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {dayChangePct >= 0 ? '+' : ''}{(dayChangePct ?? 0).toFixed(2)}%
            </span>
          </div>
          <div className={`mt-3 text-xl sm:text-3xl font-sans font-extrabold tracking-tight tabular-nums ${
            dayChangeVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {dayChangeVal >= 0 ? '+' : ''}{fmt(dayChangeVal)}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B]">
            Rueda actual
          </div>
        </div>

        {/* 5. P&L Total */}
        <div className="col-span-1 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans font-bold uppercase tracking-wider text-[#64748B] text-xs">P&L Total</span>
            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md tabular-nums ${
              totalPnl >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
            }`}>
              {totalReturnPct >= 0 ? '+' : ''}{(totalReturnPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className={`mt-3 text-xl sm:text-3xl font-sans font-extrabold tracking-tight tabular-nums ${
            totalPnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {totalPnl >= 0 ? '+' : ''}{fmt(totalPnl)}
          </div>
          <div className="mt-2 text-xs font-semibold text-[#64748B]">
            Abierto + Realizado
          </div>
        </div>
      </div>

      {/* ── BENTO GRID: CURVA TWR (60%) / GRÁFICO eToro (40%) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* COLUMNA 1 (60%): EVOLUCIÓN TWR EXCLUSIVA YTD, ALL, CUSTOM */}
        <div className="lg:col-span-3 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D8DEE6] pb-3 mb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0052FF]" />
                Retorno Acumulado TWR vs. Índices
              </h3>

              {/* Timeframes Exclusivos YTD, ALL y Personalizado */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-0.5 text-xs font-bold">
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
              <div className="flex flex-wrap items-center gap-2 mb-3 bg-[#EDEFF4] border border-[#D8DEE6] p-2.5 rounded-xl text-xs">
                <span className="text-[#64748B] font-semibold">Desde:</span>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-lg border border-[#D8DEE6] bg-[#F7F8FA] px-2 py-1 text-xs text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none"
                />
                <span className="text-[#64748B] font-semibold">Hasta:</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="rounded-lg border border-[#D8DEE6] bg-[#F7F8FA] px-2 py-1 text-xs text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none"
                />
              </div>
            )}

            {/* Selector de Comparación (Todos, vs S&P 500, vs QQQ - Sin opción Solo) */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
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
                    <span className="text-[#64748B]">Portfolio: </span>
                    <span className={`font-extrabold ${portFinal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                      {portFinal >= 0 ? '+' : ''}{portFinal.toFixed(2)}%
                    </span>
                  </div>
                  {typeof spyFinal === 'number' && (compareMode === 'spy' || compareMode === 'todos') && (
                    <div>
                      <span className="text-[#64748B]">S&P 500: </span>
                      <span className="font-extrabold text-[#64748B]">
                        {spyFinal >= 0 ? '+' : ''}{spyFinal.toFixed(2)}%
                      </span>
                    </div>
                  )}
                  {typeof qqqFinal === 'number' && (compareMode === 'qqq' || compareMode === 'todos') && (
                    <div>
                      <span className="text-[#64748B]">QQQ: </span>
                      <span className="font-extrabold text-[#0284C7]">
                        {qqqFinal >= 0 ? '+' : ''}{qqqFinal.toFixed(2)}%
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Gráfico Recharts TWR (Eje X con meses sin repetir) */}
          <div className="h-60 w-full pt-1">
            {loadingPerf ? (
              <LoadingSpinner className="h-full" />
            ) : performanceData && performanceData.series && performanceData.series.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={performanceData.series}>
                  <XAxis 
                    dataKey="date" 
                    ticks={xTicks}
                    stroke="#94A3B8" 
                    tick={{ fontSize: 10, fill: '#64748B', fontWeight: 700 }}
                    tickFormatter={(d) => {
                      if (!d) return '';
                      const m = parseInt(d.slice(5, 7), 10);
                      const mNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
                      return mNames[m - 1] || d;
                    }}
                    tickLine={false}
                    axisLine={{ stroke: '#D8DEE6' }}
                  />
                  <YAxis 
                    stroke="#94A3B8" 
                    tick={{ fontSize: 10, fill: '#64748B', fontWeight: 700 }}
                    tickFormatter={(v) => `${v}%`}
                    tickLine={false}
                    axisLine={false}
                    domain={['auto', 'auto']}
                    orientation="right"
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
        </div>

        {/* COLUMNA 2 (40%): GRÁFICO eToro ("Rendimiento") - Solo Cartera, Sin Globos Superiores */}
        <div className="lg:col-span-2 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3 mb-3">
              <h3 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#0052FF]" />
                Rendimiento
              </h3>

              {/* Selector Desplegable Redondeado Estilo eToro */}
              <div className="relative">
                <select
                  value={rendimientoView}
                  onChange={(e) => setRendimientoView(e.target.value)}
                  className="appearance-none rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] pl-3 pr-7 py-1 text-xs font-extrabold text-[#0F172A] focus:outline-none focus:border-[#0052FF] cursor-pointer transition-colors"
                >
                  <option value="Todo">Todo</option>
                  {availableYears.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-2 h-3.5 w-3.5 text-[#64748B] pointer-events-none" />
              </div>
            </div>

            {/* Hover Tooltip / Indicador Superior */}
            <div className="h-6 flex items-center justify-between text-xs tabular-nums mb-2">
              {hoveredBar ? (
                <>
                  <span className="font-extrabold text-[#0F172A]">{hoveredBar.label}</span>
                  <span className={`font-extrabold ${
                    (hoveredBar.portfolio ?? hoveredBar.return_pct ?? 0) >= 0 ? 'text-[#3F7443]' : 'text-[#B24040]'
                  }`}>
                    {(hoveredBar.portfolio ?? hoveredBar.return_pct ?? 0) >= 0 ? '+' : ''}
                    {(hoveredBar.portfolio ?? hoveredBar.return_pct ?? 0).toFixed(2)}%
                  </span>
                </>
              ) : (
                <div className="flex items-center justify-between w-full text-[11px] text-[#64748B] font-semibold">
                  <span>Portfolio acumulado</span>
                  <span className={`font-extrabold ${portFinal >= 0 ? 'text-[#3F7443]' : 'text-[#B24040]'}`}>
                    {portFinal >= 0 ? '+' : ''}{portFinal.toFixed(2)}%
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* ── GRÁFICO DE PISTAS VERTICALES CON BARRAS ESTILO eTORO ── */}
          <div className="relative h-56 w-full flex items-center pt-1">
            {/* Eje Y a la derecha */}
            <div className="absolute right-0 top-0 bottom-6 flex flex-col justify-between text-[10px] font-bold text-[#64748B] pointer-events-none pr-1 tabular-nums">
              <span>+{maxBarAbs}%</span>
              <span>0%</span>
              <span>-{maxBarAbs}%</span>
            </div>

            {/* Contenedor de Columnas con Pistas Verticales */}
            <div className="w-[calc(100%-32px)] h-full flex items-stretch gap-1.5 z-10 pb-6 relative">
              {/* Línea horizontal central 0% */}
              <div className="absolute left-0 right-0 top-[calc(50%-12px)] -translate-y-1/2 border-b border-[#D8DEE6] z-0" />

              {barDataItems.map((bar, idx) => {
                const retPort = bar.portfolio ?? bar.return_pct ?? 0;
                const hPort = Math.min(100, (Math.abs(retPort) / maxBarAbs) * 100);

                return (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredBar(bar)}
                    onMouseLeave={() => setHoveredBar(null)}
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

                    {/* Label del Mes / Año en el Eje Inferior */}
                    <div className="absolute -bottom-6 text-[10px] font-bold text-[#64748B] truncate max-w-[36px] text-center">
                      {bar.label.split(' ')[0]}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ── TABLA DE POSICIONES ABIERTAS: ALINEACIÓN PERFECTA & FUENTES GRANDES ── */}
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
            <label className="flex items-center gap-1.5 rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] px-3 py-1.5 text-xs font-bold text-[#0F172A] cursor-pointer transition-all">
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

        {/* ── VISTA CELULAR (<768px): 3 COLUMNAS CON ALINEACIÓN EXACTA Y FUENTE GRANDE ── */}
        <div className="block md:hidden divide-y divide-[#D8DEE6]">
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
                className="grid grid-cols-3 items-center p-3.5 hover:bg-[#EDEFF4] active:bg-[#D8DEE6] transition-colors cursor-pointer"
              >
                {/* 1. Activo */}
                <div className="flex items-center gap-2.5 min-w-0 pr-1">
                  <StockLogo ticker={pos.symbol_ba} size="md" />
                  <div className="min-w-0">
                    <div className="font-extrabold text-[#0F172A] text-[16px] md:text-[17px] tracking-tight truncate leading-tight">
                      {cleanTicker}
                    </div>
                    <div className="text-[13px] md:text-[14px] text-[#64748B] font-semibold tabular-nums leading-tight">
                      {posWeight.toFixed(1)}% cartera
                    </div>
                  </div>
                </div>

                {/* 2. Hoy (En Vivo) - Exactamente alineado verticalmente con columna 3 */}
                <div className="flex flex-col items-end justify-center gap-0.5 px-1">
                  <div className="text-[16px] md:text-[17px] font-extrabold text-[#0F172A] tabular-nums tracking-tight leading-tight">
                    {fmt(currPrice)}
                  </div>
                  <div className="text-[13px] md:text-[14px] leading-tight">
                    <span className={`inline-flex items-center font-bold tabular-nums ${
                      dayPct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                    }`}>
                      {dayPct >= 0 ? '+' : ''}{dayPct.toFixed(2)}%
                    </span>
                  </div>
                </div>

                {/* 3. Total - Exactamente alineado verticalmente con columna 2 */}
                <div className="flex flex-col items-end justify-center gap-0.5 pl-1">
                  <div className="text-[16px] md:text-[17px] font-extrabold text-[#0F172A] tabular-nums tracking-tight leading-tight">
                    {fmt(posVal)}
                  </div>
                  <div className={`text-[13px] md:text-[14px] font-bold tabular-nums leading-tight ${
                    pnlVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                  }`}>
                    {pnlVal >= 0 ? '+' : ''}{fmt(pnlVal)} ({pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(1)}%)
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── VISTA ESCRITORIO (>=768px): TABLA COMPLETA CON LOGOTIPOS Y FUENTES GRANDES ── */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D8DEE6] bg-[#EDEFF4] text-xs uppercase font-extrabold text-[#64748B]">
                <th className="py-3.5 px-4">Activo</th>
                <th onClick={() => handleSort('open_qty')} className="py-3.5 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Cantidad</span><ArrowUpDown className="h-3.5 w-3.5" /></div>
                </th>
                <th onClick={() => handleSort('ppc')} className="py-3.5 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>PPC</span><ArrowUpDown className="h-3.5 w-3.5" /></div>
                </th>
                <th onClick={() => handleSort('current_price')} className="py-3.5 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Actual</span><ArrowUpDown className="h-3.5 w-3.5" /></div>
                </th>
                <th onClick={() => handleSort('day_change_pct')} className="py-3.5 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Hoy</span><ArrowUpDown className="h-3.5 w-3.5" /></div>
                </th>
                <th onClick={() => handleSort('unrealized_pnl')} className="py-3.5 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Ganancia / Pérdida</span><ArrowUpDown className="h-3.5 w-3.5" /></div>
                </th>
                <th onClick={() => handleSort('current_value')} className="py-3.5 px-4 text-right cursor-pointer hover:text-[#0F172A]">
                  <div className="flex items-center justify-end gap-1"><span>Total</span><ArrowUpDown className="h-3.5 w-3.5" /></div>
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

                return (
                  <tr 
                    key={pos.symbol_ba}
                    onClick={() => onSelectAsset(cleanTicker)}
                    className="hover:bg-[#EDEFF4] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <StockLogo ticker={pos.symbol_ba} size="md" />
                        <div>
                          <div className="font-extrabold text-[#0F172A] text-[16px] md:text-[17px]">{cleanTicker}</div>
                          <div className="text-[13px] text-[#64748B] font-semibold">{pos.symbol_ba}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-[#0F172A] text-[14px] tabular-nums">
                      {pos.open_qty.toLocaleString('es-AR')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-[#64748B] text-[14px] tabular-nums">
                      {fmt(ppcVal)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-[#0F172A] text-[16px] md:text-[17px] tabular-nums">
                      {fmt(currPrice)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className={`inline-block text-[13px] font-extrabold px-2 py-0.5 rounded-md tabular-nums ${
                        dayPct >= 0 ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}>
                        {dayPct >= 0 ? '+' : ''}{dayPct.toFixed(2)}%
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className={`font-extrabold text-[15px] tabular-nums ${pnlVal >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                        {pnlVal >= 0 ? '+' : ''}{fmt(pnlVal)}
                      </div>
                      <div className={`text-[13px] font-bold tabular-nums ${pnlPct >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                        {pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(1)}%
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-[#0F172A] text-[16px] md:text-[17px] tabular-nums">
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
                      return (
                        <tr key={cp.symbol_ba} className="hover:bg-[#EDEFF4]">
                          <td className="py-2.5 font-bold text-[#0F172A]">{cp.symbol_ba}</td>
                          <td className={`py-2.5 text-right font-extrabold tabular-nums ${pnl >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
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
                      <th className="py-2.5 text-right">Cantidad</th>
                      <th className="py-2.5 text-right">Precio</th>
                      <th className="py-2.5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8DEE6]">
                    {transactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#EDEFF4]">
                        <td className="py-2.5 text-[#64748B]">{tx.trade_date}</td>
                        <td className="py-2.5 font-bold text-[#0F172A]">{tx.symbol}</td>
                        <td className="py-2.5">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            tx.transaction_type === 'BUY' ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                          }`}>
                            {tx.transaction_type}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-bold tabular-nums text-[#0F172A]">{tx.quantity}</td>
                        <td className="py-2.5 text-right font-bold tabular-nums text-[#0F172A]">${tx.purchase_price.toLocaleString('es-AR')}</td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => handleDeleteTransaction(tx.id)}
                            className="p-1 text-[#64748B] hover:text-[#E11D48] transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* ── MODAL AGREGAR TRANSACCIÓN ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#D8DEE6] bg-[#F7F8FA] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3 mb-4">
              <h3 className="text-base font-extrabold text-[#0F172A]">Registrar Operación</h3>
              <button
                onClick={() => setIsModalOpen(false)}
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

            <form onSubmit={handleCreateTransaction} className="space-y-4 text-xs font-bold">
              <div>
                <label className="text-[#64748B] block mb-1">Ticker CEDEAR</label>
                <input
                  type="text"
                  required
                  placeholder="ej. NVDA.BA"
                  value={formData.symbol}
                  onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
                  className="w-full rounded-xl border border-[#D8DEE6] bg-white px-3 py-2 text-sm text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[#64748B] block mb-1">Fecha (YYYYMMDD)</label>
                  <input
                    type="text"
                    required
                    value={formData.trade_date}
                    onChange={(e) => setFormData({ ...formData, trade_date: e.target.value })}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white px-3 py-2 text-sm text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none"
                  />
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
                    required
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white px-3 py-2 text-sm text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[#64748B] block mb-1">Precio Unitario ARS</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={formData.purchase_price}
                    onChange={(e) => setFormData({ ...formData, purchase_price: Number(e.target.value) })}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-white px-3 py-2 text-sm text-[#0F172A] font-bold focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-[#D8DEE6] bg-white px-4 py-2 text-xs font-bold text-[#64748B] hover:bg-[#EDEFF4]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingTx}
                  className="rounded-xl bg-[#0052FF] hover:bg-[#0042D0] px-5 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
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
