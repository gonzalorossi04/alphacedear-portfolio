// src/components/common/TradingViewChart.tsx
import React, { useEffect, useRef, useState } from 'react';
import { Candle } from '../../types';
import { createChart, IChartApi, Time } from 'lightweight-charts';
import { BarChart2, Maximize2, RefreshCw } from 'lucide-react';

interface TradingViewChartProps {
  candles: Candle[];
  ticker: string; // Ticker USD (ej. NVDA, AAPL, SPY) o ticker BA
  height?: number;
}

declare global {
  interface Window {
    TradingView: any;
  }
}

export const TradingViewChart: React.FC<TradingViewChartProps> = ({
  candles,
  ticker,
  height = 500,
}) => {
  const containerId = useRef(`tv_chart_container_${Math.random().toString(36).substring(2, 9)}`).current;
  const [tvLoaded, setTvLoaded] = useState(false);
  const [useWidget, setUseWidget] = useState(true);
  const lightweightContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);

  const cleanSymbol = ticker.replace('.BA', '').toUpperCase();

  // 1. Cargar script oficial de TradingView tv.js
  useEffect(() => {
    if (window.TradingView) {
      setTvLoaded(true);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/tv.js';
    script.async = true;
    script.onload = () => setTvLoaded(true);
    script.onerror = () => {
      console.warn('TradingView tv.js no disponible, usando fallback Lightweight Charts.');
      setUseWidget(false);
    };
    document.head.appendChild(script);
  }, []);

  // 2. Inicializar Widget Oficial Avanzado de TradingView cuando tv.js esté disponible
  useEffect(() => {
    if (!tvLoaded || !useWidget) return;

    const timer = setTimeout(() => {
      const containerEl = document.getElementById(containerId);
      if (!containerEl || !window.TradingView) return;

      containerEl.innerHTML = '';

      try {
        new window.TradingView.widget({
          autosize: true,
          symbol: cleanSymbol,
          interval: 'D',
          timezone: 'America/Argentina/Buenos_Aires',
          theme: 'dark',
          style: '1',
          locale: 'es',
          toolbar_bg: '#1E222D',
          enable_publishing: false,
          allow_symbol_change: true,
          hide_side_toolbar: false,      // BARRA LATERAL IZQUIERDA DE DIBUJO HABILITADA
          hide_top_toolbar: false,       // BARRA SUPERIOR (1D, 1S, Indicadores)
          withdateranges: true,          // BOTONES DE RANGO (1D, 5D, 1M, 3M, 6M, YTD, 1Y, 5Y, ALL)
          save_image: true,
          container_id: containerId,
          studies: [
            'MASimple@tv-basicstudies',
            'RSI@tv-basicstudies'
          ],
        });
      } catch (err) {
        console.error('Error instanciando TradingView widget:', err);
        setUseWidget(false);
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [tvLoaded, useWidget, cleanSymbol, containerId]);

  // 3. Fallback: Lightweight Charts local si el usuario prefiere o si falla el widget
  useEffect(() => {
    if (useWidget || !lightweightContainerRef.current || candles.length === 0) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
    }

    const chart = createChart(lightweightContainerRef.current, {
      width: lightweightContainerRef.current.clientWidth,
      height: height,
      layout: {
        background: { color: '#131722' },
        textColor: '#D1D4DC',
        fontSize: 12,
        fontFamily: 'Inter, sans-serif',
      },
      grid: {
        vertLines: { color: '#2A2E39' },
        horzLines: { color: '#2A2E39' },
      },
      rightPriceScale: {
        borderColor: '#2A2E39',
      },
      timeScale: {
        borderColor: '#2A2E39',
        timeVisible: true,
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#089981',
      downColor: '#F23645',
      borderVisible: false,
      wickUpColor: '#089981',
      wickDownColor: '#F23645',
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    chartInstanceRef.current = chart;

    const handleResize = () => {
      if (lightweightContainerRef.current && chartInstanceRef.current) {
        chartInstanceRef.current.applyOptions({
          width: lightweightContainerRef.current.clientWidth,
        });
      }
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartInstanceRef.current) chartInstanceRef.current.remove();
    };
  }, [useWidget, candles, height]);

  return (
    <div className="relative w-full rounded-xl border border-[#2A2E39] bg-[#1E222D] overflow-hidden shadow-sm">
      {/* Barra de cabecera con control de modo */}
      <div className="flex items-center justify-between border-b border-[#2A2E39] px-4 py-2.5 bg-[#131722]/80">
        <div className="flex items-center gap-2">
          <BarChart2 className="h-4 w-4 text-[#2962FF]" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">
            {cleanSymbol} • Gráfico Interactivo TradingView
          </span>
          <span className="text-[10px] text-[#787B86] border border-[#2A2E39] px-1.5 py-0.5 rounded">
            Herramientas de dibujo + 1D/1S + 5 Años
          </span>
        </div>

        <button
          onClick={() => setUseWidget(!useWidget)}
          className="text-[11px] font-semibold text-[#787B86] hover:text-[#2962FF] transition-colors"
        >
          {useWidget ? 'Cambiar a Gráfico Local (yfinance)' : 'Cambiar a TradingView Avanzado'}
        </button>
      </div>

      {/* Contenedor del gráfico */}
      <div style={{ height: `${height}px` }} className="w-full relative bg-[#131722]">
        {useWidget ? (
          <div id={containerId} style={{ height: '100%', width: '100%' }} />
        ) : (
          <div ref={lightweightContainerRef} style={{ height: '100%', width: '100%' }} />
        )}
      </div>
    </div>
  );
};
