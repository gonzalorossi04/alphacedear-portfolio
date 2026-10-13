// src/store/useAppStore.ts
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type TabType = 'portfolio' | 'screener' | 'deepdive' | 'swing';
export type CurrencyType = 'ARS' | 'USD';
export type Timeframe = '1D' | '1M' | '6M' | 'YTD' | '1Y' | 'ALL';
export type RendimientoView = 'Todo' | '2026' | '2025' | '2024' | 'year';
export type CompareMode = 'solo' | 'spy' | 'qqq' | 'todos';

interface AppState {
  // Pestaña y Navegación
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;

  // Portafolios y Monedas
  selectedPortfolioId: string;
  setSelectedPortfolioId: (id: string) => void;
  currency: CurrencyType;
  setCurrency: (currency: CurrencyType) => void;

  // Gráficos y Métricas de Rendimiento
  timeframe: Timeframe;
  setTimeframe: (timeframe: Timeframe) => void;
  rendimientoView: RendimientoView;
  setRendimientoView: (view: RendimientoView) => void;
  compareMode: CompareMode;
  setCompareMode: (mode: CompareMode) => void;

  // Activo Seleccionado para Análisis Deep Dive 360°
  selectedTicker: string;
  setSelectedTicker: (ticker: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      // Valores por defecto
      activeTab: 'portfolio',
      setActiveTab: (activeTab) => set({ activeTab }),

      selectedPortfolioId: 'portfolio_1',
      setSelectedPortfolioId: (selectedPortfolioId) => set({ selectedPortfolioId }),

      currency: 'ARS',
      setCurrency: (currency) => set({ currency }),

      timeframe: 'YTD',
      setTimeframe: (timeframe) => set({ timeframe }),

      rendimientoView: 'Todo',
      setRendimientoView: (rendimientoView) => set({ rendimientoView }),

      compareMode: 'todos',
      setCompareMode: (compareMode) => set({ compareMode }),

      selectedTicker: 'NVDA',
      setSelectedTicker: (selectedTicker) => set({ selectedTicker }),
    }),
    {
      name: 'alphacedear-app-store',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
