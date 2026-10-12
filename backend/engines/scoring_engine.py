# -*- coding: utf-8 -*-
"""
scoring_engine.py — AlphaCEDEAR Pro Terminal
Score Hibrido 50/50 (Fundamental + Tecnico) de 0 a 100 pts.
"""

import sys
from pathlib import Path
import numpy as np
import pandas as pd
import yfinance as yf
from typing import Dict, Any, Optional

# Importar motor de valuacion del nucleo
BACKEND_DIR = Path(__file__).parent.parent
sys.path.insert(0, str(BACKEND_DIR))
from core_backend_init import calculate_fair_value_and_arbitrage


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS TECNICOS
# ─────────────────────────────────────────────────────────────────────────────

def _ema(series: pd.Series, period: int) -> pd.Series:
    return series.ewm(span=period, adjust=False).mean()


def _sma(series: pd.Series, period: int) -> pd.Series:
    return series.rolling(window=period).mean()


def _rsi(series: pd.Series, period: int = 14) -> pd.Series:
    delta = series.diff()
    gain  = delta.clip(lower=0).rolling(period).mean()
    loss  = (-delta.clip(upper=0)).rolling(period).mean()
    rs    = gain / loss.replace(0, np.nan)
    return 100 - (100 / (1 + rs))


def _vwap_rolling(df: pd.DataFrame, period: int = 20) -> pd.Series:
    """VWAP movil de N ruedas usando precio tipico."""
    typical = (df["High"] + df["Low"] + df["Close"]) / 3
    vol     = df["Volume"].replace(0, np.nan)
    pv      = (typical * vol).rolling(period).sum()
    vv      = vol.rolling(period).sum()
    return pv / vv


def _rvol(df: pd.DataFrame, period: int = 20) -> pd.Series:
    """Volumen relativo vs media movil de N ruedas."""
    avg = df["Volume"].rolling(period).mean()
    return df["Volume"] / avg.replace(0, np.nan)


def get_technical_indicators(ticker_usd: str, period: str = "6mo") -> Optional[pd.DataFrame]:
    """Descarga OHLCV y calcula todos los indicadores tecnicos necesarios."""
    try:
        df = yf.download(ticker_usd, period=period, interval="1d",
                         auto_adjust=True, progress=False)
        if df is None or len(df) < 30:
            return None

        # Aplanar columnas multi-nivel si existen (cuando se descarga un solo ticker)
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)

        df = df.copy()
        close = df["Close"]

        df["EMA9"]   = _ema(close, 9)
        df["EMA21"]  = _ema(close, 21)
        df["EMA50"]  = _ema(close, 50)
        df["SMA200"] = _sma(close, 200)
        df["VWAP20"] = _vwap_rolling(df, 20)
        df["RSI14"]  = _rsi(close, 14)
        df["RVOL20"] = _rvol(df, 20)

        # MACD
        ema12 = _ema(close, 12)
        ema26 = _ema(close, 26)
        df["MACD"]        = ema12 - ema26
        df["MACD_Signal"] = _ema(df["MACD"], 9)
        df["MACD_Hist"]   = df["MACD"] - df["MACD_Signal"]

        # ATR (14)
        hl = df["High"] - df["Low"]
        hc = (df["High"] - close.shift(1)).abs()
        lc = (df["Low"]  - close.shift(1)).abs()
        df["ATR14"] = pd.concat([hl, hc, lc], axis=1).max(axis=1).rolling(14).mean()

        # Soporte como minimo de 20 y 50 ruedas
        df["Support20"] = df["Low"].rolling(20).min()
        df["Support50"] = df["Low"].rolling(50).min()

        return df.dropna(subset=["EMA50", "RSI14"])
    except Exception as e:
        print(f"    [WARN] Error descargando datos tecnicos para {ticker_usd}: {e}")
        return None


# ─────────────────────────────────────────────────────────────────────────────
# PATA FUNDAMENTAL (50 pts)
# ─────────────────────────────────────────────────────────────────────────────

def score_fundamental(
    yf_info: Dict[str, Any],
    valuation: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Calcula los 50 puntos fundamentales:
      - Valuacion vs FV Compuesto (25 pts)
      - Calidad y rentabilidad (25 pts)
    """
    details = {}
    total   = 0.0

    # ── SUB-PATA A: Valuacion (25 pts) ────────────────────────────────────────
    val_score = 0.0

    # 1. Descuento vs Fair Value Compuesto (max 10 pts)
    upside = valuation.get("upside_potential_pct", 0.0)
    if   upside >= 30:  uv = 10.0
    elif upside >= 20:  uv = 8.0
    elif upside >= 10:  uv = 5.0
    elif upside >= 0:   uv = 2.0
    elif upside >= -10: uv = 1.0
    else:               uv = 0.0
    val_score += uv
    details["upside_vs_fv_pts"] = uv

    # 2. Forward P/E (max 5 pts)
    fpe = yf_info.get("forwardPE") or 0.0
    if   0 < fpe <= 15:  fp = 5.0
    elif 0 < fpe <= 22:  fp = 4.0
    elif 0 < fpe <= 28:  fp = 3.0
    elif 0 < fpe <= 35:  fp = 1.5
    elif fpe > 35:       fp = 0.0
    else:                fp = 2.0   # negativo/N/D -> neutral
    val_score += fp
    details["forward_pe_pts"] = fp

    # 3. PEG Ratio (max 5 pts)
    peg = yf_info.get("pegRatio") or 0.0
    if   0 < peg <= 1.0: pg = 5.0
    elif 0 < peg <= 1.5: pg = 4.0
    elif 0 < peg <= 2.0: pg = 3.0
    elif 0 < peg <= 3.0: pg = 1.5
    elif peg > 3.0:      pg = 0.0
    else:                pg = 2.0
    val_score += pg
    details["peg_ratio_pts"] = pg

    # 4. EV/EBITDA (max 3 pts)
    ev_eb = yf_info.get("enterpriseToEbitda") or 0.0
    if   0 < ev_eb <= 10:  ev = 3.0
    elif 0 < ev_eb <= 15:  ev = 2.5
    elif 0 < ev_eb <= 20:  ev = 1.5
    elif 0 < ev_eb <= 30:  ev = 0.5
    elif ev_eb > 30:       ev = 0.0
    else:                  ev = 1.5
    val_score += ev
    details["ev_ebitda_pts"] = ev

    # 5. FCF Yield (max 2 pts): FCF / Market Cap
    fcf  = yf_info.get("freeCashflow") or 0
    mcap = yf_info.get("marketCap")    or 0
    fcf_yield = (fcf / mcap * 100) if mcap > 0 else 0.0
    if   fcf_yield >= 5:    fy = 2.0
    elif fcf_yield >= 3:    fy = 1.5
    elif fcf_yield >= 1:    fy = 1.0
    elif fcf_yield >= 0:    fy = 0.5
    else:                   fy = 0.0
    val_score += fy
    details["fcf_yield_pts"] = fy

    total += val_score
    details["fundamental_valuation_subtotal"] = round(val_score, 2)

    # ── SUB-PATA B: Calidad y Rentabilidad (25 pts) ───────────────────────────
    qual_score = 0.0

    # 6. ROE (max 8 pts)
    roe = (yf_info.get("returnOnEquity") or 0.0) * 100
    if   roe >= 30: re = 8.0
    elif roe >= 20: re = 6.0
    elif roe >= 12: re = 4.0
    elif roe >= 5:  re = 2.0
    else:           re = 0.0
    qual_score += re
    details["roe_pts"] = re

    # 7. ROIC proxy via operatingMargins * assetTurnover (max 7 pts)
    roic_proxy = (yf_info.get("returnOnAssets") or 0.0) * 100
    if   roic_proxy >= 20: ri = 7.0
    elif roic_proxy >= 12: ri = 5.0
    elif roic_proxy >= 6:  ri = 3.0
    elif roic_proxy >= 0:  ri = 1.0
    else:                  ri = 0.0
    qual_score += ri
    details["roic_proxy_pts"] = ri

    # 8. Margen Operativo (max 5 pts)
    op_margin = (yf_info.get("operatingMargins") or 0.0) * 100
    if   op_margin >= 25: om = 5.0
    elif op_margin >= 15: om = 4.0
    elif op_margin >= 8:  om = 2.5
    elif op_margin >= 0:  om = 1.0
    else:                 om = 0.0
    qual_score += om
    details["op_margin_pts"] = om

    # 9. Crecimiento de Ingresos YoY (max 3 pts)
    rev_g = (yf_info.get("revenueGrowth") or 0.0) * 100
    if   rev_g >= 20: rg = 3.0
    elif rev_g >= 10: rg = 2.0
    elif rev_g >= 5:  rg = 1.0
    elif rev_g >= 0:  rg = 0.5
    else:             rg = 0.0
    qual_score += rg
    details["revenue_growth_pts"] = rg

    # 10. Crecimiento EPS (max 2 pts)
    eps_g = (yf_info.get("earningsGrowth") or 0.0) * 100
    if   eps_g >= 20: eg = 2.0
    elif eps_g >= 10: eg = 1.5
    elif eps_g >= 0:  eg = 0.75
    else:             eg = 0.0
    qual_score += eg
    details["eps_growth_pts"] = eg

    total += qual_score
    details["fundamental_quality_subtotal"] = round(qual_score, 2)
    details["fundamental_total"] = round(total, 2)

    return details


# ─────────────────────────────────────────────────────────────────────────────
# PATA TECNICA (50 pts)
# ─────────────────────────────────────────────────────────────────────────────

def score_technical(df_tech: pd.DataFrame) -> Dict[str, Any]:
    """
    Calcula los 50 puntos tecnicos:
      - Tendencia y Valor (20 pts): precio vs EMA20/50/SMA200/VWAP20
      - Estructura y Descuento (20 pts): posicion 52W + soporte 20/50
      - Momentum y Flujo (10 pts): RSI14 + RVOL
    """
    details = {}
    total   = 0.0

    last = df_tech.iloc[-1]
    close   = float(last["Close"])
    ema9    = float(last["EMA9"])
    ema21   = float(last["EMA21"])
    ema50   = float(last["EMA50"])
    sma200  = float(last["SMA200"]) if not pd.isna(last["SMA200"]) else None
    vwap20  = float(last["VWAP20"])
    rsi     = float(last["RSI14"])
    rvol    = float(last["RVOL20"])
    sup20   = float(last["Support20"])
    sup50   = float(last["Support50"])

    high_52w = float(df_tech["High"].rolling(252).max().iloc[-1])
    low_52w  = float(df_tech["Low"].rolling(252).min().iloc[-1])

    # ── SUB-PATA A: Tendencia (20 pts) ────────────────────────────────────────
    trend_score = 0.0

    # vs EMA 9/21 (5 pts)
    if close > ema9 and close > ema21: te = 5.0
    elif close > ema21:                te = 3.0
    elif close > ema9:                 te = 2.0
    else:                              te = 0.0
    trend_score += te
    details["vs_ema9_21_pts"] = te

    # vs EMA 50 (7 pts)
    if close > ema50: t50 = 7.0
    else:             t50 = 0.0
    trend_score += t50
    details["vs_ema50_pts"] = t50

    # vs SMA 200 (5 pts)
    if sma200 is not None:
        if close > sma200: t200 = 5.0
        else:              t200 = 0.0
    else:
        t200 = 2.5   # N/D -> neutral
    trend_score += t200
    details["vs_sma200_pts"] = t200

    # vs VWAP 20 ruedas (3 pts)
    if close > vwap20: tv = 3.0
    else:              tv = 0.0
    trend_score += tv
    details["vs_vwap20_pts"] = tv

    total += trend_score
    details["technical_trend_subtotal"] = round(trend_score, 2)

    # ── SUB-PATA B: Estructura y Descuento (20 pts) ───────────────────────────
    struct_score = 0.0
    rng_52w = high_52w - low_52w

    # Posicion en rango 52W (0-100%) -> puntos
    pos_52w_pct = ((close - low_52w) / rng_52w * 100) if rng_52w > 0 else 50.0
    drawdown_52w = ((close - high_52w) / high_52w * 100) if high_52w > 0 else 0.0

    # Mayor descuento desde max = mas "barato" = mas puntaje (hasta cierto limite)
    if   drawdown_52w <= -30: dd = 12.0
    elif drawdown_52w <= -20: dd = 10.0
    elif drawdown_52w <= -12: dd = 8.0
    elif drawdown_52w <= -6:  dd = 5.0
    elif drawdown_52w <= -2:  dd = 2.5
    else:                     dd = 1.0  # cerca o en maximo
    struct_score += dd
    details["drawdown_52w_pts"] = dd
    details["drawdown_52w_pct"] = round(drawdown_52w, 2)
    details["pos_52w_range_pct"] = round(pos_52w_pct, 2)

    # Cercanía al soporte de 20 ruedas (max 4 pts): cuanto mas cerca del soporte mejor
    dist_sup20 = ((close - sup20) / close * 100) if close > 0 else 100.0
    if   dist_sup20 <= 1.5: sp20 = 4.0
    elif dist_sup20 <= 3.0: sp20 = 3.0
    elif dist_sup20 <= 6.0: sp20 = 2.0
    else:                   sp20 = 0.5
    struct_score += sp20
    details["support20_proximity_pts"] = sp20

    # Cercanía al soporte de 50 ruedas (max 4 pts)
    dist_sup50 = ((close - sup50) / close * 100) if close > 0 else 100.0
    if   dist_sup50 <= 1.5: sp50 = 4.0
    elif dist_sup50 <= 3.0: sp50 = 3.0
    elif dist_sup50 <= 6.0: sp50 = 2.0
    else:                   sp50 = 0.5
    struct_score += sp50
    details["support50_proximity_pts"] = sp50

    total += struct_score
    details["technical_structure_subtotal"] = round(struct_score, 2)

    # ── SUB-PATA C: Momentum y Flujo (10 pts) ─────────────────────────────────
    mom_score = 0.0

    # RSI 14 (max 6 pts): zona optima de compra 35-55
    if   30 <= rsi <= 50:   rs = 6.0
    elif 50 < rsi <= 60:    rs = 5.0
    elif 25 <= rsi < 30:    rs = 4.0
    elif 60 < rsi <= 70:    rs = 3.0
    elif rsi > 70:          rs = 1.0  # sobrecomprado
    else:                   rs = 0.5  # muy sobrevendido (< 25)
    mom_score += rs
    details["rsi14_pts"] = rs
    details["rsi14_value"] = round(rsi, 2)

    # RVOL (max 4 pts): volumen relativo alto en tendencia alcista es positivo
    if   rvol >= 2.5 and close > ema21: rv = 4.0
    elif rvol >= 1.5 and close > ema21: rv = 3.0
    elif rvol >= 1.0:                   rv = 2.0
    elif rvol >= 0.7:                   rv = 1.0
    else:                               rv = 0.0
    mom_score += rv
    details["rvol_pts"] = rv
    details["rvol_value"] = round(rvol, 2)

    total += mom_score
    details["technical_momentum_subtotal"] = round(mom_score, 2)
    details["technical_total"] = round(total, 2)

    return details


# ─────────────────────────────────────────────────────────────────────────────
# SCORE GLOBAL
# ─────────────────────────────────────────────────────────────────────────────

def get_signal_label(score: float) -> str:
    if   score >= 80: return "COMPRA FUERTE"
    elif score >= 65: return "ACUMULAR"
    elif score >= 45: return "MANTENER"
    else:             return "REDUCIR / VENTA"


def compute_hybrid_score(
    ticker_ba:    str,
    ticker_usd:   str,
    yf_info:      Dict[str, Any],
    valuation:    Dict[str, Any],
    median_ccl:   float,
    price_ars:    Optional[float] = None,
    ratio:        float = 1.0,
) -> Dict[str, Any]:
    """
    Calcula el Score Hibrido 50/50 para un activo dado.
    Retorna el score total, subtotales y etiqueta de señal.
    """
    # Pata Fundamental
    fund_details = score_fundamental(yf_info, valuation)

    # Pata Tecnica
    df_tech = get_technical_indicators(ticker_usd)
    if df_tech is not None and not df_tech.empty:
        tech_details = score_technical(df_tech)
    else:
        # Fallback si no hay datos tecnicos
        tech_details = {
            "technical_total": 20.0,
            "technical_trend_subtotal": 10.0,
            "technical_structure_subtotal": 7.0,
            "technical_momentum_subtotal": 3.0,
            "note": "Datos tecnicos no disponibles"
        }

    fund_total = fund_details.get("fundamental_total", 0.0)
    tech_total = tech_details.get("technical_total",   0.0)
    hybrid_score = round(fund_total + tech_total, 2)
    signal = get_signal_label(hybrid_score)

    return {
        "ticker_ba":       ticker_ba,
        "ticker_usd":      ticker_usd,
        "hybrid_score":    hybrid_score,
        "fundamental_pts": round(fund_total, 2),
        "technical_pts":   round(tech_total, 2),
        "signal":          signal,
        "fundamental_detail": fund_details,
        "technical_detail":   tech_details,
    }
