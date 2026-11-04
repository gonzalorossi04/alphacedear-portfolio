// src/App.tsx
import React, { useEffect, useCallback, useMemo } from 'react';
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

import { PinGate } from './components/PinGate';
import { Briefcase, BookOpen, Cpu, Bot, Wallet } from 'lucide-react';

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
    for (const th of screener?.theses || []) {
      if (!map.has(th.ticker_usd)) {
        map.set(th.ticker_usd, {
          ticker_ba: th.ticker_ba,
          ticker_usd: th.ticker_usd,
          name: th.company_name,
        });
      }
    }
    return Array.from(map.values());
  }, [authorizedCedears, screener?.assets, screener?.theses]);

  const medianCcl = portfolio?.kpi?.median_ccl || screener?.median_ccl || 1615.0;
  const dolarOficial = portfolio?.kpi?.dolar_oficial_bna || portfolio?.kpi?.dolar_oficial || 1535.0;

  const mobileTabs = [
    { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
    { id: 'screener', label: 'Tesis', icon: BookOpen },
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

            {/* Header Sticky */}
            <Header
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              medianCcl={medianCcl}
              dolarOficial={dolarOficial}
              backendOnline={backendOnline}
            />

            {/* Contenido Principal por Pestañas */}
            <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-24 md:pb-12 overflow-x-hidden">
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
