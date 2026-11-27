// src/components/common/FundamentalChartSection.tsx
import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart2,
  TrendingUp,
  Plus,
  X,
  Search,
  ArrowUpRight,
  ArrowDownRight,
  SlidersHorizontal,
  ChevronDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { fetchFundamentalChart } from '../../services/api';
import { LoadingSpinner } from './LoadingSpinner';

export interface FundamentalChartSectionProps {
  ticker: string;
  availableTickers?: Array<{ ticker_ba: string; ticker_usd: string; name: string }>;
}

type MetricKey =
  | 'revenue'
  | 'net_income'
  | 'eps'
  | 'fcf'
  | 'ebitda'
  | 'gross_margin'
  | 'operating_margin'
  | 'net_margin'
  | 'roe'
  | 'roic'
  | 'pe_ratio'
  | 'ps_ratio'
  | 'ev_ebitda'
  | 'debt_to_equity';

const METRIC_CONFIG: Record<
  MetricKey,
  { label: string; unit: '$B' | '$' | '%' | 'x' | 'ratio'; isCurrency: boolean; isPct: boolean }
> = {
  revenue: { label: 'Ingresos', unit: '$B', isCurrency: true, isPct: false },
  net_income: { label: 'Beneficio Neto', unit: '$B', isCurrency: true, isPct: false },
  eps: { label: 'EPS (Por Acción)', unit: '$', isCurrency: true, isPct: false },
  fcf: { label: 'Free Cash Flow (FCF)', unit: '$B', isCurrency: true, isPct: false },
  ebitda: { label: 'EBITDA', unit: '$B', isCurrency: true, isPct: false },
  gross_margin: { label: 'Margen Bruto', unit: '%', isCurrency: false, isPct: true },
  operating_margin: { label: 'Margen Operativo', unit: '%', isCurrency: false, isPct: true },
  net_margin: { label: 'Margen Neto', unit: '%', isCurrency: false, isPct: true },
  roe: { label: 'ROE', unit: '%', isCurrency: false, isPct: true },
  roic: { label: 'ROIC', unit: '%', isCurrency: false, isPct: true },
  pe_ratio: { label: 'P/E Ratio', unit: 'x', isCurrency: false, isPct: false },
  ps_ratio: { label: 'P/S Ratio', unit: 'x', isCurrency: false, isPct: false },
  ev_ebitda: { label: 'EV/EBITDA', unit: 'x', isCurrency: false, isPct: false },
  debt_to_equity: { label: 'Deuda / Equity', unit: 'ratio', isCurrency: false, isPct: false },
};

const COMPARISON_COLORS = ['#10B981', '#F59E0B', '#8B5CF6'];

const FundamentalChartSectionInner: React.FC<FundamentalChartSectionProps> = ({
  ticker,
  availableTickers = [],
}) => {
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>('revenue');
  const [period, setPeriod] = useState<'annual' | 'quarterly'>('annual');
  const [horizon, setHorizon] = useState<'3A' | '5A' | '10A'>('5A');
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [showYoY, setShowYoY] = useState(false);

  // Comparación interactiva
  const [compareTickers, setCompareTickers] = useState<string[]>([]);
  const [compSearchInput, setCompSearchInput] = useState('');
  const [isCompSearchOpen, setIsCompSearchOpen] = useState(false);

  const cleanTicker = ticker.toUpperCase().replace(/\.BA$/i, '').trim();

  // Consulta API
  const compareParam = compareTickers.join(',');
  const { data, isLoading } = useQuery({
    queryKey: ['fundamental-chart', cleanTicker, period, compareParam],
    queryFn: () => fetchFundamentalChart(cleanTicker, compareParam || undefined, period),
    staleTime: 60000,
  });

  const suggestions = useMemo(() => {
    const q = compSearchInput.trim().toUpperCase();
    if (!q) return [];
    return availableTickers
      .filter(
        (t) =>
          (t.ticker_usd.toUpperCase().includes(q) || t.name.toUpperCase().includes(q)) &&
          t.ticker_usd !== cleanTicker &&
          !compareTickers.includes(t.ticker_usd)
      )
      .slice(0, 6);
  }, [compSearchInput, availableTickers, cleanTicker, compareTickers]);

  const addComparison = (sym: string) => {
    if (compareTickers.length >= 3) return;
    const cleanSym = sym.toUpperCase().trim();
    if (!compareTickers.includes(cleanSym)) {
      setCompareTickers((prev) => [...prev, cleanSym]);
    }
    setCompSearchInput('');
    setIsCompSearchOpen(false);
  };

  const removeComparison = (sym: string) => {
    setCompareTickers((prev) => prev.filter((t) => t !== sym));
  };

  // Procesamiento de datos para Recharts
  const chartData = useMemo(() => {
    if (!data || !data.series || !Array.isArray(data.series)) return [];

    let mainSeries: any[] = [...data.series];

    // Aplicar horizonte temporal
    const limit = horizon === '3A' ? 3 : horizon === '5A' ? 5 : 10;
    if (period === 'quarterly') {
      const qLimit = horizon === '3A' ? 6 : horizon === '5A' ? 10 : 16;
      mainSeries = mainSeries.slice(-qLimit);
    } else {
      mainSeries = mainSeries.slice(-limit);
    }

    const comparisonData: Record<string, any[]> = data.comparison || {};

    return mainSeries.map((item, idx) => {
      const row: any = {
        date: item.date,
        [cleanTicker]: item[selectedMetric],
      };

      // Si YoY está activo y tenemos el elemento previo
      if (showYoY) {
        if (idx > 0) {
          const prevVal = Number(mainSeries[idx - 1][selectedMetric] || 0);
          const currVal = Number(item[selectedMetric] || 0);
          row[`${cleanTicker}_yoy`] = prevVal !== 0 ? ((currVal - prevVal) / Math.abs(prevVal)) * 100 : 0;
        } else {
          row[`${cleanTicker}_yoy`] = null;
        }
      }

      // Comparación
      compareTickers.forEach((cSym) => {
        const cSeries = comparisonData[cSym] || [];
        const match = cSeries.find((cItem) => cItem.date === item.date);
        if (match) {
          row[cSym] = match[selectedMetric];
          if (showYoY && idx > 0) {
            const prevMatch = cSeries.find((cItem) => cItem.date === mainSeries[idx - 1]?.date);
            if (prevMatch) {
              const pVal = Number(prevMatch[selectedMetric] || 0);
              const cVal = Number(match[selectedMetric] || 0);
              row[`${cSym}_yoy`] = pVal !== 0 ? ((cVal - pVal) / Math.abs(pVal)) * 100 : 0;
            }
          }
        }
      });

      return row;
    });
  }, [data, cleanTicker, selectedMetric, horizon, period, showYoY, compareTickers]);

  // Cómputo de CAGR
  const cagrInfo = useMemo(() => {
    if (chartData.length < 2) return null;
    const first = Number(chartData[0]?.[cleanTicker] ?? 0);
    const last = Number(chartData[chartData.length - 1]?.[cleanTicker] ?? 0);
    const periods = chartData.length - 1;

    const cfg = METRIC_CONFIG[selectedMetric];
    if (cfg.isPct || selectedMetric.includes('ratio')) {
      const avg = chartData.reduce((acc, d) => acc + (Number(d[cleanTicker]) || 0), 0) / chartData.length;
      return { label: `Promedio (${periods + 1}P)`, value: `${avg.toFixed(1)}%` };
    }

    if (first > 0 && last > 0) {
      const cagr = (Math.pow(last / first, 1 / (period === 'annual' ? periods : periods / 4)) - 1) * 100;
      return { label: `CAGR (${periods + 1}P)`, value: `${cagr >= 0 ? '+' : ''}${cagr.toFixed(1)}%` };
    }
    return null;
  }, [chartData, cleanTicker, selectedMetric, period]);

  // Formateador de valores para YAxis y Tooltip
  const formatVal = (v: any) => {
    if (v === null || v === undefined || isNaN(v)) return '—';
    const num = Number(v);
    if (showYoY) return `${num >= 0 ? '+' : ''}${num.toFixed(1)}% YoY`;

    const cfg = METRIC_CONFIG[selectedMetric];
    if (cfg.isPct) return `${num.toFixed(1)}%`;
    if (cfg.unit === 'x') return `${num.toFixed(1)}x`;
    if (cfg.unit === 'ratio') return `${num.toFixed(2)}`;
    if (cfg.unit === '$') return `$${num.toFixed(2)}`;

    // Para montos billonarios
    const abs = Math.abs(num);
    if (abs >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `$${(num / 1e6).toFixed(1)}M`;
    return `$${num.toLocaleString()}`;
  };

  const metricKeyToRender = (sym: string) => (showYoY ? `${sym}_yoy` : sym);

  // Formato para etiquetas de Eje X (en modo trimestral: "Q3 '23", "Q4 '25", "Q3 '26")
  const formatXDate = (dateStr: string) => {
    if (!dateStr) return '';
    if (period === 'quarterly') {
      const match = dateStr.match(/^(\d{4})[-_ ]?Q([1-4])$/i);
      if (match) {
        return `Q${match[2]} '${match[1].slice(-2)}`;
      }
      const match2 = dateStr.match(/^Q([1-4])[-_ ]?(\d{4})$/i);
      if (match2) {
        return `Q${match2[1]} '${match2[2].slice(-2)}`;
      }
    }
    return dateStr;
  };

  return (
    <div className="hidden md:block rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
      {/* ── Encabezado Principal y Controles Globales ──────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#D8DEE6] pb-3">
        {/* Título Limpio: solo ícono y nombre "Fundamental Chart" */}
        <div className="flex items-center gap-2">
          <BarChart2 className="h-5 w-5 text-[#0052FF]" />
          <h3 className="text-sm font-extrabold text-[#0F172A]">Fundamental Chart</h3>
        </div>

        {/* Controles: Selector Dropdown de KPI, Anual/Trimestral, 3A/5A/10A, Barras/Líneas, YoY% */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Selector Desplegable de KPIs */}
          <div className="relative">
            <select
              value={selectedMetric}
              onChange={(e) => setSelectedMetric(e.target.value as MetricKey)}
              className="h-8 appearance-none rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] pl-3 pr-8 text-xs font-black text-[#0F172A] focus:border-[#0052FF] focus:outline-none transition-all cursor-pointer shadow-sm"
            >
              {(Object.keys(METRIC_CONFIG) as MetricKey[]).map((key) => (
                <option key={key} value={key}>
                  {METRIC_CONFIG[key].label}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2 top-2 h-4 w-4 text-[#64748B] pointer-events-none" />
          </div>

          {/* Toggle Anual / Trimestral */}
          <div className="flex items-center bg-[#EDEFF4] p-0.5 rounded-xl border border-[#D8DEE6] text-xs font-bold">
            <button
              onClick={() => setPeriod('annual')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                period === 'annual' ? 'bg-white text-[#0052FF] shadow-sm font-black' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Anual
            </button>
            <button
              onClick={() => setPeriod('quarterly')}
              className={`px-2.5 py-1 rounded-lg transition-all ${
                period === 'quarterly' ? 'bg-white text-[#0052FF] shadow-sm font-black' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Trimestral
            </button>
          </div>

          {/* Toggle Horizonte: 3A, 5A, 10A */}
          <div className="flex items-center bg-[#EDEFF4] p-0.5 rounded-xl border border-[#D8DEE6] text-xs font-bold">
            {(['3A', '5A', '10A'] as const).map((h) => (
              <button
                key={h}
                onClick={() => setHorizon(h)}
                className={`px-2 py-1 rounded-lg transition-all ${
                  horizon === h ? 'bg-white text-[#0052FF] shadow-sm font-black' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {h}
              </button>
            ))}
          </div>

          {/* Toggle Barras / Líneas */}
          <div className="flex items-center bg-[#EDEFF4] p-0.5 rounded-xl border border-[#D8DEE6] text-xs font-bold">
            <button
              onClick={() => setChartType('bar')}
              className={`px-2 py-1 rounded-lg transition-all ${
                chartType === 'bar' ? 'bg-white text-[#0052FF] shadow-sm font-black' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Barras
            </button>
            <button
              onClick={() => setChartType('line')}
              className={`px-2 py-1 rounded-lg transition-all ${
                chartType === 'line' ? 'bg-white text-[#0052FF] shadow-sm font-black' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Líneas
            </button>
          </div>

          {/* Toggle YoY% */}
          <button
            onClick={() => setShowYoY((prev) => !prev)}
            className={`px-2.5 py-1 text-xs font-extrabold rounded-xl border transition-all ${
              showYoY
                ? 'bg-[#0052FF] text-white border-[#0052FF] shadow-sm'
                : 'bg-[#EDEFF4] text-[#64748B] border-[#D8DEE6] hover:text-[#0F172A]'
            }`}
          >
            YoY %
          </button>

          {/* Badge CAGR */}
          {cagrInfo && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#10B981]/30 px-2.5 py-1 text-xs font-extrabold text-[#059669] tabular-nums">
              {cagrInfo.label}: <span className="font-black">{cagrInfo.value}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Barra de Comparación con Empresas Pares y Leyenda con Círculos (●) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Bloque Izquierdo: Comparar */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-[#64748B]">Comparar:</span>

          {/* Chip Ticker Principal */}
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0052FF]/10 border border-[#0052FF]/30 text-xs font-black text-[#0052FF]">
            {cleanTicker}
          </span>

          {/* Chips de Empresas Comparadas */}
          {compareTickers.map((cSym, idx) => {
            const color = COMPARISON_COLORS[idx % COMPARISON_COLORS.length];
            return (
              <span
                key={cSym}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-extrabold"
                style={{
                  backgroundColor: `${color}15`,
                  borderColor: `${color}40`,
                  color: color,
                }}
              >
                {cSym}
                <button
                  type="button"
                  onClick={() => removeComparison(cSym)}
                  className="hover:opacity-75 focus:outline-none"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}

          {/* Autocomplete para Agregar Empresa Comparada */}
          {compareTickers.length < 3 && (
            <div className="relative">
              <div className="flex items-center">
                <input
                  type="text"
                  placeholder="+ Comparar activo..."
                  value={compSearchInput}
                  onChange={(e) => {
                    setCompSearchInput(e.target.value);
                    setIsCompSearchOpen(true);
                  }}
                  onFocus={() => {
                    if (compSearchInput.trim().length > 0) setIsCompSearchOpen(true);
                  }}
                  className="h-7 w-36 rounded-lg border border-[#D8DEE6] bg-white px-2 text-xs font-bold text-[#0F172A] placeholder-[#94A3B8] focus:border-[#0052FF] focus:outline-none"
                />
              </div>

              {isCompSearchOpen && suggestions.length > 0 && (
                <div className="absolute left-0 mt-1 w-48 rounded-xl border border-[#D8DEE6] bg-white py-1 shadow-xl z-50 overflow-hidden">
                  {suggestions.map((s) => (
                    <button
                      key={s.ticker_usd}
                      type="button"
                      onClick={() => addComparison(s.ticker_usd)}
                      className="w-full px-3 py-1.5 text-left text-xs font-bold text-[#0F172A] hover:bg-[#EDEFF4] flex items-center justify-between"
                    >
                      <span className="text-[#0052FF] font-black">{s.ticker_usd}</span>
                      <span className="text-[10px] text-[#64748B] truncate max-w-[100px]">{s.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bloque Derecho: Leyenda de colores con Puntos Circulares (●) */}
        <div className="flex items-center gap-3.5 text-xs font-extrabold flex-wrap self-end sm:self-center">
          {/* Ticker Principal */}
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0052FF] shrink-0" />
            <span className="text-[#0F172A]">{cleanTicker}</span>
          </div>
          {/* Tickers Comparados */}
          {compareTickers.map((cSym, idx) => {
            const color = COMPARISON_COLORS[idx % COMPARISON_COLORS.length];
            return (
              <div key={cSym} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="text-[#0F172A]">{cSym}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Gráfico ComposedChart (Barras o Líneas con Tooltip) ─────────────── */}
      <div className="h-72 w-full pt-2">
        {isLoading ? (
          <div className="h-full flex items-center justify-center">
            <LoadingSpinner />
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#64748B]">
            Sin datos históricos disponibles para la configuración seleccionada
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="#94A3B8"
                tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }}
                tickFormatter={formatXDate}
                tickLine={false}
                axisLine={{ stroke: '#D8DEE6' }}
                padding={{ left: 28, right: 36 }}
                tickMargin={10}
              />
              <YAxis
                stroke="#94A3B8"
                tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }}
                tickFormatter={formatVal}
                tickLine={false}
                axisLine={false}
                orientation="right"
                width={68}
                tickMargin={12}
                mirror={false}
                domain={['auto', 'auto']}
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
                labelFormatter={(label) => formatXDate(String(label))}
                formatter={(val: any, name: string) => [formatVal(val), name]}
              />

              {/* Ticker Principal */}
              {chartType === 'bar' ? (
                <Bar
                  dataKey={metricKeyToRender(cleanTicker)}
                  name={cleanTicker}
                  fill="#0052FF"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                />
              ) : (
                <Line
                  type="monotone"
                  dataKey={metricKeyToRender(cleanTicker)}
                  name={cleanTicker}
                  stroke="#0052FF"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#0052FF' }}
                  isAnimationActive={false}
                />
              )}

              {/* Tickers Comparados */}
              {compareTickers.map((cSym, idx) => {
                const color = COMPARISON_COLORS[idx % COMPARISON_COLORS.length];
                return chartType === 'bar' ? (
                  <Bar
                    key={cSym}
                    dataKey={metricKeyToRender(cSym)}
                    name={cSym}
                    fill={color}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={48}
                    isAnimationActive={false}
                  />
                ) : (
                  <Line
                    key={cSym}
                    type="monotone"
                    dataKey={metricKeyToRender(cSym)}
                    name={cSym}
                    stroke={color}
                    strokeWidth={2}
                    dot={{ r: 3, fill: color }}
                    isAnimationActive={false}
                  />
                );
              })}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};

export const FundamentalChartSection = React.memo(FundamentalChartSectionInner);
FundamentalChartSection.displayName = 'FundamentalChartSection';
