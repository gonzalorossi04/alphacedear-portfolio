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
    "price_52_week_high", "price_52_week_low",
    "premarket_close", "premarket_change", "postmarket_close", "postmarket_change"
]

def get_market_session(ny_dt: Optional[datetime] = None) -> str:
    """
    Detecta la sesión actual según la hora de Nueva York (America/New_York):
      - 'REGULAR': lunes a viernes de 09:30 a 16:00 ET.
      - 'PRE': lunes a viernes de 04:00 a 09:30 ET.
      - 'POST': post-16:00 ET, noches y fines de semana.
    """
    if ny_dt is None:
        try:
            import zoneinfo
            ny_dt = datetime.now(zoneinfo.ZoneInfo("America/New_York"))
        except Exception:
            ny_dt = datetime.utcnow()

    # Sábados y domingos -> POST (mercado cerrado tras la semana)
    if ny_dt.weekday() >= 5:
        return "POST"

    minute = ny_dt.hour * 60 + ny_dt.minute

    # 04:00 a 09:30 ET -> PRE
    if 240 <= minute < 570:
        return "PRE"
    # 09:30 a 16:00 ET -> REGULAR
    elif 570 <= minute < 960:
        return "REGULAR"
    # Post-16:00 ET -> POST
    else:
        return "POST"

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
                    pre_close = float(vals[15]) if len(vals) > 15 and vals[15] is not None else None
                    pre_change = float(vals[16]) if len(vals) > 16 and vals[16] is not None else None
                    post_close = float(vals[17]) if len(vals) > 17 and vals[17] is not None else None
                    post_change = float(vals[18]) if len(vals) > 18 and vals[18] is not None else None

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
                        "premarket_close": round(pre_close, 2) if pre_close is not None else None,
                        "premarket_change": round(pre_change, 2) if pre_change is not None else None,
                        "postmarket_close": round(post_close, 2) if post_close is not None else None,
                        "postmarket_change": round(post_change, 2) if post_change is not None else None,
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


# ── 4. Matriz Estratégica de Megatendencias Globales & Catalizadores ───────────
MEGATREND_CATALYSTS: Dict[str, tuple] = {
    "NVDA": ("Infraestructura IA", "Semis & GPUs IA"),
    "TSM":  ("Semis & Foundry IA", "Monopolio Foundry 3nm"),
    "AVGO": ("Custom AI & Redes", "Líder Networking Hyperscalers"),
    "AMD":  ("Chips IA & Data Centers", "Competidor Clave GPU Data Center"),
    "ASML": ("Litografía EUV", "Monopolio Máquinas Litográficas"),
    "ARM":  ("Arquitectura IA & Móvil", "IP de Diseño de Chips"),
    "MSFT": ("Copilot & Azure Cloud", "Líder Software IA y Cloud"),
    "GOOGL":("Google Cloud & Gemini", "Monopolio Búsqueda & Cloud"),
    "META": ("IA Open Source & Ads", "Monetización Redes & Llama"),
    "AMZN": ("AWS Cloud & E-Commerce", "Infraestructura Cloud & Logística"),
    "AAPL": ("Apple Intelligence", "Ecosistema Dispositivos Premium"),
    "ORCL": ("Data Centers IA", "Expansión Rápida Cloud Infrastructure"),
    "CRM":  ("Agentforce Cloud", "Software Empresarial & Agentes IA"),
    "ADBE": ("Firefly IA & Software", "Estándar Creativo Digital"),
    "VST":  ("Nuclear para Data Centers", "Energía Eléctrica para IA"),
    "CEG":  ("Energía Nuclear Limpia", "Contratos PPA con Hyperscalers"),
    "CRWD": ("Ciberseguridad Falcon", "Seguridad Cloud Next-Gen"),
    "PANW": ("Defensa Cibernética", "Plataforma de Ciberseguridad"),
    "LMT":  ("Defensa & Cazas F-35", "Gasto Militar Global en Alza"),
    "BA":   ("Aeroespacial & Defensa", "Recuperación de Producción Civil/Militar"),
    "LLY":  ("Líder GLP-1 Obesidad", "Medicamentos Obesidad & Diabetes"),
    "NVO":  ("Ozempic & Wegovy", "Megatendencia Pérdida de Peso"),
    "ABBV": ("Inmunología & Oncología", "Nuevos Fármacos Skyrizi/Rinvoq"),
    "ISRG": ("Robótica Quirúrgica", "Monopolio Cirugía Robótica da Vinci"),
    "MELI": ("E-Commerce & Fintech", "Líder Indiscutido en Latam"),
    "NU":   ("Neobanco Hipercrecimiento", "Disrupción Bancaria Masiva"),
    "V":    ("Monopolio Pagos", "Red Global VisaNet"),
    "MA":   ("Pagos Globales", "Duopolio Tarjetas & Servicios"),
    "PYPL": ("Recuperación Pagos", "Checkout Digital & Braintree"),
    "BKNG": ("Viajes Online & IA", "Monopolio Reservas y Hoteles"),
    "UBER": ("Movilidad & Delivery", "Efecto Red Transporte Global"),
    "COST": ("Membresías Minoristas", "Retención y Lealtad Masiva"),
    "WMT":  ("Omnicanal & Retail", "Líder Consumo Masivo"),
    "NFLX": ("Líder Streaming & Ads", "Rentabilidad y Margen en Streaming"),
    "TSLA": ("Robotaxis & Optimus", "Conducción Autónoma y Energía"),
    "PLTR": ("Sistemas de Defensa IA", "Plataforma AIP en Defensa y Empresas"),
    "XOM":  ("Megaproyectos & FCF", "Líder Petróleo & Gas con FCF Récord"),
    "CVX":  ("Energía & Retorno", "Retorno al Accionista y Expansión"),
    "JPM":  ("Banca Institucional", "Mayor y Más Eficiente Banco Global"),
    "GS":   ("Banca de Inversión", "Líder M&A y Mercados Globales"),
    "BRK-B":("Holding Resiliente", "Flujo de Caja y Respaldo Buffett"),
}


# ── 4.1. Score Cuantitativo de Oportunidad Multi-Factor (0 a 100) ───────────────
def calculate_opportunity_score(tv_item: Dict[str, Any], spy_chg: float = 0.0) -> Dict[str, Any]:
    """
    Modelo Cuantitativo Institucional Multi-Factor (0 a 100):
      - Pilar A: Setup Gráfico y Timing Asimétrico (35 pts)
      - Pilar B: Fundamentos, Calidad y Anti-Value-Trap (40 pts)
      - Pilar C: Contexto Global, Megatendencias y Fuerza Relativa (25 pts)
    """
    ticker = tv_item.get("ticker", "")
    rsi = tv_item.get("rsi", 50.0)
    close = tv_item.get("close", 0.0)
    sma50 = tv_item.get("sma50", close)
    sma200 = tv_item.get("sma200", close)
    high_52w = tv_item.get("price_52_week_high", close)
    rec_all = tv_item.get("recommend_all", 0.0)
    pe_ttm = tv_item.get("pe_ttm")
    mcap = tv_item.get("market_cap", 0.0)
    day_chg = tv_item.get("change_pct", 0.0)

    # Distancias porcentuales
    dist_sma200 = ((close - sma200) / sma200 * 100.0) if sma200 > 0 else 0.0
    dist_sma50  = ((close - sma50)  / sma50  * 100.0) if sma50 > 0 else 0.0
    dd_52w      = ((close - high_52w) / high_52w * 100.0) if (high_52w and high_52w > 0) else 0.0

    # ── PILAR A: Setup Gráfico y Timing Asimétrico (0 - 35 pts) ──────────
    # 1. Asimetría RSI(14) (0 a 12 pts)
    # Zona de acumulación óptima (32 a 52); penaliza cuchillo cayendo (<25) o sobrecompra (>70)
    if 32.0 <= rsi <= 52.0:
        rsi_pts = 12.0
    elif 25.0 <= rsi < 32.0:
        rsi_pts = 9.0
    elif rsi < 25.0:
        rsi_pts = 4.0  # Cuchillo cayendo / caída descontrolada
    elif 52.0 < rsi <= 62.0:
        rsi_pts = 8.0
    elif 62.0 < rsi <= 70.0:
        rsi_pts = 4.0
    else:
        rsi_pts = 1.0  # Sobrecompra > 70

    # 2. Estructura de Tendencia y Pullback a Medias (0 a 12 pts)
    sma_pts = 4.0
    if -4.0 <= dist_sma200 <= 6.0:
        sma_pts += 8.0  # Soporte estructural clave SMA200
    elif 6.0 < dist_sma200 <= 15.0 and -6.0 <= dist_sma50 <= 2.0:
        sma_pts += 7.0  # Pullback sano a SMA50 en tendencia fuerte
    elif -12.0 <= dist_sma200 < -4.0:
        sma_pts += 5.0
    elif dist_sma200 > 15.0:
        sma_pts += 4.0
    else:
        sma_pts += 1.0  # Caída severa bajo la 200

    # 3. Descuento Óptimo desde Máximo 52 Semanas (0 a 7 pts)
    if -28.0 <= dd_52w <= -8.0:
        dd_pts = 7.0
    elif -8.0 < dd_52w <= -2.0:
        dd_pts = 4.5
    elif dd_52w > -2.0:
        dd_pts = 3.0  # En máximos absolutos
    elif -38.0 <= dd_52w < -28.0:
        dd_pts = 3.5
    else:
        dd_pts = 1.5  # Desplome estructural

    # 4. Inflexión y Señal TradingView (0 a 4 pts)
    norm_rec = (rec_all + 1.0) / 2.0
    rec_pts = norm_rec * 4.0

    pilar_a = round(min(35.0, rsi_pts + sma_pts + dd_pts + rec_pts), 1)

    # Setup técnico compacto deducido
    if -4.0 <= dist_sma200 <= 3.0:
        setup_label = "Rebote SMA200"
    elif -5.0 <= dist_sma50 <= 2.0 and close >= sma200:
        setup_label = "Pullback SMA50"
    elif 30.0 <= rsi <= 45.0:
        setup_label = "Acumulación RSI"
    elif -8.0 >= dd_52w >= -25.0:
        setup_label = "Descuento en Tendencia"
    elif rec_all > 0.25:
        setup_label = "Inflexión Alcista"
    else:
        setup_label = "Soporte Clave"

    # ── PILAR B: Fundamentos, Calidad y Anti-Value-Trap (0 - 40 pts) ─────
    pe_pts = 10.0
    if pe_ttm is not None:
        if 10.0 <= pe_ttm <= 32.0:
            pe_pts = 16.0  # Valuación óptima institucional
        elif 32.0 < pe_ttm <= 48.0:
            pe_pts = 13.0  # Calidad/Hipercrecimiento (NVDA, LLY, etc.)
        elif 4.0 <= pe_ttm < 10.0:
            pe_pts = 8.0   # Posible value trap
        elif pe_ttm < 4.0:
            pe_pts = 4.0   # Fuerte riesgo de value trap
        elif 48.0 < pe_ttm <= 75.0:
            pe_pts = 7.0
        else:
            pe_pts = 4.0
    else:
        pe_pts = 9.0

    # Margen de Seguridad & Upside vs Fair Value (0 a 14 pts)
    est_fair = close * (1.18 if pilar_a >= 25 else 1.12)
    if dd_52w < -10.0:
        est_fair = max(est_fair, close * (1.0 + min(0.45, abs(dd_52w) * 0.008)))
    raw_upside = max(8.0, round(((est_fair - close) / close * 100.0), 1)) if close > 0 else 15.0

    if raw_upside >= 25.0:
        upside_pts = 14.0
    elif raw_upside >= 18.0:
        upside_pts = 11.5
    elif raw_upside >= 10.0:
        upside_pts = 9.0
    else:
        upside_pts = 5.0

    # Solidez y Tamaño de Negocio (0 a 10 pts)
    if mcap >= 1e11:     # > $100B
        mcap_pts = 10.0
    elif mcap >= 2e10:   # > $20B
        mcap_pts = 8.0
    elif mcap >= 5e9:    # > $5B
        mcap_pts = 6.0
    else:
        mcap_pts = 4.0

    pilar_b = round(min(40.0, pe_pts + upside_pts + mcap_pts), 1)

    # ── PILAR C: Megatendencias Globales y Fuerza Relativa (0 - 25 pts) ──
    cat_info = MEGATREND_CATALYSTS.get(ticker)
    if cat_info:
        catalyst = cat_info[0]
        mega_pts = 15.0
    else:
        catalyst = tv_item.get("sector", "Líder Global")
        mega_pts = 10.0

    # Fuerza Relativa (RS) vs S&P 500 en Vivo (0 a 10 pts)
    rs_diff = day_chg - spy_chg
    if rs_diff >= 2.0:
        rs_pts = 10.0
    elif rs_diff >= 0.5:
        rs_pts = 8.0
    elif -0.5 <= rs_diff < 0.5:
        rs_pts = 6.0
    elif -2.0 <= rs_diff < -0.5:
        rs_pts = 4.0
    else:
        rs_pts = 2.0

    pilar_c = round(min(25.0, mega_pts + rs_pts), 1)

    total_score = round(min(100.0, max(0.0, pilar_a + pilar_b + pilar_c)), 0)

    signal = (
        "COMPRA FUERTE" if total_score >= 82 else
        "OPORTUNIDAD"   if total_score >= 68 else
        "ACUMULAR"      if total_score >= 52 else
        "MANTENER"
    )

    return {
        "opportunity_score": total_score,
        "hybrid_score": total_score,
        "signal": signal,
        "rsi": rsi,
        "dist_sma200_pct": round(dist_sma200, 2),
        "dist_sma50_pct": round(dist_sma50, 2),
        "drawdown_52w_pct": round(dd_52w, 2),
        "upside_pct": raw_upside,
        "setup_label": setup_label,
        "catalyst": catalyst,
        "pilar_a": pilar_a,
        "pilar_b": pilar_b,
        "pilar_c": pilar_c,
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
    oficial_val = dolar_rates.get("oficial_venta", 1535.0)
    prev_oficial = prev_rates.get("oficial_prev", 1532.0)
    oficial_chg = ((oficial_val - prev_oficial) / prev_oficial * 100.0) if prev_oficial > 0 else 0.15

    LIVE_STATE["market_summary"] = {
        "oficial_bna": {
            "name": "Oficial BNA",
            "venta": oficial_val,
            "compra": dolar_rates["oficial_compra"],
            "fecha": dolar_rates["fecha"],
            "change_pct": f"{'+' if oficial_chg >= 0 else ''}{oficial_chg:.2f}%",
            "is_pos": oficial_chg >= 0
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

    # 5. Calcular Top 10 Acciones Oportunidades en Memoria (filtrando ETFs y bonos)
    scored_assets = []

    for ticker_ba, meta in cedear_catalog.items():
        # Excluir explícitamente ETFs e instrumentos de renta fija para focalizar en Acciones
        if meta.get("type") in ("ETF", "BOND"):
            continue

        und = meta.get("underlying")
        if not und or und not in tv_quotes:
            continue

        q = tv_quotes[und]
        score_info = calculate_opportunity_score(q, spy_chg)
        ratio = float(meta.get("ratio", 1.0))
        usd_price = q.get("close", 0.0)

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
            "upside_pct": score_info["upside_pct"],
            "valuation_status": "DESCUENTO TÉCNICO" if score_info["opportunity_score"] >= 68 else "PRECIO JUSTO",
            "setup_label": score_info["setup_label"],
            "catalyst": score_info["catalyst"],
            "fundamental_pts": score_info["pilar_b"],
            "technical_pts": round(score_info["pilar_a"] + score_info["pilar_c"], 1),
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


# ── Caché en Memoria RAM para Vista 360° (TTL 10 minutos) ──────────────────────
_deep_dive_cache: Dict[str, Dict[str, Any]] = {}
DEEP_DIVE_CACHE_TTL = 600.0  # 10 minutos

def get_cached_deep_dive(ticker: str) -> Optional[Dict[str, Any]]:
    """Obtiene la respuesta en caché si tiene menos de 10 minutos."""
    clean = ticker.upper().strip().replace(".BA", "")
    entry = _deep_dive_cache.get(clean)
    if entry:
        if (time.time() - entry["timestamp"]) < DEEP_DIVE_CACHE_TTL:
            return entry["data"]
        else:
            del _deep_dive_cache[clean]
    return None

def set_cached_deep_dive(ticker: str, data: Dict[str, Any]):
    """Almacena en RAM la respuesta de 360°."""
    clean = ticker.upper().strip().replace(".BA", "")
    _deep_dive_cache[clean] = {
        "timestamp": time.time(),
        "data": data
    }

def clear_deep_dive_cache(ticker: Optional[str] = None):
    """Limpia el caché total o de un ticker específico."""
    global _deep_dive_cache
    if ticker:
        clean = ticker.upper().strip().replace(".BA", "")
        _deep_dive_cache.pop(clean, None)
    else:
        _deep_dive_cache.clear()

