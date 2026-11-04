// src/components/tabs/ScreenerTab.tsx
import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Sparkles,
  TrendingUp,
  ArrowUpRight,
  Calendar,
  Award,
  Layers,
  Gauge,
  CheckCircle2,
} from 'lucide-react';
import {
  ScreenerResponse,
  GlobalMarketCardItem,
  FearGreedData,
  InvestmentThesisItem,
} from '../../types';
import { StockLogo } from '../common/StockLogo';
import { ScreenerSkeleton } from '../common/SkeletonLoaders';
import { formatMoney, formatNumber, formatPct } from '../../utils/formatters';

interface ScreenerTabProps {
  data: ScreenerResponse | null;
  loading: boolean;
  onSelectAsset: (ticker: string) => void;
}

// ── Helpers Geométricos para el Tacómetro Analógico Semicircular (0 a 100) ──
function polarToCartesian(cx: number, cy: number, radius: number, value0to100: number) {
  const clamped = Math.max(0, Math.min(100, value0to100));
  const angleDeg = 180 - (clamped / 100) * 180;
  const angleRad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy - radius * Math.sin(angleRad),
  };
}

function describeGaugeArc(
  cx: number,
  cy: number,
  radius: number,
  startVal: number,
  endVal: number
): string {
  const start = polarToCartesian(cx, cy, radius, startVal);
  const end = polarToCartesian(cx, cy, radius, endVal);
  const largeArcFlag = Math.abs(endVal - startVal) > 50 ? 1 : 0;
  // De izquierda (0) a derecha (100) pasando por arriba (50) es sentido horario en coordenadas SVG (sweep = 1)
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

interface GaugeZoneDef {
  id: string;
  min: number;
  max: number;
  arcStart: number;
  arcEnd: number;
  labelEs: string;
  labelEn: string;
  color: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

const FEAR_GREED_ZONES: GaugeZoneDef[] = [
  {
    id: 'EXTREME_FEAR',
    min: 0,
    max: 25,
    arcStart: 0,
    arcEnd: 24.3,
    labelEs: 'MIEDO EXTREMO',
    labelEn: 'Extreme Fear',
    color: '#E11D48',
    badgeBg: 'bg-[#FFF1F2]',
    badgeText: 'text-[#E11D48]',
    badgeBorder: 'border-[#FECDD3]',
  },
  {
    id: 'FEAR',
    min: 25,
    max: 45,
    arcStart: 25.5,
    arcEnd: 44.3,
    labelEs: 'MIEDO',
    labelEn: 'Fear',
    color: '#F97316',
    badgeBg: 'bg-orange-50',
    badgeText: 'text-orange-600',
    badgeBorder: 'border-orange-200',
  },
  {
    id: 'NEUTRAL',
    min: 45,
    max: 55,
    arcStart: 45.5,
    arcEnd: 54.3,
    labelEs: 'NEUTRAL',
    labelEn: 'Neutral',
    color: '#D97706',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-700',
    badgeBorder: 'border-amber-200',
  },
  {
    id: 'GREED',
    min: 55,
    max: 75,
    arcStart: 55.5,
    arcEnd: 74.3,
    labelEs: 'CODICIA',
    labelEn: 'Greed',
    color: '#22C55E',
    badgeBg: 'bg-emerald-50',
    badgeText: 'text-emerald-600',
    badgeBorder: 'border-emerald-200',
  },
  {
    id: 'EXTREME_GREED',
    min: 75,
    max: 100,
    arcStart: 75.5,
    arcEnd: 100,
    labelEs: 'CODICIA EXTREMA',
    labelEn: 'Extreme Greed',
    color: '#059669',
    badgeBg: 'bg-[#ECFDF5]',
    badgeText: 'text-[#059669]',
    badgeBorder: 'border-[#A7F3D0]',
  },
];

function resolveZoneForScore(score: number): GaugeZoneDef {
  const s = Math.max(0, Math.min(100, score));
  if (s < 25) return FEAR_GREED_ZONES[0];
  if (s < 45) return FEAR_GREED_ZONES[1];
  if (s <= 55) return FEAR_GREED_ZONES[2];
  if (s <= 75) return FEAR_GREED_ZONES[3];
  return FEAR_GREED_ZONES[4];
}

function formatIssuedDateEs(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatGlobalCardPrice(card: GlobalMarketCardItem): string {
  if (card.is_index) {
    return formatNumber(card.price, 2);
  }
  if (card.currency === 'ARS') {
    return formatMoney(card.price, false, 'ARS');
  }
  if (card.price >= 1000) {
    return `US$ ${formatNumber(card.price, 0)}`;
  }
  return `US$ ${formatNumber(card.price, 2)}`;
}

// ── Micro-Sparkline Intradiario Estilo Yahoo Finance ────────────────────────
const MicroSparkline: React.FC<{
  points: number[];
  isPos: boolean;
  cardId: string;
}> = ({ points, isPos, cardId }) => {
  const width = 78;
  const height = 30;
  const padX = 3;
  const padY = 4;

  const safePoints = points && points.length >= 2 ? points : [100, 100.2, 100.1, 100.3];
  const minVal = Math.min(...safePoints);
  const maxVal = Math.max(...safePoints);
  const span = maxVal - minVal || 1;

  const coords = safePoints.map((val, i) => {
    const x = padX + (i / (safePoints.length - 1)) * (width - padX * 2);
    const y = height - padY - ((val - minVal) / span) * (height - padY * 2);
    return { x, y };
  });

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const firstPt = coords[0];
  const lastPt = coords[coords.length - 1];
  const areaPath = `${linePath} L ${lastPt.x.toFixed(1)} ${height} L ${firstPt.x.toFixed(1)} ${height} Z`;

  const strokeColor = isPos ? '#059669' : '#E11D48';
  const gradId = `spark-grad-${cardId}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
          <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastPt.x} cy={lastPt.y} r={2.2} fill={strokeColor} />
    </svg>
  );
};

// ── Tacómetro Analógico Semicircular de Sentimiento (Fear & Greed) ──────────
const FearGreedTachometer: React.FC<{ data: FearGreedData }> = ({ data }) => {
  const targetScore = Math.max(0, Math.min(100, Math.round(data.score ?? 50)));
  const [animatedScore, setAnimatedScore] = useState<number>(0);

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setAnimatedScore(targetScore);
    });
    return () => cancelAnimationFrame(raf);
  }, [targetScore]);

  const activeZone = resolveZoneForScore(targetScore);
  const displayLabel = (data.label || activeZone.labelEs).toUpperCase();

  // Ángulo matemático exacto: 0 -> -90°, 50 -> 0° (vertical), 100 -> +90°
  const needleAngleDeg = (animatedScore / 100) * 180 - 90;

  const cx = 160;
  const cy = 152;
  const arcRadius = 114;
  const labelRadius = 136;
  const majorTicks = [0, 25, 45, 55, 75, 100];

  return (
    <div className="flex flex-col items-center justify-center w-full">
      <div className="w-full max-w-[330px]">
        <svg viewBox="0 0 320 182" className="w-full h-auto select-none overflow-visible">
          {/* Pista base sutil */}
          <path
            d={describeGaugeArc(cx, cy, arcRadius, 0, 100)}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth={22}
            strokeLinecap="butt"
          />

          {/* 5 Zonas Cromáticas del Tacómetro */}
          {FEAR_GREED_ZONES.map((z) => {
            const isActive = z.id === activeZone.id;
            return (
              <path
                key={z.id}
                d={describeGaugeArc(cx, cy, arcRadius, z.arcStart, z.arcEnd)}
                fill="none"
                stroke={z.color}
                strokeWidth={isActive ? 25 : 20}
                strokeOpacity={isActive ? 1 : 0.78}
                strokeLinecap="butt"
                className="transition-all duration-500"
              />
            );
          })}

          {/* Marcas menores cada 5 unidades en el borde interno */}
          {Array.from({ length: 21 }).map((_, idx) => {
            const val = idx * 5;
            const isMajor = majorTicks.includes(val);
            const pOuter = polarToCartesian(cx, cy, arcRadius - 13, val);
            const pInner = polarToCartesian(cx, cy, arcRadius - (isMajor ? 22 : 18), val);
            return (
              <line
                key={val}
                x1={pOuter.x}
                y1={pOuter.y}
                x2={pInner.x}
                y2={pInner.y}
                stroke={isMajor ? '#475569' : '#94A3B8'}
                strokeWidth={isMajor ? 1.6 : 1}
              />
            );
          })}

          {/* Numeración exterior de hitos (0, 25, 45, 55, 75, 100) */}
          {majorTicks.map((tickVal) => {
            const pos = polarToCartesian(cx, cy, labelRadius, tickVal);
            return (
              <text
                key={tickVal}
                x={pos.x}
                y={pos.y + 3}
                textAnchor="middle"
                className="fill-[#64748B] text-[10px] font-extrabold tabular-nums"
              >
                {tickVal}
              </text>
            );
          })}

          {/* Aguja Central Analógica con Animación Suave de Carga */}
          <g
            style={{
              transformOrigin: `${cx}px ${cy}px`,
              transform: `rotate(${needleAngleDeg.toFixed(2)}deg)`,
              transition: 'transform 1.05s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Sombra sutil de aguja */}
            <polygon
              points={`${cx},${cy - 92} ${cx - 5.5},${cy} ${cx},${cy + 13} ${cx + 5.5},${cy}`}
              fill="rgba(15, 23, 42, 0.14)"
              transform="translate(1.5, 2)"
            />
            {/* Cuerpo principal de la aguja */}
            <polygon
              points={`${cx},${cy - 92} ${cx - 5},${cy} ${cx},${cy + 12} ${cx + 5},${cy}`}
              fill="#0F172A"
            />
            {/* Punta destacada en el color de la zona activa */}
            <polygon
              points={`${cx},${cy - 92} ${cx - 2.4},${cy - 58} ${cx + 2.4},${cy - 58}`}
              fill={activeZone.color}
            />
          </g>

          {/* Eje / Perno Central del Tacómetro */}
          <circle cx={cx} cy={cy} r={10.5} fill="#0F172A" />
          <circle cx={cx} cy={cy} r={4.5} fill="#F7F8FA" />
        </svg>
      </div>

      {/* Valor Numérico Grande y Etiqueta del Estado Actual */}
      <div className="mt-1 flex flex-col items-center text-center">
        <div className="flex items-center gap-2.5 flex-wrap justify-center">
          <span className="text-3xl sm:text-4xl font-black tracking-tight text-[#0F172A] tabular-nums">
            {targetScore}
          </span>
          <span className="text-[#94A3B8] font-extrabold text-xl select-none">-</span>
          <span
            className={`px-3 py-1 rounded-xl text-xs sm:text-sm font-extrabold tracking-wide border ${activeZone.badgeBg} ${activeZone.badgeText} ${activeZone.badgeBorder}`}
          >
            {displayLabel}
          </span>
        </div>
      </div>
    </div>
  );
};

// ── Componente Principal: Pestaña Tesis de Inversión ────────────────────────
export const ScreenerTab: React.FC<ScreenerTabProps> = ({
  data,
  loading,
  onSelectAsset,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACCUMULATION' | 'ACTIVE'>('ALL');

  const globalMarkets = useMemo<GlobalMarketCardItem[]>(() => {
    if (data?.global_markets && data.global_markets.length > 0) {
      return data.global_markets;
    }
    return [
      { id: 'sp500', name: 'S&P 500', symbol: '^GSPC', currency: 'USD', is_index: true, price: 5850.0, change_pct: 0.38, is_pos: true, sparkline: [5830, 5838, 5842, 5850] },
      { id: 'nasdaq100', name: 'Nasdaq 100', symbol: '^NDX', currency: 'USD', is_index: true, price: 20420.0, change_pct: 0.52, is_pos: true, sparkline: [20320, 20360, 20395, 20420] },
      { id: 'btc', name: 'Bitcoin', symbol: 'BTC-USD', currency: 'USD', is_index: false, price: 94500.0, change_pct: 1.25, is_pos: true, sparkline: [93400, 93900, 94200, 94500] },
      { id: 'eth', name: 'Ethereum', symbol: 'ETH-USD', currency: 'USD', is_index: false, price: 3120.0, change_pct: 0.95, is_pos: true, sparkline: [3090, 3102, 3115, 3120] },
      { id: 'wti', name: 'Petróleo WTI', symbol: 'CL=F', currency: 'USD', is_index: false, price: 69.8, change_pct: -0.45, is_pos: false, sparkline: [70.2, 70.05, 69.9, 69.8] },
      { id: 'dolar_oficial', name: 'Dólar Oficial', symbol: 'BNA', currency: 'ARS', is_index: false, price: 1535.0, change_pct: 0.08, is_pos: true, sparkline: [1533.5, 1534.0, 1534.5, 1535.0] },
    ];
  }, [data?.global_markets]);

  const fearGreed = useMemo<FearGreedData>(() => {
    if (data?.fear_greed && typeof data.fear_greed.score === 'number') {
      return data.fear_greed;
    }
    return {
      score: 50,
      zone: 'NEUTRAL',
      label: 'NEUTRAL',
      label_en: 'Neutral',
      previous_close: 49,
      previous_1_week: 52,
      previous_1_month: 46,
      source: 'Modelo Cuantitativo Institucional',
    };
  }, [data?.fear_greed]);

  const allTheses = useMemo<InvestmentThesisItem[]>(() => {
    return data?.theses || [];
  }, [data?.theses]);

  const filteredTheses = useMemo<InvestmentThesisItem[]>(() => {
    if (statusFilter === 'ACCUMULATION') {
      return allTheses.filter((t) => t.status === 'En Zona de Acumulación');
    }
    if (statusFilter === 'ACTIVE') {
      return allTheses.filter((t) => t.status === 'Tesis Activa');
    }
    return allTheses;
  }, [allTheses, statusFilter]);

  if (loading || !data) {
    return <ScreenerSkeleton />;
  }

  const prevCloseZone = resolveZoneForScore(fearGreed.previous_close ?? fearGreed.score);
  const prevWeekZone = resolveZoneForScore(fearGreed.previous_1_week ?? fearGreed.score);
  const prevMonthZone = resolveZoneForScore(fearGreed.previous_1_month ?? fearGreed.score);

  return (
    <div className="space-y-6 font-sans">
      {/* ═══════════════════════════════════════════════════════════════════════
          A. PANEL DE MERCADOS GLOBALES (ESTILO YAHOO FINANCE - 6 TARJETAS)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-label="Panel de Mercados Globales">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          {globalMarkets.map((card) => {
            const isPos = card.change_pct >= 0;
            return (
              <div
                key={card.id}
                className="bg-[#F7F8FA] border border-[#D8DEE6] rounded-xl p-3 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.05)] hover:border-[#CBD5E1] transition-colors flex flex-col justify-between gap-2"
              >
                {/* Fila Superior: Nombre y Ticker */}
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="text-xs font-extrabold text-[#0F172A] truncate">
                    {card.name}
                  </span>
                  <span className="text-[10px] font-bold text-[#64748B] bg-[#EDEFF4] px-1.5 py-0.5 rounded shrink-0">
                    {card.symbol}
                  </span>
                </div>

                {/* Fila Inferior: Precio + Variación % + Micro-Sparkline */}
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm sm:text-[15px] font-extrabold text-[#0F172A] tabular-nums whitespace-nowrap leading-tight">
                      {formatGlobalCardPrice(card)}
                    </div>
                    <span
                      className={`mt-1 inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                        isPos
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : 'bg-[#FFF1F2] text-[#E11D48]'
                      }`}
                    >
                      {formatPct(card.change_pct, true, 2)}
                    </span>
                  </div>

                  <MicroSparkline
                    points={card.sparkline}
                    isPos={isPos}
                    cardId={card.id}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          B. INDICADOR DE SENTIMIENTO DEL MERCADO (FEAR & GREED TACÓMETRO)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section
        aria-label="Índice de Sentimiento del Mercado Fear & Greed"
        className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 sm:p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Columna Izquierda: Tacómetro Analógico Semicircular con Aguja */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-[#E2E8F0] pb-5 lg:pb-0 lg:pr-6">
            <FearGreedTachometer data={fearGreed} />
          </div>

          {/* Columna Derecha: Contexto Institucional, Escala de 5 Zonas e Histórico */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-[#0052FF]/10 text-[#0052FF]">
                    <Gauge className="w-4 h-4" />
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] tracking-tight">
                    Sentimiento del Mercado • Fear &amp; Greed Index
                  </h2>
                </div>
                {fearGreed.source && (
                  <span className="text-[11px] font-bold text-[#64748B] bg-[#EDEFF4] border border-[#D8DEE6] px-2.5 py-0.5 rounded-full">
                    {fearGreed.source}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-xs sm:text-[13px] text-[#64748B] font-medium leading-relaxed">
                Termómetro contrarian de aversión al riesgo en Wall Street. Como enseña Warren Buffett:{' '}
                <span className="text-[#0F172A] font-semibold italic">
                  &ldquo;Sé temeroso cuando otros son codiciosos, y codicioso cuando otros tienen miedo&rdquo;
                </span>
                . Lecturas debajo de 25 suelen coincidir con zonas históricas de acumulación institucional.
              </p>
            </div>

            {/* Leyenda de las 5 Zonas Cromáticas */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {FEAR_GREED_ZONES.map((z) => {
                const isCurrent = resolveZoneForScore(fearGreed.score).id === z.id;
                return (
                  <div
                    key={z.id}
                    className={`rounded-xl px-2.5 py-2 border transition-all ${
                      isCurrent
                        ? `${z.badgeBg} ${z.badgeBorder} ring-1 ring-inset ring-current ${z.badgeText}`
                        : 'bg-white/70 border-[#E2E8F0] text-[#64748B]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: z.color }}
                      />
                      <span className="text-[10px] font-extrabold tabular-nums">
                        {z.min}–{z.max}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] font-bold text-[#0F172A] truncate">
                      {z.labelEs.charAt(0) + z.labelEs.slice(1).toLowerCase()}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Comparativa Temporal (Cierre Previo / 1 Semana / 1 Mes) */}
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="rounded-xl bg-[#EDEFF4]/70 border border-[#D8DEE6] px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] truncate">
                    Cierre Previo
                  </div>
                  <div className={`text-[11px] font-bold truncate mt-0.5 ${prevCloseZone.badgeText}`}>
                    {prevCloseZone.labelEs}
                  </div>
                </div>
                <span className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">
                  {fearGreed.previous_close ?? fearGreed.score}
                </span>
              </div>

              <div className="rounded-xl bg-[#EDEFF4]/70 border border-[#D8DEE6] px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] truncate">
                    Hace 1 Semana
                  </div>
                  <div className={`text-[11px] font-bold truncate mt-0.5 ${prevWeekZone.badgeText}`}>
                    {prevWeekZone.labelEs}
                  </div>
                </div>
                <span className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">
                  {fearGreed.previous_1_week ?? fearGreed.score}
                </span>
              </div>

              <div className="rounded-xl bg-[#EDEFF4]/70 border border-[#D8DEE6] px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] truncate">
                    Hace 1 Mes
                  </div>
                  <div className={`text-[11px] font-bold truncate mt-0.5 ${prevMonthZone.badgeText}`}>
                    {prevMonthZone.labelEs}
                  </div>
                </div>
                <span className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">
                  {fearGreed.previous_1_month ?? fearGreed.score}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════════════════════════════
          C. CATÁLOGO DE TESIS DE INVERSIÓN DE ALTA CONVICCIÓN (GRANDES INVERSORES)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-label="Tesis de Inversión de Alta Convicción" className="space-y-4">
        {/* Cabecera del Catálogo y Filtros de Estado */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-tight">
                Tesis de Inversión
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0052FF]/10 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0052FF]">
                <Award className="w-3.5 h-3.5" />
                Alta Convicción • Horizonte 2 a 5 Años
              </span>
            </div>
            <p className="mt-1 text-xs sm:text-[13px] font-medium text-[#64748B]">
              Selección fundamental estable de negocios con ventajas competitivas duraderas (Moat), alto ROIC y generación creciente de Free Cash Flow bajo la filosofía de Warren Buffett, Terry Smith y Li Lu.
            </p>
          </div>

          {/* Píldoras de Filtro */}
          <div className="flex items-center gap-1.5 bg-[#EDEFF4] p-1 rounded-xl border border-[#D8DEE6] self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                statusFilter === 'ALL'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Todas ({allTheses.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACCUMULATION')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                statusFilter === 'ACCUMULATION'
                  ? 'bg-[#059669] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              En Acumulación
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all ${
                statusFilter === 'ACTIVE'
                  ? 'bg-[#0F172A] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Tesis Activa
            </button>
          </div>
        </div>

        {/* Grilla / Listado Institucional de Tesis */}
        <div className="space-y-4">
          {filteredTheses.map((thesis) => {
            const cleanTicker = thesis.ticker_usd.replace(/\.BA$/i, '').toUpperCase();
            const isAccumulation = thesis.status === 'En Zona de Acumulación';
            const isDayPos = thesis.day_change_pct >= 0;
            const isUpsidePos = thesis.upside_pct >= 0;
            const priceRatioPct =
              thesis.fair_value_usd > 0
                ? Math.min(100, Math.max(15, (thesis.price_usd / thesis.fair_value_usd) * 100))
                : 80;

            return (
              <article
                key={thesis.id}
                onClick={() => onSelectAsset(cleanTicker)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectAsset(cleanTicker);
                  }
                }}
                className="group cursor-pointer rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] hover:border-[#0052FF]/45 p-4 sm:p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_24px_-8px_rgba(0,82,255,0.14)] transition-all"
              >
                {/* ── 1. Encabezado: Activo + Estado + Valuación / Margen de Seguridad ── */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                  {/* Identidad de la Compañía */}
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <StockLogo ticker={cleanTicker} size="lg" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-lg sm:text-xl font-black text-[#0F172A] group-hover:text-[#0052FF] transition-colors tracking-tight">
                          {cleanTicker}
                        </span>
                        <span className="text-sm sm:text-base font-bold text-[#334155] truncate">
                          {thesis.company_name}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border ${
                            isAccumulation
                              ? 'bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]'
                              : 'bg-[#0052FF]/10 text-[#0052FF] border-[#0052FF]/20'
                          }`}
                        >
                          <Sparkles className="w-3 h-3" />
                          {thesis.status}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-[11px] font-semibold text-[#64748B]">
                        <span className="rounded-md bg-[#EDEFF4] px-2 py-0.5 font-bold text-[#0F172A]">
                          {thesis.sector}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Layers className="w-3 h-3 text-[#0052FF]" />
                          Enfoque: <strong className="text-[#0F172A]">{thesis.investor_style}</strong>
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          Emitida {formatIssuedDateEs(thesis.issued_date)} ({thesis.horizon})
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Caja de Valuación Intrínseca & Margen de Seguridad */}
                  <div className="rounded-xl bg-white/90 border border-[#D8DEE6] px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 shrink-0">
                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">
                        Precio Actual
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">
                          {formatMoney(thesis.price_usd, false, 'USD')}
                        </span>
                        <span
                          className={`text-[11px] font-extrabold px-1.5 py-0.5 rounded tabular-nums ${
                            isDayPos
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : 'bg-[#FFF1F2] text-[#E11D48]'
                          }`}
                        >
                          {formatPct(thesis.day_change_pct, true, 2)}
                        </span>
                      </div>
                    </div>

                    <div className="h-8 w-px bg-[#E2E8F0] hidden sm:block" />

                    <div>
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">
                        Fair Value Est.
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-[#0052FF] tabular-nums mt-0.5">
                        {formatMoney(thesis.fair_value_usd, false, 'USD')}
                      </div>
                    </div>

                    <div className="h-8 w-px bg-[#E2E8F0] hidden sm:block" />

                    <div className="text-right">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">
                        Upside / Margen Seg.
                      </div>
                      <div className="flex items-center justify-end gap-1.5 mt-0.5">
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-xs sm:text-sm font-black tabular-nums ${
                            isUpsidePos
                              ? 'bg-[#ECFDF5] text-[#059669]'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          <TrendingUp className="w-3.5 h-3.5" />
                          {formatPct(thesis.upside_pct, true, 1)}
                        </span>
                        <span className="text-[11px] font-bold text-[#64748B] tabular-nums">
                          (MoS {formatNumber(thesis.margin_of_safety_pct, 1)}%)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ── 2. Cuerpo Cualitativo: Moat Competitivo + Tesis Central & Catalizadores ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 py-4">
                  {/* Moat / Ventaja Competitiva */}
                  <div className="lg:col-span-5 rounded-xl bg-[#EDEFF4]/65 border border-[#D8DEE6] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                        <ShieldCheck className="w-4 h-4 text-[#0052FF]" />
                        Moat / Ventaja Competitiva
                      </span>
                      <span className="rounded-md bg-[#0052FF]/10 text-[#0052FF] px-2 py-0.5 text-[11px] font-extrabold">
                        {thesis.moat_type}
                      </span>
                    </div>
                    <p className="text-xs sm:text-[13px] text-[#334155] font-medium leading-relaxed">
                      {thesis.moat_summary}
                    </p>
                  </div>

                  {/* Tesis Central y Catalizadores a 2–3 años */}
                  <div className="lg:col-span-7 rounded-xl bg-white/80 border border-[#D8DEE6] p-3.5 space-y-2.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                      Tesis Central &amp; Catalizadores de Caja (2–3 Años)
                    </div>
                    <p className="text-xs sm:text-[13px] text-[#334155] font-medium leading-relaxed">
                      {thesis.thesis_summary}
                    </p>
                    {thesis.catalysts && thesis.catalysts.length > 0 && (
                      <ul className="pt-1 grid grid-cols-1 gap-1.5">
                        {thesis.catalysts.map((cat, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-1.5 text-xs font-semibold text-[#0F172A]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#059669] shrink-0 mt-0.5" />
                            <span>{cat}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* ── 3. Pie Cuantitativo: 4 Métricas Clave + Barra de Descuento + Navegación 360° ── */}
                <div className="pt-3 border-t border-[#E2E8F0] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  {/* 4 Métricas Clave de Calidad Fundamental */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1">
                    <div className="rounded-xl bg-white border border-[#D8DEE6] px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        ROIC / ROCE
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                        {formatNumber(thesis.roic_pct, 1)}%
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-[#D8DEE6] px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Margen Operativo
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#0F172A] tabular-nums mt-0.5">
                        {formatNumber(thesis.operating_margin_pct, 1)}%
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-[#D8DEE6] px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        Crec. EPS Proy.
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#059669] tabular-nums mt-0.5">
                        +{formatNumber(thesis.eps_growth_proj_pct, 1)}% anual
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-[#D8DEE6] px-3 py-2">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                        FCF Yield
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-[#0052FF] tabular-nums mt-0.5">
                        {formatNumber(thesis.fcf_yield_pct, 2)}%
                      </div>
                    </div>
                  </div>

                  {/* Barra Visual de Relación Precio/Valor + Botón directo a 360° */}
                  <div className="flex items-center justify-between xl:justify-end gap-4 shrink-0">
                    <div className="w-40 hidden sm:block">
                      <div className="flex items-center justify-between text-[10px] font-bold text-[#64748B] mb-1">
                        <span>Cotización vs Fair Value</span>
                        <span className="tabular-nums text-[#0F172A]">{Math.round(priceRatioPct)}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0052FF] to-[#059669]"
                          style={{ width: `${priceRatioPct.toFixed(1)}%` }}
                        />
                      </div>
                    </div>

                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#0052FF] group-hover:bg-[#0043D1] text-white px-3.5 py-2 text-xs font-extrabold shadow-sm transition-colors whitespace-nowrap">
                      <span>Análisis 360°</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
