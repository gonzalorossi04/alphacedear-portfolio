// src/components/common/TradingViewChart.tsx
import React, { useEffect, useRef, useState } from 'react';
import { Candle } from '../../types';
import { createChart, IChartApi, Time } from 'lightweight-charts';
import { BarChart2, Maximize2, RefreshCw, ExternalLink } from 'lucide-react';

interface TradingViewChartProps {
  candles: Candle[];
  ticker: string; // Ticker USD (ej. NVDA, AAPL, SPY) o ticker BA
  exchange?: string;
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
  exchange,
  height = 500,
}) => {
  const containerId = useRef(`tv_chart_container_${Math.random().toString(36).substring(2, 9)}`).current;
  const [tvLoaded, setTvLoaded] = useState(false);
  const [useWidget, setUseWidget] = useState(true);
  const lightweightContainerRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<IChartApi | null>(null);

  const cleanSymbol = ticker.replace(/\.BA$/i, '').trim().toUpperCase();

  // 1. Cargar script oficial de TradingView tv.js de forma perezosa solo al montar este componente (pestaña 360°)
  useEffect(() => {
    if (window.TradingView) {
      setTvLoaded(true);
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>('script[src="https://s3.tradingview.com/tv.js"]');
    if (existingScript) {
      const handleLoad = () => setTvLoaded(true);
      existingScript.addEventListener('load', handleLoad);
      return () => existingScript.removeEventListener('load', handleLoad);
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
          theme: 'light',
          style: '1',
          locale: 'es',
          toolbar_bg: '#FFFFFF',
          enable_publishing: false,
          allow_symbol_change: true,
          hide_side_toolbar: false,      // BARRA LATERAL IZQUIERDA DE DIBUJO HABILITADA
          hide_top_toolbar: false,       // BARRA SUPERIOR (1D, 1S, Indicadores)
          withdateranges: true,          // BOTONES DE RANGO (1D, 5D, 1M, 3M, 6M, YTD, 1Y, 5Y, ALL)
          save_image: true,
          hide_volume: true,             // OCULTAR VOLUMEN
          container_id: containerId,
          studies: [
            'MAExp@tv-basicstudies',
            'MAExp@tv-basicstudies',
            'MAExp@tv-basicstudies',
          ],
          studies_overrides: {
            "moving average exponential.length": 21,
          },
        });
      } catch (err) {
        console.error('Error instanciando TradingView widget:', err);
        setUseWidget(false);
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [tvLoaded, useWidget, cleanSymbol, containerId]);

  // 3. Fallback: Lightweight Charts local si el usuario prefiere o si falla el widget (con 3 EMAs: 21, 52, 200)
  useEffect(() => {
    if (useWidget || !lightweightContainerRef.current || candles.length === 0) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.remove();
    }

    const chart = createChart(lightweightContainerRef.current, {
      width: lightweightContainerRef.current.clientWidth,
      height: height,
      layout: {
        background: { color: '#F7F8FA' },
        textColor: '#64748B',
        fontSize: 12,
        fontFamily: 'Inter, sans-serif',
      },
      grid: {
        vertLines: { color: '#E6E9EF' },
        horzLines: { color: '#E6E9EF' },
      },
      rightPriceScale: {
        borderColor: '#D8DEE6',
      },
      timeScale: {
        borderColor: '#D8DEE6',
        timeVisible: true,
      },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#059669',
      downColor: '#E11D48',
      borderVisible: false,
      wickUpColor: '#059669',
      wickDownColor: '#E11D48',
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

    // Función auxiliar para calcular Media Móvil Exponencial (EMA)
    const calcEMA = (data: Candle[], period: number) => {
      const k = 2 / (period + 1);
      const res: Array<{ time: Time; value: number }> = [];
      let ema = 0;
      data.forEach((d, idx) => {
        if (idx === 0) {
          ema = d.close;
        } else {
          ema = d.close * k + ema * (1 - k);
        }
        if (idx >= period - 1) {
          res.push({ time: d.time as Time, value: Number(ema.toFixed(2)) });
        }
      });
      return res;
    };

    // Agregar las 3 EMAs requeridas: 21 (Azul), 52 (Ámbar), 200 (Púrpura)
    const ema21 = chart.addLineSeries({ color: '#2563EB', lineWidth: 1, title: 'EMA 21' });
    ema21.setData(calcEMA(candles, 21));

    const ema52 = chart.addLineSeries({ color: '#D97706', lineWidth: 1, title: 'EMA 52' });
    ema52.setData(calcEMA(candles, 52));

    const ema200 = chart.addLineSeries({ color: '#7C3AED', lineWidth: 2, title: 'EMA 200' });
    ema200.setData(calcEMA(candles, 200));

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
    <div className="relative w-full rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] font-sans">
      {/* Barra de cabecera con control de modo */}
      <div className="flex items-center justify-between border-b border-[#D8DEE6] px-4 py-3 bg-[#EDEFF4]">
        <div className="flex items-center gap-2">
          <BarChart2 className="h-4 w-4 text-[#0052FF]" />
          <span className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider">
            {cleanSymbol}
          </span>
        </div>

        <a
          href={`https://es.tradingview.com/chart/?symbol=${exchange ? `${exchange}:${cleanSymbol}` : cleanSymbol}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] hover:bg-[#EDEFF4] px-3 py-1.5 text-xs font-extrabold text-[#0F172A] hover:text-[#0052FF] transition-all shadow-sm"
          title="Abrir gráfico interactivo completo en TradingView"
        >
          <span>Abrir en mi TradingView</span>
          <ExternalLink className="h-3.5 w-3.5 text-[#0052FF]" />
        </a>
      </div>

      {/* Contenedor del gráfico */}
      <div style={{ height: `${height}px` }} className="w-full relative bg-[#F7F8FA]">
        {useWidget ? (
          <div id={containerId} style={{ height: '100%', width: '100%' }} />
        ) : (
          <div ref={lightweightContainerRef} style={{ height: '100%', width: '100%' }} />
        )}
      </div>
    </div>
  );
};
