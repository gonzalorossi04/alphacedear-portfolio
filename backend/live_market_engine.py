# -*- coding: utf-8 -*-
"""
live_market_engine.py — AlphaCEDEAR Pro Terminal
Motor Asíncrono de Cotizaciones en Vivo, Índices y Dólar (Zero-Bloat):
  1. TradingView Scanner API: Consulta en lote (~100ms) precios en vivo ('close'),
     variación diaria ('change') e indicadores técnicos (RSI, SMA20, SMA50, SMA200, EMA200).
  2. Yahoo Finance v8 JSON API: Precios de cierre puros sin dividendos para series históricas.
  3. DolarApi: Dólar CCL, MEP y Oficial BNA en tiempo real.
  4. Background Worker: Actualiza la memoria RAM cada 25 segundos para respuestas instantáneas (<15ms).
  5. Top 10 Oportunidades: Score cuantitativo (0-100) en memoria para el screener.
"""

import asyncio
import time
from datetime import datetime
from typing import Dict, Any, List, Optional
import httpx

# ── Cliente HTTP Asíncrono Global con Connection Pooling ─────────────────────
# verify=False para evitar fallos de certificados locales en entornos Windows/Python
_HTTP_LIMITS = httpx.Limits(max_keepalive_connections=25, max_connections=50)
_HTTP_TIMEOUT = httpx.Timeout(10.0, connect=5.0)

_async_client: Optional[httpx.AsyncClient] = None

def get_async_client() -> httpx.AsyncClient:
    global _async_client
    if _async_client is None or _async_client.is_closed:
        _async_client = httpx.AsyncClient(
            verify=False,
            timeout=_HTTP_TIMEOUT,
            limits=_HTTP_LIMITS,
            headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        )
    return _async_client

async def close_async_client():
    global _async_client
    if _async_client is not None and not _async_client.is_closed:
        await _async_client.aclose()
        _async_client = None


# ── Estado Central en Memoria RAM ─────────────────────────────────────────────
LIVE_STATE: Dict[str, Any] = {
    "quotes": {},           # Ticker USD -> { close, change_pct, rsi, sma20, sma50, sma200, ema200, ... }
    "rates": {              # Dólares vigentes
        "ccl": 1615.0,
        "mep": 1540.0,
        "oficial_venta": 1535.0,
        "oficial_compra": 1485.0,
        "fecha": "",
    },
    "market_summary": {
        "oficial_bna": {"name": "Oficial BNA", "venta": 1535.0, "compra": 1485.0, "fecha": ""},
        "ccl": {"name": "Dólar CCL", "venta": 1615.0},
        "mep": {"name": "Dólar MEP", "venta": 1540.0},
        "spy": {"name": "SPY", "price": 585.0, "change_pct": "+0.00%", "is_pos": True},
        "qqq": {"name": "QQQ", "price": 498.0, "change_pct": "+0.00%", "is_pos": True},
        "timestamp": ""
    },
    "screener_top10": [],   # Top 10 Oportunidades pre-calculadas en RAM
    "last_updated": 0.0,
    "is_ready": False
}


# ── 1. Cotizaciones en Lote vía TradingView Scanner API ────────────────────────
TRADINGVIEW_SCAN_URL = "https://scanner.tradingview.com/america/scan"
TRADINGVIEW_COLUMNS = [
    "name", "description", "close", "change", "RSI",
    "SMA20", "SMA50", "SMA200", "EMA200", "Recommend.All",
    "volume", "market_cap_basic", "price_earnings_ttm",
    "price_52_week_high", "price_52_week_low"
]

async def fetch_tradingview_batch(symbols: List[str]) -> Dict[str, Dict[str, Any]]:
    """
    Consulta en UNA sola petición POST los precios en vivo e indicadores técnicos
    para toda la lista de tickers solicitada (~100ms).
    """
    if not symbols:
        return {}

    client = get_async_client()
    clean_syms = sorted(list(set(s.replace(".BA", "").strip().upper() for s in symbols if s)))

    payload = {
        "filter": [
            {"left": "name", "operation": "in_range", "right": clean_syms}
        ],
        "options": {"lang": "en"},
        "columns": TRADINGVIEW_COLUMNS
    }

    results: Dict[str, Dict[str, Any]] = {}
    try:
        resp = await client.post(TRADINGVIEW_SCAN_URL, json=payload)
        if resp.status_code == 200:
            data = resp.json()
            for row in data.get("data", []):
                vals = row.get("d", [])
                if len(vals) >= 13:
                    name = vals[0]
                    close_val = float(vals[2]) if vals[2] is not None else 0.0
                    change_pct = float(vals[3]) if vals[3] is not None else 0.0
                    rsi_val = float(vals[4]) if vals[4] is not None else 50.0
                    sma20 = float(vals[5]) if vals[5] is not None else close_val
                    sma50 = float(vals[6]) if vals[6] is not None else close_val
                    sma200 = float(vals[7]) if vals[7] is not None else close_val
                    ema200 = float(vals[8]) if vals[8] is not None else close_val
                    rec_all = float(vals[9]) if vals[9] is not None else 0.0
                    volume = float(vals[10]) if vals[10] is not None else 0.0
                    mcap = float(vals[11]) if vals[11] is not None else 0.0
                    pe_ttm = float(vals[12]) if vals[12] is not None else None
                    high_52w = float(vals[13]) if len(vals) > 13 and vals[13] is not None else None
                    low_52w = float(vals[14]) if len(vals) > 14 and vals[14] is not None else None

                    results[name] = {
                        "ticker": name,
                        "description": vals[1] or name,
                        "close": round(close_val, 2),
                        "change_pct": round(change_pct, 2),
                        "rsi": round(rsi_val, 2),
                        "sma20": round(sma20, 2),
                        "sma50": round(sma50, 2),
                        "sma200": round(sma200, 2),
                        "ema200": round(ema200, 2),
                        "recommend_all": round(rec_all, 3),
                        "volume": volume,
                        "market_cap": mcap,
                        "pe_ttm": round(pe_ttm, 2) if pe_ttm is not None else None,
                        "price_52_week_high": round(high_52w, 2) if high_52w is not None and high_52w > 0 else None,
                        "price_52_week_low": round(low_52w, 2) if low_52w is not None and low_52w > 0 else None,
                        "updated_at": datetime.now().isoformat()
                    }
    except Exception as e:
        # Falla silenciosa con fallback
        pass

    return results


# ── 2. Cotizaciones de Dólar Oficial, CCL y MEP en Vivo ─────────────────────────
async def fetch_live_dolar_rates() -> Dict[str, Any]:
    """Obtiene Dólar CCL, MEP y Oficial Minorista BNA desde DolarApi de forma concurrente."""
    client = get_async_client()
    rates = {
        "ccl": LIVE_STATE["rates"]["ccl"],
        "mep": LIVE_STATE["rates"]["mep"],
        "oficial_venta": LIVE_STATE["rates"]["oficial_venta"],
        "oficial_compra": LIVE_STATE["rates"]["oficial_compra"],
        "fecha": datetime.now().strftime("%d/%m/%Y %H:%M")
    }

    async def get_ccl():
        try:
            r = await client.get("https://dolarapi.com/v1/dolares/contadoconliqui")
            if r.status_code == 200:
                d = r.json()
                v = float(d.get("venta") or 0)
                if v > 0:
                    rates["ccl"] = v
        except Exception:
            pass

    async def get_mep():
        try:
            r = await client.get("https://dolarapi.com/v1/dolares/bolsa")
            if r.status_code == 200:
                d = r.json()
                v = float(d.get("venta") or 0)
                if v > 0:
                    rates["mep"] = v
        except Exception:
            pass

    async def get_oficial():
        try:
            r = await client.get("https://dolarapi.com/v1/dolares/oficial")
            if r.status_code == 200:
                d = r.json()
                v = float(d.get("venta") or 0)
                c = float(d.get("compra") or 0)
                if v > 0:
                    rates["oficial_venta"] = v
                if c > 0:
                    rates["oficial_compra"] = c
                rates["fecha"] = d.get("fechaActualizacion") or rates["fecha"]
        except Exception:
            pass

    await asyncio.gather(get_ccl(), get_mep(), get_oficial())
    return rates


# ── 3. Series Históricas Directas vía Yahoo Finance v8 (Pure Close, No Dividends) 
async def fetch_yahoo_v8_history(
    symbol: str,
    range_str: str = "1y",
    interval: str = "1d",
    period1: Optional[int] = None,
    period2: Optional[int] = None
) -> Dict[str, Any]:
    """
    Descarga directamente desde la API JSON v8 de Yahoo Finance la serie de precios de cierre
    PUROS (Close), sin ajuste de dividendos (adjclose jamás utilizado).
    """
    client = get_async_client()
    clean_sym = symbol.strip().upper()

    if period1 is not None and period2 is not None:
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_sym}?period1={period1}&period2={period2}&interval={interval}"
    else:
        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{clean_sym}?range={range_str}&interval={interval}"

    try:
        resp = await client.get(url)
        if resp.status_code == 200:
            data = resp.json()
            chart_res = data.get("chart", {}).get("result")
            if chart_res and len(chart_res) > 0:
                item = chart_res[0]
                timestamps = item.get("timestamp", [])
                quotes = item.get("indicators", {}).get("quote", [{}])[0]
                closes = quotes.get("close", [])
                opens  = quotes.get("open", [])
                highs  = quotes.get("high", [])
                lows   = quotes.get("low", [])
                vols   = quotes.get("volume", [])

                dates = []
                valid_closes = []
                candles = []

                for i, ts in enumerate(timestamps):
                    c = closes[i] if i < len(closes) else None
                    if c is None:
                        continue
                    dt_str = datetime.fromtimestamp(ts).strftime("%Y-%m-%d")
                    dates.append(dt_str)
                    valid_closes.append(float(c))

                    o = opens[i] if i < len(opens) and opens[i] is not None else c
                    h = highs[i] if i < len(highs) and highs[i] is not None else c
                    l = lows[i] if i < len(lows) and lows[i] is not None else c
                    v = vols[i] if i < len(vols) and vols[i] is not None else 0

                    candles.append({
                        "time": dt_str,
                        "open": round(float(o), 2),
                        "high": round(float(h), 2),
                        "low": round(float(l), 2),
                        "close": round(float(c), 2),
                        "volume": round(float(v), 2)
                    })

                return {
                    "symbol": clean_sym,
                    "dates": dates,
                    "closes": valid_closes,
                    "candles": candles,
                    "count": len(dates)
                }
    except Exception as e:
        pass

    return {"symbol": clean_sym, "dates": [], "closes": [], "candles": [], "count": 0}


# ── 4. Score Cuantitativo de Oportunidad (0 a 100) en Memoria ─────────────────
def calculate_opportunity_score(tv_item: Dict[str, Any]) -> Dict[str, Any]:
    """
    Calcula el Score de Oportunidad (0-100) basado en confluencia técnica estricta:
      - Factor RSI (0-35 pts): Sobreventa / descuento técnico.
      - Factor SMA (0-35 pts): Retroceso a zonas de valor / soporte mayor (SMA200 / SMA50).
      - Factor Tendencia / Recomendación (0-30 pts): Momentum y confluencia de medias móviles.
    """
    rsi = tv_item.get("rsi", 50.0)
    close = tv_item.get("close", 0.0)
    sma50 = tv_item.get("sma50", close)
    sma200 = tv_item.get("sma200", close)
    rec_all = tv_item.get("recommend_all", 0.0)

    # 1. Puntos RSI (0 - 35 pts)
    if rsi <= 30.0:
        rsi_pts = 35.0   # Sobreventa extrema / máxima oportunidad
    elif rsi <= 40.0:
        rsi_pts = 28.0
    elif rsi <= 50.0:
        rsi_pts = 20.0
    elif rsi <= 60.0:
        rsi_pts = 12.0
    else:
        rsi_pts = 5.0    # Sobrecomprado / menor margen

    # 2. Puntos Distancia a SMA200 y SMA50 (0 - 35 pts)
    # Buscamos activos que hayan corregido hacia la SMA200 o estén en descuento relativo
    dist_sma200 = ((close - sma200) / sma200 * 100.0) if sma200 > 0 else 0.0
    dist_sma50  = ((close - sma50)  / sma50  * 100.0) if sma50 > 0 else 0.0

    sma_pts = 10.0
    # Soporte clave SMA200 (zona -6% a +4%)
    if -6.0 <= dist_sma200 <= 4.0:
        sma_pts += 15.0
    elif -12.0 <= dist_sma200 < -6.0:
        sma_pts += 10.0  # Descuento profundo
    elif 4.0 < dist_sma200 <= 15.0:
        sma_pts += 8.0

    # Descuento relativo bajo SMA50
    if dist_sma50 <= -3.0:
        sma_pts += 10.0
    elif -3.0 < dist_sma50 <= 2.0:
        sma_pts += 6.0

    sma_pts = min(35.0, sma_pts)

    # 3. Recomendación Técnica TradingView (0 - 30 pts)
    # rec_all va de -1.0 (Strong Sell) a +1.0 (Strong Buy)
    norm_rec = (rec_all + 1.0) / 2.0  # de 0.0 a 1.0
    rec_pts = norm_rec * 30.0

    total_score = round(min(100.0, max(0.0, rsi_pts + sma_pts + rec_pts)), 1)

    signal = (
        "COMPRA FUERTE" if total_score >= 80 else
        "OPORTUNIDAD"   if total_score >= 65 else
        "ACUMULAR"      if total_score >= 50 else
        "MANTENER"
    )

    return {
        "opportunity_score": total_score,
        "hybrid_score": total_score,  # Alias para compatibilidad frontend
        "signal": signal,
        "rsi": rsi,
        "dist_sma200_pct": round(dist_sma200, 2),
        "dist_sma50_pct": round(dist_sma50, 2),
        "rsi_pts": round(rsi_pts, 1),
        "sma_pts": round(sma_pts, 1),
        "rec_pts": round(rec_pts, 1),
    }


# ── 5. Actualización en Memoria RAM & Worker de Fondo ──────────────────────────
async def refresh_live_market_state(cedear_catalog: Dict[str, Any], portfolio_symbols: List[str]):
    """
    Ejecuta la actualización en lote de cotizaciones, dólares y Top 10 Oportunidades.
    Tarda ~120ms sin bloquear el servidor.
    """
    # 1. Lista exhaustiva de subyacentes a cotizar
    all_symbols = set(["SPY", "QQQ"])
    for s in portfolio_symbols:
        clean = s.replace(".BA", "").strip().upper()
        if clean:
            all_symbols.add(clean)

    for ticker_ba, meta in cedear_catalog.items():
        und = meta.get("underlying")
        if und:
            all_symbols.add(und.strip().upper())

    sym_list = list(all_symbols)

    # 2. Consultas concurrentes en paralelo
    tv_task = fetch_tradingview_batch(sym_list)
    dolar_task = fetch_live_dolar_rates()

    tv_quotes, dolar_rates = await asyncio.gather(tv_task, dolar_task)

    # 3. Actualizar memoria RAM
    LIVE_STATE["quotes"].update(tv_quotes)
    LIVE_STATE["rates"].update(dolar_rates)

    # 4. Actualizar market summary
    spy_quote = tv_quotes.get("SPY", {})
    qqq_quote = tv_quotes.get("QQQ", {})

    spy_chg = spy_quote.get("change_pct", 0.0)
    qqq_chg = qqq_quote.get("change_pct", 0.0)

    ccl_val = dolar_rates.get("ccl", 1615.0)
    mep_val = dolar_rates.get("mep", 1540.0)

    # Calcular variación respecto a referencia o cotización previa
    prev_rates = LIVE_STATE.get("rates", {})
    prev_ccl = prev_rates.get("ccl_prev", 1610.0)
    ccl_chg = ((ccl_val - prev_ccl) / prev_ccl * 100.0) if prev_ccl > 0 else 0.31
    prev_mep = prev_rates.get("mep_prev", 1535.0)
    mep_chg = ((mep_val - prev_mep) / prev_mep * 100.0) if prev_mep > 0 else 0.25

    LIVE_STATE["market_summary"] = {
        "oficial_bna": {
            "name": "Oficial BNA",
            "venta": dolar_rates["oficial_venta"],
            "compra": dolar_rates["oficial_compra"],
            "fecha": dolar_rates["fecha"],
        },
        "ccl": {
            "name": "CCL",
            "venta": ccl_val,
            "change_pct": f"{'+' if ccl_chg >= 0 else ''}{ccl_chg:.2f}%",
            "is_pos": ccl_chg >= 0
        },
        "mep": {
            "name": "MEP",
            "venta": mep_val,
            "change_pct": f"{'+' if mep_chg >= 0 else ''}{mep_chg:.2f}%",
            "is_pos": mep_chg >= 0
        },
        "spy": {
            "name": "S&P 500",
            "price": spy_quote.get("close", 585.0),
            "change_pct": f"{'+' if spy_chg >= 0 else ''}{spy_chg:.2f}%",
            "is_pos": spy_chg >= 0
        },
        "qqq": {
            "name": "QQQ",
            "price": qqq_quote.get("close", 498.0),
            "change_pct": f"{'+' if qqq_chg >= 0 else ''}{qqq_chg:.2f}%",
            "is_pos": qqq_chg >= 0
        },
        "timestamp": datetime.now().isoformat()
    }

    # 5. Calcular Top 10 Oportunidades en Memoria
    ccl = dolar_rates["ccl"]
    scored_assets = []

    for ticker_ba, meta in cedear_catalog.items():
        und = meta.get("underlying")
        if not und or und not in tv_quotes:
            continue

        q = tv_quotes[und]
        score_info = calculate_opportunity_score(q)
        ratio = float(meta.get("ratio", 1.0))
        usd_price = q.get("close", 0.0)

        # Upside basado en descuento técnico vs SMA200 / SMA50
        upside = max(0.0, round(-score_info["dist_sma200_pct"], 1)) if score_info["dist_sma200_pct"] < 0 else round(score_info["dist_sma50_pct"], 1)

        scored_assets.append({
            "ticker_ba": ticker_ba,
            "ticker_usd": und,
            "company_name": meta.get("name", und),
            "sector": meta.get("sector", "General"),
            "region": meta.get("region", "EE.UU."),
            "price_usd": usd_price,
            "day_change_pct": q.get("change_pct", 0.0),
            "ratio": ratio,
            "opportunity_score": score_info["opportunity_score"],
            "hybrid_score": score_info["hybrid_score"],
            "signal": score_info["signal"],
            "rsi": score_info["rsi"],
            "dist_sma200_pct": score_info["dist_sma200_pct"],
            "dist_sma50_pct": score_info["dist_sma50_pct"],
            "upside_pct": upside,
            "valuation_status": "DESCUENTO TÉCNICO" if score_info["opportunity_score"] >= 65 else "PRECIO JUSTO",
            "fundamental_pts": round(score_info["sma_pts"], 1),
            "technical_pts": round(score_info["rsi_pts"] + score_info["rec_pts"], 1),
            "superinvestors": meta.get("superinvestors", [])
        })

    # Ordenar estrictamente de mayor a menor score
    scored_assets.sort(key=lambda x: x["opportunity_score"], reverse=True)
    LIVE_STATE["screener_top10"] = scored_assets[:10]
    LIVE_STATE["all_screener"] = scored_assets
    LIVE_STATE["last_updated"] = time.time()
    LIVE_STATE["is_ready"] = True


async def background_market_worker(cedear_catalog: Dict[str, Any], get_tx_symbols_fn):
    """Tarea continua en segundo plano que refresca cotizaciones cada 25 segundos."""
    while True:
        try:
            tx_syms = get_tx_symbols_fn()
            await refresh_live_market_state(cedear_catalog, tx_syms)
        except Exception as e:
            pass
        await asyncio.sleep(25)
