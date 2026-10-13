// src/components/tabs/ScreenerTab.tsx
import React, { useState, useMemo } from 'react';
import { 
  Search, 
  ArrowUpDown, 
  ArrowUpRight, 
  Sparkles,
  Globe,
  Loader2,
  ArrowDown,
  ArrowUp
} from 'lucide-react';
import { ScreenerResponse, ScreenerAsset } from '../../types';
import { searchScreener } from '../../services/api';

interface ScreenerTabProps {
  data: ScreenerResponse | null;
  loading: boolean;
  onSelectAsset: (ticker: string) => void;
}

type SortField = 'hybrid_score' | 'upside_pct' | 'price_usd' | 'day_change_pct';
type RegionFilter = 'Todos' | 'EE.UU.' | 'Argentina' | 'Brasil' | 'Índices / ETFs' | 'Emergentes / Global';

export const ScreenerTab: React.FC<ScreenerTabProps> = ({
  data,
  loading,
  onSelectAsset,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRegion, setSelectedRegion] = useState<RegionFilter>('Todos');
  const [showTop20Only, setShowTop20Only] = useState(true);
  const [sortField, setSortField] = useState<SortField>('hybrid_score');
  const [sortAsc, setSortAsc] = useState(false);
  
  // Búsqueda dinámica remota
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [remoteAsset, setRemoteAsset] = useState<ScreenerAsset | null>(null);

  const assets = data?.assets || [];

  const handleRemoteSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    setSearchingRemote(true);
    setRemoteAsset(null);
    try {
      const res = await searchScreener(searchTerm.trim());
      if (res.asset) {
        setRemoteAsset(res.asset);
      }
    } catch (err) {
      console.log('No remote asset found:', err);
    } finally {
      setSearchingRemote(false);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  // Filtrado y Ordenamiento
  const processedAssets = useMemo(() => {
    let list = [...assets];

    if (remoteAsset && !list.some(a => a.ticker_ba === remoteAsset.ticker_ba)) {
      list.unshift(remoteAsset);
    }

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (a) =>
          a.ticker_ba.toLowerCase().includes(q) ||
          a.ticker_usd.toLowerCase().includes(q) ||
          a.company_name.toLowerCase().includes(q) ||
          (a.sector && a.sector.toLowerCase().includes(q))
      );
    }

    if (selectedRegion !== 'Todos') {
      list = list.filter((a) => a.region === selectedRegion);
    }

    list.sort((a, b) => {
      let valA = a[sortField] ?? 0;
      let valB = b[sortField] ?? 0;
      return sortAsc ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
    });

    if (showTop20Only && !searchTerm.trim() && selectedRegion === 'Todos') {
      return list.slice(0, 20);
    }

    return list;
  }, [assets, remoteAsset, searchTerm, selectedRegion, showTop20Only, sortField, sortAsc]);

  if (loading || !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3 font-mono text-[#8E8E93]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#00E56A] border-t-transparent" />
        <span className="text-sm">Analizando universo de CEDEARs y calculando scores híbridos...</span>
      </div>
    );
  }

  const regions: RegionFilter[] = ['Todos', 'EE.UU.', 'Argentina', 'Brasil', 'Índices / ETFs', 'Emergentes / Global'];

  return (
    <div className="space-y-6 p-4 sm:p-6 text-white bg-[#000000]">
      {/* ── ENCABEZADO Y BUSCADOR INTELIGENTE ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/5 pb-4">
        <div>
          <h2 className="text-xl font-bold font-mono text-white flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#00E56A]" />
            Ranking de Acciones (Score 50/50 Cuantitativo)
          </h2>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Pata Fundamental (Valuación + Calidad) &bull; Pata Técnica (Tendencia + Momentum + S/R) &bull; Arbitraje CCL
          </p>
        </div>

        {/* Buscador Universal con llamada a endpoint search */}
        <form onSubmit={handleRemoteSearch} className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#8E8E93]" />
            <input
              type="text"
              placeholder="Buscar ticker o activo (ej. AAPL, PBR, XOM)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-72 sm:w-80 rounded-2xl border border-white/5 bg-[#141414] pl-9 pr-4 py-2 text-xs text-white placeholder-[#8E8E93] focus:border-[#00E56A] focus:outline-none transition-all shadow-sm font-mono"
            />
          </div>
          <button
            type="submit"
            disabled={searchingRemote || !searchTerm.trim()}
            className="rounded-2xl border border-[#00E56A]/30 bg-[#00E56A]/15 hover:bg-[#00E56A]/25 px-3.5 py-2 text-xs font-bold text-[#00E56A] transition-all disabled:opacity-40 flex items-center gap-1.5 shadow-sm"
          >
            {searchingRemote ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span>Buscar</span>}
          </button>
        </form>
      </div>

      {/* ── FILTROS POR REGIÓN & SELECTOR TOP 20 ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Píldoras de Región */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 text-[#8E8E93] mr-1" />
          {regions.map((reg) => (
            <button
              key={reg}
              onClick={() => setSelectedRegion(reg)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                selectedRegion === reg
                  ? 'bg-[#00E56A] text-black font-bold shadow-md shadow-[#00E56A]/20'
                  : 'bg-[#141414] border border-white/5 text-[#8E8E93] hover:text-white'
              }`}
            >
              {reg}
            </button>
          ))}
        </div>

        {/* Toggle Top 20 vs Todo */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTop20Only(!showTop20Only)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
              showTop20Only
                ? 'border-[#00E56A]/30 bg-[#00E56A]/15 text-[#00E56A]'
                : 'border-white/5 bg-[#141414] text-[#8E8E93] hover:text-white'
            }`}
          >
            {showTop20Only ? '✓ Mostrando Top 20' : 'Mostrar Todo el Universo'}
          </button>
          <span className="text-xs text-[#8E8E93] tabular-nums">
            ({processedAssets.length} activos listados)
          </span>
        </div>
      </div>

      {/* ── TABLA RANKING BENTO UI STYLE ── */}
      <div className="rounded-3xl border border-white/5 bg-[#141414] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#181818] text-[#8E8E93] border-b border-white/5 uppercase text-[10px] tracking-wider font-semibold">
              <tr>
                <th className="py-3 px-4 cursor-default sticky left-0 bg-[#181818] z-10"># Activo</th>
                <th className="py-3 px-3 cursor-default">Empresa / Sector</th>
                <th className="py-3 px-3 cursor-default">Región</th>

                {/* Columnas Numéricas Ordenables */}
                <th 
                  className="py-3 px-3 cursor-pointer hover:text-white select-none"
                  onClick={() => handleSort('price_usd')}
                >
                  <div className="flex items-center gap-1">
                    <span>Precio USD</span>
                    {sortField === 'price_usd' ? (
                      sortAsc ? <ArrowUp className="h-3 w-3 text-[#00E56A]" /> : <ArrowDown className="h-3 w-3 text-[#00E56A]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th 
                  className="py-3 px-3 cursor-pointer hover:text-white select-none"
                  onClick={() => handleSort('day_change_pct')}
                >
                  <div className="flex items-center gap-1">
                    <span>Cambio Día</span>
                    {sortField === 'day_change_pct' ? (
                      sortAsc ? <ArrowUp className="h-3 w-3 text-[#00E56A]" /> : <ArrowDown className="h-3 w-3 text-[#00E56A]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th 
                  className="py-3 px-3 cursor-pointer hover:text-white select-none"
                  onClick={() => handleSort('upside_pct')}
                >
                  <div className="flex items-center gap-1">
                    <span>Fair Value / Upside</span>
                    {sortField === 'upside_pct' ? (
                      sortAsc ? <ArrowUp className="h-3 w-3 text-[#00E56A]" /> : <ArrowDown className="h-3 w-3 text-[#00E56A]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th className="py-3 px-3 cursor-default">Valuación</th>

                <th 
                  className="py-3 px-3 cursor-pointer hover:text-white select-none"
                  onClick={() => handleSort('hybrid_score')}
                >
                  <div className="flex items-center gap-1 text-[#00E56A] font-bold">
                    <span>Score 50/50</span>
                    {sortField === 'hybrid_score' ? (
                      sortAsc ? <ArrowUp className="h-3 w-3 text-[#00E56A]" /> : <ArrowDown className="h-3 w-3 text-[#00E56A]" />
                    ) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                  </div>
                </th>

                <th className="py-3 px-3 cursor-default">Señal</th>
                <th className="py-3 px-4 text-right cursor-default">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {processedAssets.map((asset, index) => {
                const dayChange = asset.day_change_pct ?? 0;
                const isDayPos = dayChange >= 0;

                const score = asset.hybrid_score;
                const scoreColor =
                  score >= 80 ? 'text-[#00E56A]' :
                  score >= 65 ? 'text-[#00E56A]/80' :
                  score >= 45 ? 'text-[#8E8E93]' : 'text-[#FF3B30]';

                const signalBadge =
                  asset.signal === 'COMPRA FUERTE' ? 'bg-[#00E56A]/15 text-[#00E56A] border-[#00E56A]/30' :
                  asset.signal === 'ACUMULAR' ? 'bg-[#00E56A]/10 text-[#00E56A] border-[#00E56A]/20' :
                  asset.signal === 'MANTENER' ? 'bg-white/5 text-[#8E8E93] border-white/10' :
                  'bg-[#FF3B30]/15 text-[#FF3B30] border-[#FF3B30]/30';

                const initials = asset.ticker_usd.slice(0, 2);

                return (
                  <tr 
                    key={asset.ticker_ba} 
                    className="hover:bg-white/[0.03] transition-colors cursor-pointer"
                    onClick={() => onSelectAsset(asset.ticker_ba)}
                  >
                    {/* Rank y Ticker con Avatar */}
                    <td className="py-3.5 px-4 sticky left-0 bg-[#141414] z-10 shadow-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs text-[#8E8E93] w-4">{index + 1}</span>
                        <div className="h-8 w-8 rounded-xl bg-[#00E56A]/10 border border-[#00E56A]/20 text-[#00E56A] font-mono font-bold flex items-center justify-center text-xs shrink-0">
                          {initials}
                        </div>
                        <div>
                          <div className="font-bold text-white text-sm hover:text-[#00E56A] transition-colors">
                            {asset.ticker_ba}
                          </div>
                          <span className="text-[10px] text-[#8E8E93] font-mono">
                            {asset.ticker_usd} ({asset.ratio}:1)
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Empresa y Sector */}
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-white max-w-[180px] truncate" title={asset.company_name}>
                        {asset.company_name}
                      </div>
                      <span className="text-[10px] text-[#8E8E93]">{asset.sector}</span>
                    </td>

                    {/* Región */}
                    <td className="py-3.5 px-3">
                      <span className="inline-block rounded-lg border border-white/10 bg-[#0A0A0A] px-2 py-0.5 text-[10px] text-[#8E8E93]">
                        {asset.region || 'EE.UU.'}
                      </span>
                    </td>

                    {/* Precio USD (Blanco Puro) */}
                    <td className="py-3.5 px-3 font-semibold text-white tabular-nums">
                      ${(asset.price_usd ?? 0).toFixed(2)}
                    </td>

                    {/* Cambio del Día en Píldora Translúcida */}
                    <td className="py-3.5 px-3">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                        isDayPos 
                          ? 'bg-[#00E56A]/15 text-[#00E56A] border border-[#00E56A]/30' 
                          : 'bg-[#FF3B30]/15 text-[#FF3B30] border border-[#FF3B30]/30'
                      }`}>
                        {isDayPos ? '▲' : '▼'} {isDayPos ? '+' : ''}{(dayChange ?? 0).toFixed(2)}%
                      </span>
                    </td>

                    {/* Fair Value Compuesto & Upside */}
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-white tabular-nums">
                        ${typeof asset.composite_fair_value === 'number' ? asset.composite_fair_value.toFixed(2) : '—'}
                      </div>
                      <span className={`text-[10px] font-bold tabular-nums ${
                        (asset.upside_pct ?? 0) >= 0 ? 'text-[#00E56A]' : 'text-[#FF3B30]'
                      }`}>
                        {(asset.upside_pct ?? 0) >= 0 ? '+' : ''}{(asset.upside_pct ?? 0).toFixed(1)}% upside
                      </span>
                    </td>

                    {/* Valuación */}
                    <td className="py-3.5 px-3">
                      <span className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                        asset.valuation_status === 'SUBVALUADO'
                          ? 'bg-[#00E56A]/15 text-[#00E56A] border border-[#00E56A]/30'
                          : asset.valuation_status === 'SOBREVALUADO'
                          ? 'bg-[#FF3B30]/15 text-[#FF3B30] border border-[#FF3B30]/30'
                          : 'bg-white/5 text-[#8E8E93] border border-white/10'
                      }`}>
                        {asset.valuation_status}
                      </span>
                    </td>

                    {/* Score 50/50 */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-bold tabular-nums ${scoreColor}`}>
                          {(score ?? 0).toFixed(0)}
                        </span>
                        <div className="h-1.5 w-14 rounded-full bg-white/10 overflow-hidden">
                          <div 
                            className={`h-full rounded-full ${
                              score >= 80 ? 'bg-[#00E56A]' :
                              score >= 65 ? 'bg-[#00E56A]/80' :
                              score >= 45 ? 'bg-[#8E8E93]' : 'bg-[#FF3B30]'
                            }`}
                            style={{ width: `${Math.min(100, score)}%` }}
                          />
                        </div>
                      </div>
                      <div className="text-[10px] text-[#8E8E93] tabular-nums">
                        F: {asset.fundamental_pts} | T: {asset.technical_pts}
                      </div>
                    </td>

                    {/* Señal */}
                    <td className="py-3.5 px-3">
                      <span className={`inline-block rounded-lg border px-2 py-0.5 text-[10px] font-bold ${signalBadge}`}>
                        {asset.signal}
                      </span>
                    </td>

                    {/* Acción */}
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAsset(asset.ticker_ba);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-white/5 bg-[#1E1E1E] hover:bg-white/10 hover:text-white px-2.5 py-1 text-[11px] font-semibold text-[#8E8E93] transition-all shadow-sm"
                      >
                        <span>Analizar</span>
                        <ArrowUpRight className="h-3 w-3 text-[#00E56A]" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
