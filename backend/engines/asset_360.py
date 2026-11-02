# -*- coding: utf-8 -*-
"""
asset_360.py — AlphaCEDEAR Pro Terminal
Modulo 360 grados: Balances/Guidance, Smart Money y Noticias con sentimiento.
"""

import sys
from pathlib import Path
import pandas as pd
import yfinance as yf
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone

BACKEND_DIR = Path(__file__).parent.parent
sys.path.insert(0, str(BACKEND_DIR))
from core_backend_init import ASSET_UNIVERSE

# ─────────────────────────────────────────────────────────────────────────────
# ANALIZADOR DE SENTIMIENTO LEXICO FINANCIERO
# ─────────────────────────────────────────────────────────────────────────────

BULLISH_WORDS = {
    "beat", "beats", "surge", "surges", "rally", "record", "growth", "profit",
    "strong", "upgrade", "buy", "outperform", "bullish", "gains", "soars",
    "exceed", "exceeds", "positive", "boost", "raises", "guidance", "raised",
    "top", "tops", "recovery", "breakout", "expands", "higher", "momentum",
    "opportunity", "demand", "rises", "rebound", "accelerates",
    "innovative", "partnership", "award", "approved", "acquisition", "revenue",
    "record high", "all-time high", "ath"
}

BEARISH_WORDS = {
    "miss", "misses", "fell", "falls", "drop", "drops", "loss", "losses",
    "warn", "warns", "downgrade", "sell", "underperform", "bearish", "decline",
    "cuts", "cut", "layoff", "lawsuit", "investigation", "fine", "penalty",
    "disappoints", "disappointing", "weak", "recession", "inflation", "risk",
    "concern", "concern", "negative", "disappoints", "debt", "bankruptcy",
    "halt", "halted", "suspend", "suspended", "probe", "fraud", "recall",
    "below", "guidance cut", "lower", "slump", "plunge", "plunges"
}

def analyze_sentiment(text: str) -> str:
    """Clasificacion lexica rapida: ALCISTA / NEUTRAL / BAJISTA."""
    words  = text.lower().split()
    bull   = sum(1 for w in words if w.strip(".,!?;:\"'()[]") in BULLISH_WORDS)
    bear   = sum(1 for w in words if w.strip(".,!?;:\"'()[]") in BEARISH_WORDS)
    if   bull > bear:    return "ALCISTA"
    elif bear > bull:    return "BAJISTA"
    else:                return "NEUTRAL"


# ─────────────────────────────────────────────────────────────────────────────
# BALANCES Y GUIDANCE
# ─────────────────────────────────────────────────────────────────────────────

def format_date_ddmmyyyy(raw_val: Any) -> str:
    """Convierte cadenas YYYY-MM-DD (o fechas pandas/datetime) a DD/MM/YYYY sin desfases de zona horaria."""
    s = str(raw_val.date() if hasattr(raw_val, "date") else raw_val).strip()
    date_part = s[:10]
    parts = date_part.split("-")
    if len(parts) == 3 and len(parts[0]) == 4 and parts[0].isdigit() and parts[1].isdigit() and parts[2].isdigit():
        return f"{parts[2]}/{parts[1]}/{parts[0]}"
    return s


def get_earnings_history(ticker: yf.Ticker) -> List[Dict[str, Any]]:
    """Ultimos 4 trimestres: EPS Estimado vs Real y % Surprise."""
    try:
        hist = ticker.earnings_history
        if hist is None or hist.empty:
            return []
        # Normalizar columnas (pueden variar segun version yfinance)
        hist = hist.copy()
        records = []
        for _, row in hist.tail(4).iterrows():
            eps_est  = row.get("epsEstimate", None)
            eps_act  = row.get("epsActual",   None)
            raw_surp = row.get("surprisePercent", None)

            # yfinance >= 1.7 devuelve surprisePercent como fraccion decimal (0.038 = 3.8%)
            if raw_surp is not None:
                surp_val = float(raw_surp)
                # Heuristico: abs < 5 => fraccion => x100; de lo contrario ya es porcentaje
                surprise_pct = round(surp_val * 100 if abs(surp_val) < 5 else surp_val, 2)
            elif eps_est is not None and eps_act is not None and float(eps_est) != 0:
                surprise_pct = round(((float(eps_act) - float(eps_est)) / abs(float(eps_est))) * 100, 2)
            else:
                surprise_pct = None

            beat_miss = "BEAT"    if (surprise_pct is not None and surprise_pct >  0.5) else \
                        "MISS"    if (surprise_pct is not None and surprise_pct < -0.5) else "IN-LINE"
            records.append({
                "quarter":      format_date_ddmmyyyy(row.name),
                "eps_estimate": round(float(eps_est), 4)  if eps_est  is not None else None,
                "eps_actual":   round(float(eps_act), 4)  if eps_act  is not None else None,
                "surprise_pct": surprise_pct,
                "beat_miss":    beat_miss,
            })
        return records
    except Exception:
        return []


def get_forward_estimates(info: Dict[str, Any]) -> Dict[str, Any]:
    """Proyecciones futuras de ingresos y EPS."""
    return {
        "forward_eps":            info.get("forwardEps"),
        "forward_pe":             info.get("forwardPE"),
        "revenue_growth_yoy":     info.get("revenueGrowth"),
        "earnings_growth_yoy":    info.get("earningsGrowth"),
        "peg_ratio":              info.get("pegRatio"),
        "analyst_target_mean":    info.get("targetMeanPrice"),
        "analyst_target_low":     info.get("targetLowPrice"),
        "analyst_target_high":    info.get("targetHighPrice"),
    }


def get_next_earnings_date(ticker: yf.Ticker) -> Optional[str]:
    """Fecha del proximo reporte de resultados."""
    try:
        cal = ticker.calendar
        if cal is None:
            return None
        # yfinance >= 0.2.x devuelve un dict
        if isinstance(cal, dict):
            ed = cal.get("Earnings Date") or cal.get("earningsDate")
            if ed:
                if isinstance(ed, list):
                    return str(ed[0]) if ed else None
                return str(ed)
        # Fallback DataFrame
        if isinstance(cal, pd.DataFrame) and "Earnings Date" in cal.index:
            return str(cal.loc["Earnings Date"].iloc[0])
        return None
    except Exception:
        return None


def days_to_earnings(next_date_str: Optional[str]) -> Optional[int]:
    if not next_date_str:
        return None
    try:
        # Intentar varios formatos
        for fmt in ("%Y-%m-%d %H:%M:%S%z", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
            try:
                nd = datetime.strptime(next_date_str[:19], fmt[:len(next_date_str[:19])])
                return max(0, (nd.date() - datetime.now().date()).days)
            except Exception:
                continue
        return None
    except Exception:
        return None


# ─────────────────────────────────────────────────────────────────────────────
# SMART MONEY — INSTITUCIONALES, INSIDERS Y SUPERINVERSORES
# ─────────────────────────────────────────────────────────────────────────────

def get_institutional_data(
    ticker: yf.Ticker,
    info: Dict[str, Any],
    ba_symbol: str,
) -> Dict[str, Any]:
    """Porcentaje institucional, Top 10 fondos, Superinversores y Consenso."""

    # Porcentajes generales — compatible con yfinance 1.7 (index/Value dict) y versiones anteriores
    inst_pct    = None
    insider_pct = None
    try:
        mh = ticker.major_holders
        if mh is not None and not mh.empty:
            mh_dict = mh.to_dict()
            val_map = mh_dict.get("Value", {}) if isinstance(mh_dict, dict) else {}
            if "institutionsPercentHeld" in val_map:
                inst_pct = val_map["institutionsPercentHeld"]
            if "insidersPercentHeld" in val_map:
                insider_pct = val_map["insidersPercentHeld"]

            # Fallback iterando filas si el indice difiere
            if inst_pct is None or insider_pct is None:
                for idx, row in mh.iterrows():
                    key_str = f"{idx} {' '.join(str(v) for v in row)}".lower()
                    try:
                        val = float(str(row.iloc[0]).replace("%", "").strip())
                    except (ValueError, TypeError):
                        continue
                    if "institution" in key_str and inst_pct is None:
                        inst_pct = val
                    elif "insider" in key_str and insider_pct is None:
                        insider_pct = val
    except Exception:
        pass

    if inst_pct is None:
        inst_pct = info.get("institutionPercentHeld")
    if insider_pct is None:
        insider_pct = info.get("heldPercentInsiders")

    if inst_pct is not None:
        inst_val = float(inst_pct)
        inst_pct = round(inst_val * 100.0 if inst_val <= 1.0 else inst_val, 2)

    if insider_pct is not None:
        insider_val = float(insider_pct)
        insider_pct = round(insider_val * 100.0 if insider_val <= 1.0 else insider_val, 2)

    # Top 10 fondos institucionales
    top10 = []
    try:
        ih = ticker.institutional_holders
        if ih is not None and not ih.empty:
            for _, row in ih.head(10).iterrows():
                pct = row.get("% Out", row.get("pctHeld", 0)) or 0
                pct_num = float(pct)
                if pct_num <= 1.0:
                    pct_num = pct_num * 100.0
                top10.append({
                    "holder": str(row.get("Holder", row.get("holder", "N/D"))),
                    "shares": int(row.get("Shares", row.get("shares", 0)) or 0),
                    "pct_out": round(pct_num, 2),
                    "value":  int(row.get("Value", row.get("value", 0)) or 0),
                })
    except Exception:
        pass

    # Superinversores (13F) mapeados desde ASSET_UNIVERSE
    universe_entry  = ASSET_UNIVERSE.get(ba_symbol, {})
    superinvestors  = universe_entry.get("superinvestors", [])

    # Ultimas transacciones de Insiders
    insider_txs = []
    try:
        it = ticker.insider_transactions
        if it is not None and not it.empty:
            for _, row in it.head(8).iterrows():
                shares_col = "Shares" if "Shares" in row.index else "shares"
                value_col  = "Value"  if "Value"  in row.index else "value"
                text_col   = "Text"   if "Text"   in row.index else "text"
                insider_txs.append({
                    "date":     str(row.get("Start Date", row.get("startDate", "N/D"))),
                    "insider":  str(row.get("Insider Trading", row.get("insiderTrading", "N/D"))),
                    "shares":   int(row.get(shares_col, 0) or 0),
                    "value":    int(row.get(value_col,  0) or 0),
                    "type":     str(row.get(text_col,   "N/D")),
                })
    except Exception:
        pass

    # Consenso de analistas
    consensus = {}
    upgrades_downgrades = []
    try:
        rec = ticker.recommendations_summary
        if rec is not None and not rec.empty:
            last_row    = rec.iloc[-1]
            consensus   = {
                "strong_buy":  int(last_row.get("strongBuy",  0)),
                "buy":         int(last_row.get("buy",        0)),
                "hold":        int(last_row.get("hold",       0)),
                "sell":        int(last_row.get("sell",       0)),
                "strong_sell": int(last_row.get("strongSell", 0)),
            }
    except Exception:
        pass

    try:
        upg = ticker.upgrades_downgrades
        if upg is not None and not upg.empty:
            for _, row in upg.head(5).iterrows():
                upgrades_downgrades.append({
                    "date":     str(row.name.date() if hasattr(row.name, "date") else row.name),
                    "firm":     str(row.get("Firm",      "N/D")),
                    "to_grade": str(row.get("ToGrade",   "N/D")),
                    "action":   str(row.get("Action",    "N/D")),
                })
    except Exception:
        pass

    return {
        "institutional_pct": inst_pct,
        "insider_pct":       insider_pct,
        "top10_funds":       top10,
        "superinvestors_13f": superinvestors,
        "insider_transactions": insider_txs,
        "analyst_consensus":  consensus,
        "upgrades_downgrades": upgrades_downgrades,
    }


# ─────────────────────────────────────────────────────────────────────────────
# NOTICIAS Y SENTIMIENTO
# ─────────────────────────────────────────────────────────────────────────────

def get_news_sentiment(ticker: yf.Ticker, ticker_symbol: Optional[str] = None, max_news: int = 10) -> List[Dict[str, Any]]:
    """Ultimas noticias con sentimiento lexico ALCISTA/NEUTRAL/BAJISTA.
    Compatible con yfinance < 1.7 (title/link plano), >= 1.7 y fallback Yahoo Search API.
    """
    results = []
    try:
        raw_news = ticker.news or []
        # Si ticker.news esta vacio (ocurre en algunas versiones/entornos de yfinance 1.7), fallback a search API
        if not raw_news and ticker_symbol:
            try:
                import httpx
                r = httpx.get(
                    f"https://query2.finance.yahoo.com/v1/finance/search?q={ticker_symbol}",
                    headers={"User-Agent": "Mozilla/5.0"},
                    timeout=5.0
                )
                if r.status_code == 200:
                    raw_news = r.json().get("news", [])
            except Exception:
                pass

        if not raw_news:
            return []

        for item in raw_news[:max_news]:
            # yfinance >= 1.7: estructura anidada bajo 'content'
            content = item.get("content") if isinstance(item.get("content"), dict) else {}

            title = (
                item.get("title")
                or content.get("title")
                or content.get("headline", "")
                or ""
            )

            summary = (
                item.get("summary")
                or content.get("summary")
                or content.get("description", "")
                or ""
            )

            pub_ts = (
                item.get("providerPublishTime")
                or item.get("pubDate")
                or content.get("pubDate", "")
                or ""
            )
            if isinstance(pub_ts, (int, float)) and pub_ts > 0:
                try:
                    pub_date = datetime.fromtimestamp(pub_ts, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
                except Exception:
                    pub_date = str(pub_ts)
            else:
                pub_date = str(pub_ts)[:19] if pub_ts else "N/D"

            url = item.get("link") or item.get("url") or ""
            if not url and content:
                canonical = content.get("canonicalUrl") or {}
                click     = content.get("clickThroughUrl") or {}
                url = (
                    (canonical.get("url") if isinstance(canonical, dict) else canonical)
                    or (click.get("url")  if isinstance(click,    dict) else click)
                    or ""
                )

            if not title:
                continue

            full_text = f"{title} {summary}"
            sentiment = analyze_sentiment(full_text)

            results.append({
                "title":     title[:120],
                "summary":   summary[:200] if summary else "",
                "published": pub_date,
                "sentiment": sentiment,
                "url":       str(url),
            })

    except Exception as e:
        results.append({"error": str(e)})
    return results


# ─────────────────────────────────────────────────────────────────────────────
# FUNCION PRINCIPAL 360 GRADOS
# ─────────────────────────────────────────────────────────────────────────────

def get_asset_360(ba_symbol: str, period: str = "5y", interval: str = "1d") -> Dict[str, Any]:
    """
    Extrae el analisis 360 grados de un activo CEDEAR/ADR:
      - Balances + Guidance (4 trimestres + estimaciones futuras)
      - Smart Money (institucionales, superinversores, insiders, consenso)
      - Noticias con sentimiento
    """
    universe_entry = ASSET_UNIVERSE.get(ba_symbol)
    if not universe_entry or not universe_entry.get("underlying"):
        return {"error": f"Activo {ba_symbol} no encontrado en ASSET_UNIVERSE o sin subyacente USD"}

    usd_ticker_str = universe_entry["underlying"]
    ticker = yf.Ticker(usd_ticker_str)

    try:
        info = ticker.info or {}
    except Exception:
        info = {}

    # ── Balances y Guidance ───────────────────────────────────────────────
    earnings_hist  = get_earnings_history(ticker)
    forward_est    = get_forward_estimates(info)
    next_earnings  = get_next_earnings_date(ticker)
    days_to_report = days_to_earnings(next_earnings)

    # ── Smart Money ───────────────────────────────────────────────────────
    smart_money = get_institutional_data(ticker, info, ba_symbol)

    # ── Noticias con Sentimiento ───────────────────────────────────────────
    news = get_news_sentiment(ticker, usd_ticker_str)

    # Resumen de sentimiento
    sentiments  = [n.get("sentiment", "NEUTRAL") for n in news if "sentiment" in n]
    bull_count  = sentiments.count("ALCISTA")
    bear_count  = sentiments.count("BAJISTA")
    neut_count  = sentiments.count("NEUTRAL")
    flow_label  = "ALCISTA" if bull_count > bear_count else \
                  "BAJISTA" if bear_count > bull_count else "NEUTRAL"

    # ── Serie Historica OHLCV para Lightweight Charts ───────────────────────
    candles = get_historical_ohlcv(usd_ticker_str, period=period, interval=interval)

    return {
        "ba_symbol":       ba_symbol,
        "usd_ticker":      usd_ticker_str,
        "company_name":    info.get("longName", usd_ticker_str),
        "sector":          info.get("sector",   universe_entry.get("sector", "N/D")),
        "earnings": {
            "last_4_quarters": earnings_hist,
            "forward_estimates": forward_est,
            "next_earnings_date": next_earnings,
            "days_to_earnings":   days_to_report,
        },
        "smart_money": smart_money,
        "news": {
            "articles": news,
            "sentiment_summary": {
                "alcista": bull_count,
                "neutral": neut_count,
                "bajista": bear_count,
                "flow":    flow_label,
            }
        },
        "chart_candles": candles,
        "yf_info":       info,
    }


def get_historical_ohlcv(ticker_usd: str, period: str = "6mo", interval: str = "1d") -> List[Dict[str, Any]]:
    """Descarga velas OHLCV formateadas para TradingView Lightweight Charts con precios de cierre puros sin dividendos."""
    try:
        df = yf.download(ticker_usd, period=period, interval=interval, auto_adjust=False, progress=False)
        if df is None or df.empty:
            return []
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)

        candles = []
        for idx, row in df.iterrows():
            date_str = str(idx.date() if hasattr(idx, "date") else idx)[:10]
            o = float(row.get("Open", 0))
            h = float(row.get("High", 0))
            l = float(row.get("Low", 0))
            c = float(row.get("Close", 0))
            v = float(row.get("Volume", 0))
            if o > 0 and c > 0:
                candles.append({
                    "time":   date_str,
                    "open":   round(o, 2),
                    "high":   round(h, 2),
                    "low":    round(l, 2),
                    "close":  round(c, 2),
                    "volume": round(v, 2)
                })
        return candles
    except Exception as e:
        print(f"[WARN] Error get_historical_ohlcv {ticker_usd}: {e}")
        return []

