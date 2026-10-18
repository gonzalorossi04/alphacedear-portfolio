// src/components/tabs/FinanceTab.tsx
import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  DollarSign,
  PiggyBank,
  Plus,
  Trash2,
  RefreshCw,
  X,
  CheckCircle2,
  Calendar,
  Tag,
  CreditCard,
  Search,
  Filter,
  PieChart as PieChartIcon,
  BarChart3,
  ArrowUpRight,
  ArrowDownRight,
  Percent
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  Cell
} from 'recharts';
import {
  fetchFinanceSummary,
  fetchFinanceTransactions,
  addFinanceTransaction,
  deleteFinanceTransaction
} from '../../services/api';
import { formatMoney, formatPct } from '../../utils/formatters';
import { LoadingSpinner } from '../common/LoadingSpinner';

const PRESET_CATEGORIES = [
  'Sueldo',
  'Honorarios',
  'Alquiler',
  'Supermercado',
  'Servicios',
  'Inversiones',
  'Ocio',
  'Transporte',
  'Salud',
  'Educación',
  'Tecnología',
  'Otros'
];

const PRESET_ACCOUNTS = [
  'Efectivo',
  'Banco Galicia',
  'IEB',
  'Santander',
  'Mercado Pago',
  'Binance',
  'Wise',
  'Otros'
];

const CATEGORY_COLORS: Record<string, string> = {
  Sueldo: '#10B981',
  Honorarios: '#059669',
  Inversiones: '#0052FF',
  Alquiler: '#EF4444',
  Supermercado: '#F59E0B',
  Servicios: '#8B5CF6',
  Ocio: '#EC4899',
  Transporte: '#3B82F6',
  Salud: '#14B8A6',
  Educación: '#6366F1',
  Tecnología: '#06B6D4',
  Otros: '#64748B'
};

export const FinanceTab: React.FC = () => {
  const queryClient = useQueryClient();

  // Estados locales
  const [currency, setCurrency] = useState<'USD' | 'ARS'>('USD');
  const [filterType, setFilterType] = useState<'ALL' | 'income' | 'expense'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Formulario nuevo movimiento
  const [formData, setFormData] = useState({
    type: 'expense' as 'income' | 'expense',
    amount: '',
    category: 'Supermercado',
    customCategory: '',
    account: 'Banco Galicia',
    customAccount: '',
    date: new Date().toISOString().split('T')[0],
    description: ''
  });
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Queries
  const {
    data: summary,
    isLoading: isLoadingSummary,
    isRefetching: isRefetchingSummary,
    refetch: refetchSummary
  } = useQuery({
    queryKey: ['financeSummary', currency],
    queryFn: () => fetchFinanceSummary(currency),
    staleTime: 30000
  });

  const {
    data: transactions = [],
    isLoading: isLoadingTx,
    refetch: refetchTx
  } = useQuery({
    queryKey: ['financeTransactions', currency],
    queryFn: () => fetchFinanceTransactions(currency),
    staleTime: 30000
  });

  const handleRefresh = () => {
    refetchSummary();
    refetchTx();
  };

  // Filtrado de transacciones
  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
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

  // Manejo de guardado
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const amt = parseFloat(formData.amount.replace(',', '.'));
    if (isNaN(amt) || amt <= 0) {
      setFormError('Ingresa un monto válido mayor a 0');
      return;
    }

    const cat =
      formData.category === 'Otros' && formData.customCategory.trim()
        ? formData.customCategory.trim()
        : formData.category;

    const acc =
      formData.account === 'Otros' && formData.customAccount.trim()
        ? formData.customAccount.trim()
        : formData.account;

    setIsSubmitting(true);
    try {
      await addFinanceTransaction({
        date: formData.date || new Date().toISOString().split('T')[0],
        type: formData.type,
        category: cat,
        description: formData.description.trim(),
        amount: amt,
        currency,
        account: acc
      });

      queryClient.invalidateQueries({ queryKey: ['financeSummary', currency] });
      queryClient.invalidateQueries({ queryKey: ['financeTransactions', currency] });

      // Reset form & close
      setFormData({
        type: 'expense',
        amount: '',
        category: 'Supermercado',
        customCategory: '',
        account: 'Banco Galicia',
        customAccount: '',
        date: new Date().toISOString().split('T')[0],
        description: ''
      });
      setIsModalOpen(false);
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
      queryClient.invalidateQueries({ queryKey: ['financeSummary', currency] });
      queryClient.invalidateQueries({ queryKey: ['financeTransactions', currency] });
    } catch (err: any) {
      alert(`Error al eliminar: ${err.message}`);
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

  return (
    <div className="space-y-6 pb-20">
      {/* ── Encabezado & Controles ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-blue-400">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">Finanzas Personales</h1>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                100% Manual & Privado
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">Control de flujo de caja, ingresos, egresos y tasa de ahorro.</p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          {/* Selector de Moneda */}
          <div className="inline-flex p-1 bg-slate-950 border border-slate-800 rounded-xl">
            <button
              onClick={() => setCurrency('USD')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                currency === 'USD'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              USD
            </button>
            <button
              onClick={() => setCurrency('ARS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                currency === 'ARS'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              ARS
            </button>
          </div>

          {/* Botón Refresco */}
          <button
            onClick={handleRefresh}
            title="Refrescar métricas"
            className="p-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700/60 transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${isRefetchingSummary ? 'animate-spin text-blue-400' : ''}`} />
          </button>

          {/* Botón Nuevo Movimiento */}
          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-lg shadow-blue-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Movimiento</span>
          </button>
        </div>
      </div>

      {/* ── 4 KPI Cards ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Ingresos */}
        <div className="bg-slate-900/80 border border-emerald-500/20 p-4 rounded-xl shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">Ingresos Totales</span>
            <div className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg sm:text-2xl font-bold text-white tracking-tight">
              {formatMoney(totalIncome, false, currency, currency)}
            </div>
            <p className="text-[11px] text-emerald-400/80 mt-0.5 flex items-center gap-1 font-medium">
              <ArrowUpRight className="w-3 h-3" /> Entradas registradas
            </p>
          </div>
        </div>

        {/* Card 2: Gastos */}
        <div className="bg-slate-900/80 border border-rose-500/20 p-4 rounded-xl shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-rose-400 uppercase tracking-wider">Gastos Totales</span>
            <div className="p-1.5 bg-rose-500/10 rounded-lg text-rose-400">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg sm:text-2xl font-bold text-white tracking-tight">
              {formatMoney(totalExpense, false, currency, currency)}
            </div>
            <p className="text-[11px] text-rose-400/80 mt-0.5 flex items-center gap-1 font-medium">
              <ArrowDownRight className="w-3 h-3" /> Salidas registradas
            </p>
          </div>
        </div>

        {/* Card 3: Ahorro Neto */}
        <div className="bg-slate-900/80 border border-blue-500/20 p-4 rounded-xl shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wider">Ahorro Neto</span>
            <div className="p-1.5 bg-blue-500/10 rounded-lg text-blue-400">
              <PiggyBank className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div
              className={`text-lg sm:text-2xl font-bold tracking-tight ${
                netSavings >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatMoney(netSavings, true, currency, currency)}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Ingresos menos Gastos</p>
          </div>
        </div>

        {/* Card 4: Tasa de Ahorro */}
        <div className="bg-slate-900/80 border border-purple-500/20 p-4 rounded-xl shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-purple-400 uppercase tracking-wider">Tasa de Ahorro</span>
            <div className="p-1.5 bg-purple-500/10 rounded-lg text-purple-400">
              <Percent className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div
              className={`text-lg sm:text-2xl font-bold tracking-tight ${
                savingsRate >= 20 ? 'text-purple-300' : savingsRate > 0 ? 'text-blue-300' : 'text-rose-400'
              }`}
            >
              {formatPct(savingsRate, false, 1)}
            </div>
            <div className="w-full bg-slate-800 rounded-full h-1.5 mt-1.5 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  savingsRate >= 30
                    ? 'bg-emerald-500'
                    : savingsRate >= 15
                    ? 'bg-blue-500'
                    : 'bg-purple-500'
                }`}
                style={{ width: `${Math.min(Math.max(savingsRate, 0), 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ── Gráficos Comparativos ────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gráfico 1: Evolución Ingresos vs Gastos */}
        <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-blue-400" />
              <h2 className="text-sm sm:text-base font-bold text-white">Evolución Mensual (Ingresos vs Gastos)</h2>
            </div>
            <span className="text-xs text-slate-400">Últimos meses</span>
          </div>

          <div className="h-64 sm:h-72 w-full">
            {monthlyHistory.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Sin movimientos históricos suficientes para graficar
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyHistory} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.4} />
                  <XAxis dataKey="month" stroke="#94A3B8" fontSize={11} tickLine={false} />
                  <YAxis
                    stroke="#94A3B8"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={val => (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val)}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0F172A', borderColor: '#334155', borderRadius: '12px' }}
                    labelStyle={{ color: '#F8FAFC', fontWeight: 'bold', marginBottom: '4px' }}
                    formatter={(val: number) => [formatMoney(val, false, currency, currency), '']}
                  />
                  <Legend
                    wrapperStyle={{ paddingTop: '8px', fontSize: '12px' }}
                    formatter={val => (val === 'income' ? 'Ingresos' : 'Gastos')}
                  />
                  <Bar dataKey="income" name="income" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  <Bar dataKey="expense" name="expense" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Gráfico 2: Desglose por Categoría */}
        <div className="bg-slate-900/90 border border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xl flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-5 h-5 text-purple-400" />
              <h2 className="text-sm sm:text-base font-bold text-white">Desglose de Gastos</h2>
            </div>
            <span className="text-xs text-slate-400">Por categoría</span>
          </div>

          {categories.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-10">
              No hay egresos registrados en este período
            </div>
          ) : (
            <div className="space-y-2.5 overflow-y-auto max-h-64 sm:max-h-72 pr-1">
              {categories.map((cat, idx) => {
                const color = CATEGORY_COLORS[cat.category] || '#64748B';
                return (
                  <div key={idx} className="bg-slate-950/60 border border-slate-800/80 p-2.5 rounded-xl">
                    <div className="flex items-center justify-between text-xs font-semibold mb-1">
                      <span className="text-slate-200 flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: color }} />
                        {cat.category}
                      </span>
                      <span className="text-white">{formatMoney(cat.amount, false, currency, currency)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-slate-800 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${cat.percentage}%`, backgroundColor: color }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium w-8 text-right">
                        {cat.percentage}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Tabla de Movimientos ─────────────────────────────────────────── */}
      <div className="bg-slate-900/90 border border-slate-800 p-4 sm:p-5 rounded-2xl shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white">Movimientos Recientes</h2>
            <p className="text-xs text-slate-400">{filteredTransactions.length} registros en {currency}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Buscador */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar movimiento..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 w-44 sm:w-56"
              />
            </div>

            {/* Filtro de Tipo */}
            <div className="inline-flex p-1 bg-slate-950 border border-slate-800 rounded-xl text-xs font-medium">
              <button
                onClick={() => setFilterType('ALL')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  filterType === 'ALL' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Todos
              </button>
              <button
                onClick={() => setFilterType('income')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  filterType === 'income' ? 'bg-emerald-600/30 text-emerald-400 font-semibold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Ingresos
              </button>
              <button
                onClick={() => setFilterType('expense')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  filterType === 'expense' ? 'bg-rose-600/30 text-rose-400 font-semibold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Gastos
              </button>
            </div>
          </div>
        </div>

        {/* Listado / Tabla */}
        {isLoadingTx ? (
          <div className="py-12 flex flex-col items-center justify-center">
            <LoadingSpinner className="h-16" />
            <p className="text-xs text-slate-400 mt-2">Cargando movimientos financieros...</p>
          </div>
        ) : filteredTransactions.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs">
            No se encontraron movimientos registrados con los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider">
                  <th className="pb-3 px-3">Fecha</th>
                  <th className="pb-3 px-3">Tipo</th>
                  <th className="pb-3 px-3">Categoría</th>
                  <th className="pb-3 px-3">Descripción</th>
                  <th className="pb-3 px-3">Cuenta</th>
                  <th className="pb-3 px-3 text-right">Monto</th>
                  <th className="pb-3 px-3 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredTransactions.map(tx => {
                  const isIncome = tx.type === 'income';
                  return (
                    <tr key={tx.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-3 text-slate-300 font-mono">{tx.date}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[10px] ${
                            isIncome
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {isIncome ? 'Ingreso' : 'Gasto'}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-200">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: CATEGORY_COLORS[tx.category] || '#64748B' }}
                          />
                          {tx.category}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-400 max-w-xs truncate" title={tx.description}>
                        {tx.description || '—'}
                      </td>
                      <td className="py-3 px-3 text-slate-400">{tx.account}</td>
                      <td
                        className={`py-3 px-3 text-right font-bold font-mono ${
                          isIncome ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatMoney(tx.amount, false, tx.currency, tx.currency)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => handleDelete(tx.id)}
                          disabled={deletingId === tx.id}
                          title="Eliminar movimiento"
                          className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Modal Nuevo Movimiento ───────────────────────────────────────── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl p-5 sm:p-6 shadow-2xl relative">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-blue-500/10 text-blue-400 rounded-xl">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Nuevo Movimiento Manual</h3>
                  <p className="text-xs text-slate-400">Registra un ingreso o gasto en {currency}</p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-xs">
                  {formError}
                </div>
              )}

              {/* Tipo: Ingreso / Gasto */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Tipo de Movimiento</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormData(p => ({ ...p, type: 'expense' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                      formData.type === 'expense'
                        ? 'bg-rose-600 text-white shadow-md'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    <TrendingDown className="w-4 h-4" /> Gasto / Egreso
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData(p => ({ ...p, type: 'income' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                      formData.type === 'income'
                        ? 'bg-emerald-600 text-white shadow-md'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    <TrendingUp className="w-4 h-4" /> Ingreso / Entrada
                  </button>
                </div>
              </div>

              {/* Monto y Fecha */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Monto ({currency}) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-xs font-bold">
                      $
                    </span>
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="0.00"
                      value={formData.amount}
                      onChange={e => setFormData(p => ({ ...p, amount: e.target.value }))}
                      className="w-full pl-7 pr-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">Fecha *</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={e => setFormData(p => ({ ...p, date: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Categoría */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Categoría</label>
                <select
                  value={formData.category}
                  onChange={e => setFormData(p => ({ ...p, category: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  {PRESET_CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {formData.category === 'Otros' && (
                  <input
                    type="text"
                    placeholder="Especificar categoría..."
                    value={formData.customCategory}
                    onChange={e => setFormData(p => ({ ...p, customCategory: e.target.value }))}
                    className="mt-2 w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
                  />
                )}
              </div>

              {/* Cuenta / Medio */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Cuenta / Medio</label>
                <select
                  value={formData.account}
                  onChange={e => setFormData(p => ({ ...p, account: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-blue-500"
                >
                  {PRESET_ACCOUNTS.map(acc => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
                {formData.account === 'Otros' && (
                  <input
                    type="text"
                    placeholder="Especificar cuenta o billetera..."
                    value={formData.customAccount}
                    onChange={e => setFormData(p => ({ ...p, customAccount: e.target.value }))}
                    className="mt-2 w-full px-3 py-1.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
                  />
                )}
              </div>

              {/* Descripción */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Descripción (opcional)</label>
                <input
                  type="text"
                  placeholder="Ej: Pago de tarjeta, Honorarios cliente X..."
                  value={formData.description}
                  onChange={e => setFormData(p => ({ ...p, description: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>

              {/* Botones de acción */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl transition-all shadow-lg shadow-blue-600/20 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <LoadingSpinner size="sm" />
                      <span>Guardando...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Guardar Movimiento</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
