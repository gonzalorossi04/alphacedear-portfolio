// src/App.tsx
import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Header } from './components/Header';
import { PortfolioTab } from './components/tabs/PortfolioTab';
import { ScreenerTab } from './components/tabs/ScreenerTab';
import { DeepDiveTab } from './components/tabs/DeepDiveTab';
import { SwingTab } from './components/tabs/SwingTab';
import { 
  fetchPortfolio, 
  fetchScreener, 
  fetchSwing, 
  uploadPortfolioCsv, 
  checkHealth 
} from './services/api';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PortfolioResponse, ScreenerResponse, SwingResponse } from './types';
import { useAppStore } from './store/useAppStore';

import { PinGate } from './components/PinGate';
import { Briefcase, BarChart2, Cpu, TrendingUp } from 'lucide-react';

export const App: React.FC = () => {
  const queryClient = useQueryClient();

  // Estado global persistido con Zustand + LocalStorage
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const selectedTicker = useAppStore((s) => s.selectedTicker);
  const setSelectedTicker = useAppStore((s) => s.setSelectedTicker);
  const selectedPortfolioId = useAppStore((s) => s.selectedPortfolioId);
  const setSelectedPortfolioId = useAppStore((s) => s.setSelectedPortfolioId);

  // Estados de notificación y refresco
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  // 1. Consulta React Query: Health Check
  const { data: healthData } = useQuery({
    queryKey: ['health'],
    queryFn: checkHealth,
    refetchInterval: 15000,
  });
  const backendOnline = healthData?.status === 'online';

  // 2. Consulta React Query: Portafolio en Vivo (5s Polling / staleTime 0)
  const {
    data: portfolio = null,
    isLoading: loadingPortfolio,
  } = useQuery<PortfolioResponse | null>({
    queryKey: ['portfolio', selectedPortfolioId],
    queryFn: () => fetchPortfolio(selectedPortfolioId, false),
    refetchInterval: 5000, // Tick-by-tick live quotes cada 5 segundos
    staleTime: 0,
  });

  // 3. Consulta React Query: Screener Cuantitativo 50/50
  const {
    data: screener = null,
    isLoading: loadingScreener,
  } = useQuery<ScreenerResponse | null>({
    queryKey: ['screener'],
    queryFn: () => fetchScreener(false),
    staleTime: 30000,
    refetchInterval: 30000,
  });

  // 4. Consulta React Query: Swing Scanner SMC
  const {
    data: swing = null,
    isLoading: loadingSwing,
  } = useQuery<SwingResponse | null>({
    queryKey: ['swing'],
    queryFn: () => fetchSwing(false),
    staleTime: 60000,
    refetchInterval: 60000,
  });

  // Refresco manual forzado desde el Header
  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['portfolio'] }),
        queryClient.invalidateQueries({ queryKey: ['screener'] }),
        queryClient.invalidateQueries({ queryKey: ['swing'] }),
      ]);
      showToast('¡Datos actualizados en tiempo real!');
    } catch {
      showToast('Error al actualizar datos', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Carga de archivo CSV
  const handleUploadCsv = async (file: File) => {
    try {
      const updated = await uploadPortfolioCsv(file, selectedPortfolioId, 'replace');
      queryClient.setQueryData(['portfolio', selectedPortfolioId], updated);
      queryClient.invalidateQueries({ queryKey: ['portfolio'] });
      queryClient.invalidateQueries({ queryKey: ['screener'] });
      showToast(`Archivo ${file.name} procesado correctamente`);
    } catch (err: any) {
      showToast(err.message || 'Error subiendo CSV', 'error');
    }
  };

  // Recargar portafolio específico forzando refresh
  const handleReloadPortfolio = async () => {
    try {
      const updated = await fetchPortfolio(selectedPortfolioId, true);
      queryClient.setQueryData(['portfolio', selectedPortfolioId], updated);
      queryClient.invalidateQueries({ queryKey: ['portfolio', selectedPortfolioId] });
      queryClient.invalidateQueries({ queryKey: ['performance', selectedPortfolioId] });
      showToast('Portafolio actualizado');
    } catch (err: any) {
      showToast('Error recargando portafolio', 'error');
    }
  };

  // Navegar a Deep Dive para un activo específico
  const handleSelectAsset = (ticker: string) => {
    setSelectedTicker(ticker);
    setActiveTab('deepdive');
  };

  // Lista de tickers disponibles para el selector de Deep Dive
  const availableTickers = (screener?.assets || []).map((a) => ({
    ticker_ba: a.ticker_ba,
    ticker_usd: a.ticker_usd,
    name: a.company_name,
  }));

  const medianCcl = portfolio?.kpi?.median_ccl || screener?.median_ccl || 1619.0;
  const dolarOficial = portfolio?.kpi?.dolar_oficial || 1535.0;

  const mobileTabs = [
    { id: 'portfolio', label: 'Portfolio', icon: Briefcase },
    { id: 'screener', label: 'Ranking', icon: BarChart2 },
    { id: 'deepdive', label: '360°', icon: Cpu },
    { id: 'swing', label: 'Swing', icon: TrendingUp },
  ] as const;

  return (
    <ErrorBoundary>
      <PinGate>
        <ErrorBoundary>
          <div className="min-h-screen bg-[#0B0E14] text-[#F8FAFC] flex flex-col font-sans">
          {/* Toast Notification */}
          {notification && (
            <div
              className={`fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-50 rounded-xl px-4 py-3 font-mono text-xs shadow-2xl transition-all border ${
                notification.type === 'success'
                  ? 'bg-[#089981]/20 border-[#089981]/50 text-[#089981]'
                  : 'bg-[#F23645]/20 border-[#F23645]/50 text-[#F23645]'
              }`}
            >
              {notification.message}
            </div>
          )}

          {/* Header Sticky */}
          <Header
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            medianCcl={medianCcl}
            backendOnline={backendOnline}
            isRefreshing={isRefreshing}
            onRefresh={handleManualRefresh}
          />

          {/* Contenido Principal por Pestañas */}
          <main className="flex-1 max-w-[1600px] w-full mx-auto pb-24 md:pb-12">
            {activeTab === 'portfolio' && (
              <PortfolioTab
                data={portfolio}
                loading={loadingPortfolio}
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
                loading={loadingScreener}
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
                loading={loadingSwing}
                onSelectAsset={handleSelectAsset}
              />
            )}
          </main>

          {/* Barra de Navegación Inferior Fija para Móviles (Bottom Tab Bar) */}
          <nav className="fixed bottom-0 left-0 right-0 z-50 bg-[#0B0E14]/95 backdrop-blur-md border-t border-white/10 pb-safe md:hidden px-2 py-1.5 flex items-center justify-around shadow-2xl">
            {mobileTabs.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex flex-col items-center justify-center flex-1 py-1 px-1 rounded-xl transition-all touch-manipulation ${
                    isActive
                      ? 'text-[#2962FF]'
                      : 'text-[#64748B] hover:text-slate-300'
                  }`}
                >
                  <div className={`p-1 rounded-lg ${isActive ? 'bg-[#2962FF]/15' : ''}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`text-[10px] mt-0.5 font-medium ${isActive ? 'font-bold text-white' : ''}`}>
                    {t.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Footer Minimalista Terminal (Oculto en móvil para no interferir) */}
          <footer className="hidden md:block border-t border-white/[0.06] bg-[#0E121A] px-6 py-4 text-center font-mono text-[11px] text-[#64748B]">
            AlphaCEDEAR Pro Terminal • Portafolios Bimoneda (ARS / USD CCL) • Precios en tiempo real
          </footer>
        </div>
        </ErrorBoundary>
      </PinGate>
    </ErrorBoundary>
  );
};
