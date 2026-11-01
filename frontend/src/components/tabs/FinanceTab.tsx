// src/components/tabs/FinanceTab.tsx
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  X,
  Calendar,
  CreditCard,
  Search,
  Filter,
  PieChart as PieChartIcon,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Percent,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  fetchFinanceSummary,
  fetchFinanceTransactions,
  fetchFinanceInstallments,
  addFinanceTransaction,
  updateFinanceTransaction,
  deleteFinanceTransaction,
} from '../../services/api';
import { formatMoney, formatPct } from '../../utils/formatters';
import { FinanceSkeleton } from '../common/SkeletonLoaders';
import { FinanceInstallmentPlan, FinanceTransaction } from '../../types';
import { useAppStore } from '../../store/useAppStore';

const INCOME_CATEGORIES = ['Sueldo', 'Ingreso Extra'] as const;
const EXPENSE_CATEGORIES = [
  'Transporte',
  'Comida',
  'Salidas',
  'Educación',
  'Ocio',
  'Salud',
] as const;

const PAYMENT_METHODS = [
  'Efectivo',
  'Transferencia',
  'Tarjeta de Crédito Santander',
  'Tarjeta de Crédito Mercado Pago',
] as const;

const CATEGORY_COLORS: Record<string, string> = {
  Sueldo: '#10B981',
  'Ingreso Extra': '#059669',
  Transporte: '#3B82F6',
  Comida: '#F59E0B',
  Salidas: '#EC4899',
  Educación: '#6366F1',
  Ocio: '#8B5CF6',
  Salud: '#14B8A6',
};

const MONTH_NAMES_CAPITALIZED = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

const MONTH_NAMES_FULL = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const MIN_FINANCE_YEAR = 2026;
const MIN_FINANCE_MONTH = 11; // Noviembre 2026 (2026-11)
const MIN_FINANCE_YM = '2026-11';
const MIN_FINANCE_DATE = '2026-11-01';

const getDefaultFinanceDate = () => {
  const todayIso = new Date().toISOString().split('T')[0];
  return todayIso < MIN_FINANCE_DATE ? MIN_FINANCE_DATE : todayIso;
};

export const FinanceTab: React.FC = () => {
  const queryClient = useQueryClient();

  const rawYear = new Date().getFullYear();
  const currentYear = rawYear < MIN_FINANCE_YEAR ? MIN_FINANCE_YEAR : rawYear;
  const currentMonthNum = new Date().getMonth() + 1;
  const initialSelectedMonth =
    currentYear <= MIN_FINANCE_YEAR
      ? Math.max(MIN_FINANCE_MONTH, currentMonthNum)
      : currentMonthNum;

  // Estados locales (100% en ARS)
  const [selectedMonth, setSelectedMonth] = useState<number>(initialSelectedMonth);
  const [filterType, setFilterType] = useState<'ALL' | 'income' | 'expense'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTxId, setEditingTxId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [showCuotasSection, setShowCuotasSection] = useState(true);
  const dateInputRef = useRef<HTMLInputElement>(null);

  // Formulario de nuevo / editar movimiento
  const [formData, setFormData] = useState({
    type: 'expense' as 'income' | 'expense',
    amount: '',
    category: 'Comida' as string,
    account: 'Transferencia' as string,
    date: getDefaultFinanceDate(),
    description: '',
    isInstallment: false,
    totalInstallments: 3,
    isRecurring: false,
  });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const openNewMovementModal = () => {
    setEditingTxId(null);
    setFormError('');
    setFormData({
      type: 'expense',
      amount: '',
      category: 'Comida',
      account: 'Transferencia',
      date: getDefaultFinanceDate(),
      description: '',
      isInstallment: false,
      totalInstallments: 3,
      isRecurring: false,
    });
    setIsModalOpen(true);
  };

  const openEditMovementModal = (tx: FinanceTransaction) => {
    setEditingTxId(tx.id);
    setFormError('');
    const txDate = (tx.date || getDefaultFinanceDate()).slice(0, 10);
    setFormData({
      type: tx.type,
      amount: String(tx.amount),
      category: tx.category,
      account: tx.type === 'expense' ? (tx.account || 'Transferencia') : 'Transferencia',
      date: txDate < MIN_FINANCE_DATE ? MIN_FINANCE_DATE : txDate,
      description: tx.description || '',
      isInstallment: Boolean(tx.is_installment),
      totalInstallments: tx.total_installments || 3,
      isRecurring: Boolean(tx.is_recurring),
    });
    setIsModalOpen(true);
  };

  // 1. Resumen financiero mensual (KPIs, desglose de categorías y evolución anual)
  const {
    data: summary,
    isLoading: isLoadingSummary,
    isRefetching: isRefetchingSummary,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ['financeSummary', 'ARS', currentYear, selectedMonth],
    queryFn: () => fetchFinanceSummary('ARS', currentYear, selectedMonth),
    staleTime: 30000,
  });

  // 2. Transacciones del mes seleccionado
  const {
    data: transactions = [],
    isLoading: isLoadingTx,
    refetch: refetchTx,
  } = useQuery({
    queryKey: ['financeTransactions', 'ARS', currentYear, selectedMonth],
    queryFn: () => fetchFinanceTransactions('ARS', currentYear, selectedMonth),
    staleTime: 30000,
  });

  // 3. Planes de cuotas activos
  const {
    data: installmentPlans = [],
    refetch: refetchInstallments,
  } = useQuery<FinanceInstallmentPlan[]>({
    queryKey: ['financeInstallments', 'ARS'],
    queryFn: () => fetchFinanceInstallments('ARS'),
    staleTime: 30000,
  });

  const handleRefresh = () => {
    refetchSummary();
    refetchTx();
    refetchInstallments();
  };

  // Filtrado interactivo de transacciones por buscador y tipo
  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const matchType = filterType === 'ALL' || t.type === filterType;
      const term = searchTerm.toLowerCase();
      const matchSearch =
        !searchTerm ||
        t.category.toLowerCase().includes(term) ||
        t.description.toLowerCase().includes(term) ||
        t.account.toLowerCase().includes(term);
      return matchType && matchSearch;
    });
  }, [transactions, filterType, searchTerm]);

  // Manejo de guardado en el Modal (creación o edición PUT)
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const rawAmount = String(formData.amount).trim();
    const normalizedAmount =
      rawAmount.includes(',')
        ? rawAmount.replace(/\./g, '').replace(',', '.')
        : rawAmount;
    const amt = parseFloat(normalizedAmount);
    if (isNaN(amt) || amt <= 0) {
      setFormError('Ingresa un monto válido mayor a 0');
      return;
    }

    const chosenDate = (formData.date || getDefaultFinanceDate()).slice(0, 10);
    if (chosenDate < MIN_FINANCE_DATE) {
      setFormError('La fecha debe ser a partir de Noviembre 2026 (01/11/2026)');
      return;
    }

    const isExpense = formData.type === 'expense';
    setIsSubmitting(true);
    try {
      if (editingTxId !== null) {
        await updateFinanceTransaction(editingTxId, {
          date: chosenDate,
          type: formData.type,
          category: formData.category,
          description: formData.description.trim(),
          amount: amt,
          currency: 'ARS',
          account: isExpense ? formData.account : 'Ingreso',
          is_recurring: formData.isRecurring,
        });
      } else {
        await addFinanceTransaction({
          date: chosenDate,
          type: formData.type,
          category: formData.category,
          description: formData.description.trim(),
          amount: amt,
          currency: 'ARS',
          account: isExpense ? formData.account : 'Ingreso',
          is_installment: isExpense && formData.isInstallment,
          total_installments: isExpense && formData.isInstallment ? formData.totalInstallments : 1,
          is_recurring: formData.isRecurring && !(isExpense && formData.isInstallment),
        });
      }

      queryClient.invalidateQueries({ queryKey: ['financeSummary'] });
      queryClient.invalidateQueries({ queryKey: ['financeTransactions'] });
      queryClient.invalidateQueries({ queryKey: ['financeInstallments'] });

      // Reset form & close
      setFormData({
        type: 'expense',
        amount: '',
        category: 'Comida',
        account: 'Transferencia',
        date: getDefaultFinanceDate(),
        description: '',
        isInstallment: false,
        totalInstallments: 3,
        isRecurring: false,
      });
      setEditingTxId(null);
      setIsModalOpen(false);
      useAppStore.getState().showToast('Operación registrada con éxito');
    } catch (err: any) {
      setFormError(err.message || 'Error al guardar el movimiento');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Manejo de borrado
  const handleDelete = async (id: number) => {
    if (!window.confirm('¿Confirmas eliminar este movimiento?')) return;
    setDeletingId(id);
    try {
      await deleteFinanceTransaction(id);
      queryClient.invalidateQueries({ queryKey: ['financeSummary'] });
      queryClient.invalidateQueries({ queryKey: ['financeTransactions'] });
      queryClient.invalidateQueries({ queryKey: ['financeInstallments'] });
      useAppStore.getState().showToast('Movimiento eliminado');
    } catch (err: any) {
      useAppStore.getState().showToast(err.message || 'Error al eliminar');
    } finally {
      setDeletingId(null);
    }
  };

  const totalIncome = summary?.total_income ?? 0;
  const totalExpense = summary?.total_expense ?? 0;
  const netSavings = summary?.net_savings ?? 0;
  const savingsRate = summary?.savings_rate_pct ?? 0;
  const categories = summary?.categories ?? [];
  const monthlyHistory = summary?.monthly_history ?? [];

  // Selector de Mes: arranque estricto a partir de Noviembre 2026 (2026-11)
  const availableMonths = useMemo(() => {
    const minMonthForYear = currentYear <= MIN_FINANCE_YEAR ? MIN_FINANCE_MONTH : 1;
    const monthsWithData = new Set<number>();
    monthsWithData.add(Math.max(minMonthForYear, currentMonthNum));
    if (monthlyHistory && monthlyHistory.length > 0) {
      monthlyHistory.forEach((h: any) => {
        const ym = String(h.month || '');
        const mNum = parseInt(ym.slice(5, 7) || '0', 10);
        if (
          ym >= MIN_FINANCE_YM &&
          mNum >= minMonthForYear &&
          ((h.income && h.income > 0) || (h.expense && h.expense > 0))
        ) {
          monthsWithData.add(mNum);
        }
      });
    }
    // Cronológico ascendente: primero el mes más antiguo (>= Nov 2026) y hacia abajo los siguientes meses
    return Array.from(monthsWithData)
      .filter((m) => m >= minMonthForYear)
      .sort((a, b) => a - b);
  }, [currentYear, currentMonthNum, monthlyHistory]);

  // Si el mes seleccionado deja de estar en availableMonths, seleccionar el primero
  useEffect(() => {
    if (availableMonths.length > 0 && !availableMonths.includes(selectedMonth)) {
      setSelectedMonth(availableMonths[0]);
    }
  }, [availableMonths, selectedMonth]);

  // Gráfico Evolución Mensual: arranque estricto a partir de Noviembre 2026 (2026-11)
  const filteredMonthlyHistory = useMemo(() => {
    if (!monthlyHistory || monthlyHistory.length === 0) return [];
    return monthlyHistory.filter((item: any) => {
      const ym = String(item.month || '');
      if (ym) return ym >= MIN_FINANCE_YM;
      const mNum = parseInt(item.month?.slice(5, 7) || '0', 10);
      return currentYear <= MIN_FINANCE_YEAR ? mNum >= MIN_FINANCE_MONTH : mNum >= 1;
    });
  }, [monthlyHistory, currentYear]);

  // Conversión automática a USD para Ahorro Neto usando CCL
  const cclRate = summary?.ccl_rate && summary.ccl_rate > 0 ? summary.ccl_rate : 1615.0;
  const netSavingsUsd = netSavings / cclRate;

  // Formato de fecha para mostrar como dd/mm/aaaa
  const formatDateDisplay = (isoDate: string) => {
    if (!isoDate || isoDate.length < 10) return isoDate;
    const parts = isoDate.slice(0, 10).split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return isoDate;
  };

  if ((isLoadingSummary || isLoadingTx) && !summary) {
    return <FinanceSkeleton />;
  }

  return (
    <div className="space-y-6 pb-20 font-sans text-[#0F172A]">
      {/* ── 1. BANNER SUPERIOR BLANCO MATE LIMPIO ─────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-2xl bg-[#0052FF]/10 text-[#0052FF] border border-[#0052FF]/20 shadow-sm shrink-0">
            <Wallet className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A]">
              Finanzas Personales
            </h1>
          </div>
        </div>

        {/* Controles: Selector de Mes Mmm YYYY, Refresco y + Nuevo Movimiento */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap self-end sm:self-center">
          {/* Selector de Mes Formato Mmm YYYY (ej. Oct 2026, Sep 2026) */}
          <div className="relative">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="h-10 appearance-none rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] pl-3.5 pr-8 text-xs font-black text-[#0F172A] focus:border-[#0052FF] focus:outline-none transition-all cursor-pointer shadow-sm"
            >
              {availableMonths.map((mNum) => {
                const mName = MONTH_NAMES_CAPITALIZED[mNum - 1];
                return (
                  <option key={mNum} value={mNum}>
                    {`${mName} ${currentYear}`}
                  </option>
                );
              })}
            </select>
            <ChevronDown className="absolute right-2.5 top-3 h-4 w-4 text-[#64748B] pointer-events-none" />
          </div>

          {/* Botón Refresco */}
          <button
            onClick={handleRefresh}
            title="Refrescar métricas"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] text-[#64748B] hover:text-[#0F172A] transition-all shadow-sm"
          >
            <RefreshCw className={`h-4 w-4 ${isRefetchingSummary ? 'animate-spin text-[#0052FF]' : ''}`} />
          </button>

          {/* Botón + Nuevo Movimiento */}
          <button
            onClick={openNewMovementModal}
            className="flex h-10 items-center gap-1.5 rounded-xl bg-[#0052FF] hover:bg-[#0040D0] px-4 text-xs font-black text-white shadow-md transition-all active:scale-95"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Movimiento</span>
          </button>
        </div>
      </div>

      {/* ── 2. 4 TARJETAS KPIS BLANCO MATE (100% EN ARS) ─────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Ingresos */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs md:text-[14px] font-extrabold uppercase tracking-wider text-[#64748B]">INGRESOS</span>
            <div className="w-10 h-10 md:w-11 md:h-11 flex items-center justify-center bg-[#ECFDF5] text-[#059669] rounded-xl shadow-sm">
              <TrendingUp className="w-5 h-5 md:w-6 md:h-6" />
            </div>
          </div>
          <div className="mt-3 text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {formatMoney(totalIncome, false, 'ARS', 'ARS')}
          </div>
          <div className="mt-2 text-xs md:text-[14px] font-bold text-[#059669] flex items-center gap-1.5">
            <ArrowUpRight className="h-4 w-4" />
            <span>Entradas registradas</span>
          </div>
        </div>

        {/* Card 2: Gastos */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs md:text-[14px] font-extrabold uppercase tracking-wider text-[#64748B]">GASTOS</span>
            <div className="w-10 h-10 md:w-11 md:h-11 flex items-center justify-center bg-[#FFF1F2] text-[#E11D48] rounded-xl shadow-sm">
              <TrendingDown className="w-5 h-5 md:w-6 md:h-6" />
            </div>
          </div>
          <div className="mt-3 text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {formatMoney(totalExpense, false, 'ARS', 'ARS')}
          </div>
          <div className="mt-2 text-xs md:text-[14px] font-bold text-[#E11D48] flex items-center gap-1.5">
            <ArrowDownRight className="h-4 w-4" />
            <span>Salidas registradas</span>
          </div>
        </div>

        {/* Card 3: Ahorro Neto (ARS + Conversión USD + Leyenda Disponible para Invertir) */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs md:text-[14px] font-extrabold uppercase tracking-wider text-[#64748B]">AHORRO NETO</span>
            <div className="w-10 h-10 md:w-11 md:h-11 flex items-center justify-center bg-[#EFF6FF] text-[#0052FF] rounded-xl shadow-sm">
              <PiggyBank className="w-5 h-5 md:w-6 md:h-6" />
            </div>
          </div>
          <div className={`mt-3 text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight tabular-nums ${
            netSavings >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
          }`}>
            {formatMoney(netSavings, true, 'ARS', 'ARS')}
          </div>
          <div className="mt-2 space-y-0.5 text-xs md:text-[14px] font-bold leading-snug">
            <div className="text-[#64748B] tabular-nums">
              ≈ USD {netSavingsUsd.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[#0052FF] font-extrabold">
              Disponible para Invertir
            </div>
          </div>
        </div>

        {/* Card 4: Tasa de Ahorro */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="font-sans text-xs md:text-[14px] font-extrabold uppercase tracking-wider text-[#64748B]">TASA DE AHORRO</span>
            <div className="w-10 h-10 md:w-11 md:h-11 flex items-center justify-center bg-[#FAF5FF] text-[#8B5CF6] rounded-xl shadow-sm">
              <Percent className="w-5 h-5 md:w-6 md:h-6" />
            </div>
          </div>
          <div className="mt-3 text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums">
            {formatPct(savingsRate, false, 1)}
          </div>
          <div className="mt-2 text-xs md:text-[14px] font-bold text-[#8B5CF6] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 md:w-5 md:h-5 text-[#8B5CF6]" />
            <span>Ratio sobre ingresos</span>
          </div>
        </div>
      </div>

      {/* ── 3. GRÁFICOS: EVOLUCIÓN MENSUAL & DESGLOSE CATEGORÍAS ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gráfico 1: Evolución Mensual (A partir de Octubre con Leyenda Arriba Izquierda) */}
        <div className="lg:col-span-2 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3 mb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#0052FF]" />
              <h2 className="text-sm font-extrabold text-[#0F172A]">Evolución Mensual</h2>
            </div>
            {/* Globo con el Año Únicamente */}
            <span className="rounded-xl bg-[#EDEFF4] border border-[#CBD5E1] px-3 py-1 text-xs font-black text-[#0F172A] tabular-nums shadow-sm">
              {summary?.year || currentYear}
            </span>
          </div>

          {/* Leyenda con Puntos Circulares (●) situada arriba a la izquierda justo debajo de la divisoria */}
          <div className="mt-1 mb-2 flex items-center gap-4 text-xs font-extrabold">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
              <span className="text-[#0F172A]">Ingresos</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" />
              <span className="text-[#0F172A]">Gastos</span>
            </div>
          </div>

          <div className="h-64 sm:h-72 w-full pt-1">
            {filteredMonthlyHistory.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                Sin registros históricos para el período seleccionado
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={filteredMonthlyHistory} margin={{ top: 10, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="month_name"
                    stroke="#94A3B8"
                    tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }}
                    tickLine={false}
                    axisLine={{ stroke: '#D8DEE6' }}
                  />
                  <YAxis
                    stroke="#94A3B8"
                    tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }}
                    tickFormatter={(v) => {
                      if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
                      if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}k`;
                      return `$${v}`;
                    }}
                    tickLine={false}
                    axisLine={false}
                    orientation="right"
                    width={56}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#F7F8FA',
                      borderColor: '#D8DEE6',
                      borderRadius: '16px',
                      color: '#0F172A',
                      fontSize: '11px',
                      fontVariantNumeric: 'tabular-nums',
                      boxShadow: '0 4px 20px -4px rgba(15,23,42,0.1)',
                    }}
                    formatter={(val: any, name: string) => [
                      formatMoney(Number(val), false, 'ARS', 'ARS'),
                      name === 'income' ? 'Ingresos' : 'Gastos',
                    ]}
                  />
                  {/* Ingresos: Verde #10B981, Gastos: Rojo #EF4444 */}
                  <Bar dataKey="income" name="income" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                  <Bar dataKey="expense" name="expense" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Gráfico 2: Desglose por Categoría del Mes Seleccionado (Ocupa todo el espacio vertical disponible) */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col h-full justify-between">
          <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3 mb-2">
            <div className="flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-[#0052FF]" />
              <h2 className="text-sm font-extrabold text-[#0F172A]">Gastos por Categoría</h2>
            </div>
            <span className="text-[11px] font-bold text-[#64748B]">
              {MONTH_NAMES_CAPITALIZED[selectedMonth - 1]} {currentYear}
            </span>
          </div>

          <div className="flex-1 flex flex-col justify-around py-2 min-h-[220px]">
            {categories.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
                No hay gastos registrados en este mes
              </div>
            ) : (
              categories.map((c) => {
                const color = CATEGORY_COLORS[c.category] || '#64748B';
                return (
                  <div key={c.category} className="space-y-1.5 my-1">
                    <div className="flex items-center justify-between text-sm md:text-[15px]">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <span className="font-extrabold text-[#0F172A]">{c.category}</span>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-bold text-[#64748B]">{formatMoney(c.amount, false, 'ARS', 'ARS')}</span>
                        <span className="font-black text-[#0F172A] w-12 text-right">{c.percentage.toFixed(0)}%</span>
                      </div>
                    </div>
                    <div className="w-full bg-[#E2E8F0] rounded-full h-2.5 md:h-3 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(c.percentage, 100)}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* ── 4. SECCIÓN CUOTAS: CUOTAS ACTIVAS Y PROYECCIÓN ──────── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#0052FF]" />
            <h2 className="text-sm font-extrabold text-[#0F172A]">Cuotas Activas</h2>
            <span className="rounded-lg bg-[#EDEFF4] px-2 py-0.5 text-[10px] font-black text-[#0052FF]">
              {installmentPlans.length} activos
            </span>
          </div>
          <button
            onClick={() => setShowCuotasSection((prev) => !prev)}
            className="text-xs font-bold text-[#64748B] hover:text-[#0F172A] flex items-center gap-1 transition-colors"
          >
            <span>{showCuotasSection ? 'Ocultar' : 'Ver detalle'}</span>
            {showCuotasSection ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>

        {showCuotasSection && (
          <div>
            {installmentPlans.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#64748B] font-semibold">
                No tienes compras en cuotas pendientes registradas.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {installmentPlans.map((plan) => {
                  const progressPct = plan.total_installments > 0
                    ? Math.round((plan.paid_installments / plan.total_installments) * 100)
                    : 100;
                  return (
                    <div
                      key={plan.installment_group_id}
                      className="rounded-xl border border-[#D8DEE6] bg-white p-3.5 space-y-2.5 shadow-sm hover:border-[#0052FF]/40 transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-xs font-black text-[#0F172A] line-clamp-1">{plan.description}</h4>
                          <span className="rounded-md bg-[#EDEFF4] px-2 py-0.5 text-[10px] font-extrabold text-[#0052FF] whitespace-nowrap">
                            {plan.category}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-[#64748B] mt-0.5 truncate">{plan.account}</p>
                      </div>

                      {/* Progreso de cuotas */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-extrabold">
                          <span className="text-[#64748B]">
                            {plan.paid_installments} de {plan.total_installments} cuotas pagadas
                          </span>
                          <span className="text-[#0052FF]">{progressPct}%</span>
                        </div>
                        <div className="w-full bg-[#E2E8F0] rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-[#0052FF] h-full rounded-full transition-all"
                            style={{ width: `${Math.min(progressPct, 100)}%` }}
                          />
                        </div>
                      </div>

                      {/* Montos */}
                      <div className="flex items-center justify-between pt-1 border-t border-[#F1F5F9] text-xs tabular-nums">
                        <div>
                          <span className="text-[10px] text-[#64748B] font-bold block">Valor cuota:</span>
                          <span className="font-extrabold text-[#0F172A]">
                            {formatMoney(plan.amount_per_installment, false, 'ARS', 'ARS')}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-[#64748B] font-bold block">Saldo pendiente:</span>
                          <span className="font-extrabold text-[#E11D48]">
                            {formatMoney(plan.remaining_balance, false, 'ARS', 'ARS')}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── 5. LISTADO DE MOVIMIENTOS CON BÚSQUEDA Y FILTROS ─────────────── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D8DEE6] pb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-extrabold text-[#0F172A]">
              Movimientos de {MONTH_NAMES_FULL[selectedMonth - 1]} {currentYear}
            </h2>
            <span className="rounded-lg bg-[#EDEFF4] px-2 py-0.5 text-xs font-black text-[#64748B] tabular-nums">
              {filteredTransactions.length}
            </span>
          </div>

          {/* Filtros Tipo & Buscador */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Toggle Tipo */}
            <div className="flex items-center bg-[#EDEFF4] p-0.5 rounded-xl border border-[#D8DEE6] text-xs font-bold">
              {(['ALL', 'income', 'expense'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setFilterType(t)}
                  className={`px-2.5 py-1 rounded-lg transition-all ${
                    filterType === t
                      ? 'bg-white text-[#0052FF] shadow-sm font-black'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t === 'ALL' ? 'Todos' : t === 'income' ? 'Ingresos' : 'Gastos'}
                </button>
              ))}
            </div>

            {/* Buscador */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
              <input
                type="text"
                placeholder="Buscar movimiento..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-44 rounded-xl border border-[#D8DEE6] bg-white pl-8 pr-3 text-xs font-bold text-[#0F172A] placeholder-[#94A3B8] focus:border-[#0052FF] focus:outline-none transition-all"
              />
            </div>
          </div>
        </div>

        {/* Tabla Responsiva */}
        <div className="overflow-x-auto">
          {filteredTransactions.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] font-semibold">
              No hay movimientos que coincidan con la búsqueda en este mes.
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#D8DEE6] text-[11px] font-black uppercase tracking-wider text-[#64748B]">
                  <th className="py-2.5 px-3">Fecha</th>
                  <th className="py-2.5 px-3">Categoría</th>
                  <th className="py-2.5 px-3">Descripción</th>
                  <th className="py-2.5 px-3">Medio de Pago</th>
                  <th className="py-2.5 px-3 text-right">Monto (ARS)</th>
                  <th className="py-2.5 px-2 text-center w-16"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredTransactions.map((tx) => {
                  const isInc = tx.type === 'income';
                  return (
                    <tr key={tx.id} className="hover:bg-white/80 transition-colors">
                      <td className="py-3 px-3 font-bold text-[#64748B] tabular-nums whitespace-nowrap">
                        {formatDateDisplay(tx.date)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className="px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold"
                          style={{
                            backgroundColor: `${CATEGORY_COLORS[tx.category] || '#64748B'}15`,
                            color: CATEGORY_COLORS[tx.category] || '#0F172A',
                          }}
                        >
                          {tx.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#0F172A]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{tx.description || '—'}</span>
                          {tx.is_installment && (
                            <span className="rounded bg-[#EDEFF4] px-1.5 py-0.5 text-[10px] font-black text-[#0052FF]">
                              Cuota
                            </span>
                          )}
                          {tx.is_recurring && (
                            <span className="rounded bg-[#ECFDF5] border border-[#10B981]/20 px-1.5 py-0.5 text-[10px] font-black text-[#059669]">
                              Fijo mensual
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-medium text-[#64748B] whitespace-nowrap">
                        {tx.account}
                      </td>
                      <td className={`py-3 px-3 text-right font-black tabular-nums whitespace-nowrap ${
                        isInc ? 'text-[#059669]' : 'text-[#E11D48]'
                      }`}>
                        {formatMoney(tx.amount, isInc, 'ARS', 'ARS')}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          <button
                            onClick={() => openEditMovementModal(tx)}
                            className="text-[#94A3B8] hover:text-[#0052FF] p-1 rounded-lg transition-colors"
                            title="Editar movimiento"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(tx.id)}
                            disabled={deletingId === tx.id}
                            className="text-[#94A3B8] hover:text-[#E11D48] p-1 rounded-lg transition-colors disabled:opacity-50"
                            title="Eliminar movimiento"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── 6. MODAL "+ NUEVO MOVIMIENTO" ─────────────────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 animate-in fade-in duration-150">
          <div className="relative w-full max-w-md rounded-2xl border border-[#D8DEE6] bg-white p-6 shadow-2xl space-y-4">
            {/* Header sin subtítulo */}
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-black text-[#0F172A]">
                {editingTxId !== null ? 'Editar Movimiento' : 'Nuevo Movimiento'}
              </h3>
              <button
                onClick={() => {
                  setIsModalOpen(false);
                  setEditingTxId(null);
                }}
                className="text-[#64748B] hover:text-[#0F172A] p-1 rounded-lg transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] p-2.5 text-xs font-bold text-[#E11D48]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs font-bold">
              {/* Tipo de movimiento: Gasto vs Ingreso */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFormData((p) => ({
                      ...p,
                      type: 'expense',
                      category: EXPENSE_CATEGORIES.includes(p.category as any) ? p.category : 'Comida',
                    }))
                  }
                  className={`py-2 rounded-xl border text-xs font-black transition-all ${
                    formData.type === 'expense'
                      ? 'bg-[#E11D48] text-white border-[#E11D48] shadow-sm'
                      : 'bg-[#EDEFF4] text-[#64748B] border-[#D8DEE6]'
                  }`}
                >
                  Gasto
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormData((p) => ({
                      ...p,
                      type: 'income',
                      category: 'Sueldo',
                      isInstallment: false,
                    }))
                  }
                  className={`py-2 rounded-xl border text-xs font-black transition-all ${
                    formData.type === 'income'
                      ? 'bg-[#059669] text-white border-[#059669] shadow-sm'
                      : 'bg-[#EDEFF4] text-[#64748B] border-[#D8DEE6]'
                  }`}
                >
                  Ingreso
                </button>
              </div>

              {/* Monto (ARS) */}
              <div>
                <label className="text-[11px] font-black uppercase text-[#64748B] block mb-1">
                  Monto (ARS $)
                </label>
                <input
                  type="text"
                  placeholder="ej. 45000"
                  value={formData.amount}
                  onChange={(e) => setFormData((p) => ({ ...p, amount: e.target.value }))}
                  required
                  className="w-full rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-2 text-sm font-black text-[#0F172A] focus:border-[#0052FF] focus:bg-white focus:outline-none transition-all tabular-nums"
                />
              </div>

              {/* Categoría (Exclusivas según Ingreso o Gasto) */}
              <div>
                <label className="text-[11px] font-black uppercase text-[#64748B] block mb-1">
                  Categoría
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData((p) => ({ ...p, category: e.target.value }))}
                  className="w-full rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-2 text-xs font-black text-[#0F172A] focus:border-[#0052FF] focus:bg-white focus:outline-none transition-all cursor-pointer"
                >
                  {formData.type === 'income'
                    ? INCOME_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))
                    : EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                </select>
              </div>

              {/* Medio de Pago (Solo para Gastos: oculto completamente en Ingresos) */}
              {formData.type === 'expense' && (
                <div>
                  <label className="text-[11px] font-black uppercase text-[#64748B] block mb-1">
                    Medio de pago
                  </label>
                  <select
                    value={formData.account}
                    onChange={(e) => setFormData((p) => ({ ...p, account: e.target.value }))}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-2 text-xs font-black text-[#0F172A] focus:border-[#0052FF] focus:bg-white focus:outline-none transition-all cursor-pointer"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Fecha (formato estricto dd/mm/aaaa con selector integrado) */}
              <div>
                <label className="text-[11px] font-black uppercase text-[#64748B] block mb-1">
                  FECHA
                </label>
                <div
                  onClick={() => {
                    try {
                      dateInputRef.current?.showPicker();
                    } catch {
                      dateInputRef.current?.focus();
                    }
                  }}
                  className="relative flex items-center justify-between w-full rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] hover:border-[#0052FF] px-3 py-2 cursor-pointer transition-all group"
                >
                  <span className="text-xs font-black text-[#0F172A] tabular-nums select-none">
                    {formatDateDisplay(formData.date)}
                  </span>
                  <Calendar className="h-4 w-4 text-[#64748B] group-hover:text-[#0052FF] transition-colors pointer-events-none" />
                  <input
                    ref={dateInputRef}
                    type="date"
                    min={MIN_FINANCE_DATE}
                    value={formData.date}
                    onChange={(e) => setFormData((p) => ({ ...p, date: e.target.value }))}
                    required
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
              </div>

              {/* Descripción */}
              <div>
                <label className="text-[11px] font-black uppercase text-[#64748B] block mb-1">
                  Descripción (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="ej. Almuerzo o Compra"
                  value={formData.description}
                  onChange={(e) => setFormData((p) => ({ ...p, description: e.target.value }))}
                  className="w-full rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] px-3 py-2 text-xs font-bold text-[#0F172A] placeholder-[#94A3B8] focus:border-[#0052FF] focus:bg-white focus:outline-none transition-all"
                />
              </div>

              {/* Toggle de Movimiento Fijo Mensual (Ingresos o Gastos) */}
              <div className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4]/70 p-3 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="text-xs font-black text-[#0F172A]">Movimiento fijo mensual</span>
                  <input
                    type="checkbox"
                    checked={formData.isRecurring}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        isRecurring: e.target.checked,
                        isInstallment: e.target.checked ? false : p.isInstallment,
                      }))
                    }
                    className="h-4 w-4 rounded accent-[#0052FF] cursor-pointer"
                  />
                </label>
                {formData.isRecurring && (
                  <p className="text-[10px] text-[#64748B] font-semibold leading-relaxed pt-1.5 border-t border-[#D8DEE6]">
                    Se replicará automáticamente mes a mes y se proyectará en la evolución anual sin cargarlo desde cero.
                  </p>
                )}
              </div>

              {/* Toggle de Pago en Cuotas (Solo para Gastos al crear nuevo movimiento) */}
              {editingTxId === null && formData.type === 'expense' && (
                <div className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4]/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-[#0F172A]">¿Pago en cuotas?</span>
                    <input
                      type="checkbox"
                      checked={formData.isInstallment}
                      onChange={(e) =>
                        setFormData((p) => ({
                          ...p,
                          isInstallment: e.target.checked,
                          isRecurring: e.target.checked ? false : p.isRecurring,
                        }))
                      }
                      className="h-4 w-4 rounded accent-[#0052FF] cursor-pointer"
                    />
                  </div>

                  {formData.isInstallment && (
                    <div className="space-y-2 pt-1 border-t border-[#D8DEE6]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#64748B]">Cantidad de cuotas:</span>
                        <select
                          value={formData.totalInstallments}
                          onChange={(e) => setFormData((p) => ({ ...p, totalInstallments: Number(e.target.value) }))}
                          className="rounded-lg border border-[#D8DEE6] bg-white px-2.5 py-1 text-xs font-black text-[#0052FF]"
                        >
                          {[2, 3, 6, 9, 12, 18, 24].map((n) => (
                            <option key={n} value={n}>
                              {n} cuotas
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="text-[10px] text-[#64748B] font-semibold leading-relaxed">
                        Se generarán automáticamente {formData.totalInstallments} registros mensuales consecutivos y se proyectarán en el gráfico anual.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Botón de Enviar */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full rounded-xl bg-[#0052FF] hover:bg-[#0040D0] py-2.5 text-xs font-black text-white shadow-md transition-all active:scale-95 disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Guardando...'
                    : editingTxId !== null
                    ? 'Guardar Cambios'
                    : 'Guardar Movimiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
