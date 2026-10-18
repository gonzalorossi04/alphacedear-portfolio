// src/store/useAppStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type TabType = 'portfolio' | 'screener' | 'deepdive' | 'swing' | 'finance';
export type CurrencyType = 'ARS' | 'USD';
export type Timeframe = 'YTD' | 'ALL';
export type RendimientoView = string;
export type CompareMode = 'todos' | 'spy' | 'qqq';

interface AppState {
  // Pestaña y Navegación
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;

  // Portafolios y Monedas
  selectedPortfolioId: string;
  setSelectedPortfolioId: (id: string) => void;
  currency: CurrencyType;
  setCurrency: (currency: CurrencyType) => void;

  // Modo Privacidad ("Ojito")
  isPrivateMode: boolean;
  togglePrivateMode: () => void;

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
      activeTab: 'portfolio',
      setActiveTab: (activeTab) => set({ activeTab }),

      selectedPortfolioId: 'portfolio_1',
      setSelectedPortfolioId: (selectedPortfolioId) => set({ selectedPortfolioId }),

      currency: 'ARS',
      setCurrency: (currency) => set({ currency }),

      isPrivateMode: false,
      togglePrivateMode: () => set((state) => ({ isPrivateMode: !state.isPrivateMode })),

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
      name: 'alphacedear_app_store_v4',
    }
  )
);
