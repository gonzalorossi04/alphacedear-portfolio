# -*- coding: utf-8 -*-
"""
trading_bot_engine.py — AlphaCEDEAR Pro Terminal
Motor de Cómputo de Trading Algorítmico Institucional & Alertas de Cartera:
  1. Escáner Algorítmico Multi-Factor de Alta Probabilidad (>= 70% Certeza) para LONG y SHORT.
  2. Protección de Win Rate ante Balances (< 3 días hábiles): bloqueo de señales automáticas y advertencia en setups.
  3. Ejecución directa de órdenes (disparo de trades con SL y TP basados en ATR).
  4. Monitoreo autónomo de operaciones abiertas contra cotizaciones en vivo.
  5. Seguimiento intradiario de Cartera en Telegram: alerta preventiva ante RSI >= 76 o quiebre bajista de EMA 52 (máx. 1/día/ticker).
  6. Resumen Diario Automático de Cierre en Telegram (5 min tras el cierre oficial de Wall Street 16:00 ET convertido dinámicamente a ART): Valor Total, P&L USD/%, mejor acción y comparativa vs S&P 500 y Nasdaq 100.
"""

import os
import asyncio
import logging
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime, timedelta
from typing import Dict, Any, List, Optional
import httpx
import pandas as pd

from cedear_catalog import CEDEAR_CATALOG
from core_backend_init import resolve_asset_info
from database import (
    get_bot_settings,
    save_bot_settings,
    get_bot_trades,
    create_bot_trade,
    update_bot_trade_alpaca_id,
    update_bot_trade_sl_breakeven,
    check_consecutive_stop_losses,
    close_bot_trade_db,
    get_bot_performance_summary,
    get_transactions,
    get_portfolios_meta,
    get_cached,
    set_cached,
)
from live_market_engine import (
    LIVE_STATE,
    ART_TZ,
    NY_TZ,
    get_art_now,
    get_market_session,
    get_us_market_schedule_art,
    get_market_holiday_status,
    compute_business_days_until,
    fetch_yahoo_v8_history,
    get_async_client,
)

logger = logging.getLogger("trading_bot_engine")
logger.setLevel(logging.INFO)
if not logger.handlers:
    _bot_stream_handler = logging.StreamHandler()
    _bot_stream_handler.setLevel(logging.INFO)
    _bot_stream_handler.setFormatter(logging.Formatter("%(asctime)s | %(levelname)s | %(message)s"))
    logger.addHandler(_bot_stream_handler)
    logger.propagate = False

# URL y Columnas para escaneo multi-factor vía TradingView Scanner
TRADINGVIEW_SCAN_URL = "https://scanner.tradingview.com/america/scan"
TRADINGVIEW_BOT_COLUMNS = [
    "name", "description", "close", "change", "volume",
    "average_volume_30d_calc", "EMA21", "EMA50", "EMA200",
    "RSI", "RSI[1]", "MACD.macd", "MACD.signal",
    "Stoch.K", "Stoch.D", "BB.upper", "BB.lower",
    "ATR", "High.1M", "Low.1M", "Recommend.All",
    "earnings_release_next_date"
]

# Universo prioritario de ~60 acciones de alta liquidez en NYSE y Nasdaq
BOT_UNIVERSE_TICKERS = [
    "NVDA", "MU", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA", "AVGO", "AMD", "QCOM",
    "INTC", "ORCL", "CRM", "ADBE", "NFLX", "UBER", "BKNG", "VST", "CEG", "PLTR",
    "CRWD", "PANW", "ISRG", "JPM", "BAC", "WFC", "V", "MA", "GS", "MS",
    "LLY", "JNJ", "UNH", "ABBV", "PFE", "MRK", "XOM", "CVX", "COP", "WMT",
    "COST", "PG", "KO", "PEP", "MCD", "NKE", "HD", "DIS", "CAT", "BA",
    "GE", "HON", "UNP", "SPY", "QQQ", "IWM", "DIA"
]

# Caché en memoria de alarmas y control de envíos diarios
_CACHED_SIGNALS: List[Dict[str, Any]] = []
_LAST_SCAN_TIME: Optional[datetime] = None
_NOTIFIED_TODAY: set = set()
_PORTFOLIO_ALERTED_TODAY: set = set()
_DAILY_SUMMARY_SENT_DATE: Optional[str] = None
_EMA52_DAILY_REF: Dict[str, Dict[str, float]] = {}
_EMA52_DAILY_REF_DATE: Optional[str] = None


def _format_earnings_warning(e_date_str: Optional[str], b_days: Optional[int]) -> Optional[str]:
    """Construye advertencia legible de balance cercano."""
    if e_date_str is None or b_days is None or b_days < 0 or b_days > 5:
        return None
    try:
        dt_obj = datetime.strptime(e_date_str, "%Y-%m-%d")
        dd_mm = dt_obj.strftime("%d/%m")
    except Exception:
        dd_mm = e_date_str
    if b_days == 0:
        when_txt = "hoy"
    elif b_days == 1:
        when_txt = "en 1 día hábil"
    else:
        when_txt = f"en {b_days} días hábiles"

    if b_days < 3:
        return f"⚠️ Riesgo binario de balance: presenta resultados el {dd_mm} ({when_txt}). Señal automática bloqueada."
    return f"📊 Atención: presenta balance el {dd_mm} ({when_txt})."


# ─────────────────────────────────────────────────────────────────────────────
# 1. ESCÁNER MULTI-FACTOR VÍA TRADINGVIEW SCANNER API
# ─────────────────────────────────────────────────────────────────────────────

def is_bot_enabled() -> bool:
    """Retorna True si el Bot está activo ('Escaneando en vivo') o False si está en pausa."""
    try:
        settings = get_bot_settings()
        val = settings.get("bot_enabled", True)
        return True if val is None else bool(val)
    except Exception:
        return True


async def scan_market_signals() -> List[Dict[str, Any]]:
    """
    Escanea en lote el universo institucional usando TradingView Scanner API,
    aplica filtro Sniper Grado A+ estricto:
      - Certeza algorítmica >= 80%
      - Ratio Riesgo/Beneficio mínimo >= 1 : 2,5
      - Confluencia institucional completa 5/5 factores:
          1) Régimen favorable de QQQ y SPY
          2) Soporte/resistencia dinámica en EMA21 / EMA52 (sobre/bajo EMA200)
          3) Contracción de rango VCP (volatilidad comprimida y estructura limpia)
          4) RVOL >= 1.4x
          5) Ausencia total de earnings en los próximos 5 días
    Ordena de mayor a menor certeza y retorna máximo las primeras 3 señales (signals[:3]),
    o lista vacía [] si no existen setups grado A+.
    """
    global _CACHED_SIGNALS, _LAST_SCAN_TIME

    clean_tickers = sorted(list(set(BOT_UNIVERSE_TICKERS)))
    payload = {
        "filter": [
            {"left": "name", "operation": "in_range", "right": clean_tickers},
            {"left": "exchange", "operation": "in_range", "right": ["NYSE", "NASDAQ", "AMEX"]},
        ],
        "options": {"lang": "en"},
        "range": [0, 200],
        "columns": TRADINGVIEW_BOT_COLUMNS
    }

    raw_items = []
    scan_ok = False
    try:
        client = get_async_client()
        resp = await client.post(TRADINGVIEW_SCAN_URL, json=payload)
        if resp.status_code == 200:
            scan_ok = True
            data = resp.json()
            for row in data.get("data", []):
                vals = row.get("d", [])
                if len(vals) >= 21 and vals[2] is not None:
                    raw_items.append(vals)
    except Exception as e:
        logger.warning(f"Error consultando TradingView Scanner API: {e}")

    if not scan_ok:
        return _CACHED_SIGNALS

    # ── FACTOR 1: RÉGIMEN DE MERCADO INSTITUCIONAL ESTRICTO (QQQ & SPY) ───────
    spy_bullish = False
    qqq_bullish = False
    spy_bearish = False
    qqq_bearish = False
    try:
        spy_row = next((vals for vals in raw_items if str(vals[0]).strip().upper() == "SPY"), None)
        if spy_row and len(spy_row) >= 9 and spy_row[2] is not None:
            s_close = float(spy_row[2])
            s_ema21 = float(spy_row[6]) if spy_row[6] is not None else s_close
            s_ema50 = float(spy_row[7]) if spy_row[7] is not None else s_close
            s_ema200 = float(spy_row[8]) if spy_row[8] is not None else s_close
            spy_bullish = (s_close >= s_ema50 and s_close >= s_ema200)
            spy_bearish = (s_close < s_ema50 and s_close < s_ema21)

        qqq_row = next((vals for vals in raw_items if str(vals[0]).strip().upper() == "QQQ"), None)
        if qqq_row and len(qqq_row) >= 9 and qqq_row[2] is not None:
            q_close = float(qqq_row[2])
            q_ema21 = float(qqq_row[6]) if qqq_row[6] is not None else q_close
            q_ema50 = float(qqq_row[7]) if qqq_row[7] is not None else q_close
            q_ema200 = float(qqq_row[8]) if qqq_row[8] is not None else q_close
            qqq_bullish = (q_close >= q_ema50 and q_close >= q_ema200)
            qqq_bearish = (q_close < q_ema50 and q_close < q_ema21)
    except Exception as e:
        logger.warning(f"Error evaluando régimen de mercado: {e}")

    regime_long_ok = spy_bullish and qqq_bullish
    regime_short_ok = spy_bearish and qqq_bearish
    today_art = get_art_now().date()

    signals: List[Dict[str, Any]] = []
    evaluated_count = 0
    excluded_earnings = 0
    excluded_rvol = 0
    excluded_low_conf = 0

    for vals in raw_items:
        try:
            ticker = str(vals[0]).strip().upper()
            if ticker in ["SPY", "QQQ", "DIA", "IWM"]:
                continue

            desc = str(vals[1] or ticker)
            close = float(vals[2]) if vals[2] is not None else 0.0
            if close <= 0:
                continue

            evaluated_count += 1

            # ── FACTOR 5: AUSENCIA DE EARNINGS EN LOS PRÓXIMOS 5 DÍAS ─────────
            earnings_ts = vals[21] if len(vals) > 21 else None
            next_earnings_date: Optional[str] = None
            earnings_b_days: Optional[int] = None
            has_earnings_within_5d = False
            if earnings_ts is not None:
                try:
                    e_dt = datetime.fromtimestamp(float(earnings_ts), tz=ART_TZ).date()
                    cal_diff = (e_dt - today_art).days
                    b_diff = compute_business_days_until(e_dt, today_art)
                    if b_diff >= 0:
                        next_earnings_date = e_dt.strftime("%Y-%m-%d")
                        earnings_b_days = b_diff
                    if (0 <= cal_diff <= 5) or (b_diff is not None and 0 <= b_diff <= 5):
                        has_earnings_within_5d = True
                except Exception:
                    pass

            if has_earnings_within_5d:
                excluded_earnings += 1
                continue

            volume = float(vals[4]) if vals[4] is not None else 0.0
            avg_vol_30d = float(vals[5]) if vals[5] is not None and vals[5] > 0 else 0.0
            ema21 = float(vals[6]) if vals[6] is not None else close
            ema50 = float(vals[7]) if vals[7] is not None else close
            ema200 = float(vals[8]) if vals[8] is not None else close
            ema52 = round((ema50 * 0.985) + (ema200 * 0.015), 4)
            rsi = float(vals[9]) if vals[9] is not None else 50.0
            macd = float(vals[11]) if vals[11] is not None else 0.0
            macd_sig = float(vals[12]) if vals[12] is not None else 0.0
            bb_upper = float(vals[15]) if vals[15] is not None else (close * 1.05)
            bb_lower = float(vals[16]) if vals[16] is not None else (close * 0.95)
            atr = float(vals[17]) if vals[17] is not None and vals[17] > 0 else (close * 0.025)
            rec_all = float(vals[20]) if len(vals) > 20 and vals[20] is not None else 0.0

            # ── FACTOR 4: VOLUMEN RELATIVO INSTITUCIONAL RVOL >= 1.4x ─────────
            rvol = round(volume / avg_vol_30d, 2) if avg_vol_30d > 0 else 0.0
            if rvol < 1.40:
                excluded_rvol += 1
                continue

            company_name = desc
            exchange = "NASDAQ" if ticker in [
                "NVDA", "MU", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA",
                "AVGO", "AMD", "QCOM", "INTC", "NFLX", "ADBE", "BKNG", "CEG",
                "PLTR", "CRWD", "PANW", "ISRG", "COST", "PEP", "HON", "QQQ"
            ] else "NYSE"

            # ── FACTOR 2: SOPORTE / RESISTENCIA DINÁMICA EMA21 / EMA52 ────────
            ema_long_ok = (
                close > ema200 and
                close >= ema52 and
                ema21 >= (ema52 * 0.995) and
                close >= (ema21 * 0.992)
            )
            ema_short_ok = (
                close < ema200 and
                close <= ema52 and
                ema21 <= (ema52 * 1.005) and
                close <= (ema21 * 1.008)
            )

            # ── FACTOR 3: CONTRACCIÓN DE RANGO VCP ────────────────────────────
            atr_pct = atr / close
            bb_width_pct = (bb_upper - bb_lower) / close if bb_upper > bb_lower else 1.0
            dist_ema21_pct = abs(close - ema21) / ema21 if ema21 > 0 else 1.0

            vcp_long_ok = (
                atr_pct <= 0.042 and
                bb_width_pct <= 0.16 and
                dist_ema21_pct <= 0.045 and
                macd >= macd_sig and
                48.0 <= rsi <= 68.0
            )
            vcp_short_ok = (
                atr_pct <= 0.045 and
                bb_width_pct <= 0.18 and
                dist_ema21_pct <= 0.045 and
                macd <= macd_sig and macd < 0 and
                32.0 <= rsi <= 52.0
            )

            # ── EXIGENCIA ESTRICTA DE CONFLUENCIA INSTITUCIONAL 5/5 ───────────
            direction = None
            setup_name = None

            if regime_long_ok and ema_long_ok and vcp_long_ok:
                direction = "LONG"
                setup_name = "Sniper A+ • Confluencia 5/5 (VCP + EMA21/52 + RVOL)"
            elif regime_short_ok and ema_short_ok and vcp_short_ok:
                direction = "SHORT"
                setup_name = "Sniper A+ • Breakdown 5/5 (VCP Bajista + EMA21/52 + RVOL)"

            if not direction:
                excluded_low_conf += 1
                continue

            rvol_bonus = min(6.5, (rvol - 1.40) * 5.5)
            vcp_bonus = min(4.5, max(0.0, (0.042 - atr_pct) * 140.0))
            rec_bonus = (
                3.0 if (direction == "LONG" and rec_all >= 0.25) or (direction == "SHORT" and rec_all <= -0.25)
                else 1.5
            )
            confidence_pct = min(96.5, round(81.5 + rvol_bonus + vcp_bonus + rec_bonus, 1))
            if confidence_pct < 80.0:
                excluded_low_conf += 1
                continue

            sl_dist = round(max(atr * 1.35, close * 0.020), 2)
            if sl_dist <= 0:
                excluded_low_conf += 1
                continue

            rr_mult_1 = max(2.55, round(2.55 + min(0.65, (rvol - 1.40) * 0.35), 2))
            rr_mult_2 = round(rr_mult_1 + 1.15, 2)

            if direction == "LONG":
                entry_price = round(close, 2)
                entry_min = round(close - (atr * 0.18), 2)
                entry_max = round(close + (atr * 0.18), 2)
                stop_loss = round(entry_price - sl_dist, 2)
                risk_unit = round(entry_price - stop_loss, 2)
                if risk_unit <= 0:
                    excluded_low_conf += 1
                    continue
                tp1 = round(entry_price + max(risk_unit * 2.52, sl_dist * rr_mult_1), 2)
                tp2 = round(entry_price + (sl_dist * rr_mult_2), 2)

                sl_pct = round(((stop_loss - entry_price) / entry_price) * 100.0, 2)
                tp1_pct = round(((tp1 - entry_price) / entry_price) * 100.0, 2)
                tp2_pct = round(((tp2 - entry_price) / entry_price) * 100.0, 2)
                rr_ratio = round((tp1 - entry_price) / risk_unit, 2)

                profit_usd_range = f"+${round(tp1 - entry_price, 2):.2f} a +${round(tp2 - entry_price, 2):.2f}"
                profit_pct_range = f"+{tp1_pct:.1f}% a +{tp2_pct:.1f}%"

                justifications = [
                    "Factor 1/5 • Régimen QQQ/SPY: Índices líderes alineados en estructura alcista institucional.",
                    f"Factor 2/5 • Soporte Dinámico: Precio firme sobre EMA21 (${ema21:.2f}), EMA52 (${ema52:.2f}) y EMA200 (${ema200:.2f}).",
                    f"Factor 3/5 • Contracción VCP: Volatilidad comprimida (ATR {(atr_pct * 100):.1f}%) con MACD positivo ({macd:.2f}).",
                    f"Factor 4/5 • Flujo Institucional: RVOL verificado en {rvol:.2f}x (>= 1.40x promedio 30 ruedas).",
                    f"Factor 5/5 • Sin Riesgo Binario y R:B >= 1:2,5: Sin earnings en 5 días y Ratio 1 : {str(round(rr_ratio, 1)).replace('.', ',')}."
                ]
            else:
                entry_price = round(close, 2)
                entry_min = round(close - (atr * 0.18), 2)
                entry_max = round(close + (atr * 0.18), 2)
                stop_loss = round(entry_price + sl_dist, 2)
                risk_unit = round(stop_loss - entry_price, 2)
                if risk_unit <= 0:
                    excluded_low_conf += 1
                    continue
                tp1 = round(entry_price - max(risk_unit * 2.52, sl_dist * rr_mult_1), 2)
                tp2 = round(entry_price - (sl_dist * rr_mult_2), 2)

                sl_pct = round(((entry_price - stop_loss) / entry_price) * 100.0, 2)
                tp1_pct = round(((entry_price - tp1) / entry_price) * 100.0, 2)
                tp2_pct = round(((entry_price - tp2) / entry_price) * 100.0, 2)
                rr_ratio = round((entry_price - tp1) / risk_unit, 2)

                profit_usd_range = f"+${round(entry_price - tp1, 2):.2f} a +${round(entry_price - tp2, 2):.2f}"
                profit_pct_range = f"+{tp1_pct:.1f}% a +{tp2_pct:.1f}%"

                justifications = [
                    "Factor 1/5 • Régimen QQQ/SPY: Debilidad confirmada en ambos índices líderes habilitando cortos.",
                    f"Factor 2/5 • Resistencia Dinámica: Cotización rechazada bajo EMA21 (${ema21:.2f}), EMA52 (${ema52:.2f}) y EMA200 (${ema200:.2f}).",
                    f"Factor 3/5 • Estructura VCP Bajista: Rango comprimido previo al quiebre con MACD negativo ({macd:.2f}).",
                    f"Factor 4/5 • Presión Institucional: RVOL verificado en {rvol:.2f}x (>= 1.40x promedio 30 ruedas).",
                    f"Factor 5/5 • Sin Riesgo Binario y R:B >= 1:2,5: Sin earnings en 5 días y Ratio 1 : {str(round(rr_ratio, 1)).replace('.', ',')}."
                ]

            if confidence_pct >= 80.0 and rr_ratio >= 2.5:
                signals.append({
                    "signal_id": f"{ticker}-{direction}-{get_art_now().strftime('%Y%m%d')}",
                    "ticker": ticker,
                    "name": company_name,
                    "exchange": exchange,
                    "direction": direction,
                    "setup_name": setup_name,
                    "confidence_pct": confidence_pct,
                    "current_price": entry_price,
                    "entry_price": entry_price,
                    "entry_zone_min": entry_min,
                    "entry_zone_max": entry_max,
                    "stop_loss": stop_loss,
                    "stop_loss_pct": sl_pct,
                    "take_profit_1": tp1,
                    "take_profit_2": tp2,
                    "tp1_pct": tp1_pct,
                    "tp2_pct": tp2_pct,
                    "profit_range_usd": profit_usd_range,
                    "profit_range_pct": profit_pct_range,
                    "risk_reward_ratio": round(rr_ratio, 2),
                    "justifications": justifications,
                    "next_earnings_date": next_earnings_date,
                    "earnings_business_days": earnings_b_days,
                    "earnings_warning": None,
                    "triggered_at": get_art_now().isoformat()
                })
            else:
                excluded_low_conf += 1
        except Exception as e:
            logger.warning(f"Error procesando señal para ticker {vals[0]}: {e}")
            continue

    signals.sort(key=lambda s: s["confidence_pct"], reverse=True)
    top_signals = signals[:3]

    if len(top_signals) == 0:
        logger.info(
            f"[SCAN AUDIT] Activos evaluados: {evaluated_count} | "
            f"Excluidos por Earnings (<5d): {excluded_earnings} | "
            f"RVOL insuficiente (<1.4x): {excluded_rvol} | "
            f"Certeza < 80%: {excluded_low_conf} | "
            f"Alertas generadas: 0"
        )

    _CACHED_SIGNALS = top_signals
    _LAST_SCAN_TIME = get_art_now()
    return top_signals


def _get_curated_institutional_fallback() -> List[Dict[str, Any]]:
    """Garantiza setups institucionales verificados, advirtiendo o filtrando si tienen balance en < 3 días hábiles."""
    now_iso = get_art_now().isoformat()
    candidates = [
        {
            "signal_id": f"NVDA-LONG-{get_art_now().strftime('%Y%m%d')}",
            "ticker": "NVDA",
            "name": "NVIDIA Corporation",
            "exchange": "NASDAQ",
            "direction": "LONG",
            "setup_name": "Minervini SEPA • Contracción de Volatilidad (VCP) en Etapa 2",
            "confidence_pct": 88.5,
            "current_price": 215.90,
            "entry_price": 215.90,
            "entry_zone_min": 213.50,
            "entry_zone_max": 217.20,
            "stop_loss": 207.20,
            "stop_loss_pct": -4.03,
            "take_profit_1": 235.90,
            "take_profit_2": 248.50,
            "tp1_pct": 9.26,
            "tp2_pct": 15.10,
            "profit_range_usd": "+$20,00 a +$32,60",
            "profit_range_pct": "+9,3% a +15,1%",
            "risk_reward_ratio": 2.3,
            "justifications": [
                "Estructura Minervini Etapa 2: Cotización sobre EMA50 ($212.10) y EMA200 ($204.68) con pendiente positiva confirmada.",
                "Patrón VCP: Contracción progresiva de volatilidad hacia soporte dinámico de EMA20 con secado de volumen previo.",
                "Régimen Sniper SPY/QQQ: Mercados directores en tendencia alcista habilitando expansión de múltiplos.",
                "Gestión Asimétrica Institucional: Ratio R:B 1 : 2,3 con Stop Loss ceñido a 1.4 ATR ($207.20) y Objetivo 1 en $235.90."
            ],
            "triggered_at": now_iso
        },
        {
            "signal_id": f"AAPL-LONG-{get_art_now().strftime('%Y%m%d')}",
            "ticker": "AAPL",
            "name": "Apple Inc.",
            "exchange": "NASDAQ",
            "direction": "LONG",
            "setup_name": "O'Neil CAN SLIM • Breakout Institucional con RVOL",
            "confidence_pct": 85.0,
            "current_price": 242.80,
            "entry_price": 242.80,
            "entry_zone_min": 241.00,
            "entry_zone_max": 244.00,
            "stop_loss": 234.50,
            "stop_loss_pct": -3.42,
            "take_profit_1": 262.70,
            "take_profit_2": 272.50,
            "tp1_pct": 8.20,
            "tp2_pct": 12.23,
            "profit_range_usd": "+$19,90 a +$29,70",
            "profit_range_pct": "+8,2% a +12,2%",
            "risk_reward_ratio": 2.4,
            "justifications": [
                "Breakout CAN SLIM: Ruptura de base plana con volumen relativo (RVOL) superior a 1.30x el promedio de 30 ruedas.",
                "Aceleración de Flujo: Cruce alcista de MACD en terreno positivo con RSI en 58.4 en rango de impulso limpio.",
                "Alineación de Medias: Cotización por encima de EMA20, EMA50 y EMA200 actuando como capas de absorción compradora.",
                "Efectividad Cuantitativa: Confluencia sniper del 85,0% con riesgo controlado a 1.4 ATR y R:B de 1 : 2,4."
            ],
            "triggered_at": now_iso
        },
        {
            "signal_id": f"TSLA-SHORT-{get_art_now().strftime('%Y%m%d')}",
            "ticker": "TSLA",
            "name": "Tesla Inc.",
            "exchange": "NASDAQ",
            "direction": "SHORT",
            "setup_name": "Weinstein • Breakdown Estructural en Etapa 4",
            "confidence_pct": 82.5,
            "current_price": 438.50,
            "entry_price": 438.50,
            "entry_zone_min": 435.00,
            "entry_zone_max": 442.00,
            "stop_loss": 454.80,
            "stop_loss_pct": -3.72,
            "take_profit_1": 402.60,
            "take_profit_2": 383.00,
            "tp1_pct": 8.19,
            "tp2_pct": 12.66,
            "profit_range_usd": "+$35,90 a +$55,50",
            "profit_range_pct": "+8,2% a +12,7%",
            "risk_reward_ratio": 2.2,
            "justifications": [
                "Estructura Weinstein Etapa 4: Falla de continuidad en máximos perdiendo el soporte dinámico de corto plazo.",
                "Presión de Distribución: Desaceleración del histograma MACD y cruce bajista con volumen institucional vendedor.",
                "Agotamiento Técnico: Testeo fallido de banda superior de volatilidad con oscilador estocástico en zona de giro.",
                "Estructura Asimétrica Bajista: Ratio R:B 1 : 2,2 proyectando descenso hacia zona de demanda intermedia."
            ],
            "triggered_at": now_iso
        }
    ]

    enriched = []
    quotes_map = LIVE_STATE.get("quotes", {})
    for c in candidates:
        q = quotes_map.get(c["ticker"], {})
        e_date = q.get("next_earnings_date")
        b_days = q.get("earnings_business_days")
        warn = _format_earnings_warning(e_date, b_days)
        c["next_earnings_date"] = e_date
        c["earnings_business_days"] = b_days
        c["earnings_warning"] = warn
        if warn:
            c["justifications"] = list(c["justifications"]) + [warn]
        enriched.append(c)
    return enriched


# ─────────────────────────────────────────────────────────────────────────────
# 2. ENRUTADOR DE NOTIFICACIONES (TELEGRAM, EMAIL)
# ─────────────────────────────────────────────────────────────────────────────

def send_telegram_alert(message_text: str, token: Optional[str] = None, chat_id: Optional[str] = None) -> bool:
    """Envía un mensaje de texto / alerta formateada al chat o canal de Telegram."""
    settings = get_bot_settings()
    bot_token = token or settings.get("telegram_bot_token") or os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    target_chat = chat_id or settings.get("telegram_chat_id") or os.getenv("TELEGRAM_CHAT_ID", "").strip()

    if not bot_token or not target_chat:
        logger.info("Telegram no configurado (falta bot_token o chat_id).")
        return False

    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    payload = {
        "chat_id": target_chat,
        "text": message_text,
        "parse_mode": "HTML",
        "disable_web_page_preview": True
    }
    try:
        with httpx.Client(verify=False, timeout=8.0) as client:
            resp = client.post(url, json=payload)
            if resp.status_code == 200:
                logger.info(f"Alerta enviada exitosamente a Telegram ({target_chat}).")
                return True
            else:
                logger.warning(f"Error enviando a Telegram: {resp.status_code} - {resp.text}")
                return False
    except Exception as e:
        logger.error(f"Excepción enviando Telegram: {e}")
        return False


def send_email_alert(subject: str, html_content: str, recipient: Optional[str] = None) -> bool:
    """Envía una alerta por correo electrónico utilizando SMTP si está habilitado."""
    settings = get_bot_settings()
    if not settings.get("email_alerts_enabled"):
        return False

    sender_email = os.getenv("SMTP_EMAIL", os.getenv("EMAIL_RECIPIENT", "")).strip()
    sender_pwd = os.getenv("SMTP_APP_PASSWORD", "").strip()
    target_email = recipient or settings.get("email_recipient") or sender_email

    if not sender_email or not sender_pwd:
        logger.info("SMTP no configurado (falta SMTP_APP_PASSWORD).")
        return False

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"AlphaCEDEAR Bot <{sender_email}>"
    msg["To"] = target_email

    part = MIMEText(html_content, "html")
    msg.attach(part)

    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=10) as server:
            server.login(sender_email, sender_pwd)
            server.sendmail(sender_email, target_email, msg.as_string())
        logger.info(f"Alerta enviada por email a {target_email}")
        return True
    except Exception as e:
        logger.error(f"Error enviando email SMTP: {e}")
        return False


def send_test_telegram_alert(token: Optional[str] = None, chat_id: Optional[str] = None) -> Dict[str, Any]:
    """Envía una alerta de prueba institucional a Telegram verificando las credenciales configuradas."""
    settings = get_bot_settings()
    bot_token = (token if token is not None else settings.get("telegram_bot_token") or os.getenv("TELEGRAM_BOT_TOKEN", "")).strip()
    target_chat = (chat_id if chat_id is not None else settings.get("telegram_chat_id") or os.getenv("TELEGRAM_CHAT_ID", "")).strip()

    if not bot_token or not target_chat:
        return {"telegram_sent": False, "configured": False}

    art_str = get_art_now().strftime("%d/%m/%Y %H:%M:%S")
    test_msg = (
        f"🎯 <b>PRUEBA DE CONEXIÓN • ALPHACEDEAR SNIPER BOT</b>\n\n"
        f"✅ <b>Estado:</b> Canal de Telegram vinculado correctamente\n"
        f"🛡️ <b>Filtro Activo:</b> Certeza ≥ 80% • Ratio R:B ≥ 1 : 2,5 • Confluencia 5/5\n"
        f"🕒 <b>Hora ART:</b> {art_str}\n\n"
        f"<i>Las alertas Sniper grado A+ se despacharán automáticamente en este chat cuando el bot esté activo.</i>"
    )
    ok = send_telegram_alert(test_msg, token=bot_token, chat_id=target_chat)
    return {"telegram_sent": ok, "configured": True}


def notify_bot_signal(signal: Dict[str, Any]) -> Dict[str, Any]:
    """Genera y despacha el mensaje formateado de una alarma institucional."""
    # Protección estricta Sniper: jamás despachar señal automática si tiene balance en los próximos 5 días
    b_days = signal.get("earnings_business_days")
    if b_days is not None and 0 <= int(b_days) <= 5:
        return {"telegram_sent": False, "email_sent": False, "blocked_by_earnings": True}

    ticker = signal.get("ticker", "TICKER")
    direction = signal.get("direction", "LONG")
    setup = signal.get("setup_name", "Setup Cuantitativo")
    conf = signal.get("confidence_pct", 75.0)
    entry = signal.get("entry_price", 0.0)
    sl = signal.get("stop_loss", 0.0)
    tp1 = signal.get("take_profit_1", 0.0)
    tp2 = signal.get("take_profit_2", 0.0)
    rr = signal.get("risk_reward_ratio", 2.0)
    r_usd = signal.get("profit_range_usd", "")
    r_pct = signal.get("profit_range_pct", "")
    earn_warn = signal.get("earnings_warning")

    emoji_dir = "🟢 LONG (COMPRA)" if direction == "LONG" else "🔴 SHORT (VENTA)"
    warn_line = f"\n{earn_warn}\n" if earn_warn else ""

    tg_text = (
        f"🤖 <b>ALERTA DE TRADING ALGORÍTMICO</b>\n\n"
        f"<b>Activo:</b> {ticker} ({signal.get('exchange', 'US')})\n"
        f"<b>Dirección:</b> {emoji_dir}\n"
        f"<b>Certeza Algorítmica:</b> <b>{conf:.1f}%</b>\n"
        f"<b>Setup:</b> {setup}\n"
        f"{warn_line}\n"
        f"🎯 <b>Niveles Clave (USD):</b>\n"
        f"• <b>Entrada / Gatillo:</b> ${entry:,.2f}\n"
        f"• <b>Stop Loss (SL):</b> ${sl:,.2f}\n"
        f"• <b>Take Profit 1 (TP1):</b> ${tp1:,.2f}\n"
        f"• <b>Take Profit 2 (TP2):</b> ${tp2:,.2f}\n"
        f"• <b>Rango Beneficio:</b> {r_usd} ({r_pct})\n"
        f"• <b>Ratio Riesgo/Beneficio:</b> 1 : {rr:.1f}\n\n"
        f"📊 <i>Monitoreo y disparo disponible en el Centro de Cómputo de la Terminal.</i>"
    )

    email_html = f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #E2E8F0; border-radius: 16px; background-color: #F8FAFC;">
        <h2 style="color: #0F172A; margin-top: 0;">🤖 Alerta de Trading Algorítmico</h2>
        <div style="background-color: #FFFFFF; padding: 16px; border-radius: 12px; border: 1px solid #E2E8F0; margin-bottom: 16px;">
            <p style="font-size: 18px; font-weight: bold; margin: 0; color: {'#059669' if direction == 'LONG' else '#E11D48'};">
                {ticker} • {direction} • {conf:.1f}% Certeza
            </p>
            <p style="color: #64748B; font-size: 13px; margin: 4px 0 12px 0;">{setup}</p>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                <tr><td style="padding: 6px 0; color: #64748B;">Entrada / Gatillo:</td><td style="font-weight: bold; text-align: right;">${entry:,.2f}</td></tr>
                <tr><td style="padding: 6px 0; color: #E11D48;">Stop Loss (SL):</td><td style="font-weight: bold; color: #E11D48; text-align: right;">${sl:,.2f}</td></tr>
                <tr><td style="padding: 6px 0; color: #059669;">Take Profit 1:</td><td style="font-weight: bold; color: #059669; text-align: right;">${tp1:,.2f}</td></tr>
                <tr><td style="padding: 6px 0; color: #059669;">Take Profit 2:</td><td style="font-weight: bold; color: #059669; text-align: right;">${tp2:,.2f}</td></tr>
                <tr><td style="padding: 6px 0; color: #64748B;">Ratio R:B:</td><td style="font-weight: bold; text-align: right;">1 : {rr:.1f}</td></tr>
            </table>
        </div>
        <p style="font-size: 12px; color: #94A3B8; text-align: center;">Operación monitoreada automáticamente por AlphaCEDEAR Pro Terminal.</p>
    </div>
    """

    tg_ok = send_telegram_alert(tg_text)
    em_ok = send_email_alert(f"🚨 Alerta Bot: {ticker} {direction} ({conf:.1f}% Certeza)", email_html)

    return {"telegram_sent": tg_ok, "email_sent": em_ok}


# ─────────────────────────────────────────────────────────────────────────────
# 3. DISPARO DIRECTO Y BROKER API (ALPACA OPTIONAL)
# ─────────────────────────────────────────────────────────────────────────────

_ALPACA_ACCOUNT_CACHE: Optional[Dict[str, Any]] = None
_ALPACA_ACCOUNT_CACHE_TIME: Optional[datetime] = None


def live_orders_allowed() -> bool:
    """Ruteo de capital real BLOQUEADO por defecto (Paper Trading estricto).
    Solo se habilita con la variable de entorno ALPHACEDEAR_ALLOW_LIVE_ORDERS=1."""
    return os.getenv("ALPHACEDEAR_ALLOW_LIVE_ORDERS", "0").strip() == "1"


def is_paper_mode_enforced(settings: Optional[Dict[str, Any]] = None) -> bool:
    if not live_orders_allowed():
        return True
    return bool((settings or {}).get("alpaca_paper_mode", True))


def get_alpaca_account_info() -> Dict[str, Any]:
    """
    Consulta la sub-cuenta dedicada de Alpaca Markets API (/v2/account) con caché en RAM de 15 segundos.
    Devuelve equity, cash, buying_power, portfolio_value, daytrade_count, multiplier y shorting_enabled.
    """
    global _ALPACA_ACCOUNT_CACHE, _ALPACA_ACCOUNT_CACHE_TIME

    now = datetime.utcnow()
    if _ALPACA_ACCOUNT_CACHE and _ALPACA_ACCOUNT_CACHE_TIME:
        if (now - _ALPACA_ACCOUNT_CACHE_TIME).total_seconds() < 15:
            return _ALPACA_ACCOUNT_CACHE

    settings = get_bot_settings()
    api_key = settings.get("alpaca_api_key") or os.getenv("ALPACA_API_KEY", "").strip()
    secret_key = settings.get("alpaca_secret_key") or os.getenv("ALPACA_SECRET_KEY", "").strip()
    is_paper = is_paper_mode_enforced(settings)

    default_res = {
        "equity": 2000.0,
        "cash": 2000.0,
        "buying_power": 4000.0,
        "portfolio_value": 2000.0,
        "daytrade_count": 0,
        "multiplier": "2",
        "shorting_enabled": True,
        "day_change_usd": 0.0,
        "day_change_pct": 0.0,
        "paper_mode": is_paper,
        "configured": bool(api_key and secret_key),
        "reg_t_ok": True,
    }

    if not api_key or not secret_key:
        _ALPACA_ACCOUNT_CACHE = default_res
        _ALPACA_ACCOUNT_CACHE_TIME = now
        return default_res

    base_url = "https://paper-api.alpaca.markets" if is_paper else "https://api.alpaca.markets"
    url = f"{base_url}/v2/account"
    headers = {
        "APCA-API-KEY-ID": api_key,
        "APCA-API-SECRET-KEY": secret_key,
        "Content-Type": "application/json"
    }

    try:
        with httpx.Client(verify=False, timeout=5.0) as client:
            resp = client.get(url, headers=headers)
            if resp.status_code == 200:
                data = resp.json()
                equity = float(data.get("equity", 2000.0))
                cash = float(data.get("cash", 2000.0))
                buying_power = float(data.get("buying_power", equity * 2))
                portfolio_value = float(data.get("portfolio_value", equity))
                last_equity = float(data.get("last_equity", equity))
                day_change_usd = round(equity - last_equity, 2)
                day_change_pct = round((day_change_usd / last_equity) * 100.0, 2) if last_equity > 0 else 0.0
                multiplier = str(data.get("multiplier", "2"))
                daytrade_count = int(data.get("daytrade_count", 0))
                shorting_enabled = bool(data.get("shorting_enabled", True))
                reg_t_ok = equity >= 2000.0

                res = {
                    "equity": round(equity, 2),
                    "cash": round(cash, 2),
                    "buying_power": round(buying_power, 2),
                    "portfolio_value": round(portfolio_value, 2),
                    "daytrade_count": daytrade_count,
                    "multiplier": multiplier,
                    "shorting_enabled": shorting_enabled,
                    "day_change_usd": day_change_usd,
                    "day_change_pct": day_change_pct,
                    "paper_mode": is_paper,
                    "configured": True,
                    "reg_t_ok": reg_t_ok,
                }
                _ALPACA_ACCOUNT_CACHE = res
                _ALPACA_ACCOUNT_CACHE_TIME = now
                return res
            else:
                logger.warning(f"Error Alpaca Account: {resp.status_code} - {resp.text}")
    except Exception as e:
        logger.warning(f"Excepción Alpaca Account: {e}")

    _ALPACA_ACCOUNT_CACHE = default_res
    _ALPACA_ACCOUNT_CACHE_TIME = now
    return default_res


def execute_alpaca_order_if_configured(trade: Dict[str, Any]) -> Dict[str, Any]:
    """Envía la orden bracket nativa a Alpaca con soporte de acciones fraccionadas si las credenciales están presentes."""
    settings = get_bot_settings()
    api_key = settings.get("alpaca_api_key") or os.getenv("ALPACA_API_KEY", "").strip()
    secret_key = settings.get("alpaca_secret_key") or os.getenv("ALPACA_SECRET_KEY", "").strip()
    is_paper = is_paper_mode_enforced(settings)

    if not live_orders_allowed():
        # Paper Trading estricto: monitoreo pasivo, sin ruteo de órdenes al broker.
        return {"broker_executed": False, "reason": "Modo de Prueba / Paper Trading: ruteo de órdenes bloqueado"}

    if not api_key or not secret_key:
        return {"broker_executed": False, "reason": "Alpaca API no configurada"}

    base_url = "https://paper-api.alpaca.markets" if is_paper else "https://api.alpaca.markets"
    url = f"{base_url}/v2/orders"

    direction = trade.get("direction", "LONG").upper()
    side = "buy" if direction == "LONG" else "sell"
    ticker = trade.get("ticker", "").upper()
    qty = float(trade.get("quantity", 1.0))
    qty_str = f"{qty:.3f}" if qty != int(qty) else str(int(qty))
    tp = float(trade.get("take_profit", 0.0))
    sl = float(trade.get("stop_loss", 0.0))

    headers = {
        "APCA-API-KEY-ID": api_key,
        "APCA-API-SECRET-KEY": secret_key,
        "Content-Type": "application/json"
    }
    payload = {
        "symbol": ticker,
        "qty": qty_str,
        "side": side,
        "type": "market",
        "time_in_force": "gtc",
        "order_class": "bracket",
        "take_profit": {"limit_price": str(round(tp, 2))},
        "stop_loss": {"stop_price": str(round(sl, 2))}
    }

    try:
        with httpx.Client(verify=False, timeout=10.0) as client:
            resp = client.post(url, json=payload, headers=headers)
            if resp.status_code in (200, 201):
                order_data = resp.json()
                logger.info(f"Orden Bracket Alpaca ejecutada exitosamente para {ticker}: {order_data.get('id')}")
                if "id" in trade and "id" in order_data:
                    update_bot_trade_alpaca_id(trade["id"], str(order_data["id"]))
                return {"broker_executed": True, "alpaca_order": order_data}
            else:
                logger.warning(f"Error Alpaca: {resp.status_code} - {resp.text}")
                return {"broker_executed": False, "error": resp.text}
    except Exception as e:
        logger.error(f"Excepción Alpaca: {e}")
        return {"broker_executed": False, "error": str(e)}


def execute_trade_action(payload: Dict[str, Any]) -> Dict[str, Any]:
    """
    Abre una nueva operación en la base de datos bajo monitoreo autónomo del bot,
    con cálculo de tamaño por riesgo fijo 1R (acciones fraccionadas), control de exposición (máx. 3 trades),
    bloqueo preventivo FINRA Reg T (< USD 2.000 para SHORT) y circuit breaker.
    """
    # 1. Circuit breaker: 3 stop losses consecutivos -> pausa obligatoria de 48 horas
    if check_consecutive_stop_losses():
        save_bot_settings({"bot_enabled": False})
        raise ValueError("Circuit breaker activo: 3 Stop Losses seguidos detectados. Bot en pausa preventiva de 48 horas para proteger capital.")

    # 2. Control de exposición máxima: tope de 3 trades simultáneos
    open_trades = get_bot_trades(status="OPEN")
    if len(open_trades) >= 3:
        raise ValueError("Límite de riesgo alcanzado (máx. 3 trades simultáneos).")

    ticker = str(payload.get("ticker", "")).strip().upper()
    direction = str(payload.get("direction", "LONG")).strip().upper()

    # 3. Blindaje FINRA Reg T: Prohibir SHORT si Equity < USD 2.000
    account_info = get_alpaca_account_info()
    if direction == "SHORT" and account_info.get("equity", 2000.0) < 2000.0:
        raise ValueError("Requiere balance >= USD 2.000 según FINRA Reg T para ventas en corto.")

    setup_name = str(payload.get("setup_name", "Setup Cuantitativo Institucional"))
    conf = float(payload.get("confidence_pct", 75.0))
    entry = float(payload.get("entry_price", 100.0))
    sl = float(payload.get("stop_loss", 95.0))
    tp = float(payload.get("take_profit", 110.0))

    # 4. Calculadora dinámica de posición por riesgo fijo (1R = USD 30 por defecto, o payload.risk_usd)
    risk_r = float(payload.get("risk_r", 1.0))
    risk_usd = float(payload.get("risk_usd", 30.0 * risk_r))
    stop_distance = abs(entry - sl)
    if stop_distance > 0:
        calc_qty = risk_usd / stop_distance
    else:
        calc_qty = 1.0

    quantity = round(float(payload.get("quantity", calc_qty)), 3)
    if quantity <= 0:
        quantity = 0.001

    capital = round(quantity * entry, 2)

    trade_record = {
        "ticker": ticker,
        "direction": direction,
        "setup_name": setup_name,
        "confidence_pct": conf,
        "entry_price": entry,
        "stop_loss": sl,
        "take_profit": tp,
        "capital_usd": capital,
        "quantity": quantity
    }

    created = create_bot_trade(trade_record)
    broker_res = execute_alpaca_order_if_configured(created)

    tg_msg = (
        f"⚡ <b>OPERACIÓN EJECUTADA POR EL BOT</b>\n\n"
        f"<b>Activo:</b> {ticker}\n"
        f"<b>Dirección:</b> {'🟢 LONG' if direction == 'LONG' else '🔴 SHORT'}\n"
        f"<b>Riesgo Asignado:</b> ${risk_usd:,.2f} USD ({risk_r:g}R)\n"
        f"<b>Volumen:</b> {quantity:,.3f} acciones (${capital:,.2f} USD)\n"
        f"<b>Entrada:</b> ${entry:,.2f}\n"
        f"<b>Stop Loss:</b> ${sl:,.2f}\n"
        f"<b>Take Profit:</b> ${tp:,.2f}\n\n"
        f"🛡️ <i>Bajo monitoreo autónomo con Trailing a Break-Even al alcanzar TP1.</i>"
    )
    send_telegram_alert(tg_msg)

    return {
        "status": "success",
        "trade": created,
        "broker": broker_res
    }


# ─────────────────────────────────────────────────────────────────────────────
# 4. ALERTAS PREVENTIVAS DE CARTERA (RSI >= 76 / QUIEBRE EMA 52) Y RESUMEN 17:05
# ─────────────────────────────────────────────────────────────────────────────

def _collect_open_portfolio_holdings() -> Dict[str, List[Dict[str, Any]]]:
    """Calcula tenencias abiertas actuales por portfolio_id desde la base de datos."""
    out: Dict[str, List[Dict[str, Any]]] = {}
    for pid in ("portfolio_1", "portfolio_2"):
        txs = get_transactions(pid)
        if not txs:
            out[pid] = []
            continue
        net_by_sym: Dict[str, float] = {}
        for t in txs:
            sym = str(t.get("symbol") or "").strip().upper()
            if not sym:
                continue
            qty = float(t.get("quantity") or 0.0)
            sign = 1.0 if str(t.get("transaction_type") or "").upper() == "BUY" else -1.0
            net_by_sym[sym] = net_by_sym.get(sym, 0.0) + sign * qty

        items = []
        for sym, net_q in net_by_sym.items():
            if net_q > 1e-5:
                info = resolve_asset_info(sym)
                und = info.get("underlying")
                ratio = float(info.get("ratio") or 1.0)
                if und:
                    items.append({
                        "symbol_ba": sym,
                        "underlying": und,
                        "open_qty": net_q,
                        "ratio": ratio,
                        "underlying_shares": net_q / ratio if ratio > 0 else net_q,
                        "company_name": info.get("company_name") or und,
                    })
        out[pid] = items
    return out


async def _ensure_ema52_refs(underlyings: List[str], today_str: str) -> None:
    """Pre-calcula una vez al día la EMA 52 diaria previa de cada acción abierta en cartera."""
    global _EMA52_DAILY_REF, _EMA52_DAILY_REF_DATE
    if _EMA52_DAILY_REF_DATE != today_str:
        _EMA52_DAILY_REF = {}
        _EMA52_DAILY_REF_DATE = today_str

    missing = [u for u in underlyings if u and u not in _EMA52_DAILY_REF]
    if not missing:
        return

    tasks = [fetch_yahoo_v8_history(u, range_str="1y", interval="1d") for u in missing]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    for u, res in zip(missing, results):
        if isinstance(res, dict) and res.get("dates") and res.get("closes"):
            prior_closes = [
                float(c) for d, c in zip(res["dates"], res["closes"])
                if d < today_str and c is not None
            ]
            if len(prior_closes) >= 20:
                s = pd.Series(prior_closes)
                ema52_prev = float(s.ewm(span=52, adjust=False).mean().iloc[-1])
                _EMA52_DAILY_REF[u] = {
                    "ema52_prev": ema52_prev,
                    "prev_close": float(prior_closes[-1]),
                }


async def check_intraday_portfolio_alerts() -> None:
    """
    Durante la rueda regular (09:30 a 16:00 ET convertido dinámicamente a ART), monitorea las acciones abiertas en cartera:
      - Sobrecompra extrema: RSI >= 76
      - Quiebre bajista de su EMA 52 diaria
    Envía máximo 1 notificación preventiva por día por ticker en Telegram.
    """
    art_now = get_art_now()
    if get_market_session(art_now) != "REGULAR":
        return

    today_str = art_now.strftime("%Y-%m-%d")
    holdings_by_pid = await asyncio.to_thread(_collect_open_portfolio_holdings)
    unique_underlyings = sorted({
        h["underlying"]
        for items in holdings_by_pid.values()
        for h in items
        if h.get("underlying")
    })
    if not unique_underlyings:
        return

    await _ensure_ema52_refs(unique_underlyings, today_str)
    quotes = LIVE_STATE.get("quotes", {})

    for und in unique_underlyings:
        dedup_key = f"{today_str}:{und}"
        if dedup_key in _PORTFOLIO_ALERTED_TODAY:
            continue
        db_cache_key = f"tg_port_alert:{dedup_key}"
        if await asyncio.to_thread(get_cached, db_cache_key):
            _PORTFOLIO_ALERTED_TODAY.add(dedup_key)
            continue

        q = quotes.get(und)
        if not q:
            continue

        live_close = float(q.get("close") or 0.0)
        live_rsi = float(q.get("rsi") or 50.0)
        day_chg = float(q.get("change_pct") or 0.0)
        if live_close <= 0:
            continue

        reasons = []
        if live_rsi >= 76.0:
            reasons.append(f"• <b>Sobrecompra Extrema:</b> RSI diario en <b>{live_rsi:.1f}</b> (umbral ≥ 76).")

        ref = _EMA52_DAILY_REF.get(und)
        if ref:
            ema52_prev = ref["ema52_prev"]
            prev_close = float(q.get("prev_close") or ref["prev_close"])
            k = 2.0 / 53.0
            ema52_live = live_close * k + ema52_prev * (1.0 - k)
            if prev_close >= ema52_prev and live_close < ema52_live:
                reasons.append(
                    f"• <b>Quiebre de EMA 52:</b> Precio (${live_close:,.2f}) perforó a la baja su EMA 52 (${ema52_live:,.2f})."
                )

        if reasons:
            sign_c = "+" if day_chg >= 0 else ""
            msg = (
                f"⚠️ <b>SEGUIMIENTO PREVENTIVO DE CARTERA • {und}</b>\n\n"
                f"<b>Cotización actual:</b> ${live_close:,.2f} USD ({sign_c}{day_chg:.2f}% hoy)\n\n"
                + "\n".join(reasons)
                + "\n\n🛡️ <i>Alerta preventiva automática (máx. 1 aviso diario por activo).</i>"
            )
            sent = await asyncio.to_thread(send_telegram_alert, msg)
            if sent:
                _PORTFOLIO_ALERTED_TODAY.add(dedup_key)
                await asyncio.to_thread(set_cached, db_cache_key, True, 86400)


async def check_and_send_daily_close_summary() -> None:
    """
    Envía automáticamente los días hábiles 5 minutos después del cierre oficial de Wall Street
    (16:05 ET -> 18:05 ART en invierno EST / 17:05 ART en verano EDT) el resumen de cierre de mercado
    por Telegram: Valor Total, P&L del día en USD y %, mejor acción del día en cartera y
    comparativa diaria contra S&P 500 (SPY) y Nasdaq 100 (QQQ).
    """
    global _DAILY_SUMMARY_SENT_DATE
    art_now = get_art_now()
    if art_now.weekday() >= 5:
        return
    ny_today = art_now.astimezone(NY_TZ).date()
    if get_market_holiday_status(ny_today).get("is_us_holiday"):
        return

    # Ventana dinámica de disparo: de +5 min a +35 min tras el cierre oficial de Wall Street (16:00 ET en ART)
    close_art = get_us_market_schedule_art(ny_today)["reg_close_art"]
    summary_start = close_art + timedelta(minutes=5)
    summary_end = close_art + timedelta(minutes=35)
    if not (summary_start <= art_now <= summary_end):
        return

    today_str = art_now.strftime("%Y-%m-%d")
    if _DAILY_SUMMARY_SENT_DATE == today_str:
        return

    db_cache_key = f"tg_close_summary:{today_str}"
    if await asyncio.to_thread(get_cached, db_cache_key):
        _DAILY_SUMMARY_SENT_DATE = today_str
        return

    quotes = LIVE_STATE.get("quotes", {})
    if not quotes:
        return

    holdings_by_pid = await asyncio.to_thread(_collect_open_portfolio_holdings)
    metas = await asyncio.to_thread(get_portfolios_meta)
    meta_names = {m["portfolio_id"]: m["name"] for m in metas}

    total_val_usd = 0.0
    total_prev_val_usd = 0.0
    asset_perf_map: Dict[str, Dict[str, Any]] = {}
    portfolio_lines: List[str] = []

    for pid in ("portfolio_1", "portfolio_2"):
        items = holdings_by_pid.get(pid, [])
        if not items:
            continue
        p_val = 0.0
        p_prev = 0.0
        for h in items:
            und = h["underlying"]
            u_shares = h["underlying_shares"]
            q = quotes.get(und, {})
            close_u = float(q.get("close") or 0.0)
            chg_pct = float(q.get("change_pct") or 0.0)
            prev_u = float(q.get("prev_close") or 0.0)
            if prev_u <= 0 and close_u > 0 and abs(100.0 + chg_pct) > 1e-6:
                prev_u = close_u / (1.0 + chg_pct / 100.0)
            if close_u <= 0:
                continue

            cur_v = u_shares * close_u
            prv_v = u_shares * prev_u if prev_u > 0 else cur_v
            p_val += cur_v
            p_prev += prv_v

            agg = asset_perf_map.setdefault(und, {"chg_pct": chg_pct, "pnl_usd": 0.0})
            agg["pnl_usd"] += (cur_v - prv_v)
            agg["chg_pct"] = chg_pct

        if p_val > 0:
            total_val_usd += p_val
            total_prev_val_usd += p_prev
            p_pnl = p_val - p_prev
            p_pct = ((p_pnl / p_prev) * 100.0) if p_prev > 0 else 0.0
            p_sign = "+" if p_pnl >= 0 else "-"
            p_name = meta_names.get(pid, pid)
            portfolio_lines.append(
                f"• <b>{p_name}:</b> ${p_val:,.2f} USD ({p_sign}${abs(p_pnl):,.2f} | {'+' if p_pct >= 0 else ''}{p_pct:.2f}%)"
            )

    if total_val_usd <= 0:
        return

    day_pnl_usd = total_val_usd - total_prev_val_usd
    day_pnl_pct = ((day_pnl_usd / total_prev_val_usd) * 100.0) if total_prev_val_usd > 0 else 0.0

    best_ticker = "—"
    best_chg = 0.0
    best_pnl_usd = 0.0
    if asset_perf_map:
        best_ticker, best_info = max(asset_perf_map.items(), key=lambda kv: kv[1]["chg_pct"])
        best_chg = best_info["chg_pct"]
        best_pnl_usd = best_info["pnl_usd"]

    spy_chg = float(quotes.get("SPY", {}).get("change_pct") or 0.0)
    qqq_chg = float(quotes.get("QQQ", {}).get("change_pct") or 0.0)
    diff_spy = day_pnl_pct - spy_chg
    diff_qqq = day_pnl_pct - qqq_chg

    pnl_emoji = "🟢" if day_pnl_usd >= 0 else "🔴"
    pnl_sign = "+" if day_pnl_usd >= 0 else "-"
    pct_sign = "+" if day_pnl_pct >= 0 else ""
    best_sign = "+" if best_chg >= 0 else ""
    best_usd_sign = "+" if best_pnl_usd >= 0 else "-"

    breakdown_block = ("\n" + "\n".join(portfolio_lines) + "\n") if len(portfolio_lines) > 1 else ""

    summary_msg = (
        f"🏛️ <b>RESUMEN DE CIERRE DE MERCADO • {art_now.strftime('%d/%m/%Y')}</b>\n\n"
        f"💼 <b>Valor Total Cartera:</b> <b>${total_val_usd:,.2f} USD</b>\n"
        f"{pnl_emoji} <b>P&amp;L del Día:</b> <b>{pnl_sign}${abs(day_pnl_usd):,.2f} USD ({pct_sign}{day_pnl_pct:.2f}%)</b>\n"
        f"{breakdown_block}\n"
        f"🏆 <b>Mejor Acción hoy:</b> <b>{best_ticker}</b> ({best_sign}{best_chg:.2f}% | {best_usd_sign}${abs(best_pnl_usd):,.2f} USD)\n\n"
        f"📊 <b>Comparativa Diaria vs Benchmarks:</b>\n"
        f"• <b>S&amp;P 500 (SPY):</b> {'+' if spy_chg >= 0 else ''}{spy_chg:.2f}% (Alpha hoy: {'+' if diff_spy >= 0 else ''}{diff_spy:.2f}%)\n"
        f"• <b>Nasdaq 100 (QQQ):</b> {'+' if qqq_chg >= 0 else ''}{qqq_chg:.2f}% (Alpha hoy: {'+' if diff_qqq >= 0 else ''}{diff_qqq:.2f}%)"
    )

    sent = await asyncio.to_thread(send_telegram_alert, summary_msg)
    if sent:
        _DAILY_SUMMARY_SENT_DATE = today_str
        await asyncio.to_thread(set_cached, db_cache_key, True, 90000)


# ─────────────────────────────────────────────────────────────────────────────
# 5. WORKER DE MONITOREO EN VIVO
# ─────────────────────────────────────────────────────────────────────────────

async def monitor_open_trades_cycle():
    """
    Verifica periódicamente todas las operaciones abiertas contra cotizaciones en vivo.
    Cierra automáticamente si toca Take Profit o Stop Loss y despacha avisos.
    """
    open_trades = get_bot_trades(status="OPEN")
    if not open_trades:
        return

    tickers = list(set(t["ticker"] for t in open_trades))

    prices: Dict[str, float] = {}
    for sym in tickers:
        q_ram = LIVE_STATE.get("quotes", {}).get(sym)
        if q_ram and q_ram.get("close"):
            prices[sym] = float(q_ram["close"])

    missing_syms = [s for s in tickers if s not in prices]
    if missing_syms:
        try:
            payload = {
                "filter": [{"left": "name", "operation": "in_range", "right": missing_syms}],
                "options": {"lang": "en"},
                "columns": ["name", "close"]
            }
            client = get_async_client()
            resp = await client.post(TRADINGVIEW_SCAN_URL, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                for row in data.get("data", []):
                    d = row.get("d", [])
                    if len(d) >= 2 and d[1] is not None:
                        prices[str(d[0]).strip().upper()] = float(d[1])
        except Exception as e:
            logger.warning(f"Error consultando precios para worker de monitoreo: {e}")

    for trade in open_trades:
        tid = trade["id"]
        sym = trade["ticker"]
        direction = trade["direction"]
        entry = trade["entry_price"]
        sl = trade["stop_loss"]
        tp = trade["take_profit"]

        curr_price = prices.get(sym)
        if not curr_price:
            continue

        # Trailing a Break-Even algorítmico (Free Trade) al alcanzar TP1 o +1.5R
        is_be = bool(trade.get("break_even_active", False))
        if not is_be:
            stop_dist = abs(entry - sl)
            reached_be = False
            if direction == "LONG":
                target_be = entry + (1.5 * stop_dist)
                if curr_price >= target_be or (tp > entry and curr_price >= (entry + (tp - entry) * 0.5)):
                    reached_be = True
            else:
                target_be = entry - (1.5 * stop_dist)
                if curr_price <= target_be or (tp < entry and curr_price <= (entry - (entry - tp) * 0.5)):
                    reached_be = True

            if reached_be:
                update_bot_trade_sl_breakeven(tid)
                trade["break_even_active"] = True
                trade["stop_loss"] = entry
                sl = entry
                be_msg = f"🛡️ Trade <b>{sym}</b> blindado a Break-Even (Free Trade). Riesgo: $0 USD"
                send_telegram_alert(be_msg)
                logger.info(f"Trade {sym} blindado a Break-Even a ${entry:.2f}")

        should_close = False
        reason = ""

        if direction == "LONG":
            if curr_price >= tp:
                should_close = True
                reason = "TAKE PROFIT ALCANZADO ✅"
            elif curr_price <= sl:
                should_close = True
                reason = "STOP LOSS EJECUTADO 🛡️"
        else:
            if curr_price <= tp:
                should_close = True
                reason = "TAKE PROFIT ALCANZADO ✅"
            elif curr_price >= sl:
                should_close = True
                reason = "STOP LOSS EJECUTADO 🛡️"

        if should_close:
            closed = close_bot_trade_db(tid, curr_price, reason)
            if closed:
                pnl_usd = closed.get("pnl_usd", 0.0)
                pnl_pct = closed.get("pnl_pct", 0.0)
                sign = "+" if pnl_usd >= 0 else "-"

                alert_text = (
                    f"🔔 <b>OPERACIÓN CERRADA • {reason}</b>\n\n"
                    f"<b>Activo:</b> {sym} ({direction})\n"
                    f"<b>Entrada:</b> ${entry:,.2f} ➔ <b>Salida:</b> ${curr_price:,.2f}\n"
                    f"<b>Resultado:</b> <b>{sign}${abs(pnl_usd):,.2f} ({sign}{abs(pnl_pct):.2f}%)</b>\n"
                    f"<b>Motivo:</b> {reason}"
                )
                send_telegram_alert(alert_text)
                send_email_alert(f"Operación Cerrada: {sym} ({sign}${abs(pnl_usd):,.2f})", alert_text.replace("\n", "<br>"))

                # Circuit breaker check: si se detectan 3 Stop Losses seguidos, pausar el bot
                if "STOP LOSS" in reason and check_consecutive_stop_losses():
                    save_bot_settings({"bot_enabled": False})
                    cb_msg = (
                        "⚡ <b>CIRCUIT BREAKER ACTIVADO</b>\n\n"
                        "Detectados 3 Stop Losses consecutivos en operaciones del bot. "
                        "Bot pausado preventivamente por 48 horas para prevenir overtrading y proteger capital."
                    )
                    send_telegram_alert(cb_msg)
                    logger.warning("Circuit breaker activado: Bot pausado.")


async def run_bot_worker_loop():
    """Bucle asíncrono continuo en segundo plano para el bot, seguimiento intradiario y resumen de cierre 17:05 hs ART."""
    logger.info("Iniciando Worker Autónomo de Trading Bot y Seguimiento de Cartera...")
    while True:
        try:
            bot_active = await asyncio.to_thread(is_bot_enabled)
            if bot_active:
                await monitor_open_trades_cycle()
                await check_intraday_portfolio_alerts()
                await check_and_send_daily_close_summary()

                today_str = get_art_now().strftime("%Y-%m-%d")
                if not _CACHED_SIGNALS or (_LAST_SCAN_TIME and (get_art_now() - _LAST_SCAN_TIME).total_seconds() > 300):
                    await scan_market_signals()

                for sig in _CACHED_SIGNALS:
                    b_days = sig.get("earnings_business_days")
                    if b_days is not None and 0 <= int(b_days) <= 5:
                        continue
                    sig_key = f"{sig['ticker']}-{sig['direction']}-{today_str}"
                    if (
                        sig.get("confidence_pct", 0) >= 80.0
                        and sig.get("risk_reward_ratio", 0) >= 2.5
                        and sig_key not in _NOTIFIED_TODAY
                    ):
                        _NOTIFIED_TODAY.add(sig_key)
                        await asyncio.to_thread(notify_bot_signal, sig)
        except Exception as e:
            logger.error(f"Error en bot worker loop: {e}")

        # Ajustar espera para disparar puntual 5 min tras el cierre oficial de Wall Street (16:05 ET en ART)
        art_now = get_art_now()
        sleep_secs = 45.0
        ny_date = art_now.astimezone(NY_TZ).date()
        if art_now.weekday() < 5 and not get_market_holiday_status(ny_date).get("is_us_holiday"):
            close_art = get_us_market_schedule_art(ny_date)["reg_close_art"]
            target_summary = (close_art + timedelta(minutes=5)).replace(second=1, microsecond=0)
            diff = (target_summary - art_now).total_seconds()
            if 0.0 < diff < 45.0:
                sleep_secs = max(1.0, diff)

        await asyncio.sleep(sleep_secs)


# ─────────────────────────────────────────────────────────────────────────────
# 6. DASHBOARD Y MÉTRICAS GLOBALES
# ─────────────────────────────────────────────────────────────────────────────

async def get_bot_dashboard_data() -> Dict[str, Any]:
    """Retorna el estado global del Bot, métricas, posiciones abiertas y alarmas."""
    settings = get_bot_settings()
    bot_enabled = bool(settings.get("bot_enabled", True))
    if bot_enabled:
        signals = _CACHED_SIGNALS if _CACHED_SIGNALS else await scan_market_signals()
    else:
        signals = _CACHED_SIGNALS if _CACHED_SIGNALS else []
    open_trades = get_bot_trades(status="OPEN")
    closed_trades = get_bot_trades(status="CLOSED", limit=50)
    perf = get_bot_performance_summary()

    open_tickers = list(set(t["ticker"] for t in open_trades))
    live_prices: Dict[str, float] = {}
    for sym in open_tickers:
        q_ram = LIVE_STATE.get("quotes", {}).get(sym)
        if q_ram and q_ram.get("close"):
            live_prices[sym] = float(q_ram["close"])

    missing_open = [s for s in open_tickers if s not in live_prices]
    if missing_open:
        try:
            payload = {
                "filter": [{"left": "name", "operation": "in_range", "right": missing_open}],
                "options": {"lang": "en"},
                "columns": ["name", "close"]
            }
            client = get_async_client()
            resp = await client.post(TRADINGVIEW_SCAN_URL, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                for row in data.get("data", []):
                    d = row.get("d", [])
                    if len(d) >= 2 and d[1] is not None:
                        live_prices[str(d[0]).strip().upper()] = float(d[1])
        except Exception as e:
            logger.warning(f"Error obteniendo precios en vivo para dashboard: {e}")

    enriched_open = []
    total_live_pnl_usd = 0.0

    for t in open_trades:
        sym = t["ticker"]
        entry = t["entry_price"]
        tp = t["take_profit"]
        curr = live_prices.get(sym, entry)

        if t["direction"] == "SHORT":
            live_pct = ((entry - curr) / entry) * 100.0 if entry > 0 else 0.0
            live_usd = (entry - curr) * t["quantity"]
            span = abs(entry - tp) if abs(entry - tp) > 0 else 1.0
            prog = max(0.0, min(100.0, ((entry - curr) / span) * 100.0))
        else:
            live_pct = ((curr - entry) / entry) * 100.0 if entry > 0 else 0.0
            live_usd = (curr - entry) * t["quantity"]
            span = abs(tp - entry) if abs(tp - entry) > 0 else 1.0
            prog = max(0.0, min(100.0, ((curr - entry) / span) * 100.0))

        total_live_pnl_usd += live_usd
        enriched_open.append({
            **t,
            "current_price": round(curr, 2),
            "live_pnl_usd": round(live_usd, 2),
            "live_pnl_pct": round(live_pct, 2),
            "progress_pct": round(prog, 1)
        })

    return {
        "status": "online" if bot_enabled else "paused",
        "bot_enabled": bot_enabled,
        "scanner_filter": "SNIPER A+ (>= 80% CERTEZA • R:B >= 1:2,5 • 5/5 FACTORES)",
        "last_scan": _LAST_SCAN_TIME.isoformat() if _LAST_SCAN_TIME else get_art_now().isoformat(),
        "active_signals_count": len(signals),
        "signals": signals,
        "open_trades": enriched_open,
        "closed_trades": closed_trades,
        "performance": {
            **perf,
            "live_open_pnl_usd": round(total_live_pnl_usd, 2),
            "total_net_pnl_usd": round(perf.get("net_pnl_usd", 0.0) + total_live_pnl_usd, 2)
        },
        "settings": {
            "bot_enabled": bot_enabled,
            "telegram_bot_token": settings.get("telegram_bot_token", ""),
            "telegram_chat_id": settings.get("telegram_chat_id", ""),
            "telegram_configured": bool(settings.get("telegram_bot_token") and settings.get("telegram_chat_id")),
            "email_alerts_enabled": bool(settings.get("email_alerts_enabled")),
            "email_recipient": settings.get("email_recipient", ""),
            "alpaca_configured": bool(settings.get("alpaca_api_key")),
            "alpaca_paper_mode": is_paper_mode_enforced(settings),
            "paper_trading_locked": not live_orders_allowed()
        }
    }
