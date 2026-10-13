import React, { useState, useMemo } from 'react';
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
  Activity,
  BarChart3,
  Calendar,
  ArrowUpDown,
  ArrowDown,
  ArrowUp
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  Legend 
} from 'recharts';
import { PortfolioResponse, PerformanceResponse, Transaction, MonthlyReturnItem, YearlyReturnItem } from '../../types';
import { addTransaction, deleteTransaction, fetchPerformance } from '../../services/api';

interface PortfolioTabProps {
  data: PortfolioResponse | null;
  loading: boolean;
  selectedPortfolioId: string;
  onSelectPortfolio: (id: string) => void;
  onUploadCsv: (file: File) => void;
  onSelectAsset: (ticker: string) => void;
  onReload: () => void;
}

type CurrencyType = 'ARS' | 'USD';
type CompareMode = 'solo' | 'spy' | 'qqq' | 'todos';
type Timeframe = '1D' | '1M' | '6M' | 'YTD' | '1Y' | 'ALL';
type RendimientoView = 'Todo' | '2026' | '2025' | '2024' | 'year';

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

  // Estado persistido con Zustand + LocalStorage
  const currency = useAppStore((s) => s.currency);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const timeframe = useAppStore((s) => s.timeframe);
  const setTimeframe = useAppStore((s) => s.setTimeframe);
  const compareMode = useAppStore((s) => s.compareMode);
  const setCompareMode = useAppStore((s) => s.setCompareMode);
  const rendimientoView = useAppStore((s) => s.rendimientoView);
  const setRendimientoView = useAppStore((s) => s.setRendimientoView);

  const [hoveredBar, setHoveredBar] = useState<MonthlyReturnItem | YearlyReturnItem | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [showTransactions, setShowTransactions] = useState(false);

  // Ordenamiento interactivo en columnas numéricas de posiciones abiertas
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

  // Performance histórica reactiva con React Query
  const perfCurrency = currency === 'ARS' ? 'ARS' : 'Dólar Contado con Liqui';
  const { data: performanceData = null, isLoading: loadingPerf } = useQuery<PerformanceResponse | null>({
    queryKey: ['performance', selectedPortfolioId, timeframe, perfCurrency],
    queryFn: () => fetchPerformance(selectedPortfolioId, timeframe, perfCurrency),
    staleTime: 15000,
  });

  // Extraer datos con fallbacks seguros
  const kpi = data?.kpi || ({} as any);
  const open_positions = data?.open_positions || [];
  const closed_positions = data?.closed_positions || [];
  const transactions = data?.transactions || [];

  // Conversión y formateo según la moneda seleccionada (protegido contra NaN y undefined)
  const fmt = (val: number | undefined | null, isMoney = true) => {
    const num = typeof val === 'number' && !isNaN(val) ? val : 0;
    if (!isMoney) return num.toLocaleString('es-AR');
    if (currency === 'ARS') {
      return `$${num.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ARS`;
    }
    return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
  };

  // ── KPIS PRINCIPALES (100% protegidos contra undefined) ──
  const currentVal = currency === 'ARS' ? (kpi?.total_value_ars ?? 0) : (kpi?.total_value_usd_ccl ?? kpi?.total_value_usd ?? 0);
  const currentCost = currency === 'ARS' ? (kpi?.total_cost_ars ?? 0) : (kpi?.total_cost_usd_ccl ?? kpi?.total_cost_usd ?? 0);

  const unrealizedPnl = currency === 'ARS' ? (kpi?.unrealized_pnl_ars ?? 0) : (kpi?.unrealized_pnl_usd_ccl ?? kpi?.unrealized_pnl_usd ?? 0);
  const unrealizedPct = currency === 'ARS' ? (kpi?.unrealized_pct_ars ?? 0) : (kpi?.unrealized_pct_usd_ccl ?? kpi?.unrealized_pct_usd ?? 0);

  const realizedPnl = currency === 'ARS' 
    ? (kpi?.realized_pnl_ars ?? 0) 
    : (kpi?.realized_pnl_usd_ccl ?? (kpi?.median_ccl ? (kpi.realized_pnl_ars ?? 0) / kpi.median_ccl : 0));

  const totalPnl = currency === 'ARS' 
    ? (kpi?.total_pnl_ars ?? (unrealizedPnl + realizedPnl))
    : (kpi?.total_pnl_usd_ccl ?? (unrealizedPnl + realizedPnl));

  const totalReturnPct = currency === 'ARS'
    ? (kpi?.total_return_pct_ars ?? (currentCost > 0 ? (totalPnl / currentCost) * 100 : 0))
    : (kpi?.total_return_pct_usd_ccl ?? (currentCost > 0 ? (totalPnl / currentCost) * 100 : 0));

  const dayChangeVal = currency === 'ARS' ? (kpi?.day_change_ars ?? 0) : (kpi?.day_change_usd ?? 0);
  const dayChangePct = kpi?.day_change_pct ?? 0;
  const isDayPositive = dayChangeVal >= 0;

  // ── MANEJO DEL ORDENAMIENTO DE POSICIONES ABIERTAS (HOOKS SIEMPRE AL INICIO) ──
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
      } else if (sortField === 'unrealized_pct') {
        aVal = currency === 'ARS' ? (a.unrealized_pct_ars ?? 0) : (a.unrealized_pct_usd_ccl ?? a.unrealized_pct_usd ?? 0);
        bVal = currency === 'ARS' ? (b.unrealized_pct_ars ?? 0) : (b.unrealized_pct_usd_ccl ?? b.unrealized_pct_usd ?? 0);
      }

      return sortDirection === 'desc' ? bVal - aVal : aVal - bVal;
    });
  }, [open_positions, sortField, sortDirection, currency]);

  // ── SEGMENTOS DE AÑOS PARA EJE X JERÁRQUICO "PARAGUAS" EN LÍNEA TWR ──
  const yearSegments = useMemo(() => {
    if (!performanceData?.series || performanceData.series.length === 0) return [];
    const series = performanceData.series;
    const total = series.length;
    const segs: { year: number; startIdx: number; endIdx: number; count: number; widthPct: number }[] = [];

    series.forEach((pt, idx) => {
      const yr = parseInt(pt.date.slice(0, 4), 10);
      const last = segs[segs.length - 1];
      if (!last || last.year !== yr) {
        segs.push({ year: yr, startIdx: idx, endIdx: idx, count: 1, widthPct: 0 });
      } else {
        last.endIdx = idx;
        last.count += 1;
      }
    });

    segs.forEach(s => {
      s.widthPct = Math.round((s.count / (total || 1)) * 1000) / 10;
    });
    return segs;
  }, [performanceData]);

  // ── DATOS PARA EL GRÁFICO DE RENDIMIENTO (BARRAS) ──
  const barDataItems = useMemo(() => {
    if (!performanceData) return [];
    if (rendimientoView === 'year') {
      return performanceData.yearly_returns || [];
    }
    const allMonths = performanceData.monthly_returns || [];
    if (rendimientoView === '2026') return allMonths.filter(m => m.year === 2026);
    if (rendimientoView === '2025') return allMonths.filter(m => m.year === 2025);
    if (rendimientoView === '2024') return allMonths.filter(m => m.year === 2024);
    return allMonths;
  }, [performanceData, rendimientoView]);

  // Eje Y simétrico centrado en 0%
  const maxBarAbs = useMemo(() => {
    if (!barDataItems || barDataItems.length === 0) return 10;
    const maxVal = Math.max(...barDataItems.map(b => Math.abs(b?.return_pct ?? 0)));
    return Math.max(10, Math.ceil(maxVal * 1.15));
  }, [barDataItems]);

  // Años presentes en los items de barras para el eje jerárquico
  const barYearSegments = useMemo(() => {
    if (rendimientoView === 'year' || !barDataItems || barDataItems.length === 0) return [];
    const segs: { year: number; count: number; widthPct: number }[] = [];
    (barDataItems as MonthlyReturnItem[]).forEach((item) => {
      const yr = item?.year;
      if (!yr) return;
      const last = segs[segs.length - 1];
      if (!last || last.year !== yr) {
        segs.push({ year: yr, count: 1, widthPct: 0 });
      } else {
        last.count += 1;
      }
    });
    const total = barDataItems.length;
    segs.forEach(s => {
      s.widthPct = Math.round((s.count / (total || 1)) * 1000) / 10;
    });
    return segs;
  }, [barDataItems, rendimientoView]);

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
    if (!window.confirm(`¿Seguro que deseas eliminar la transacción #${txId}?`)) return;
    try {
      await deleteTransaction(txId, selectedPortfolioId);
      queryClient.invalidateQueries({ queryKey: ['portfolio', selectedPortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['performance', selectedPortfolioId] });
      onReload();
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    }
  };

  // ── ESTADO DE CARGA SEGURO (POST-HOOKS) ──
  if (loading || !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3 font-mono text-[#64748B]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#2962FF] border-t-transparent" />
        <span className="text-sm">Sincronizando portfolio y cotizaciones en vivo...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 text-[#F8FAFC]">
      {/* ── BARRA SUPERIOR: SELECTOR DE PORTAFOLIO, AGREGAR TX Y SELECTOR DE MONEDA ── */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
        {/* Selector de Portafolio y Botón + Agregar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-xl border border-white/[0.06] bg-[#131722] p-1 text-xs">
            <button
              onClick={() => onSelectPortfolio('portfolio_1')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-all ${
                selectedPortfolioId === 'portfolio_1'
                  ? 'bg-[#2962FF] text-white shadow'
                  : 'text-[#64748B] hover:text-[#F8FAFC]'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Portfolio Principal</span>
            </button>
            <button
              onClick={() => onSelectPortfolio('portfolio_2')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-all ${
                selectedPortfolioId === 'portfolio_2'
                  ? 'bg-[#2962FF] text-white shadow'
                  : 'text-[#64748B] hover:text-[#F8FAFC]'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Portfolio Secundario</span>
            </button>
          </div>

          {/* Botón "+ Agregar Transacción" */}
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/15 px-3 py-1.5 text-xs font-semibold text-[#10B981] hover:bg-[#10B981]/25 transition-all shadow-sm active:scale-95"
          >
            <PlusCircle className="h-4 w-4" />
            <span>+ Agregar Transacción</span>
          </button>
        </div>

        {/* Selector de Monedas Canónicas (Exclusivamente ARS y USD CCL) */}
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-xl border border-white/[0.06] bg-[#131722] p-1 text-xs font-medium">
            <button
              onClick={() => setCurrency('ARS')}
              className={`rounded-lg px-3 py-1.5 transition-all ${
                currency === 'ARS'
                  ? 'bg-[#2962FF] text-white font-bold shadow'
                  : 'text-[#64748B] hover:text-[#F8FAFC]'
              }`}
            >
              ARS ($)
            </button>
            <button
              onClick={() => setCurrency('USD')}
              className={`rounded-lg px-3 py-1.5 transition-all ${
                currency === 'USD'
                  ? 'bg-[#2962FF] text-white font-bold shadow'
                  : 'text-[#64748B] hover:text-[#F8FAFC]'
              }`}
            >
              USD ($ CCL)
            </button>
          </div>

          {/* Subir CSV */}
          <label className="flex items-center gap-1.5 cursor-pointer rounded-xl border border-white/[0.06] bg-[#131722] hover:bg-[#1B202E] px-3 py-1.5 text-xs text-[#94A3B8] transition-all">
            <UploadCloud className="h-4 w-4 text-[#2962FF]" />
            <span className="hidden sm:inline">Importar CSV</span>
            <input
              type="file"
              accept=".csv"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && onUploadCsv(e.target.files[0])}
            />
          </label>
        </div>
      </div>

      {/* ── 5 TARJETAS KPI EN BENTO GRID (MODERN FINTECH DARK) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        {/* 1. Valor de Cartera (Ocupa 2 columnas arriba en móvil) */}
        <div className="col-span-2 lg:col-span-1 rounded-xl border border-white/[0.06] bg-[#131722] p-3.5 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">Valor de Cartera</span>
            <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
              isDayPositive ? 'bg-[#10B981]/15 text-[#10B981]' : 'bg-[#F43F5E]/15 text-[#F43F5E]'
            }`}>
              {isDayPositive ? '▲' : '▼'} {isDayPositive ? '+' : ''}{dayChangePct.toFixed(2)}%
            </span>
          </div>
          <div className="mt-2 text-lg sm:text-xl font-bold text-white tabular-nums tracking-tight">
            {fmt(currentVal)}
          </div>
          <div className="mt-1 text-[10px] text-[#64748B] flex items-center justify-between">
            <span>Mediana CCL:</span>
            <span className="font-mono text-[#94A3B8]">${(kpi?.median_ccl ?? 1626).toLocaleString('es-AR', { minimumFractionDigits: 2 })}</span>
          </div>
        </div>

        {/* 2. Cambio del Día (Rueda Actual) */}
        <div className="col-span-1 rounded-xl border border-white/[0.06] bg-[#131722] p-3 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B] truncate">Cambio Día</span>
            <Activity className="h-3.5 w-3.5 text-[#2962FF] shrink-0" />
          </div>
          <div className={`mt-2 text-base sm:text-xl font-bold tabular-nums tracking-tight ${
            isDayPositive ? 'text-[#10B981]' : 'text-[#F43F5E]'
          }`}>
            {isDayPositive ? '+' : ''}{fmt(dayChangeVal)}
          </div>
          <div className="mt-1 text-[10px] text-[#64748B] truncate">
            {isDayPositive ? '+' : ''}{(dayChangePct ?? 0).toFixed(2)}% rueda
          </div>
        </div>

        {/* 3. P&L No Realizado (Abierto) */}
        <div className="col-span-1 rounded-xl border border-white/[0.06] bg-[#131722] p-3 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B] truncate">No Realizado</span>
            <span className={`text-[10px] font-bold tabular-nums shrink-0 ${unrealizedPnl >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
              {unrealizedPct >= 0 ? '+' : ''}{(unrealizedPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className={`mt-2 text-base sm:text-xl font-bold tabular-nums tracking-tight ${
            unrealizedPnl >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
          }`}>
            {unrealizedPnl >= 0 ? '+' : ''}{fmt(unrealizedPnl)}
          </div>
          <div className="mt-1 text-[10px] text-[#64748B] truncate">
            Costo: {fmt(currentCost)}
          </div>
        </div>

        {/* 4. P&L Realizado (Cerrado) */}
        <div className="col-span-1 rounded-xl border border-white/[0.06] bg-[#131722] p-3 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B] truncate">Realizado</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981] shrink-0" />
          </div>
          <div className={`mt-2 text-base sm:text-xl font-bold tabular-nums tracking-tight ${
            realizedPnl >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
          }`}>
            {realizedPnl >= 0 ? '+' : ''}{fmt(realizedPnl)}
          </div>
          <div className="mt-1 text-[10px] text-[#64748B] truncate">
            {(closed_positions ?? []).length} pos. cerradas
          </div>
        </div>

        {/* 5. P&L Total Histórico (Realizado + No Realizado) */}
        <div className="col-span-1 rounded-xl border border-white/[0.06] bg-[#131722] p-3 sm:p-4 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B] truncate">P&L Total</span>
            <span className={`text-[10px] font-bold tabular-nums shrink-0 ${totalPnl >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
              {totalReturnPct >= 0 ? '+' : ''}{(totalReturnPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className={`mt-2 text-base sm:text-xl font-bold tabular-nums tracking-tight ${
            totalPnl >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'
          }`}>
            {totalPnl >= 0 ? '+' : ''}{fmt(totalPnl)}
          </div>
          <div className="mt-1 text-[10px] text-[#64748B] truncate">
            Abierto + Cerrado
          </div>
        </div>
      </div>

      {/* ── BENTO GRID: CURVA TWR (60%) / GRÁFICO RENDIMIENTO BARRAS (40%) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* COLUMNA 1 (60%): EVOLUCIÓN TWR CON EJE X JERÁRQUICO */}
        <div className="lg:col-span-3 rounded-xl border border-white/[0.06] bg-[#131722] p-4 sm:p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.04] pb-3 mb-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#2962FF]" />
                  Retorno Acumulado TWR vs. Índices
                </h3>
                <p className="text-xs text-[#64748B]">
                  Ponderado en el tiempo en {currency} • Comparativa con S&P 500 y Nasdaq
                </p>
              </div>

              {/* Timeframes */}
              <div className="flex rounded-lg border border-white/[0.06] bg-[#0E121A] p-0.5 text-xs font-mono">
                {(['1D', '1M', '6M', 'YTD', '1Y', 'ALL'] as Timeframe[]).map((tf) => (
                  <button
                    key={tf}
                    onClick={() => setTimeframe(tf)}
                    className={`rounded-md px-2 py-1 transition-all ${
                      timeframe === tf
                        ? 'bg-[#2962FF] text-white font-bold shadow'
                        : 'text-[#64748B] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            {/* Selector de Comparación y Resumen */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-[#64748B]">Modo:</span>
                <div className="flex rounded-lg border border-white/[0.06] bg-[#0E121A] p-0.5 text-[11px]">
                  <button
                    onClick={() => setCompareMode('solo')}
                    className={`rounded px-2 py-0.5 transition-all ${compareMode === 'solo' ? 'bg-white/[0.1] text-white font-bold' : 'text-[#64748B] hover:text-[#F8FAFC]'}`}
                  >
                    Solo
                  </button>
                  <button
                    onClick={() => setCompareMode('spy')}
                    className={`rounded px-2 py-0.5 transition-all ${compareMode === 'spy' ? 'bg-[#FF9800]/20 text-[#FF9800] font-bold' : 'text-[#64748B] hover:text-[#F8FAFC]'}`}
                  >
                    vs SPY
                  </button>
                  <button
                    onClick={() => setCompareMode('qqq')}
                    className={`rounded px-2 py-0.5 transition-all ${compareMode === 'qqq' ? 'bg-[#A855F7]/20 text-[#A855F7] font-bold' : 'text-[#64748B] hover:text-[#F8FAFC]'}`}
                  >
                    vs QQQ
                  </button>
                  <button
                    onClick={() => setCompareMode('todos')}
                    className={`rounded px-2 py-0.5 transition-all ${compareMode === 'todos' ? 'bg-[#2962FF]/20 text-[#2962FF] font-bold' : 'text-[#64748B] hover:text-[#F8FAFC]'}`}
                  >
                    Todos
                  </button>
                </div>
              </div>

              {performanceData && (
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <div>
                    <span className="text-[#64748B]">Portfolio: </span>
                    <span className={`font-bold ${performanceData.period_return_pct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                      {performanceData.period_return_pct >= 0 ? '+' : ''}{performanceData.period_return_pct.toFixed(2)}%
                    </span>
                  </div>
                  {typeof performanceData.benchmark_spy_pct === 'number' && compareMode !== 'solo' && (
                    <div>
                      <span className="text-[#64748B]">SPY: </span>
                      <span className="font-bold text-[#FF9800]">
                        {performanceData.benchmark_spy_pct >= 0 ? '+' : ''}{performanceData.benchmark_spy_pct.toFixed(2)}%
                      </span>
                    </div>
                  )}
                  {typeof performanceData.benchmark_qqq_pct === 'number' && (compareMode === 'qqq' || compareMode === 'todos') && (
                    <div>
                      <span className="text-[#64748B]">QQQ: </span>
                      <span className="font-bold text-[#A855F7]">
                        {performanceData.benchmark_qqq_pct >= 0 ? '+' : ''}{performanceData.benchmark_qqq_pct.toFixed(2)}%
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Gráfico Recharts */}
          <div className="h-60 w-full pt-1">
            {loadingPerf ? (
              <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                Calculando serie temporal...
              </div>
            ) : performanceData && performanceData.series && performanceData.series.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={performanceData.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2A2E39" opacity={0.3} />
                  <XAxis 
                    dataKey="date" 
                    stroke="#64748B" 
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    tickFormatter={(d) => {
                      const m = parseInt(d.slice(5, 7), 10);
                      const mNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
                      return mNames[m - 1] || d;
                    }}
                    tickLine={false}
                  />
                  <YAxis 
                    stroke="#64748B" 
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    tickFormatter={(v) => `${v}%`}
                    tickLine={false}
                    domain={['auto', 'auto']}
                    orientation="right"
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: '#131722', 
                      borderColor: 'rgba(255,255,255,0.08)', 
                      borderRadius: '8px', 
                      color: '#F8FAFC',
                      fontSize: '11px',
                      fontVariantNumeric: 'tabular-nums'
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
                    stroke="#2962FF" 
                    strokeWidth={2.5} 
                    dot={false}
                  />
                  {(compareMode === 'spy' || compareMode === 'todos') && (
                    <Line 
                      type="monotone" 
                      dataKey="benchmark_spy_pct" 
                      name="benchmark_spy_pct"
                      stroke="#FF9800" 
                      strokeWidth={1.8} 
                      dot={false}
                      strokeDasharray="4 4"
                    />
                  )}
                  {(compareMode === 'qqq' || compareMode === 'todos') && (
                    <Line 
                      type="monotone" 
                      dataKey="benchmark_qqq_pct" 
                      name="benchmark_qqq_pct"
                      stroke="#A855F7" 
                      strokeWidth={1.8} 
                      dot={false}
                      strokeDasharray="2 2"
                    />
                  )}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#64748B]">
                Sin datos suficientes para este período.
              </div>
            )}
          </div>

          {/* Eje X Jerárquico "Paraguas" de Años */}
          {yearSegments.length > 0 && (
            <div className="flex w-full border-t border-white/[0.08] mt-1 pt-1 text-[10px] font-mono text-[#64748B]">
              {yearSegments.map((seg, idx) => (
                <div 
                  key={seg.year} 
                  style={{ width: `${seg.widthPct}%` }}
                  className={`flex items-center justify-center relative py-0.5 ${idx > 0 ? 'border-l border-white/[0.12]' : ''}`}
                >
                  <span className="font-semibold text-[#94A3B8]">{seg.year}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* COLUMNA 2 (40%): NUEVO GRÁFICO DE BARRAS DE RENDIMIENTO */}
        <div className="lg:col-span-2 rounded-xl border border-white/[0.06] bg-[#131722] p-4 sm:p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-white/[0.04] pb-3 mb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#10B981]" />
                Rendimiento
              </h3>

              {/* Selector de Vista Rendimiento */}
              <div className="flex rounded-lg border border-white/[0.06] bg-[#0E121A] p-0.5 text-[10px] font-mono">
                {(['Todo', '2026', '2025', '2024', 'year'] as RendimientoView[]).map((v) => (
                  <button
                    key={v}
                    onClick={() => setRendimientoView(v)}
                    className={`rounded px-1.5 py-0.5 transition-all ${
                      rendimientoView === v
                        ? 'bg-[#10B981] text-white font-bold shadow'
                        : 'text-[#64748B] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {v === 'Todo' ? 'Todo' : v === 'year' ? 'Año' : v}
                  </button>
                ))}
              </div>
            </div>

            {/* Hover Indicator / Stats */}
            <div className="h-5 flex items-center justify-between text-xs tabular-nums mb-1">
              {hoveredBar ? (
                <>
                  <span className="font-semibold text-white">{hoveredBar.label}</span>
                  <div className="flex items-center gap-2">
                    <span className={`font-bold ${hoveredBar.return_pct >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                      {hoveredBar.return_pct >= 0 ? '+' : ''}{hoveredBar.return_pct.toFixed(2)}%
                    </span>
                    {typeof hoveredBar.spy_pct === 'number' && (
                      <span className="text-[10px] text-[#FF9800]">
                        SPY: {hoveredBar.spy_pct >= 0 ? '+' : ''}{hoveredBar.spy_pct.toFixed(2)}%
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <span className="text-[11px] text-[#64748B]">Pasa el cursor sobre una barra para ver detalles</span>
              )}
            </div>
          </div>

          {/* Gráfico de Barras con Background Tracks y Eje Simétrico */}
          <div className="relative h-60 w-full flex items-center pt-2">
            {/* Eje Y a la derecha con etiquetas simétricas */}
            <div className="absolute right-0 top-0 bottom-6 flex flex-col justify-between text-[10px] font-mono text-[#64748B] pointer-events-none pr-1">
              <span>+{maxBarAbs}%</span>
              <span>0%</span>
              <span>-{maxBarAbs}%</span>
            </div>

            {/* Línea horizontal central 0% */}
            <div className="absolute left-0 right-7 top-[50%] -translate-y-1/2 border-b border-white/[0.15] z-0" />

            {/* Contenedor de Barras con Background Tracks */}
            <div className="w-[calc(100%-28px)] h-[calc(100%-24px)] flex items-stretch gap-1 z-10">
              {barDataItems.map((bar, idx) => {
                const ret = bar.return_pct || 0;
                const isPos = ret >= 0;
                const heightPct = Math.min(100, (Math.abs(ret) / maxBarAbs) * 100);

                return (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredBar(bar)}
                    onMouseLeave={() => setHoveredBar(null)}
                    className="flex-1 relative flex flex-col items-center group cursor-pointer"
                  >
                    {/* Background Track de fondo (Pista vertical completa) */}
                    <div className="absolute inset-0 bg-white/[0.02] group-hover:bg-white/[0.06] rounded transition-colors" />

                    {/* Mitad Superior (Valores Positivos) */}
                    <div className="h-[50%] w-full flex items-end justify-center relative">
                      {isPos && (
                        <div
                          style={{ height: `${heightPct}%` }}
                          className="w-full max-w-[20px] rounded-t-md bg-gradient-to-t from-[#10B981]/70 to-[#10B981] border-t-2 border-[#68B66E] shadow-sm transition-all group-hover:brightness-110"
                        />
                      )}
                    </div>

                    {/* Mitad Inferior (Valores Negativos) */}
                    <div className="h-[50%] w-full flex items-start justify-center relative">
                      {!isPos && (
                        <div
                          style={{ height: `${heightPct}%` }}
                          className="w-full max-w-[20px] rounded-b-md bg-gradient-to-b from-[#F43F5E]/70 to-[#F43F5E] border-b-2 border-[#E0525E] shadow-sm transition-all group-hover:brightness-110"
                        />
                      )}
                    </div>

                    {/* Etiqueta de Mes / Año en la base */}
                    <div className="absolute -bottom-5 text-[9px] font-mono text-[#64748B] group-hover:text-white transition-colors truncate">
                      {'month_name' in bar ? (bar as MonthlyReturnItem).month_name : bar.label}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Eje Paraguas de Años inferior para Barras (si aplica) */}
          {barYearSegments.length > 1 && (
            <div className="flex w-[calc(100%-28px)] border-t border-white/[0.08] mt-2 pt-1 text-[9px] font-mono text-[#64748B]">
              {barYearSegments.map((seg, idx) => (
                <div
                  key={seg.year}
                  style={{ width: `${seg.widthPct}%` }}
                  className={`flex items-center justify-center py-0.5 ${idx > 0 ? 'border-l border-white/[0.12]' : ''}`}
                >
                  <span className="font-semibold text-[#94A3B8]">{seg.year}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── TABLA DE POSICIONES ABIERTAS (CON ORDENAMIENTO EN COLUMNAS NUMÉRICAS) ── */}
      <div className="rounded-xl border border-white/[0.06] bg-[#131722] overflow-hidden shadow-sm">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5 bg-[#0E121A]">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#2962FF]" />
              Posiciones Abiertas en Cartera ({open_positions.length})
            </h3>
            <p className="text-xs text-[#64748B]">
              Precios y valuaciones en tiempo real expresados en {currency === 'ARS' ? 'Pesos (ARS)' : 'Dólar (USD CCL)'}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0E121A] text-[#64748B] border-b border-white/[0.06] uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                {/* Columnas de Texto: NO Ordenables (cursor-default) */}
                <th className="py-3 px-4 cursor-default sticky left-0 bg-[#0E121A] z-10">Activo</th>
                <th className="py-3 px-3 cursor-default">Sector</th>

                {/* Columnas Numéricas: ORDENABLES con Sort Arrows */}
                <th 
                  onClick={() => handleSort('open_qty')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Nominales</span>
                    {sortField === 'open_qty' ? (
                      sortDirection === 'desc' ? <ArrowDown className="h-3 w-3 text-[#2962FF]" /> : <ArrowUp className="h-3 w-3 text-[#2962FF]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th 
                  onClick={() => handleSort('ppc')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>PPC</span>
                    {sortField === 'ppc' ? (
                      sortDirection === 'desc' ? <ArrowDown className="h-3 w-3 text-[#2962FF]" /> : <ArrowUp className="h-3 w-3 text-[#2962FF]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th 
                  onClick={() => handleSort('current_price')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Precio Actual</span>
                    {sortField === 'current_price' ? (
                      sortDirection === 'desc' ? <ArrowDown className="h-3 w-3 text-[#2962FF]" /> : <ArrowUp className="h-3 w-3 text-[#2962FF]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th 
                  onClick={() => handleSort('day_change_pct')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Cambio Día (%)</span>
                    {sortField === 'day_change_pct' ? (
                      sortDirection === 'desc' ? <ArrowDown className="h-3 w-3 text-[#2962FF]" /> : <ArrowUp className="h-3 w-3 text-[#2962FF]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th 
                  onClick={() => handleSort('current_value')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>Valor Total</span>
                    {sortField === 'current_value' ? (
                      sortDirection === 'desc' ? <ArrowDown className="h-3 w-3 text-[#2962FF]" /> : <ArrowUp className="h-3 w-3 text-[#2962FF]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th 
                  onClick={() => handleSort('unrealized_pnl')}
                  className="py-3 px-3 cursor-pointer hover:text-white transition-colors select-none"
                >
                  <div className="flex items-center gap-1">
                    <span>P&L No Realizado</span>
                    {sortField === 'unrealized_pnl' || sortField === 'unrealized_pct' ? (
                      sortDirection === 'desc' ? <ArrowDown className="h-3 w-3 text-[#2962FF]" /> : <ArrowUp className="h-3 w-3 text-[#2962FF]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                {/* Columnas de Texto no ordenables */}
                <th className="py-3 px-3 cursor-default">Valuación</th>
                <th className="py-3 px-4 text-right cursor-default">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {sortedOpenPositions.map((pos) => {
                const ppcVal = currency === 'ARS' ? pos.ppc_ars : (pos.ppc_cedear_usd || (pos.ppc_ars / (pos.implied_ccl || 1626)));
                const curPriceVal = currency === 'ARS' ? pos.current_price_ars : (pos.price_cedear_usd || (pos.current_price_usd / pos.conversion_ratio));
                const marketVal = currency === 'ARS' ? pos.current_value_ars : (pos.current_value_usd_ccl || pos.current_value_usd || 0);
                const pnlVal = currency === 'ARS' ? pos.unrealized_pnl_ars : (pos.unrealized_pnl_usd_ccl || pos.unrealized_pnl_usd || 0);
                const pnlPctVal = currency === 'ARS' ? pos.unrealized_pct_ars : (pos.unrealized_pct_usd_ccl || pos.unrealized_pct_usd || 0);

                const dayChange = pos.day_change_pct ?? 0;
                const isDayPos = dayChange >= 0;
                const weightPct = currentVal > 0 ? (marketVal / currentVal) * 100 : 0;

                // Iniciales para el avatar
                const initials = pos.symbol_ba.replace('.BA', '').slice(0, 2);

                return (
                  <tr 
                    key={pos.symbol_ba} 
                    className="hover:bg-white/[0.02] transition-colors cursor-pointer"
                    onClick={() => onSelectAsset(pos.symbol_ba)}
                  >
                    {/* Activo / Ticker con Avatar */}
                    <td className="py-3.5 px-4 sticky left-0 bg-[#131722] z-10 shadow-sm">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-[#2962FF]/15 border border-[#2962FF]/30 text-[#2962FF] font-mono font-bold flex items-center justify-center text-xs shrink-0">
                          {initials}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-white text-sm hover:text-[#2962FF] transition-colors">
                              {pos.symbol_ba}
                            </span>
                            <span className="text-[10px] text-[#64748B] border border-white/[0.08] px-1 rounded font-mono">
                              {pos.underlying_usd} ({pos.conversion_ratio}:1)
                            </span>
                          </div>
                          <span className="text-[10px] text-[#64748B]">{pos.sector}</span>
                        </div>
                      </div>
                    </td>

                    {/* Sector */}
                    <td className="py-3.5 px-3 text-[#94A3B8]">
                      {pos.sector}
                    </td>

                    {/* Nominales (Blanco Puro con Subtítulo Pizarra) */}
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#F8FAFC] tabular-nums">
                        {(pos.open_qty ?? 0).toLocaleString('es-AR')}
                      </div>
                      <div className="text-[10px] text-[#64748B] tabular-nums">
                        ~{((pos.underlying_shares ?? (pos.open_qty / (pos.conversion_ratio || 1))) || 0).toFixed(2)} USA
                      </div>
                    </td>

                    {/* PPC */}
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-[#F8FAFC] tabular-nums">
                        {fmt(ppcVal)}
                      </div>
                      <div className="text-[10px] text-[#64748B] tabular-nums">
                        USA: ${(pos.ppc_underlying_usd ?? 0).toFixed(2)}
                      </div>
                    </td>

                    {/* Precio Actual */}
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-[#F8FAFC] tabular-nums">
                        {fmt(curPriceVal)}
                      </div>
                      <div className="text-[10px] text-[#64748B] tabular-nums">
                        USA: ${(pos.price_underlying_usd ?? 0).toFixed(2)}
                      </div>
                    </td>

                    {/* Cambio del Día (%) en Píldora Translúcida */}
                    <td className="py-3.5 px-3">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                        isDayPos 
                          ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/25' 
                          : 'bg-[#F43F5E]/10 text-[#F43F5E] border border-[#F43F5E]/25'
                      }`}>
                        {isDayPos ? '▲' : '▼'} {isDayPos ? '+' : ''}{(dayChange ?? 0).toFixed(2)}%
                      </span>
                    </td>

                    {/* Valor Total con Barra de Progreso de Ponderación */}
                    <td className="py-3.5 px-3">
                      <div className="font-bold text-[#F8FAFC] tabular-nums">
                        {fmt(marketVal)}
                      </div>
                      {/* Micro-Visualización: Barra de Ponderación */}
                      <div className="w-24 bg-white/[0.06] rounded-full h-1 mt-1.5 overflow-hidden">
                        <div 
                          className="bg-[#2962FF] h-1 rounded-full transition-all"
                          style={{ width: `${Math.min(100, Math.max(2, weightPct))}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-[#64748B] tabular-nums">
                        {(weightPct ?? 0).toFixed(1)}% cartera
                      </span>
                    </td>

                    {/* P&L No Realizado */}
                    <td className="py-3.5 px-3">
                      <div className={`font-bold tabular-nums ${pnlVal >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                        {pnlVal >= 0 ? '+' : ''}{fmt(pnlVal)}
                      </div>
                      <div className={`text-[10px] font-bold tabular-nums ${pnlVal >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                        {pnlPctVal >= 0 ? '+' : ''}{(pnlPctVal ?? 0).toFixed(2)}%
                      </div>
                    </td>

                    {/* Valuación Badge */}
                    <td className="py-3.5 px-3">
                      <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${
                        pos.valuation_status === 'SUBVALUADO'
                          ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                          : pos.valuation_status === 'SOBREVALUADO'
                          ? 'bg-[#F43F5E]/15 text-[#F43F5E] border border-[#F43F5E]/30'
                          : 'bg-white/[0.06] text-[#94A3B8] border border-white/[0.08]'
                      }`}>
                        {pos.valuation_status}
                      </span>
                    </td>

                    {/* Botón Deep Dive */}
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAsset(pos.symbol_ba);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0E121A] hover:bg-white/[0.06] px-2.5 py-1 text-xs text-[#94A3B8] hover:text-white transition-all shadow-sm"
                      >
                        <span>Deep Dive</span>
                        <ArrowUpRight className="h-3 w-3 text-[#2962FF]" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── BOTONES SECUNDARIOS: AUDITORÍA DE TRANSACCIONES Y POSICIONES CERRADAS ── */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => setShowTransactions(!showTransactions)}
          className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#131722] hover:bg-[#1B202E] px-4 py-2 text-xs font-semibold text-[#94A3B8] hover:text-white transition-all"
        >
          <Calendar className="h-3.5 w-3.5 text-[#2962FF]" />
          <span>{showTransactions ? 'Ocultar' : 'Auditar'} Transacciones ({(transactions ?? []).length})</span>
          {showTransactions ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        <button
          onClick={() => setShowClosed(!showClosed)}
          className="flex items-center gap-2 rounded-xl border border-white/[0.06] bg-[#131722] hover:bg-[#1B202E] px-4 py-2 text-xs font-semibold text-[#94A3B8] hover:text-white transition-all"
        >
          <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
          <span>{showClosed ? 'Ocultar' : 'Ver'} Posiciones Cerradas ({(closed_positions ?? []).length})</span>
          {showClosed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* ── PANEL DE TRANSACCIONES AUDITABLES (CRUD) ── */}
      {showTransactions && (
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] overflow-hidden shadow-sm">
          <div className="border-b border-white/[0.06] px-5 py-3 bg-[#0E121A]">
            <h4 className="text-xs font-bold text-white">Libro Diario de Transacciones</h4>
          </div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E121A] text-[#64748B] text-[10px] uppercase tracking-wider sticky top-0">
                <tr>
                  <th className="py-2.5 px-4">Fecha</th>
                  <th className="py-2.5 px-3">Tipo</th>
                  <th className="py-2.5 px-3">Activo</th>
                  <th className="py-2.5 px-3">Cantidad</th>
                  <th className="py-2.5 px-3">Precio Unitario</th>
                  <th className="py-2.5 px-3">Total</th>
                  <th className="py-2.5 px-3">Origen</th>
                  <th className="py-2.5 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {(transactions ?? []).map((tx) => {
                  const isBuy = (tx.transaction_type || '').toUpperCase() === 'BUY';
                  return (
                    <tr key={tx.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-2 px-4 text-[#64748B] font-mono">{tx.trade_date}</td>
                      <td className="py-2 px-3">
                        <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isBuy ? 'bg-[#10B981]/15 text-[#10B981]' : 'bg-[#F43F5E]/15 text-[#F43F5E]'
                        }`}>
                          {tx.transaction_type}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-semibold text-white">{tx.symbol}</td>
                      <td className="py-2 px-3 text-[#F8FAFC] tabular-nums">{tx.quantity ?? 0}</td>
                      <td className="py-2 px-3 text-[#F8FAFC] tabular-nums">${(tx.purchase_price ?? 0).toLocaleString('es-AR')}</td>
                      <td className="py-2 px-3 font-semibold text-white tabular-nums">
                        ${((tx.quantity ?? 0) * (tx.purchase_price ?? 0)).toLocaleString('es-AR', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2 px-3 text-[10px] text-[#64748B] uppercase">{tx.source || 'csv'}</td>
                      <td className="py-2 px-4 text-right">
                        <button
                          onClick={() => handleDeleteTransaction(tx.id)}
                          className="text-[#64748B] hover:text-[#F43F5E] p-1 transition-colors"
                          title="Eliminar transacción"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── PANEL DE POSICIONES CERRADAS HISTÓRICAS ── */}
      {showClosed && (
        <div className="rounded-xl border border-white/[0.06] bg-[#131722] overflow-hidden shadow-sm">
          <div className="border-b border-white/[0.06] px-5 py-3 bg-[#0E121A] flex items-center justify-between">
            <h4 className="text-xs font-bold text-white">Posiciones Cerradas Históricas ({(closed_positions ?? []).length})</h4>
            <span className="text-xs font-bold text-[#10B981] tabular-nums">
              P&L Realizado Total: +${(realizedPnl ?? 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })} {currency === 'ARS' ? 'ARS' : 'USD'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E121A] text-[#64748B] text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-4">Activo</th>
                  <th className="py-2.5 px-3">Subyacente</th>
                  <th className="py-2.5 px-3">Sector</th>
                  <th className="py-2.5 px-4 text-right">P&L Realizado Acumulado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {(closed_positions ?? []).map((cp) => {
                  const pnl = currency === 'ARS' ? (cp.realized_pnl_ars ?? 0) : (cp.realized_pnl_usd_ccl ?? (kpi?.median_ccl ? (cp.realized_pnl_ars ?? 0) / kpi.median_ccl : 0));
                  return (
                    <tr key={cp.symbol_ba} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-bold text-white">{cp.symbol_ba}</td>
                      <td className="py-2.5 px-3 text-[#64748B]">{cp.underlying_usd}</td>
                      <td className="py-2.5 px-3 text-[#64748B]">{cp.sector}</td>
                      <td className={`py-2.5 px-4 text-right font-bold tabular-nums ${pnl >= 0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                        {pnl >= 0 ? '+' : ''}{fmt(pnl)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── MODAL FLOTANTE: AGREGAR TRANSACCIÓN MANUAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#131722] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <PlusCircle className="h-5 w-5 text-[#2962FF]" />
                Cargar Transacción Manual
              </h3>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="text-[#64748B] hover:text-white transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {txError && (
              <div className="rounded-xl bg-[#F43F5E]/15 border border-[#F43F5E]/40 p-3 text-xs text-[#F43F5E] flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{txError}</span>
              </div>
            )}

            <form onSubmit={handleCreateTransaction} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[#64748B]">Símbolo (ej. NVDA)</label>
                  <input
                    type="text"
                    required
                    value={formData.symbol}
                    onChange={(e) => setFormData({ ...formData, symbol: e.target.value })}
                    className="w-full mt-1 rounded-xl bg-[#0E121A] border border-white/[0.08] px-3 py-2 text-white font-mono focus:outline-none focus:border-[#2962FF]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#64748B]">Tipo Operación</label>
                  <select
                    value={formData.transaction_type}
                    onChange={(e) => setFormData({ ...formData, transaction_type: e.target.value as 'BUY' | 'SELL' })}
                    className="w-full mt-1 rounded-xl bg-[#0E121A] border border-white/[0.08] px-3 py-2 text-white font-bold focus:outline-none focus:border-[#2962FF]"
                  >
                    <option value="BUY">BUY (Compra)</option>
                    <option value="SELL">SELL (Venta)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[#64748B]">Cantidad (Nominales)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    min="0.0001"
                    value={formData.quantity}
                    onChange={(e) => setFormData({ ...formData, quantity: Number(e.target.value) })}
                    className="w-full mt-1 rounded-xl bg-[#0E121A] border border-white/[0.08] px-3 py-2 text-white font-mono focus:outline-none focus:border-[#2962FF]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#64748B]">Precio Unitario (ARS)</label>
                  <input
                    type="number"
                    step="any"
                    required
                    min="0.01"
                    value={formData.purchase_price}
                    onChange={(e) => setFormData({ ...formData, purchase_price: Number(e.target.value) })}
                    className="w-full mt-1 rounded-xl bg-[#0E121A] border border-white/[0.08] px-3 py-2 text-white font-mono focus:outline-none focus:border-[#2962FF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-[#64748B]">Fecha (YYYYMMDD)</label>
                  <input
                    type="text"
                    required
                    value={formData.trade_date}
                    onChange={(e) => setFormData({ ...formData, trade_date: e.target.value })}
                    className="w-full mt-1 rounded-xl bg-[#0E121A] border border-white/[0.08] px-3 py-2 text-white font-mono focus:outline-none focus:border-[#2962FF]"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-[#64748B]">Comisión (ARS, opcional)</label>
                  <input
                    type="number"
                    step="any"
                    value={formData.commission}
                    onChange={(e) => setFormData({ ...formData, commission: Number(e.target.value) })}
                    className="w-full mt-1 rounded-xl bg-[#0E121A] border border-white/[0.08] px-3 py-2 text-white font-mono focus:outline-none focus:border-[#2962FF]"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-[#64748B]">Comentario / Tesis</label>
                <input
                  type="text"
                  placeholder="ej. Entrada por Breakout SMA 200"
                  value={formData.comment}
                  onChange={(e) => setFormData({ ...formData, comment: e.target.value })}
                  className="w-full mt-1 rounded-xl bg-[#0E121A] border border-white/[0.08] px-3 py-2 text-white focus:outline-none focus:border-[#2962FF]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-white/[0.08] bg-[#0E121A] px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-white transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submittingTx}
                  className="rounded-xl bg-[#2962FF] hover:bg-[#1E4BD8] px-4 py-2 text-xs font-bold text-white transition-all shadow-md active:scale-95 disabled:opacity-50"
                >
                  {submittingTx ? 'Guardando...' : 'Registrar en Cartera'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
