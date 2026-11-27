// src/components/tabs/ScreenerTab.tsx
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Calendar, Gauge } from 'lucide-react';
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
      <div className="w-full max-w-xl">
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

// ── Cartera Recomendada: modelo derivado de las tesis ───────────────────────
const ALLOC_COLORS = ['#0052FF', '#059669', '#F97316', '#7C3AED', '#0EA5E9', '#E11D48', '#D97706', '#14B8A6', '#64748B', '#DB2777'];

interface PortfolioPosition {
  id: string;
  ticker: string;
  company: string;
  sector: string;
  status: string;
  weight: number;
  cagrPct: number;
  years: number;
  horizonLabel: string;
  upsidePct: number;
  projection: number[];
}

interface TimelineEvent {
  when: string;
  title: string;
  detail: string;
}

function parseHorizonYears(h: string): number {
  const nums = (h || '').match(/\d+(?:[.,]\d+)?/g);
  if (!nums || nums.length === 0) return 3;
  const vals = nums.map((n) => parseFloat(n.replace(',', '.'))).filter((n) => n > 0 && n <= 15);
  return vals.length ? Math.max(...vals) : 3;
}

function buildProjection(cagrPct: number, years: number): number[] {
  const pts = Math.max(2, Math.ceil(years));
  return Array.from({ length: pts + 1 }, (_, i) => 100 * Math.pow(1 + cagrPct / 100, (i * years) / pts));
}

function buildRecommendedPortfolio(theses: InvestmentThesisItem[]) {
  const scored = theses.map((t) => {
    const years = parseHorizonYears(t.horizon);
    const fairRatio = t.price_usd > 0 && t.fair_value_usd > 0 ? t.fair_value_usd / t.price_usd : 1;
    const convergenceCagr = (Math.pow(Math.max(fairRatio, 0.2), 1 / years) - 1) * 100;
    const fundamentalCagr = (t.eps_growth_proj_pct || 0) * 0.6 + (t.fcf_yield_pct || 0);
    const cagrPct = Math.max(2, Math.min(35, Math.max(convergenceCagr, 0) * 0.5 + fundamentalCagr * 0.5));
    const quality = (t.roic_pct || 0) * 0.25 + (t.operating_margin_pct || 0) * 0.2 + (t.fcf_yield_pct || 0) * 2;
    const raw = Math.max(1, quality + Math.max(t.upside_pct || 0, 0) * 0.3 + (t.status === 'En Zona de Acumulación' ? 8 : 0));
    return { t, years, cagrPct, raw };
  });

  const totalRaw = scored.reduce((a, s) => a + s.raw, 0) || 1;
  const sorted = [...scored].sort((a, b) => b.raw - a.raw);
  let weights = sorted.map((s) => Math.max(1, Math.round((s.raw / totalRaw) * 100)));
  const diff = 100 - weights.reduce((a, b) => a + b, 0);
  if (weights.length) weights[0] = Math.max(1, weights[0] + diff);

  const positions: PortfolioPosition[] = sorted.map((s, i) => ({
    id: s.t.id,
    ticker: s.t.ticker_usd.replace(/\.BA$/i, '').toUpperCase(),
    company: s.t.company_name,
    sector: s.t.sector,
    status: s.t.status,
    weight: weights[i],
    cagrPct: s.cagrPct,
    years: s.years,
    horizonLabel: s.t.horizon || `${s.years} años`,
    upsidePct: s.t.upside_pct,
    projection: buildProjection(s.cagrPct, s.years),
  }));

  const horizonYears = positions.length ? Math.max(...positions.map((p) => Math.ceil(p.years))) : 3;
  const cagrPct = positions.reduce((a, p) => a + (p.weight / 100) * p.cagrPct, 0);
  const projection = buildProjection(cagrPct, horizonYears);

  const accum = positions.filter((p) => p.status === 'En Zona de Acumulación').map((p) => p.ticker);
  const lowUpside = [...positions].sort((a, b) => a.upsidePct - b.upsidePct).slice(0, 2).map((p) => p.ticker);
  const top = positions.slice(0, 3).map((p) => p.ticker);

  const timeline: TimelineEvent[] = [
    {
      when: 'Hoy',
      title: 'Construcción inicial de la cartera',
      detail: accum.length
        ? `Ingresar con los pesos sugeridos, priorizando las posiciones en zona de acumulación (${accum.slice(0, 4).join(', ')}) y escalonando las compras en 2–3 tramos.`
        : `Ingresar con los pesos sugeridos escalonando las compras en 2–3 tramos, empezando por ${top.join(', ')}.`,
    },
    {
      when: '+6 meses',
      title: 'Primer chequeo de tesis y rebalanceo por desvío',
      detail: 'Verificar que los fundamentos (ROIC, márgenes, FCF) sigan intactos y reajustar cualquier posición cuyo peso se haya desviado más de 5 puntos del objetivo.',
    },
    {
      when: '+12 meses',
      title: 'Toma parcial de ganancias',
      detail: `Recortar posiciones que superen su Fair Value estimado (candidatas: ${lowUpside.join(', ')}) y reasignar a las de mayor margen de seguridad.`,
    },
    {
      when: `+${Math.max(2, Math.round(horizonYears / 2))} años`,
      title: 'Rotación estratégica',
      detail: 'Reemplazar tesis que hayan cumplido su objetivo o perdido ventaja competitiva por nuevas ideas de alta convicción, manteniendo la diversificación sectorial.',
    },
    {
      when: `+${horizonYears} años`,
      title: 'Revisión final del horizonte',
      detail: 'Evaluar el retorno acumulado frente a la proyección, decidir si mantener, renovar o liquidar cada posición.',
    },
  ];

  return { positions, cagrPct, horizonYears, projection, timeline };
}

// ── Gráfico de proyección (SVG liviano, memoizado) ──────────────────────────
const ProjectionChart: React.FC<{ values: number[]; color: string; height?: number }> = React.memo(
  ({ values, color, height = 60 }) => {
    const geo = useMemo(() => {
      const w = 300;
      const h = height;
      const padY = 6;
      const min = Math.min(...values);
      const max = Math.max(...values);
      const span = max - min || 1;
      const pts = values.map((v, i) => ({
        x: (i / Math.max(1, values.length - 1)) * w,
        y: h - padY - ((v - min) / span) * (h - padY * 2),
      }));
      const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
      const area = `${line} L ${w} ${h} L 0 ${h} Z`;
      return { w, h, line, area, last: pts[pts.length - 1] };
    }, [values, height]);
    const gid = useMemo(() => `proj-${color.replace('#', '')}-${Math.round(values[values.length - 1] * 10)}-${height}`, [color, values, height]);

    return (
      <svg viewBox={`0 0 ${geo.w} ${geo.h}`} preserveAspectRatio="none" className="w-full overflow-visible" style={{ height }} aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <path d={geo.area} fill={`url(#${gid})`} />
        <path d={geo.line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
    );
  }
);
ProjectionChart.displayName = 'ProjectionChart';

// ── Tarjeta de posición: ponderación, proyección y horizonte ────────────────
const PositionCard: React.FC<{
  position: PortfolioPosition;
  color: string;
  onSelectAsset: (ticker: string) => void;
}> = React.memo(({ position: p, color, onSelectAsset }) => (
  <article
    onClick={() => onSelectAsset(p.ticker)}
    role="button"
    tabIndex={0}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectAsset(p.ticker);
      }
    }}
    className="group cursor-pointer rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] hover:border-[#0052FF]/45 p-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_24px_-8px_rgba(0,82,255,0.14)] transition-all space-y-3"
  >
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <StockLogo ticker={p.ticker} size="lg" />
        <div className="min-w-0">
          <div className="text-base font-black text-[#0F172A] group-hover:text-[#0052FF] transition-colors">{p.ticker}</div>
          <div className="text-xs font-semibold text-[#64748B] truncate">{p.company}</div>
        </div>
      </div>
      <div className="text-right shrink-0">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Peso sugerido</div>
        <div className="text-xl font-black tabular-nums" style={{ color }}>{p.weight}%</div>
      </div>
    </div>

    <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, p.weight * 2.5)}%`, backgroundColor: color }} />
    </div>

    <div>
      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1">
        <span>Proyección de crecimiento</span>
        <span className="text-[#059669] tabular-nums">+{formatNumber(p.cagrPct, 1)}% anual</span>
      </div>
      <ProjectionChart values={p.projection} color={color} height={52} />
    </div>

    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]">
      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#334155] whitespace-normal">
        <Calendar className="w-3.5 h-3.5 text-[#0052FF]" />
        Horizonte: {p.horizonLabel}
      </span>
      <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[#0052FF] whitespace-nowrap">
        360° <ArrowUpRight className="w-3.5 h-3.5" />
      </span>
    </div>
  </article>
));
PositionCard.displayName = 'PositionCard';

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

  const portfolio = useMemo(() => buildRecommendedPortfolio(filteredTheses), [filteredTheses]);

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
          <div className="lg:col-span-7 flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-[#E2E8F0] pb-5 lg:pb-0 lg:pr-6">
            <FearGreedTachometer data={fearGreed} />
          </div>

          {/* Columna Derecha: Contexto Institucional, Escala de 5 Zonas e Histórico */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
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
              </div>
            </div>

            {/* Leyenda de las 5 Zonas Cromáticas */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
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
                    <div className="mt-0.5 text-[11px] font-bold text-[#0F172A] whitespace-normal">
                      {z.labelEs.charAt(0) + z.labelEs.slice(1).toLowerCase()}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Comparativa Temporal (Cierre Previo / 1 Semana / 1 Mes) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="rounded-xl bg-[#EDEFF4]/70 border border-[#D8DEE6] px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] whitespace-normal leading-tight">
                    Cierre Previo
                  </div>
                  <div className={`text-[11px] sm:text-xs font-bold whitespace-normal leading-tight mt-0.5 ${prevCloseZone.badgeText}`}>
                    {prevCloseZone.labelEs}
                  </div>
                </div>
                <span className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">
                  {fearGreed.previous_close ?? fearGreed.score}
                </span>
              </div>

              <div className="rounded-xl bg-[#EDEFF4]/70 border border-[#D8DEE6] px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] whitespace-normal leading-tight">
                    Hace 1 Semana
                  </div>
                  <div className={`text-[11px] sm:text-xs font-bold whitespace-normal leading-tight mt-0.5 ${prevWeekZone.badgeText}`}>
                    {prevWeekZone.labelEs}
                  </div>
                </div>
                <span className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">
                  {fearGreed.previous_1_week ?? fearGreed.score}
                </span>
              </div>

              <div className="rounded-xl bg-[#EDEFF4]/70 border border-[#D8DEE6] px-3 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] whitespace-normal leading-tight">
                    Hace 1 Mes
                  </div>
                  <div className={`text-[11px] sm:text-xs font-bold whitespace-normal leading-tight mt-0.5 ${prevMonthZone.badgeText}`}>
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
          C. CARTERA RECOMENDADA (DASHBOARD CONSOLIDADO)
          ═══════════════════════════════════════════════════════════════════════ */}
      <section aria-label="Cartera Recomendada" className="space-y-4">
        {/* Cabecera y Filtros de Estado */}
        <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A] tracking-tight">
            Tesis de Inversión
          </h1>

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

        {portfolio.positions.length === 0 ? (
          <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-8 text-center text-sm font-semibold text-[#64748B]">
            No hay tesis disponibles para este filtro.
          </div>
        ) : (
          <>
            {/* KPIs consolidados + proyección de cartera */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-white border border-[#D8DEE6] px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] whitespace-normal">Posiciones</div>
                    <div className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">{portfolio.positions.length}</div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#D8DEE6] px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] whitespace-normal">Retorno anual est.</div>
                    <div className="text-base sm:text-lg font-extrabold text-[#059669] tabular-nums">+{formatNumber(portfolio.cagrPct, 1)}%</div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#D8DEE6] px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] whitespace-normal">Horizonte</div>
                    <div className="text-base sm:text-lg font-extrabold text-[#0F172A] tabular-nums">{portfolio.horizonYears} años</div>
                  </div>
                </div>

                {/* Barra de asignación apilada */}
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] mb-1.5">Asignación sugerida</div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                    {portfolio.positions.map((p, idx) => (
                      <div
                        key={p.ticker}
                        title={`${p.ticker} ${p.weight}%`}
                        style={{ width: `${p.weight}%`, backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length] }}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                    {portfolio.positions.map((p, idx) => (
                      <span key={p.ticker} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#334155]">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ALLOC_COLORS[idx % ALLOC_COLORS.length] }} />
                        {p.ticker} {p.weight}%
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                    Proyección de crecimiento de la cartera (base 100)
                  </span>
                  <span className="text-xs font-extrabold text-[#059669] tabular-nums">
                    {formatNumber(portfolio.projection[portfolio.projection.length - 1], 0)}
                  </span>
                </div>
                <ProjectionChart values={portfolio.projection} color="#0052FF" height={150} />
              </div>
            </div>

            {/* Posiciones: peso, proyección y horizonte */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {portfolio.positions.map((p, idx) => (
                <PositionCard
                  key={p.id}
                  position={p}
                  color={ALLOC_COLORS[idx % ALLOC_COLORS.length]}
                  onSelectAsset={onSelectAsset}
                />
              ))}
            </div>

            {/* Línea de tiempo de rebalanceos */}
            <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-5">
              <div className="flex items-center gap-2 mb-4">
                <Calendar className="w-4 h-4 text-[#0052FF]" />
                <h2 className="text-sm sm:text-base font-extrabold text-[#0F172A] tracking-tight">
                  Línea de tiempo de rebalanceos
                </h2>
              </div>
              <ol className="relative border-l-2 border-[#D8DEE6] ml-2 space-y-5">
                {portfolio.timeline.map((ev, idx) => (
                  <li key={idx} className="ml-5">
                    <span className="absolute -left-[7px] mt-1 w-3 h-3 rounded-full bg-[#0052FF] border-2 border-[#F7F8FA]" />
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="rounded-md bg-[#0052FF]/10 text-[#0052FF] px-2 py-0.5 text-[11px] font-extrabold">
                        {ev.when}
                      </span>
                      <span className="text-sm font-extrabold text-[#0F172A]">{ev.title}</span>
                    </div>
                    <p className="mt-1 text-xs sm:text-[13px] font-medium text-[#475569] leading-relaxed whitespace-normal">
                      {ev.detail}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
