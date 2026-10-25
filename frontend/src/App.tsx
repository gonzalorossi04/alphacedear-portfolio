// src/App.tsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Header } from './components/Header';
import { PortfolioTab } from './components/tabs/PortfolioTab';
import { ScreenerTab } from './components/tabs/ScreenerTab';
import { DeepDiveTab } from './components/tabs/DeepDiveTab';
import { SwingTab } from './components/tabs/SwingTab';
import { FinanceTab } from './components/tabs/FinanceTab';
import {
  fetchPortfolio,
  fetchScreener,
  fetchSwing,
  fetchMarketSummary,
  fetchCedearCatalog,
  uploadPortfolioCsv,
  checkHealth,
} from './services/api';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PortfolioResponse, ScreenerResponse, SwingResponse } from './types';
import { useAppStore } from './store/useAppStore';
import { usePageVisibility } from './utils/usePageVisibility';
import { CEDEAR_UNIVERSE, CedearCatalogItem } from './utils/cedearUniverse';
import { evaluateMarketHoliday } from './utils/marketHolidays';
import { StockLogo } from './components/common/StockLogo';

import { PinGate } from './components/PinGate';
import { Briefcase, BarChart2, Cpu, Bot, Wallet, Search, X, CornerDownLeft } from 'lucide-react';

export const App: React.FC = () => {
  const queryClient = useQueryClient();

  // Smart Polling (Page Visibility API): pausar polling en oculto y refrescar al volver a visible
  const handleBecomeVisible = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['portfolio'] });
    queryClient.invalidateQueries({ queryKey: ['performance'] });
    queryClient.invalidateQueries({ queryKey: ['market-summary'] });
    queryClient.invalidateQueries({ queryKey: ['screener'] });
    queryClient.invalidateQueries({ queryKey: ['swing'] });
    queryClient.invalidateQueries({ queryKey: ['bot-dashboard'] });
  }, [queryClient]);
  const isPageVisible = usePageVisibility(handleBecomeVisible);

  // Sincronizar ruta a /portfolio de forma limpia sin recargar
  useEffect(() => {
    if (typeof window !== 'undefined' && (window.location.pathname === '/' || window.location.pathname === '')) {
      window.history.replaceState(null, '', '/portfolio');
    }
  }, []);

  // Estado global persistido con Zustand + LocalStorage
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const selectedTicker = useAppStore((s) => s.selectedTicker);
  const setSelectedTicker = useAppStore((s) => s.setSelectedTicker);
  const selectedPortfolioId = useAppStore((s) => s.selectedPortfolioId);
  const setSelectedPortfolioId = useAppStore((s) => s.setSelectedPortfolioId);
  const toastMessage = useAppStore((s) => s.toastMessage);
  const showToast = useAppStore((s) => s.showToast);

  // Buscador Global con Atajo Ctrl + K / Cmd + K
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const globalInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => {
          const next = !prev;
          if (next) {
            setGlobalSearchQuery('');
            setHighlightedIndex(0);
          }
          return next;
        });
      } else if (e.key === 'Escape' && isGlobalSearchOpen) {
        e.preventDefault();
        setIsGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isGlobalSearchOpen]);

  useEffect(() => {
    if (isGlobalSearchOpen) {
      const id = requestAnimationFrame(() => {
        globalInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isGlobalSearchOpen]);

  // 1. Health Check
  const { data: healthData } = useQuery({
    queryKey: ['health'],
    queryFn: checkHealth,
    refetchInterval: isPageVisible ? 15000 : false,
  });
  const backendOnline = healthData?.status === 'online';

  // 1.1 Market Summary (incluye detección de feriados bursátiles en vivo)
  const { data: marketSummary } = useQuery({
    queryKey: ['market-summary'],
    queryFn: fetchMarketSummary,
    refetchInterval: isPageVisible ? 8000 : false,
  });

  // Evaluación instantánea de Feriado Local (BYMA) o Wall Street (NYSE / Nasdaq)
  const holidayStatus = useMemo(() => {
    const localEval = evaluateMarketHoliday();
    if (marketSummary?.holiday) {
      return {
        is_arg_holiday: Boolean(marketSummary.holiday.is_arg_holiday || localEval.is_arg_holiday),
        is_us_holiday: Boolean(marketSummary.holiday.is_us_holiday || localEval.is_us_holiday),
      };
    }
    return {
      is_arg_holiday: localEval.is_arg_holiday,
      is_us_holiday: localEval.is_us_holiday,
    };
  }, [marketSummary?.holiday]);

  // Catálogo remoto de CEDEARs autorizados por BYMA / Comafi
  const { data: catalogResponse } = useQuery({
    queryKey: ['cedear-catalog'],
    queryFn: fetchCedearCatalog,
    staleTime: 1000 * 60 * 60 * 12,
  });
  const remoteCatalog: CedearCatalogItem[] = catalogResponse?.items || [];

  // 2. Portafolio en Vivo (Smart Polling: pausa si la pestaña está oculta)
  const {
    data: portfolio = null,
    isLoading: loadingPortfolio,
  } = useQuery<PortfolioResponse | null>({
    queryKey: ['portfolio', selectedPortfolioId],
    queryFn: () => fetchPortfolio(selectedPortfolioId, false),
    refetchInterval: isPageVisible ? 5000 : false,
    staleTime: 0,
  });

  // 3. Screener 10 Oportunidades
  const {
    data: screener = null,
    isLoading: loadingScreener,
  } = useQuery<ScreenerResponse | null>({
    queryKey: ['screener'],
    queryFn: () => fetchScreener(false),
    staleTime: 30000,
    refetchInterval: isPageVisible ? 30000 : false,
  });

  // 4. Swing Scanner
  const {
    data: swing = null,
    isLoading: loadingSwing,
  } = useQuery<SwingResponse | null>({
    queryKey: ['swing'],
    queryFn: () => fetchSwing(false),
    staleTime: 60000,
    refetchInterval: isPageVisible ? 60000 : false,
  });

  const handleUploadCsv = async (file: File) => {
    try {
      const updated = await uploadPortfolioCsv(file, selectedPortfolioId, 'replace');
      queryClient.setQueryData(['portfolio', selectedPortfolioId], updated);
      queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      queryClient.invalidateQueries({ queryKey: ['performance'] });
      queryClient.invalidateQueries({ queryKey: ['screener'] });
      showToast(`${file.name} procesado con éxito`);
    } catch (err: any) {
      showToast(err.message || 'Error subiendo CSV');
    }
  };

  const handleReloadPortfolio = async () => {
    try {
      const updated = await fetchPortfolio(selectedPortfolioId, true);
      queryClient.setQueryData(['portfolio', selectedPortfolioId], updated);
      queryClient.invalidateQueries({ queryKey: ['portfolio', selectedPortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['performance', selectedPortfolioId] });
      showToast('Portafolio actualizado');
    } catch {
      showToast('Error al recargar portafolio');
    }
  };

  const handleSelectAsset = useCallback(
    (ticker: string) => {
      const cleanUsd = ticker.trim().toUpperCase().replace(/\.BA$/i, '');
      if (!cleanUsd) return;
      setSelectedTicker(cleanUsd);
      setActiveTab('deepdive');
    },
    [setSelectedTicker, setActiveTab]
  );

  // Universo consolidado de CEDEARs autorizados (BYMA / Comafi) con subyacente en NYSE / Nasdaq
  const authorizedCedears = useMemo(() => {
    const map = new Map<string, CedearCatalogItem>();
    for (const c of CEDEAR_UNIVERSE) {
      if (c.ticker_usd && c.ticker_ba) {
        map.set(c.ticker_usd.toUpperCase(), c);
      }
    }
    for (const r of remoteCatalog) {
      if (r.ticker_usd && r.ticker_ba) {
        map.set(r.ticker_usd.toUpperCase(), r);
      }
    }
    return Array.from(map.values());
  }, [remoteCatalog]);

  const availableTickers = useMemo(() => {
    const map = new Map<string, { ticker_ba: string; ticker_usd: string; name: string }>();
    for (const c of authorizedCedears) {
      map.set(c.ticker_usd, {
        ticker_ba: c.ticker_ba,
        ticker_usd: c.ticker_usd,
        name: c.name,
      });
    }
    for (const a of screener?.assets || []) {
      if (!map.has(a.ticker_usd)) {
        map.set(a.ticker_usd, {
          ticker_ba: a.ticker_ba,
          ticker_usd: a.ticker_usd,
          name: a.company_name,
        });
      }
    }
    return Array.from(map.values());
  }, [authorizedCedears, screener?.assets]);

  const globalSearchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toUpperCase().replace(/\.BA$/i, '');
    if (!q) {
      return authorizedCedears.slice(0, 8);
    }
    const exact: CedearCatalogItem[] = [];
    const starts: CedearCatalogItem[] = [];
    const contains: CedearCatalogItem[] = [];

    for (const item of authorizedCedears) {
      const usd = item.ticker_usd.toUpperCase();
      const ba = item.ticker_ba.toUpperCase().replace(/\.BA$/i, '');
      const name = item.name.toUpperCase();
      if (usd === q || ba === q) {
        exact.push(item);
      } else if (usd.startsWith(q) || ba.startsWith(q)) {
        starts.push(item);
      } else if (usd.includes(q) || name.includes(q)) {
        contains.push(item);
      }
    }
    return [...exact, ...starts, ...contains].slice(0, 8);
  }, [globalSearchQuery, authorizedCedears]);

  const handleGlobalSelect = (item: CedearCatalogItem) => {
    setIsGlobalSearchOpen(false);
    setGlobalSearchQuery('');
    handleSelectAsset(item.ticker_usd);
  };

  const medianCcl = portfolio?.kpi?.median_ccl || screener?.median_ccl || 1615.0;
  const dolarOficial = portfolio?.kpi?.dolar_oficial_bna || portfolio?.kpi?.dolar_oficial || 1535.0;

  const mobileTabs = [
    { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
    { id: 'screener', label: 'Oportunidades', icon: BarChart2 },
    { id: 'deepdive', label: '360°', icon: Cpu },
    { id: 'swing', label: 'Trading', icon: Bot },
    { id: 'finance', label: 'Finanzas', icon: Wallet },
  ] as const;

  const showHolidayBanner = holidayStatus.is_arg_holiday || holidayStatus.is_us_holiday;

  return (
    <ErrorBoundary>
      <PinGate>
        <ErrorBoundary>
          <div className="min-h-screen bg-[#E6E9EF] text-[#0F172A] flex flex-col font-sans overflow-x-hidden">
            {/* Banner Ultra Sutil de Feriado Bursátil (Argentina / Wall Street) */}
            {showHolidayBanner && (
              <div className="bg-[#F7F8FA]/70 backdrop-blur-md border border-[#D8DEE6]/60 text-xs text-[#64748B] py-1 px-4 text-center tracking-tight flex items-center justify-center gap-2 mb-2 flex-wrap">
                {holidayStatus.is_arg_holiday && (
                  <span>🏛️ Feriado local en Argentina • Mercado BYMA sin operaciones</span>
                )}
                {holidayStatus.is_arg_holiday && holidayStatus.is_us_holiday && (
                  <span className="text-[#CBD5E1]">•</span>
                )}
                {holidayStatus.is_us_holiday && (
                  <span>🗽 Feriado en Wall Street • Mercados de EE.UU. cerrados</span>
                )}
              </div>
            )}

            {/* Sistema de Toasts Minimalistas (2,5s abajo al centro) */}
            {toastMessage && (
              <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[80] bg-[#0F172A] text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg pointer-events-none whitespace-nowrap">
                {toastMessage}
              </div>
            )}

            {/* Modal Buscador Global de CEDEARs (Ctrl + K / Cmd + K) */}
            {isGlobalSearchOpen && (
              <div
                className="fixed inset-0 z-[75] flex items-start sm:items-center justify-center bg-[#0F172A]/35 backdrop-blur-sm p-4 pt-16 sm:pt-4"
                onClick={() => setIsGlobalSearchOpen(false)}
              >
                <div
                  className="w-full max-w-lg rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA]/95 backdrop-blur-md shadow-2xl overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3 border-b border-[#D8DEE6] px-4 py-3.5 bg-white/80">
                    <Search className="w-4 h-4 text-[#0052FF] shrink-0" />
                    <input
                      ref={globalInputRef}
                      type="text"
                      value={globalSearchQuery}
                      onChange={(e) => {
                        setGlobalSearchQuery(e.target.value);
                        setHighlightedIndex(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setHighlightedIndex((prev) =>
                            globalSearchResults.length > 0 ? (prev + 1) % globalSearchResults.length : 0
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedIndex((prev) =>
                            globalSearchResults.length > 0
                              ? (prev - 1 + globalSearchResults.length) % globalSearchResults.length
                              : 0
                          );
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const chosen = globalSearchResults[highlightedIndex] || globalSearchResults[0];
                          if (chosen) {
                            handleGlobalSelect(chosen);
                          } else if (globalSearchQuery.trim()) {
                            setIsGlobalSearchOpen(false);
                            const raw = globalSearchQuery.trim();
                            setGlobalSearchQuery('');
                            handleSelectAsset(raw);
                          }
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setIsGlobalSearchOpen(false);
                        }
                      }}
                      placeholder="Buscar CEDEAR o activo para abrir en 360° (ej. NVDA, IREN, NBIS, MELI)..."
                      className="flex-1 bg-transparent text-sm font-semibold text-[#0F172A] placeholder-[#94A3B8] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setIsGlobalSearchOpen(false)}
                      className="touch-manipulation rounded-lg p-1 text-[#64748B] hover:bg-[#EDEFF4] hover:text-[#0F172A] transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E6E9EF]">
                    {globalSearchResults.length > 0 ? (
                      globalSearchResults.map((item, idx) => {
                        const isSelected = idx === highlightedIndex;
                        return (
                          <button
                            key={item.ticker_ba}
                            type="button"
                            onMouseEnter={() => setHighlightedIndex(idx)}
                            onClick={() => handleGlobalSelect(item)}
                            className={`touch-manipulation w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                              isSelected ? 'bg-[#0052FF]/10' : 'hover:bg-[#EDEFF4]/70'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <StockLogo ticker={item.ticker_usd} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-extrabold text-[#0F172A]">
                                    {item.ticker_usd}
                                  </span>
                                  <span className="rounded-md bg-[#EDEFF4] px-1.5 py-0.5 text-[10px] font-bold text-[#64748B]">
                                    Ratio {item.ratio}:1
                                  </span>
                                </div>
                                <p className="truncate text-xs font-medium text-[#64748B]">
                                  {item.name}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-bold text-[#0052FF]">
                              <span>360°</span>
                              <CornerDownLeft className="w-3.5 h-3.5" />
                            </div>
                          </button>
                        );
                      })
                    ) : (
                      <div className="px-4 py-6 text-center text-xs font-semibold text-[#64748B]">
                        Sin coincidencias en el universo de CEDEARs autorizados.
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between bg-[#EDEFF4]/70 px-4 py-2 text-[11px] font-semibold text-[#64748B] border-t border-[#D8DEE6]">
                    <span>↑↓ Navegar • Enter abrir en 360° (NYSE / Nasdaq USD)</span>
                    <span>Esc cerrar</span>
                  </div>
                </div>
              </div>
            )}

            {/* Header Sticky */}
            <Header
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              medianCcl={medianCcl}
              dolarOficial={dolarOficial}
              backendOnline={backendOnline}
              onOpenGlobalSearch={() => {
                setGlobalSearchQuery('');
                setHighlightedIndex(0);
                setIsGlobalSearchOpen(true);
              }}
            />

            {/* Contenido Principal por Pestañas */}
            <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-12 overflow-x-hidden">
              {activeTab === 'portfolio' && (
                <PortfolioTab
                  data={portfolio}
                  loading={loadingPortfolio && !portfolio}
                  selectedPortfolioId={selectedPortfolioId}
                  onSelectPortfolio={setSelectedPortfolioId}
                  onUploadCsv={handleUploadCsv}
                  onSelectAsset={handleSelectAsset}
                  onReload={handleReloadPortfolio}
                />
              )}

              {activeTab === 'screener' && (
                <ScreenerTab
                  data={screener}
                  loading={loadingScreener && !screener}
                  onSelectAsset={handleSelectAsset}
                />
              )}

              {activeTab === 'deepdive' && (
                <DeepDiveTab
                  initialTicker={selectedTicker}
                  onSelectTicker={setSelectedTicker}
                  availableTickers={availableTickers}
                />
              )}

              {activeTab === 'swing' && (
                <SwingTab
                  data={swing}
                  loading={loadingSwing && !swing}
                  onSelectAsset={handleSelectAsset}
                />
              )}

              {activeTab === 'finance' && (
                <FinanceTab />
              )}
            </main>

            {/* Bottom Tab Bar Móvil (Blanco Mate) */}
            <nav className="fixed bottom-0 left-0 right-0 z-50 bg-[#F7F8FA] border-t border-[#D8DEE6] pb-safe md:hidden px-2 py-1.5 flex items-center justify-around shadow-[0_-2px_10px_-2px_rgba(15,23,42,0.06)]">
              {mobileTabs.map((t) => {
                const Icon = t.icon;
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-2xl transition-all touch-manipulation ${
                      isActive
                        ? 'text-[#0052FF]'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <div className={`p-1.5 rounded-xl transition-all ${isActive ? 'bg-[#0052FF]/10 text-[#0052FF]' : ''}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className={`text-[10px] mt-0.5 ${isActive ? 'font-bold text-[#0052FF]' : 'font-semibold text-[#64748B]'}`}>
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </nav>

            {/* Footer Minimalista */}
            <footer className="hidden md:block border-t border-[#D8DEE6] bg-[#F7F8FA] px-6 py-4 text-center font-sans text-xs font-semibold text-[#64748B]">
              My Portfolio • Terminal de Inversiones Bimoneda
            </footer>
          </div>
        </ErrorBoundary>
      </PinGate>
    </ErrorBoundary>
  );
};
