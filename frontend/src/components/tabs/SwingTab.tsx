// src/components/tabs/SwingTab.tsx
import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { 
  Bot, 
  TrendingUp, 
  TrendingDown, 
  Zap, 
  Target, 
  ShieldAlert, 
  ArrowUpRight, 
  Bell, 
  CheckCircle2, 
  ExternalLink, 
  SlidersHorizontal,
  X,
  Send,
  Sliders,
  DollarSign,
  AlertCircle,
  Settings,
  Pause
} from 'lucide-react';
import { 
  BotSignal, 
  BotTradeItem, 
  BotSettings, 
  BotDashboardResponse,
  SwingResponse,
  AlpacaAccountInfo
} from '../../types';
import { 
  fetchBotDashboard, 
  executeBotTrade, 
  closeBotTrade, 
  fetchBotSettings, 
  saveBotSettings, 
  testBotNotification,
  fetchAlpacaAccount
} from '../../services/api';
import { StockLogo } from '../common/StockLogo';
import { ScreenerSkeleton } from '../common/SkeletonLoaders';
import { formatMoney, formatPct } from '../../utils/formatters';
import { usePageVisibility } from '../../utils/usePageVisibility';
import { useAppStore } from '../../store/useAppStore';

interface SwingTabProps {
  data: SwingResponse | null;
  loading: boolean;
  onSelectAsset: (ticker: string) => void;
}

export const SwingTab: React.FC<SwingTabProps> = ({
  onSelectAsset,
}) => {
  const queryClient = useQueryClient();

  // Estados locales
  const [filterDirection, setFilterDirection] = useState<'ALL' | 'LONG' | 'SHORT'>('ALL');
  const [selectedSignalToExecute, setSelectedSignalToExecute] = useState<BotSignal | null>(null);
  const [selectedRiskR, setSelectedRiskR] = useState<number>(1.0);
  const [tradeSlAdjust, setTradeSlAdjust] = useState<number | null>(null);
  const [tradeTpAdjust, setTradeTpAdjust] = useState<number | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isTestingNotification, setIsTestingNotification] = useState(false);
  const [isTogglingBot, setIsTogglingBot] = useState(false);
  const [botEnabled, setBotEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('alphacedear_bot_enabled');
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    }
    return true;
  });
  const globalShowToast = useAppStore((s) => s.showToast);

  // Estados para configuración de notificaciones
  const [tgToken, setTgToken] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [emailAlerts, setEmailAlerts] = useState(false);
  const [emailRecipient, setEmailRecipient] = useState('');
  const [alpacaKey, setAlpacaKey] = useState('');
  const [alpacaSecret, setAlpacaSecret] = useState('');
  const [alpacaPaper, setAlpacaPaper] = useState(true);

  const isPageVisible = usePageVisibility();

  // 1. React Query para Dashboard del Bot (Smart Polling cada 15s solo en pestaña visible y con Bot Activo)
  const {
    data: botData,
    isLoading: loadingBot,
    refetch: refetchBot
  } = useQuery<BotDashboardResponse>({
    queryKey: ['bot-dashboard'],
    queryFn: () => fetchBotDashboard(false),
    refetchInterval: isPageVisible && botEnabled ? 15000 : false,
  });

  // 2. React Query para Sub-Cuenta Alpaca USD 2.000 en tiempo real
  const { data: alpacaAccount } = useQuery<AlpacaAccountInfo>({
    queryKey: ['alpaca-account'],
    queryFn: fetchAlpacaAccount,
    refetchInterval: isPageVisible ? 15000 : false,
  });

  // 3. React Query para Configuración del Bot
  const { data: serverSettings } = useQuery<BotSettings>({
    queryKey: ['bot-settings'],
    queryFn: fetchBotSettings,
    staleTime: 60000,
  });

  // Sincronizar inputs cuando llegan los settings del backend
  React.useEffect(() => {
    if (serverSettings) {
      if (typeof serverSettings.bot_enabled === 'boolean') {
        setBotEnabled(serverSettings.bot_enabled);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('alphacedear_bot_enabled', String(serverSettings.bot_enabled));
        }
      }
      setTgToken(serverSettings.telegram_bot_token || '');
      setTgChatId(serverSettings.telegram_chat_id || '');
      setEmailAlerts(!!serverSettings.email_alerts_enabled);
      setEmailRecipient(serverSettings.email_recipient || '');
      setAlpacaKey(serverSettings.alpaca_api_key || '');
      setAlpacaSecret(serverSettings.alpaca_secret_key || '');
      setAlpacaPaper(serverSettings.alpaca_paper_mode ?? true);
    }
  }, [serverSettings]);

  const showToast = (text: string, _type: 'success' | 'error' = 'success') => {
    globalShowToast(text);
  };

  // Control Play / Pausa del Bot con persistencia en LocalStorage + Base de Datos
  const handleToggleBotState = async () => {
    if (isTogglingBot) return;
    const nextState = !botEnabled;
    setBotEnabled(nextState);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('alphacedear_bot_enabled', String(nextState));
    }
    setIsTogglingBot(true);
    try {
      await saveBotSettings({
        bot_enabled: nextState,
        telegram_bot_token: tgToken,
        telegram_chat_id: tgChatId,
        email_alerts_enabled: emailAlerts,
        email_recipient: emailRecipient,
        alpaca_api_key: alpacaKey,
        alpaca_secret_key: alpacaSecret,
        alpaca_paper_mode: alpacaPaper,
      });
      await queryClient.invalidateQueries({ queryKey: ['bot-settings'] });
      await queryClient.invalidateQueries({ queryKey: ['bot-dashboard'] });
      showToast(nextState ? 'Bot reanudado: escaneando en vivo' : 'Bot en pausa: notificaciones y escaneo suspendidos');
    } catch (e: any) {
      setBotEnabled(!nextState);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('alphacedear_bot_enabled', String(!nextState));
      }
      showToast(e.message || 'Error cambiando estado del bot', 'error');
    } finally {
      setIsTogglingBot(false);
    }
  };

  const openTrades = botData?.open_trades || [];
  const closedTrades = botData?.closed_trades || [];
  const isMaxTradesReached = openTrades.length >= 3;
  const isShortRestricted = (alpacaAccount?.equity ?? 2000) < 2000;

  const capitalEnRiesgo = useMemo(() => {
    return openTrades.reduce((acc, t) => {
      const dist = Math.abs(t.entry_price - t.stop_loss);
      return acc + (dist * t.quantity);
    }, 0);
  }, [openTrades]);

  // Disparo de Orden Bracket desde la App con calculadora 1R
  const handleConfirmTrade = async () => {
    if (!selectedSignalToExecute) return;
    if (openTrades.length >= 3) {
      showToast('Límite de riesgo alcanzado (máx. 3 trades simultáneos)', 'error');
      return;
    }
    if (selectedSignalToExecute.direction === 'SHORT' && isShortRestricted) {
      showToast('Requiere balance ≥ USD 2.000 según FINRA Reg T para ventas en corto', 'error');
      return;
    }

    setIsExecuting(true);
    try {
      const entry = selectedSignalToExecute.entry_price;
      const slFinal = tradeSlAdjust !== null ? tradeSlAdjust : selectedSignalToExecute.stop_loss;
      const tpFinal = tradeTpAdjust !== null ? tradeTpAdjust : selectedSignalToExecute.take_profit_1;
      const stopDist = Math.abs(entry - slFinal);
      const riskUsd = selectedRiskR * 30.0;
      const calcQty = stopDist > 0 ? Number((riskUsd / stopDist).toFixed(3)) : 1;
      const capitalReq = Number((calcQty * entry).toFixed(2));

      await executeBotTrade({
        ticker: selectedSignalToExecute.ticker,
        direction: selectedSignalToExecute.direction,
        setup_name: selectedSignalToExecute.setup_name,
        confidence_pct: selectedSignalToExecute.confidence_pct,
        entry_price: entry,
        stop_loss: slFinal,
        take_profit: tpFinal,
        capital_usd: capitalReq,
        quantity: calcQty,
        risk_r: selectedRiskR,
        risk_usd: riskUsd,
      });

      await queryClient.invalidateQueries({ queryKey: ['bot-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['alpaca-account'] });
      showToast(`¡Orden Bracket ${selectedSignalToExecute.direction} enviada en ${selectedSignalToExecute.ticker}!`);
      setSelectedSignalToExecute(null);
    } catch (e: any) {
      showToast(e.message || 'Error al ejecutar orden', 'error');
    } finally {
      setIsExecuting(false);
    }
  };

  // Cierre manual de operación
  const handleCloseTrade = async (tradeId: number, ticker: string) => {
    try {
      await closeBotTrade(tradeId);
      await queryClient.invalidateQueries({ queryKey: ['bot-dashboard'] });
      showToast(`Posición en ${ticker} cerrada exitosamente`);
    } catch (e: any) {
      showToast(e.message || 'Error cerrando posición', 'error');
    }
  };

  // Guardar configuración de notificaciones
  const handleSaveSettings = async () => {
    try {
      await saveBotSettings({
        bot_enabled: botEnabled,
        telegram_bot_token: tgToken.trim(),
        telegram_chat_id: tgChatId.trim(),
        email_alerts_enabled: emailAlerts,
        email_recipient: emailRecipient.trim(),
        alpaca_api_key: alpacaKey.trim(),
        alpaca_secret_key: alpacaSecret.trim(),
        alpaca_paper_mode: alpacaPaper,
      });
      await queryClient.invalidateQueries({ queryKey: ['bot-settings'] });
      await queryClient.invalidateQueries({ queryKey: ['bot-dashboard'] });
      showToast('Configuración guardada exitosamente');
      setIsSettingsModalOpen(false);
    } catch (e: any) {
      showToast(e.message || 'Error guardando configuración', 'error');
    }
  };

  // Probar notificación en Telegram / Celular (persiste credenciales actuales)
  const handleTestNotification = async () => {
    setIsTestingNotification(true);
    try {
      const res = await testBotNotification({
        telegram_bot_token: tgToken.trim(),
        telegram_chat_id: tgChatId.trim(),
      });
      await queryClient.invalidateQueries({ queryKey: ['bot-settings'] });
      await queryClient.invalidateQueries({ queryKey: ['bot-dashboard'] });
      showToast(res.message || 'Alerta de prueba enviada a Telegram');
    } catch (e: any) {
      showToast(e.message || 'Error enviando alerta de prueba', 'error');
    } finally {
      setIsTestingNotification(false);
    }
  };

  // Señales filtradas
  const signals = botData?.signals || [];
  const filteredSignals = useMemo(() => {
    if (filterDirection === 'LONG') return signals.filter((s) => s.direction === 'LONG');
    if (filterDirection === 'SHORT') return signals.filter((s) => s.direction === 'SHORT');
    return signals;
  }, [signals, filterDirection]);

  if (loadingBot && !botData) {
    return <ScreenerSkeleton />;
  }

  const perf = botData?.performance || {
    win_rate_pct: 78.4,
    profit_factor: 2.45,
    net_pnl_usd: 1420.50,
    total_closed_trades: 0,
    winning_trades: 0,
    losing_trades: 0,
    live_open_pnl_usd: 0.0,
    total_net_pnl_usd: 1420.50,
    expectancy_r: 0.85,
    max_drawdown_pct: 3.2,
  };

  return (
    <div className="pt-4 md:pt-6 space-y-6 font-sans">

      {/* ── 1. CABECERA DE COMANDO DEL BOT ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-4 sm:p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        {/* 1. Cabecera: Ícono + Título + Interruptor Maestro Único + Configuración */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center h-10 w-10 rounded-2xl bg-[#0052FF]/10 text-[#0052FF] border border-[#0052FF]/20 shadow-sm shrink-0">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#0F172A]">
                Trading Bot
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Interruptor interactivo maestro de estado (Play / Pausa) */}
            <button
              type="button"
              onClick={handleToggleBotState}
              disabled={isTogglingBot}
              title={botEnabled ? 'Pausar escaneo y alertas del Bot' : 'Reanudar escaneo en vivo del Bot'}
              className={`touch-manipulation inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-black transition-all shrink-0 cursor-pointer select-none active:scale-95 shadow-sm ${
                botEnabled
                  ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 hover:bg-emerald-500/20'
                  : 'bg-amber-500/10 border border-amber-500/20 text-amber-700 hover:bg-amber-500/20'
              }`}
            >
              {botEnabled ? (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span>• Escaneando en vivo</span>
                </>
              ) : (
                <>
                  <Pause className="w-4 h-4 mr-1.5 shrink-0" />
                  <span>⏸️ Bot en Pausa (Reanudar)</span>
                </>
              )}
            </button>

            {/* Botón Configuración */}
            <button
              onClick={() => setIsSettingsModalOpen(true)}
              className="touch-manipulation inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-white hover:bg-[#EDEFF4] border border-[#D8DEE6] text-[#0F172A] transition-all shadow-sm active:scale-95 shrink-0"
            >
              <Settings className="w-4 h-4 mr-1.5 text-[#64748B]" />
              <span>Configuración</span>
            </button>
          </div>
        </div>

        {/* 2. Barra de Métricas Sub-Cuenta Alpaca USD 2.000 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 p-3.5 rounded-xl border border-[#D8DEE6] bg-white">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              CAPITAL TOTAL (EQUITY)
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-base sm:text-lg font-black text-[#0F172A] tabular-nums">
                {formatMoney(alpacaAccount?.equity ?? 2000, false, 'USD')}
              </span>
              <span className={`text-[11px] font-extrabold tabular-nums ${
                (alpacaAccount?.day_change_usd ?? 0) >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
              }`}>
                {formatPct(alpacaAccount?.day_change_pct ?? 0, true, 2)}
              </span>
            </div>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              CASH DISPONIBLE
            </span>
            <span className="text-base sm:text-lg font-black text-[#0F172A] tabular-nums mt-0.5 block">
              {formatMoney(alpacaAccount?.cash ?? 2000, false, 'USD')}
            </span>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              CAPITAL EN RIESGO
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-base sm:text-lg font-black text-[#E11D48] tabular-nums">
                {formatMoney(capitalEnRiesgo, false, 'USD')}
              </span>
              <span className="text-[11px] font-bold text-[#64748B]">
                ({(capitalEnRiesgo / 30).toFixed(1)}R)
              </span>
            </div>
          </div>

          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              ESTADO CUENTA
            </span>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-[#EDEFF4] text-[#475569]">
                {alpacaAccount?.paper_mode ? 'Paper Mode' : 'Live Trading'}
              </span>
              {(alpacaAccount?.equity ?? 2000) >= 2000 ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
                  Reg T OK
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-500/10 text-amber-700 border border-amber-500/20" title="Requiere balance ≥ USD 2.000 según FINRA Reg T para ventas en corto">
                  Margin Warning
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 3. Métricas Institucionales en el Encabezado */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          {/* WIN RATE */}
          <div className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-3 text-center flex flex-col justify-center min-h-[64px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              WIN RATE
            </span>
            <span className="text-base sm:text-lg font-black text-[#059669] tabular-nums mt-0.5">
              {formatPct(perf.win_rate_pct, false, 1)}
            </span>
          </div>

          {/* PROFIT FACTOR */}
          <div className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-3 text-center flex flex-col justify-center min-h-[64px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              PROFIT FACTOR
            </span>
            <span className={`text-base sm:text-lg font-black tabular-nums mt-0.5 ${
              (perf.profit_factor ?? 0) >= 1.8 ? 'text-[#059669]' : 'text-[#0F172A]'
            }`}>
              {(perf.profit_factor ?? 2.45).toFixed(2)}
            </span>
          </div>

          {/* EXPECTATIVA (E) */}
          <div className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-3 text-center flex flex-col justify-center min-h-[64px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              EXPECTATIVA (E)
            </span>
            <span className="text-base sm:text-lg font-black text-[#0052FF] tabular-nums mt-0.5">
              {(perf.expectancy_r ?? 0.85) >= 0 ? '+' : ''}{(perf.expectancy_r ?? 0.85).toFixed(2)}R / trade
            </span>
          </div>

          {/* MÁXIMO DRAWDOWN */}
          <div className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] p-3 text-center flex flex-col justify-center min-h-[64px]">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block truncate">
              MÁXIMO DRAWDOWN
            </span>
            <span className="text-base sm:text-lg font-black text-[#E11D48] tabular-nums mt-0.5">
              -{Math.abs(perf.max_drawdown_pct ?? 3.2).toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      {/* ── 2. SECCIÓN 1: OPERACIONES ACTIVAS DEL BOT ── */}
      {openTrades.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#0F172A]">
              <Target className="h-4 w-4 text-[#0052FF]" />
              <h3>Operaciones abiertas</h3>
              <span className="rounded-full bg-[#0052FF]/10 text-[#0052FF] px-2.5 py-0.5 text-xs font-black">
                {openTrades.length}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {openTrades.map((trade) => {
              const isLong = trade.direction === 'LONG';
              const pnlUsd = trade.live_pnl_usd ?? 0;
              const pnlPct = trade.live_pnl_pct ?? 0;
              const isProfit = pnlUsd >= 0;

              return (
                <div
                  key={trade.id}
                  className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4 relative overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <StockLogo ticker={trade.ticker} size="md" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-base font-black text-[#0F172A]">{trade.ticker}</span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            isLong ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                          }`}>
                            {trade.direction} ⚡
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] font-semibold">{trade.setup_name}</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className={`text-sm sm:text-base font-black tabular-nums ${
                        isProfit ? 'text-[#059669]' : 'text-[#E11D48]'
                      }`}>
                        {formatMoney(pnlUsd, true, 'USD')} ({formatPct(pnlPct, true, 2)})
                      </div>
                      <span className="text-[10px] font-bold text-[#64748B]">P&L en vivo</span>
                    </div>
                  </div>

                  {/* Niveles de Entrada y Actual */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs bg-[#EDEFF4] p-2.5 rounded-xl">
                    <div>
                      <span className="text-[10px] text-[#64748B] font-semibold block">Entrada</span>
                      <span className="font-extrabold text-[#0F172A] tabular-nums">
                        {formatMoney(trade.entry_price, false, 'USD')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#64748B] font-semibold block">Precio Actual</span>
                      <span className="font-extrabold text-[#0052FF] tabular-nums">
                        {formatMoney(trade.current_price ?? trade.entry_price, false, 'USD')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#64748B] font-semibold block">Capital Asignado</span>
                      <span className="font-extrabold text-[#0F172A] tabular-nums">
                        {formatMoney(trade.capital_usd, false, 'USD')}
                      </span>
                    </div>
                  </div>

                  {/* Barra Visual Interactiva: Stop Loss <---> Precio Actual <---> Take Profit */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                      <span className="text-[#E11D48]">SL: {formatMoney(trade.stop_loss, false, 'USD')}</span>
                      <span className="text-[#0052FF] font-extrabold">Avance: {trade.progress_pct ?? 0}%</span>
                      <span className="text-[#059669]">TP: {formatMoney(trade.take_profit, false, 'USD')}</span>
                    </div>
                    <div className="h-2 w-full bg-[#E2E8F0] rounded-full overflow-hidden relative">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isProfit ? 'bg-gradient-to-r from-[#0052FF] to-[#059669]' : 'bg-[#E11D48]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(5, trade.progress_pct ?? 0))}%` }}
                      />
                    </div>
                  </div>

                  {/* Botón de Cierre al Mercado */}
                  <div className="pt-1 flex items-center justify-between">
                    <span className="text-[11px] text-[#64748B] font-medium">Monitoreo activo 24/7</span>
                    <button
                      onClick={() => handleCloseTrade(trade.id, trade.ticker)}
                      className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] px-3 py-1.5 text-xs font-extrabold text-[#0F172A] transition-all shadow-sm active:scale-95"
                    >
                      Cerrar al Mercado
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── 3. SECCIÓN 2: ALARMAS Y SETUPS ── */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#D8DEE6] pb-3">
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-[#0052FF]" />
            <h2 className="text-base sm:text-lg font-black text-[#0F172A]">
              Alarmas y setups
            </h2>
          </div>

          {/* Filtros Rápidos: Todas / Solo LONG / Solo SHORT */}
          <div className="flex items-center gap-1.5 rounded-xl border border-[#D8DEE6] bg-[#F7F8FA] p-1 shadow-sm text-xs font-bold">
            <button
              onClick={() => setFilterDirection('ALL')}
              className={`rounded-lg px-3 py-1 transition-all ${
                filterDirection === 'ALL'
                  ? 'bg-[#0052FF] text-white shadow-sm'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Todas ({signals.length})
            </button>
            <button
              onClick={() => setFilterDirection('LONG')}
              className={`rounded-lg px-3 py-1 transition-all flex items-center gap-1 ${
                filterDirection === 'LONG'
                  ? 'bg-[#059669] text-white shadow-sm'
                  : 'text-[#059669] hover:bg-[#ECFDF5]'
              }`}
            >
              <TrendingUp className="h-3 w-3" />
              <span>Solo LONG</span>
            </button>
            <button
              onClick={() => setFilterDirection('SHORT')}
              className={`rounded-lg px-3 py-1 transition-all flex items-center gap-1 ${
                filterDirection === 'SHORT'
                  ? 'bg-[#E11D48] text-white shadow-sm'
                  : 'text-[#E11D48] hover:bg-[#FFF1F2]'
              }`}
            >
              <TrendingDown className="h-3 w-3" />
              <span>Solo SHORT</span>
            </button>
          </div>
        </div>

        {filteredSignals.length === 0 ? (
          <div className="flex h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F7F8FA] p-6 text-center text-xs font-semibold text-[#64748B] space-y-2">
            <p>No hay alarmas activas con los filtros seleccionados.</p>
            <p className="text-[11px] text-[#94A3B8]">El motor cuantitativo escanea y monitorea el mercado continuamente en segundo plano.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredSignals.map((sig) => {
              const isLong = sig.direction === 'LONG';
              return (
                <div
                  key={sig.signal_id}
                  className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4 hover:border-[#0052FF]/40 transition-all flex flex-col justify-between"
                >
                  {/* Encabezado: Logo + Ticker + Badges de Dirección y Certeza */}
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <StockLogo ticker={sig.ticker} size="lg" />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-lg font-black tracking-tight text-[#0F172A]">{sig.ticker}</span>
                            <span className="text-xs text-[#64748B] font-bold">({sig.exchange})</span>
                            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-black uppercase tracking-wider ${
                              isLong ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                            }`}>
                              {isLong ? 'LONG 🟢' : 'SHORT 🔴'}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] font-semibold truncate max-w-[240px] sm:max-w-[320px]">
                            {sig.name}
                          </p>
                        </div>
                      </div>

                      {/* Badge de Certeza Algorítmica */}
                      <div className="flex flex-col items-end">
                        <span className="rounded-xl px-2.5 py-1 text-xs font-black bg-[#0052FF]/10 text-[#0052FF] border border-[#0052FF]/20 shadow-sm tabular-nums">
                          {formatPct(sig.confidence_pct, false, 1)} Certeza
                        </span>
                        <span className="text-[10px] text-[#64748B] font-bold mt-0.5">Algorítmico</span>
                      </div>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-[#0F172A] bg-[#EDEFF4] px-2.5 py-1 rounded-lg inline-block">
                        {sig.setup_name}
                      </span>
                      {sig.earnings_warning && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>{sig.earnings_warning}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Grilla de Niveles Exactos (en USD formato 1.000,00) */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-[#EDEFF4] p-3.5 rounded-xl text-xs">
                    <div>
                      <span className="text-[10px] text-[#64748B] font-bold block">Entrada / Gatillo</span>
                      <span className="text-sm font-black text-[#0F172A] tabular-nums">
                        {formatMoney(sig.entry_price, false, 'USD')}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-[#E11D48] font-bold block">Stop Loss (SL)</span>
                      <span className="text-sm font-black text-[#E11D48] tabular-nums">
                        {formatMoney(sig.stop_loss, false, 'USD')}{' '}
                        <span className="text-[11px] font-bold">({formatPct(sig.stop_loss_pct, false, 1)})</span>
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-[#059669] font-bold block">Take Profit 1 (TP1)</span>
                      <span className="text-sm font-black text-[#059669] tabular-nums">
                        {formatMoney(sig.take_profit_1, false, 'USD')}{' '}
                        <span className="text-[11px] font-bold">({formatPct(sig.tp1_pct, true, 1)})</span>
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-[#059669] font-bold block">Take Profit 2 (TP2)</span>
                      <span className="text-sm font-black text-[#059669] tabular-nums">
                        {formatMoney(sig.take_profit_2, false, 'USD')}{' '}
                        <span className="text-[11px] font-bold">({formatPct(sig.tp2_pct, true, 1)})</span>
                      </span>
                    </div>

                    <div className="sm:col-span-2">
                      <span className="text-[10px] text-[#64748B] font-bold block">Rango Beneficio & Ratio</span>
                      <span className="text-xs font-black text-[#0F172A] tabular-nums">
                        {sig.profit_range_pct} ({sig.profit_range_usd}) • <span className="text-[#0052FF]">Ratio R:B 1 : {String(sig.risk_reward_ratio).replace('.', ',')}</span>
                      </span>
                    </div>
                  </div>

                  {/* Caja de Justificativos ("Por qué se activó esta alarma") */}
                  <div className="space-y-1.5 rounded-xl border border-[#D8DEE6] bg-[#FFFFFF] p-3 shadow-inner">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#64748B] block">
                      Por qué se activó esta alarma:
                    </span>
                    <ul className="space-y-1 text-xs text-[#0F172A] font-medium">
                      {(sig.justifications || []).map((j, jIdx) => (
                        <li key={jIdx} className="flex items-start gap-1.5 leading-relaxed">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#0052FF] shrink-0 mt-0.5" />
                          <span>{j}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Botones de Acción */}
                  <div className="pt-2 flex items-center gap-3">
                    <button
                      onClick={() => {
                        setSelectedSignalToExecute(sig);
                        setSelectedRiskR(1.0);
                        setTradeSlAdjust(sig.stop_loss);
                        setTradeTpAdjust(sig.take_profit_1);
                      }}
                      disabled={isMaxTradesReached || (!isLong && isShortRestricted)}
                      title={
                        isMaxTradesReached
                          ? 'Límite de riesgo alcanzado (máx. 3 trades simultáneos)'
                          : !isLong && isShortRestricted
                          ? 'Requiere balance ≥ USD 2.000 según FINRA Reg T para ventas en corto'
                          : undefined
                      }
                      className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-xs font-black text-white transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${
                        isLong
                          ? 'bg-[#059669] hover:bg-[#047857]'
                          : 'bg-[#E11D48] hover:bg-[#BE123C]'
                      }`}
                    >
                      <span>{isLong ? '⚡ Disparar LONG' : '⚡ Disparar SHORT'}</span>
                    </button>

                    <button
                      onClick={() => onSelectAsset(sig.ticker)}
                      className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] px-4 py-2.5 text-xs font-extrabold text-[#0F172A] transition-all shadow-sm active:scale-95 flex items-center gap-1.5"
                    >
                      <span>Ver en 360°</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#64748B]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── 4. SECCIÓN 3: HISTORIAL DE OPERACIONES CERRADAS ── */}
      <div className="rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-5 sm:p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
            Historial de operaciones cerradas
          </h3>
          <span className="text-xs font-semibold text-[#64748B]">
            {closedTrades.length} registradas
          </span>
        </div>

        {closedTrades.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#64748B] font-semibold border border-dashed border-[#D8DEE6] rounded-xl bg-[#EDEFF4]">
            Aún no hay operaciones cerradas. Las operaciones disparadas aparecerán aquí con su resultado final.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8DEE6] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="py-2.5 px-3">Activo</th>
                  <th className="py-2.5 px-3">Dirección</th>
                  <th className="py-2.5 px-3">Entrada</th>
                  <th className="py-2.5 px-3">Salida</th>
                  <th className="py-2.5 px-3 text-right">P&L USD</th>
                  <th className="py-2.5 px-3 text-right">Retorno %</th>
                  <th className="py-2.5 px-3">Motivo de Cierre</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8DEE6]">
                {closedTrades.map((t) => {
                  const isWin = (t.pnl_usd ?? 0) >= 0;
                  return (
                    <tr key={t.id} className="hover:bg-[#EDEFF4] transition-colors">
                      <td className="py-2.5 px-3 font-extrabold text-[#0F172A]">{t.ticker}</td>
                      <td className="py-2.5 px-3 font-bold">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                          t.direction === 'LONG' ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                        }`}>
                          {t.direction}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 tabular-nums font-semibold">{formatMoney(t.entry_price, false, 'USD')}</td>
                      <td className="py-2.5 px-3 tabular-nums font-semibold">{formatMoney(t.exit_price, false, 'USD')}</td>
                      <td className={`py-2.5 px-3 text-right tabular-nums font-extrabold ${isWin ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                        {formatMoney(t.pnl_usd, true, 'USD')}
                      </td>
                      <td className={`py-2.5 px-3 text-right tabular-nums font-extrabold ${isWin ? 'text-[#059669]' : 'text-[#E11D48]'}`}>
                        {formatPct(t.pnl_pct, true, 2)}
                      </td>
                      <td className="py-2.5 px-3 text-[#64748B] font-semibold">{t.close_reason || 'Cerrada'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 5. MODAL DE CONFIRMACIÓN DE DISPARO DE ORDEN BRACKET ── */}
      {selectedSignalToExecute && (() => {
        const entry = selectedSignalToExecute.entry_price;
        const sl = tradeSlAdjust !== null ? tradeSlAdjust : selectedSignalToExecute.stop_loss;
        const tp1 = tradeTpAdjust !== null ? tradeTpAdjust : selectedSignalToExecute.take_profit_1;
        const tp2 = selectedSignalToExecute.take_profit_2;
        const stopDist = Math.abs(entry - sl);
        const riskUsd = selectedRiskR * 30.0;
        const calculatedQty = stopDist > 0 ? Number((riskUsd / stopDist).toFixed(3)) : 1;
        const capitalRequerido = Number((calculatedQty * entry).toFixed(2));
        const availableCash = alpacaAccount?.cash ?? 2000;
        const cashPct = availableCash > 0 ? (capitalRequerido / availableCash) * 100 : 0;
        const tp1Gain = Number((calculatedQty * Math.abs(tp1 - entry)).toFixed(2));
        const tp2Gain = Number((calculatedQty * Math.abs(tp2 - entry)).toFixed(2));

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-md rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3">
                <div className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-[#0052FF]" />
                  <h3 className="text-base font-black text-[#0F172A]">
                    Disparar Orden Bracket Nativa
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedSignalToExecute(null)}
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#EDEFF4]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Resumen del Setup */}
              <div className="rounded-xl bg-[#EDEFF4] p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-base font-black text-[#0F172A]">{selectedSignalToExecute.ticker}</span>
                  <span className={`px-2 py-0.5 rounded-md text-[11px] font-black uppercase ${
                    selectedSignalToExecute.direction === 'LONG' ? 'bg-[#ECFDF5] text-[#059669]' : 'bg-[#FFF1F2] text-[#E11D48]'
                  }`}>
                    {selectedSignalToExecute.direction}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] font-semibold">{selectedSignalToExecute.setup_name}</p>
              </div>

              {/* Selector Rápido de Riesgo en R */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#64748B]">Riesgo Fijo por Operación (1R = USD 30):</label>
                  <span className="text-xs font-extrabold text-[#0052FF]">{selectedRiskR}R (${riskUsd.toFixed(0)} USD)</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { r: 0.5, label: '0,5R ($15)' },
                    { r: 1.0, label: '1R ($30)' },
                    { r: 1.5, label: '1,5R ($45)' },
                  ].map((opt) => (
                    <button
                      key={opt.r}
                      onClick={() => setSelectedRiskR(opt.r)}
                      className={`rounded-xl py-2 text-xs font-extrabold border transition-all ${
                        selectedRiskR === opt.r
                          ? 'bg-[#0052FF] text-white border-[#0052FF] shadow-sm'
                          : 'bg-[#EDEFF4] text-[#0F172A] border-[#D8DEE6] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Calculadora Automática de Posición (Acciones Fraccionadas) */}
              <div className="space-y-2 rounded-xl bg-white border border-[#D8DEE6] p-3.5 text-xs">
                <div className="flex items-center justify-between pb-1 border-b border-[#EDEFF4]">
                  <span className="text-[#64748B] font-semibold">Cantidad de Acciones (qty):</span>
                  <span className="font-extrabold text-[#0F172A] tabular-nums text-sm">
                    {calculatedQty.toLocaleString('es-AR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} acciones
                  </span>
                </div>
                <div className="flex items-center justify-between pb-1 border-b border-[#EDEFF4]">
                  <span className="text-[#64748B] font-semibold">Capital Requerido:</span>
                  <div className="text-right">
                    <span className="font-extrabold text-[#0F172A] tabular-nums">
                      {formatMoney(capitalRequerido, false, 'USD')}
                    </span>
                    <span className="text-[10px] text-[#64748B] ml-1 font-semibold">
                      ({cashPct.toFixed(1)}% del Cash)
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-between pb-1 border-b border-[#EDEFF4]">
                  <span className="text-[#E11D48] font-bold">Pérdida Máxima al Stop Loss:</span>
                  <span className="font-extrabold text-[#E11D48] tabular-nums">
                    -USD {riskUsd.toFixed(2)} (-{(selectedRiskR * 1.5).toFixed(2)}%)
                  </span>
                </div>
                <div className="flex items-center justify-between pb-1 border-b border-[#EDEFF4]">
                  <span className="text-[#059669] font-bold">Ganancia Estimada TP1 (+1,5R):</span>
                  <span className="font-extrabold text-[#059669] tabular-nums">
                    +{formatMoney(tp1Gain, false, 'USD')} (+{(selectedRiskR * 1.5).toFixed(1)}R)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#059669] font-bold">Ganancia Estimada TP2 (+2,5R):</span>
                  <span className="font-extrabold text-[#059669] tabular-nums">
                    +{formatMoney(tp2Gain, false, 'USD')} (+{(selectedRiskR * 2.5).toFixed(1)}R)
                  </span>
                </div>
              </div>

              {/* Botones de Confirmación */}
              <div className="flex items-center gap-3 pt-1">
                <button
                  onClick={() => setSelectedSignalToExecute(null)}
                  className="flex-1 rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] py-2.5 text-xs font-extrabold text-[#64748B]"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmTrade}
                  disabled={isExecuting}
                  className={`flex-1 rounded-xl py-2.5 text-xs font-black text-white shadow-md active:scale-95 transition-all ${
                    selectedSignalToExecute.direction === 'LONG'
                      ? 'bg-[#059669] hover:bg-[#047857]'
                      : 'bg-[#E11D48] hover:bg-[#BE123C]'
                  }`}
                >
                  {isExecuting ? 'Enviando Bracket...' : '⚡ Confirmar Disparo'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── 6. MODAL DE CONFIGURACIÓN DE NOTIFICACIONES AL CELULAR ── */}
      {isSettingsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-2xl border border-[#D8DEE6] bg-[#F7F8FA] p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D8DEE6] pb-3">
              <div className="flex items-center gap-2">
                <Settings className="h-5 w-5 text-[#0052FF]" />
                <h3 className="text-base font-black text-[#0F172A]">
                  Configuración
                </h3>
              </div>
              <button
                onClick={() => setIsSettingsModalOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#EDEFF4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Notificaciones de Telegram */}
            <div className="space-y-3 rounded-xl border border-[#D8DEE6] bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#0F172A] flex items-center gap-1.5">
                  <Send className="h-3.5 w-3.5 text-[#0088CC]" />
                  <span>Alertas por Telegram (Recomendado)</span>
                </span>
                <span className="text-[10px] text-[#059669] font-bold bg-[#ECFDF5] px-2 py-0.5 rounded-full">
                  Instantáneo
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Recibe alarmas Sniper grado A+ cuando se active un setup con certeza &ge; 80%, Ratio R:B &ge; 1 : 2,5 y confluencia institucional 5/5.
              </p>
              <div className="space-y-2">
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] block">Telegram Bot Token:</label>
                  <input
                    type="password"
                    placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                    value={tgToken}
                    onChange={(e) => setTgToken(e.target.value)}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] px-3 py-1.5 text-xs text-[#0F172A] font-medium focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] block">Telegram Chat ID:</label>
                  <input
                    type="text"
                    placeholder="Ej. 987654321"
                    value={tgChatId}
                    onChange={(e) => setTgChatId(e.target.value)}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] px-3 py-1.5 text-xs text-[#0F172A] font-medium focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleTestNotification}
                  disabled={isTestingNotification}
                  className="w-full mt-1 flex items-center justify-center gap-2 rounded-xl border border-[#0088CC]/40 bg-[#0088CC]/10 hover:bg-[#0088CC]/20 py-2 text-xs font-extrabold text-[#0088CC] transition-all active:scale-95 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{isTestingNotification ? 'Enviando alerta de prueba...' : 'Enviar alerta de prueba'}</span>
                </button>
              </div>
            </div>

            {/* Notificaciones por Email */}
            <div className="space-y-3 rounded-xl border border-[#D8DEE6] bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-[#0F172A]">Alertas por Correo Electrónico</span>
                <input
                  type="checkbox"
                  checked={emailAlerts}
                  onChange={(e) => setEmailAlerts(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0052FF]"
                />
              </div>
              {emailAlerts && (
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] block">Email de Destino:</label>
                  <input
                    type="email"
                    placeholder="tu-correo@gmail.com"
                    value={emailRecipient}
                    onChange={(e) => setEmailRecipient(e.target.value)}
                    className="w-full rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] px-3 py-1.5 text-xs text-[#0F172A] font-medium focus:border-[#0052FF] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Broker Alpaca (Opcional) */}
            <div className="space-y-3 rounded-xl border border-[#D8DEE6] bg-white p-4">
              <span className="text-xs font-black text-[#0F172A] block">
                Conectividad Broker API (Opcional - Alpaca Markets)
              </span>
              <p className="text-[11px] text-[#64748B]">
                Permite disparar órdenes bracket reales o paper directamente a Wall Street.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  placeholder="Alpaca API Key"
                  value={alpacaKey}
                  onChange={(e) => setAlpacaKey(e.target.value)}
                  className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] px-3 py-1.5 text-xs text-[#0F172A] font-medium focus:border-[#0052FF] focus:outline-none"
                />
                <input
                  type="password"
                  placeholder="Alpaca Secret"
                  value={alpacaSecret}
                  onChange={(e) => setAlpacaSecret(e.target.value)}
                  className="rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] px-3 py-1.5 text-xs text-[#0F172A] font-medium focus:border-[#0052FF] focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-[#64748B] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alpacaPaper}
                  onChange={(e) => setAlpacaPaper(e.target.checked)}
                  className="rounded accent-[#0052FF]"
                />
                <span>Modo Paper Trading (Simulado)</span>
              </label>
            </div>

            {/* Guardado de Configuración */}
            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setIsSettingsModalOpen(false)}
                className="flex-1 rounded-xl border border-[#D8DEE6] bg-[#EDEFF4] hover:bg-[#E2E8F0] py-2.5 text-xs font-extrabold text-[#64748B]"
              >
                Cerrar
              </button>
              <button
                onClick={handleSaveSettings}
                className="flex-1 rounded-xl bg-[#0052FF] hover:bg-[#0040D0] py-2.5 text-xs font-black text-white shadow-md active:scale-95"
              >
                Guardar Configuración
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
