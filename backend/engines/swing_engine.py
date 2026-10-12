# -*- coding: utf-8 -*-
"""
swing_engine.py — AlphaCEDEAR Pro Terminal
Scanner 100% Tecnico LONG / SHORT con Smart Money Concepts (SMC).
"""

import sys
from pathlib import Path
import numpy as np
import pandas as pd
import yfinance as yf
from typing import Dict, Any, List, Optional

BACKEND_DIR = Path(__file__).parent.parent
sys.path.insert(0, str(BACKEND_DIR))


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS TECNICOS
# ─────────────────────────────────────────────────────────────────────────────

def _ema(s: pd.Series, p: int) -> pd.Series:
    return s.ewm(span=p, adjust=False).mean()

def _sma(s: pd.Series, p: int) -> pd.Series:
    return s.rolling(p).mean()

def _rsi(s: pd.Series, p: int = 14) -> pd.Series:
    d = s.diff()
    g = d.clip(lower=0).rolling(p).mean()
    l = (-d.clip(upper=0)).rolling(p).mean()
    return 100 - 100 / (1 + g / l.replace(0, np.nan))

def _atr(df: pd.DataFrame, p: int = 14) -> pd.Series:
    hl = df["High"] - df["Low"]
    hc = (df["High"] - df["Close"].shift(1)).abs()
    lc = (df["Low"]  - df["Close"].shift(1)).abs()
    return pd.concat([hl, hc, lc], axis=1).max(axis=1).rolling(p).mean()

def _vwap_rolling(df: pd.DataFrame, p: int = 20) -> pd.Series:
    tp  = (df["High"] + df["Low"] + df["Close"]) / 3
    vol = df["Volume"].replace(0, np.nan)
    return (tp * vol).rolling(p).sum() / vol.rolling(p).sum()

def _rvol(df: pd.DataFrame, p: int = 20) -> pd.Series:
    avg = df["Volume"].rolling(p).mean()
    return df["Volume"] / avg.replace(0, np.nan)


def _prepare_df(ticker_usd: str, period: str = "6mo") -> Optional[pd.DataFrame]:
    """Descarga OHLCV 1D y calcula todos los indicadores."""
    try:
        df = yf.download(ticker_usd, period=period, interval="1d",
                         auto_adjust=True, progress=False)
        if df is None or len(df) < 50:
            return None

        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)

        df = df.copy()
        c = df["Close"]

        df["EMA9"]    = _ema(c, 9)
        df["EMA21"]   = _ema(c, 21)
        df["EMA50"]   = _ema(c, 50)
        df["SMA200"]  = _sma(c, 200)
        df["VWAP20"]  = _vwap_rolling(df, 20)
        df["RSI14"]   = _rsi(c, 14)
        df["RVOL20"]  = _rvol(df, 20)
        df["ATR14"]   = _atr(df, 14)

        ema12        = _ema(c, 12)
        ema26        = _ema(c, 26)
        df["MACD"]   = ema12 - ema26
        df["MACDs"]  = _ema(df["MACD"], 9)
        df["MACDh"]  = df["MACD"] - df["MACDs"]

        return df.dropna(subset=["EMA50", "ATR14", "RSI14"])
    except Exception as e:
        print(f"    [WARN] swing_engine: error descargando {ticker_usd}: {e}")
        return None


# ─────────────────────────────────────────────────────────────────────────────
# DETECCION SMC
# ─────────────────────────────────────────────────────────────────────────────

def detect_liquidity_sweep(df: pd.DataFrame, lookback: int = 15) -> Dict[str, Any]:
    """
    Bullish Sweep: la vela actual barre el minimo de N ruedas previas
    pero cierra POR ENCIMA de ese minimo (rechazo alcista).
    Bearish Sweep: la vela actual barre el maximo de N ruedas previas
    pero cierra POR DEBAJO de ese maximo (rechazo bajista).
    """
    last  = df.iloc[-1]
    prev  = df.iloc[-lookback:-1]

    swing_low  = float(prev["Low"].min())
    swing_high = float(prev["High"].max())

    bullish_sweep = bool(
        float(last["Low"])   < swing_low and
        float(last["Close"]) > swing_low
    )
    bearish_sweep = bool(
        float(last["High"])  > swing_high and
        float(last["Close"]) < swing_high
    )

    return {
        "bullish_sweep": bullish_sweep,
        "bearish_sweep": bearish_sweep,
        "swing_low":     round(swing_low, 4),
        "swing_high":    round(swing_high, 4),
    }


def detect_order_blocks(df: pd.DataFrame, n_recent: int = 40) -> Dict[str, Any]:
    """
    Demand OB (LONG): ultima vela bajista (close < open) seguida de movimiento
    alcista fuerte (siguiente vela sube > 1.5 * ATR promedio).
    Supply OB (SHORT): ultima vela alcista seguida de caida fuerte.
    Retorna las zonas (high/low) del bloque mas reciente dentro de N_recent velas.
    """
    sub     = df.iloc[-n_recent:].copy().reset_index(drop=True)
    atr_avg = float(sub["ATR14"].mean())

    demand_ob = None
    supply_ob = None

    for i in range(len(sub) - 2, 0, -1):
        row      = sub.iloc[i]
        next_row = sub.iloc[i + 1]

        # Demand OB: vela bajista + impulso alcista posterior
        if (float(row["Close"]) < float(row["Open"]) and
                float(next_row["Close"]) - float(next_row["Open"]) > 1.5 * atr_avg):
            demand_ob = {
                "zone_high": round(float(row["High"]), 4),
                "zone_low":  round(float(row["Low"]),  4),
                "midpoint":  round((float(row["High"]) + float(row["Low"])) / 2, 4),
                "bars_ago":  len(sub) - 1 - i,
            }
            break

    for i in range(len(sub) - 2, 0, -1):
        row      = sub.iloc[i]
        next_row = sub.iloc[i + 1]

        # Supply OB: vela alcista + impulso bajista posterior
        if (float(row["Close"]) > float(row["Open"]) and
                float(next_row["Open"]) - float(next_row["Close"]) > 1.5 * atr_avg):
            supply_ob = {
                "zone_high": round(float(row["High"]), 4),
                "zone_low":  round(float(row["Low"]),  4),
                "midpoint":  round((float(row["High"]) + float(row["Low"])) / 2, 4),
                "bars_ago":  len(sub) - 1 - i,
            }
            break

    return {"demand_ob": demand_ob, "supply_ob": supply_ob}


def detect_fvg(df: pd.DataFrame, n_recent: int = 30) -> Dict[str, Any]:
    """
    Fair Value Gap (FVG):
    Bullish FVG: Low[i+2] > High[i]   --> gap alcista entre vela i e i+2
    Bearish FVG: High[i+2] < Low[i]   --> gap bajista
    Retorna el FVG mas reciente y si el precio esta dentro de el.
    """
    sub   = df.iloc[-n_recent:].copy().reset_index(drop=True)
    close = float(df.iloc[-1]["Close"])

    bull_fvg = None
    bear_fvg = None

    for i in range(len(sub) - 3, -1, -1):
        h0, l2 = float(sub.iloc[i]["High"]), float(sub.iloc[i + 2]["Low"])
        if l2 > h0:
            bull_fvg = {
                "fvg_high":     round(l2, 4),
                "fvg_low":      round(h0, 4),
                "midpoint":     round((l2 + h0) / 2, 4),
                "price_inside": bool(h0 < close < l2),
                "bars_ago":     int(len(sub) - 1 - i),
            }
            break

    for i in range(len(sub) - 3, -1, -1):
        l0, h2 = float(sub.iloc[i]["Low"]), float(sub.iloc[i + 2]["High"])
        if h2 < l0:
            bear_fvg = {
                "fvg_high":     round(l0, 4),
                "fvg_low":      round(h2, 4),
                "midpoint":     round((l0 + h2) / 2, 4),
                "price_inside": bool(h2 < close < l0),
                "bars_ago":     int(len(sub) - 1 - i),
            }
            break

    return {"bullish_fvg": bull_fvg, "bearish_fvg": bear_fvg}


# ─────────────────────────────────────────────────────────────────────────────
# PLAN OPERATIVO AUTOMATIZADO
# ─────────────────────────────────────────────────────────────────────────────

def _build_trade_plan(
    direction: str,
    entry: float,
    atr: float,
    setup_name: str,
    conviction: float,
    notes: List[str],
) -> Optional[Dict[str, Any]]:
    """
    Construye el plan de trade con SL/TP basados en ATR.
    Solo retorna el setup si R:R >= 1.8.
    """
    if direction == "LONG":
        sl   = round(entry - 1.5 * atr, 4)
        tp1  = round(entry + 2.0 * atr, 4)
        tp2  = round(entry + 3.5 * atr, 4)
    else:  # SHORT
        sl   = round(entry + 1.5 * atr, 4)
        tp1  = round(entry - 2.0 * atr, 4)
        tp2  = round(entry - 3.5 * atr, 4)

    risk   = abs(entry - sl)
    rr_tp1 = round(abs(tp1 - entry) / risk, 2) if risk > 0 else 0.0
    rr_tp2 = round(abs(tp2 - entry) / risk, 2) if risk > 0 else 0.0
    rr     = rr_tp2  # Ratio Riesgo/Beneficio al objetivo maximo (TP2)

    if rr < 1.8:
        return None

    return {
        "direction":     direction,
        "setup_name":    setup_name,
        "conviction":    round(conviction, 1),
        "entry_price":   round(entry, 4),
        "stop_loss":     sl,
        "take_profit1":  tp1,
        "take_profit2":  tp2,
        "risk_reward":   rr,
        "risk_reward_tp1": rr_tp1,
        "atr14":         round(atr, 4),
        "notes":         notes,
    }


# ─────────────────────────────────────────────────────────────────────────────
# ESCANER PRINCIPAL
# ─────────────────────────────────────────────────────────────────────────────

def scan_swing_setups(ticker_usd: str) -> Dict[str, Any]:
    """
    Escanea el activo en busca de setups LONG y SHORT.
    Retorna hasta N setups por direccion, cada uno con su plan operativo.
    """
    df = _prepare_df(ticker_usd)
    if df is None:
        return {"ticker": ticker_usd, "error": "Datos insuficientes", "longs": [], "shorts": []}

    last  = df.iloc[-1]
    close = float(last["Close"])
    atr   = float(last["ATR14"])
    rsi   = float(last["RSI14"])
    rvol  = float(last["RVOL20"])
    ema9  = float(last["EMA9"])
    ema21 = float(last["EMA21"])
    ema50 = float(last["EMA50"])
    sma200_val = last["SMA200"]
    sma200 = float(sma200_val) if not pd.isna(sma200_val) else None
    vwap  = float(last["VWAP20"])
    macd  = float(last["MACD"])
    macds = float(last["MACDs"])
    macdh = float(last["MACDh"])

    sweep = detect_liquidity_sweep(df, lookback=15)
    obs   = detect_order_blocks(df, n_recent=40)
    fvgs  = detect_fvg(df, n_recent=25)

    longs:  List[Dict] = []
    shorts: List[Dict] = []

    # ── SETUP 1: Bullish Liquidity Sweep + Rechazo ─────────────────────────
    if sweep["bullish_sweep"]:
        conv = 55.0
        notes = ["Sweep alcista del minimo de 15 ruedas detectado"]
        if close > ema21:  conv += 10; notes.append("Precio > EMA21")
        if rsi < 55:       conv += 8;  notes.append(f"RSI={rsi:.1f} no sobrecomprado")
        if macdh > 0:      conv += 7;  notes.append("Histograma MACD positivo")
        if rvol > 1.2:     conv += 5;  notes.append(f"RVOL={rvol:.2f} alto")
        # Entrada: ligeramente sobre el cierre / zona de OB si existe
        entry = close
        if obs["demand_ob"] and obs["demand_ob"]["bars_ago"] <= 5:
            entry = obs["demand_ob"]["zone_high"]
            notes.append("Entrada refinada en OB de demanda cercano")
        plan = _build_trade_plan("LONG", entry, atr, "Bullish Liquidity Sweep", min(conv, 95), notes)
        if plan:
            longs.append(plan)

    # ── SETUP 2: Demand Order Block Bounce ─────────────────────────────────
    demand = obs.get("demand_ob")
    if demand and demand["bars_ago"] <= 8:
        dist = ((close - demand["zone_high"]) / close) * 100
        if abs(dist) <= 5.0:  # precio cerca del OB
            conv  = 50.0
            notes = [f"OB de demanda a {demand['bars_ago']} ruedas atras ({demand['zone_low']:.2f}-{demand['zone_high']:.2f})"]
            if close > ema50:  conv += 10; notes.append("Precio sobre EMA50")
            if sma200 and close > sma200: conv += 8; notes.append("Precio sobre SMA200")
            if rsi < 50:       conv += 7;  notes.append(f"RSI={rsi:.1f}")
            if macd > macds:   conv += 5;  notes.append("MACD sobre Signal")
            entry = demand["zone_high"]
            plan  = _build_trade_plan("LONG", entry, atr, "Demand Order Block Bounce", min(conv, 95), notes)
            if plan:
                longs.append(plan)

    # ── SETUP 3: Bullish FVG Fill + Continuacion ───────────────────────────
    bfvg = fvgs.get("bullish_fvg")
    if bfvg and bfvg["price_inside"]:
        conv  = 50.0
        notes = [f"FVG alcista activo ({bfvg['fvg_low']:.2f}-{bfvg['fvg_high']:.2f}), precio dentro"]
        if close > vwap:  conv += 10; notes.append("Precio sobre VWAP20")
        if rsi >= 40 and rsi <= 60: conv += 8; notes.append(f"RSI={rsi:.1f} zona optima")
        if macdh > 0:     conv += 7;  notes.append("Momentum MACD positivo")
        entry = bfvg["midpoint"]
        plan  = _build_trade_plan("LONG", entry, atr, "Bullish FVG Fill + Continuation", min(conv, 95), notes)
        if plan:
            longs.append(plan)

    # ── SETUP 4: EMA Stack LONG (9 > 21 > 50, precio encima) ──────────────
    if close > ema9 > ema21 > ema50:
        conv  = 45.0
        notes = ["Stack EMA alcista completo (9 > 21 > 50)"]
        if sma200 and close > sma200: conv += 10; notes.append("Sobre SMA200")
        if rvol > 1.5:   conv += 8;  notes.append(f"RVOL={rvol:.2f}")
        if rsi < 65:     conv += 7;  notes.append(f"RSI={rsi:.1f} no sobrecomprado")
        if macdh > 0:    conv += 5;  notes.append("MACD en expansion")
        # Entrada: pullback a EMA9
        entry = ema9
        plan  = _build_trade_plan("LONG", entry, atr, "EMA Stack Pullback LONG", min(conv, 90), notes)
        if plan:
            longs.append(plan)

    # ── SETUP 5: Bearish Liquidity Sweep + Rechazo ─────────────────────────
    if sweep["bearish_sweep"]:
        conv  = 55.0
        notes = ["Sweep bajista del maximo de 15 ruedas detectado"]
        if close < ema21:  conv += 10; notes.append("Precio < EMA21")
        if rsi > 45:       conv += 8;  notes.append(f"RSI={rsi:.1f} no sobrevendido")
        if macdh < 0:      conv += 7;  notes.append("Histograma MACD negativo")
        if rvol > 1.2:     conv += 5;  notes.append(f"RVOL={rvol:.2f} alto")
        entry = close
        if obs["supply_ob"] and obs["supply_ob"]["bars_ago"] <= 5:
            entry = obs["supply_ob"]["zone_low"]
            notes.append("Entrada refinada en OB de oferta cercano")
        plan = _build_trade_plan("SHORT", entry, atr, "Bearish Liquidity Sweep", min(conv, 95), notes)
        if plan:
            shorts.append(plan)

    # ── SETUP 6: Supply Order Block Rejection ──────────────────────────────
    supply = obs.get("supply_ob")
    if supply and supply["bars_ago"] <= 8:
        dist = ((supply["zone_low"] - close) / close) * 100
        if abs(dist) <= 5.0:
            conv  = 50.0
            notes = [f"OB de oferta a {supply['bars_ago']} ruedas atras ({supply['zone_low']:.2f}-{supply['zone_high']:.2f})"]
            if close < ema50:  conv += 10; notes.append("Precio bajo EMA50")
            if sma200 and close < sma200: conv += 8; notes.append("Precio bajo SMA200")
            if rsi > 50:       conv += 7;  notes.append(f"RSI={rsi:.1f}")
            if macd < macds:   conv += 5;  notes.append("MACD bajo Signal")
            entry = supply["zone_low"]
            plan  = _build_trade_plan("SHORT", entry, atr, "Supply Order Block Rejection", min(conv, 95), notes)
            if plan:
                shorts.append(plan)

    # ── SETUP 7: Bearish FVG Fill + Continuacion ───────────────────────────
    bfvg2 = fvgs.get("bearish_fvg")
    if bfvg2 and bfvg2["price_inside"]:
        conv  = 50.0
        notes = [f"FVG bajista activo ({bfvg2['fvg_low']:.2f}-{bfvg2['fvg_high']:.2f}), precio dentro"]
        if close < vwap:  conv += 10; notes.append("Precio bajo VWAP20")
        if rsi >= 40 and rsi <= 60: conv += 8; notes.append(f"RSI={rsi:.1f} zona optima")
        if macdh < 0:     conv += 7;  notes.append("Momentum MACD negativo")
        entry = bfvg2["midpoint"]
        plan  = _build_trade_plan("SHORT", entry, atr, "Bearish FVG Fill + Continuation", min(conv, 95), notes)
        if plan:
            shorts.append(plan)

    # ── SETUP 8: EMA Stack SHORT (9 < 21 < 50, precio debajo) ─────────────
    if close < ema9 < ema21 < ema50:
        conv  = 45.0
        notes = ["Stack EMA bajista completo (precio < 9 < 21 < 50)"]
        if sma200 and close < sma200: conv += 10; notes.append("Bajo SMA200")
        if rvol > 1.5:   conv += 8;  notes.append(f"RVOL={rvol:.2f}")
        if rsi > 35:     conv += 7;  notes.append(f"RSI={rsi:.1f} no sobrevendido")
        if macdh < 0:    conv += 5;  notes.append("MACD en expansion negativa")
        entry = ema9
        plan  = _build_trade_plan("SHORT", entry, atr, "EMA Stack Pullback SHORT", min(conv, 90), notes)
        if plan:
            shorts.append(plan)

    # Ordenar por conviccion descendente y limitar a top 3
    longs.sort(key=lambda x: x["conviction"], reverse=True)
    shorts.sort(key=lambda x: x["conviction"], reverse=True)

    return {
        "ticker":      ticker_usd,
        "last_close":  round(close, 4),
        "atr14":       round(atr, 4),
        "rsi14":       round(rsi, 2),
        "rvol":        round(rvol, 2),
        "ema9":        round(ema9, 4),
        "ema21":       round(ema21, 4),
        "ema50":       round(ema50, 4),
        "sma200":      round(sma200, 4) if sma200 else None,
        "vwap20":      round(vwap, 4),
        "smc": {
            "liquidity_sweep": sweep,
            "order_blocks":    obs,
            "fvg":             fvgs,
        },
        "longs":  longs[:3],
        "shorts": shorts[:3],
    }
