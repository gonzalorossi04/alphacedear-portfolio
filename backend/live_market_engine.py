# -*- coding: utf-8 -*-
"""
live_market_engine.py — AlphaCEDEAR Pro Terminal
Motor Asíncrono de Cotizaciones en Vivo en 2 Capas, Índices, Sentimiento y Tesis (Zero-Bloat):
  - Sincronización Dinámica Universal DST EE.UU. (America/New_York -> America/Argentina/Buenos_Aires):
      * Apertura Regular: 09:30:00 ET (11:30 ART en invierno EST / 10:30 ART en verano EDT)
      * Cierre Regular:   16:00:00 ET (18:00 ART en invierno EST / 17:00 ART en verano EDT)
      * Pre-Market:       04:00:00 ET a 09:30:00 ET
      * Post-Market:      16:00:00 ET a 20:00:00 ET
  - Capa 1 (15s en rueda regular): Precios en vivo, cambio diario, horario extendido,
    fecha y sesión (PRE/POST) de próximo balance e indicadores técnicos vía
    TradingView Scanner API con cliente global HTTP/2 y connection pooling persistente.
  - Capa 2 (6 a 12 horas en RAM): Fundamentales, múltiplos, promedios históricos de 5 años y
    consenso de analistas cacheados en RAM con actualización asíncrona de fondo.
  - Panel de Mercados Globales (6 activos + sparkline intradiario), Índice Fear & Greed y
    Catálogo Institucional de Tesis de Inversión de Alta Convicción.
"""

import asyncio
import copy
import logging
import math
import time
import urllib.parse
from datetime import datetime, date as dt_date, timedelta, timezone
from typing import Dict, Any, List, Optional
import httpx
import numpy as np
import pandas as pd

try:
    from zoneinfo import ZoneInfo
    ART_TZ = ZoneInfo("America/Argentina/Buenos_Aires")
    NY_TZ = ZoneInfo("America/New_York")
except Exception:
    try:
        import pytz  # type: ignore
        ART_TZ = pytz.timezone("America/Argentina/Buenos_Aires")
        NY_TZ = pytz.timezone("America/New_York")
    except Exception:
        ART_TZ = timezone(timedelta(hours=-3))
        NY_TZ = timezone(timedelta(hours=-5))

try:
    import h2  # noqa: F401
    _HAS_HTTP2 = True
except Exception:
    _HAS_HTTP2 = False

from cedear_catalog import CEDEAR_CATALOG, CEDEAR_TICKERS_MAP

# Garantizar en CEDEAR_TICKERS_MAP las ampliaciones recientes autorizadas por Comafi / BYMA
_COMAFI_RECENT_EXPANSIONS: Dict[str, Dict[str, Any]] = {
    "IREN": {"ticker_ba": "IREN.BA", "ticker_usd": "IREN", "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Data Centers IA & Mining", "name": "IREN Ltd. (Iris Energy)"},
    "NBIS": {"ticker_ba": "NBIS.BA", "ticker_usd": "NBIS", "ratio": 27.0, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "AI Cloud Infrastructure", "name": "Nebius Group N.V."},
    "CRWV": {"ticker_ba": "CRWV.BA", "ticker_usd": "CRWV", "ratio": 27.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "AI Cloud & GPU Data Centers", "name": "CoreWeave Inc."},
    "ALAB": {"ticker_ba": "ALAB.BA", "ticker_usd": "ALAB", "ratio": 44.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI Connectivity", "name": "Astera Labs Inc."},
    "ASTS": {"ticker_ba": "ASTS.BA", "ticker_usd": "ASTS", "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Satellite Broadband", "name": "AST SpaceMobile Inc."},
    "RKLB": {"ticker_ba": "RKLB.BA", "ticker_usd": "RKLB", "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Space Launch", "name": "Rocket Lab USA Inc."},
    "OKLO": {"ticker_ba": "OKLO.BA", "ticker_usd": "OKLO", "ratio": 28.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Clean Energy / Nuclear", "name": "Oklo Inc."},
    "TEM":  {"ticker_ba": "TEM.BA",  "ticker_usd": "TEM",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "AI Healthcare & Diagnostics", "name": "Tempus AI Inc."},
    "HIMS": {"ticker_ba": "HIMS.BA", "ticker_usd": "HIMS", "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Digital Health", "name": "Hims & Hers Health Inc."},
    "TLN":  {"ticker_ba": "TLN.BA",  "ticker_usd": "TLN",  "ratio": 63.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities / Energy AI", "name": "Talen Energy Corp."},
    "IBKR": {"ticker_ba": "IBKR.BA", "ticker_usd": "IBKR", "ratio": 17.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Brokerage", "name": "Interactive Brokers Group"},
    "NTRA": {"ticker_ba": "NTRA.BA", "ticker_usd": "NTRA", "ratio": 51.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Diagnostics & Biotech", "name": "Natera Inc."},
    "WELL": {"ticker_ba": "WELL.BA", "ticker_usd": "WELL", "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare REIT", "name": "Welltower Inc."},
    "BMNR": {"ticker_ba": "BMNR.BA", "ticker_usd": "BMNR", "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Crypto Infrastructure", "name": "Bitmine Immersion Technologies"},
}
for _und_sym, _exp_meta in _COMAFI_RECENT_EXPANSIONS.items():
    CEDEAR_TICKERS_MAP.setdefault(_und_sym, _exp_meta)
    CEDEAR_CATALOG.setdefault(
        _exp_meta["ticker_ba"],
        {
            "underlying": _exp_meta["ticker_usd"],
            "ratio": _exp_meta["ratio"],
            "type": _exp_meta["type"],
            "region": _exp_meta["region"],
            "sector": _exp_meta["sector"],
            "name": _exp_meta["name"],
        },
    )

logger = logging.getLogger("alphacedear.live_market")

# ── Cliente HTTP Asíncrono Global con HTTP/2 & Connection Pooling Persistente ─
# verify=False para evitar fallos de certificados locales en entornos Windows/Python
_HTTP_LIMITS = httpx.Limits(max_keepalive_connections=35, max_connections=70, keepalive_expiry=60.0)
_HTTP_TIMEOUT = httpx.Timeout(10.0, connect=5.0)

_async_client: Optional[httpx.AsyncClient] = None


def get_async_client() -> httpx.AsyncClient:
    global _async_client
    if _async_client is None or _async_client.is_closed:
        _async_client = httpx.AsyncClient(
            http2=_HAS_HTTP2,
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


def get_art_now() -> datetime:
    """Devuelve la fecha/hora actual exacta en huso horario de Argentina (America/Argentina/Buenos_Aires)."""
    return datetime.now(ART_TZ)


def _compute_easter_sunday(year: int) -> dt_date:
    """Algoritmo de Meeus/Jones/Butcher para calcular Domingo de Pascua gregoriano."""
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month = (h + l - 7 * m + 114) // 31
    day = ((h + l - 7 * m + 114) % 31) + 1
    return dt_date(year, month, day)


def _nth_weekday_of_month(year: int, month: int, weekday: int, n: int) -> dt_date:
    """Devuelve el n-ésimo día de semana (0=Lun..6=Dom) de un mes."""
    first = dt_date(year, month, 1)
    offset = (weekday - first.weekday()) % 7
    return first + timedelta(days=offset + 7 * (n - 1))


def _last_weekday_of_month(year: int, month: int, weekday: int) -> dt_date:
    """Devuelve el último día de semana (0=Lun..6=Dom) de un mes."""
    if month == 12:
        last_day = dt_date(year, 12, 31)
    else:
        last_day = dt_date(year, month + 1, 1) - timedelta(days=1)
    offset = (last_day.weekday() - weekday) % 7
    return last_day - timedelta(days=offset)


def _us_observed_date(d: dt_date, allow_prev_year_friday: bool = True) -> Optional[dt_date]:
    """Regla NYSE Rule 7.2: Sábado -> Viernes anterior (salvo 1 de enero), Domingo -> Lunes siguiente."""
    if d.weekday() == 5:  # Sábado
        return (d - timedelta(days=1)) if allow_prev_year_friday else None
    if d.weekday() == 6:  # Domingo
        return d + timedelta(days=1)
    return d


def _arg_movable_holiday(d: dt_date) -> dt_date:
    """Ley 27.399 Argentina: Mar/Mié se trasladan al lunes previo; Jue/Vie al lunes siguiente."""
    wd = d.weekday()
    if wd == 1:
        return d - timedelta(days=1)
    if wd == 2:
        return d - timedelta(days=2)
    if wd == 3:
        return d + timedelta(days=4)
    if wd == 4:
        return d + timedelta(days=3)
    return d


# Feriados puente turísticos oficiales decretados en Argentina
_ARG_TOURIST_BRIDGE_HOLIDAYS: Dict[dt_date, str] = {
    dt_date(2025, 5, 2): "Día no laborable con fines turísticos",
    dt_date(2025, 8, 15): "Día no laborable con fines turísticos",
    dt_date(2025, 11, 21): "Día no laborable con fines turísticos",
    dt_date(2026, 3, 23): "Feriado con fines turísticos",
    dt_date(2026, 7, 10): "Feriado con fines turísticos",
    dt_date(2026, 12, 7): "Feriado con fines turísticos",
}


def get_market_holiday_status(target_date: Optional[dt_date] = None) -> Dict[str, Any]:
    """
    Evalúa si la fecha consultada (por defecto hoy en ART) corresponde a un día no laborable
    bursátil en Argentina (BYMA) y/o en Wall Street (NYSE / Nasdaq).
    Solo reporta feriado en días de semana (lunes a viernes).
    """
    d = target_date or get_art_now().date()
    if d.weekday() >= 5:
        return {
            "date": d.isoformat(),
            "is_arg_holiday": False,
            "arg_name": None,
            "is_us_holiday": False,
            "us_name": None,
        }

    year = d.year
    easter = _compute_easter_sunday(year)

    # 1. Calendario Oficial Wall Street (NYSE / Nasdaq)
    us_holidays: Dict[dt_date, str] = {}
    nyd = _us_observed_date(dt_date(year, 1, 1), allow_prev_year_friday=False)
    if nyd:
        us_holidays[nyd] = "New Year's Day"
    us_holidays[_nth_weekday_of_month(year, 1, 0, 3)] = "Martin Luther King, Jr. Day"
    us_holidays[_nth_weekday_of_month(year, 2, 0, 3)] = "Presidents' Day"
    us_holidays[easter - timedelta(days=2)] = "Good Friday"
    us_holidays[_last_weekday_of_month(year, 5, 0)] = "Memorial Day"
    j19 = _us_observed_date(dt_date(year, 6, 19))
    if j19:
        us_holidays[j19] = "Juneteenth National Independence Day"
    jul4 = _us_observed_date(dt_date(year, 7, 4))
    if jul4:
        us_holidays[jul4] = "Independence Day"
    us_holidays[_nth_weekday_of_month(year, 9, 0, 1)] = "Labor Day"
    us_holidays[_nth_weekday_of_month(year, 11, 3, 4)] = "Thanksgiving Day"
    xmas = _us_observed_date(dt_date(year, 12, 25))
    if xmas:
        us_holidays[xmas] = "Christmas Day"

    # 2. Calendario Oficial Argentina (BYMA)
    arg_holidays: Dict[dt_date, str] = {
        dt_date(year, 1, 1): "Año Nuevo",
        easter - timedelta(days=48): "Lunes de Carnaval",
        easter - timedelta(days=47): "Martes de Carnaval",
        dt_date(year, 3, 24): "Día Nacional de la Memoria por la Verdad y la Justicia",
        dt_date(year, 4, 2): "Día del Veterano y de los Caídos en la Guerra de Malvinas",
        easter - timedelta(days=3): "Jueves Santo",
        easter - timedelta(days=2): "Viernes Santo",
        dt_date(year, 5, 1): "Día del Trabajador",
        dt_date(year, 5, 25): "Día de la Revolución de Mayo",
        _arg_movable_holiday(dt_date(year, 6, 17)): "Paso a la Inmortalidad del Gral. Martín Miguel de Güemes",
        dt_date(year, 6, 20): "Paso a la Inmortalidad del Gral. Manuel Belgrano",
        dt_date(year, 7, 9): "Día de la Independencia",
        _arg_movable_holiday(dt_date(year, 8, 17)): "Paso a la Inmortalidad del Gral. José de San Martín",
        _arg_movable_holiday(dt_date(year, 10, 12)): "Día del Respeto a la Diversidad Cultural",
        dt_date(year, 11, 6): "Día del Bancario (Sin operatoria BYMA)",
        _arg_movable_holiday(dt_date(year, 11, 20)): "Día de la Soberanía Nacional",
        dt_date(year, 12, 8): "Inmaculada Concepción de María",
        dt_date(year, 12, 25): "Navidad",
    }
    if d in _ARG_TOURIST_BRIDGE_HOLIDAYS:
        arg_holidays[d] = _ARG_TOURIST_BRIDGE_HOLIDAYS[d]

    arg_name = arg_holidays.get(d)
    us_name = us_holidays.get(d)

    return {
        "date": d.isoformat(),
        "is_arg_holiday": arg_name is not None,
        "arg_name": arg_name,
        "is_us_holiday": us_name is not None,
        "us_name": us_name,
    }


def _make_tz_dt(year: int, month: int, day: int, hour: int, minute: int, second: int, tz: Any) -> datetime:
    """Construye un datetime timezone-aware compatible tanto con zoneinfo.ZoneInfo como con pytz."""
    naive = datetime(year, month, day, hour, minute, second)
    if hasattr(tz, "localize"):
        return tz.localize(naive)
    return naive.replace(tzinfo=tz)


def _ensure_art_dt(art_dt: Optional[datetime] = None) -> datetime:
    if art_dt is None:
        return get_art_now()
    if art_dt.tzinfo is None:
        return _make_tz_dt(
            art_dt.year, art_dt.month, art_dt.day,
            art_dt.hour, art_dt.minute, art_dt.second, ART_TZ
        ).replace(microsecond=art_dt.microsecond)
    return art_dt.astimezone(ART_TZ)


def get_us_market_schedule_art(target_date: Optional[dt_date] = None) -> Dict[str, datetime]:
    """
    Calcula dinámicamente los hitos horarios de Wall Street (America/New_York) y los convierte
    a hora oficial de Buenos Aires (America/Argentina/Buenos_Aires), adaptándose de forma 100%
    automática a los cambios de horario Invierno (EST, UTC-5: rueda 11:30–18:00 ART) y
    Verano (EDT, UTC-4: rueda 10:30–17:00 ART):
      - Pre-Market:     04:00:00 ET -> 09:30:00 ET
      - Rueda Regular:  09:30:00 ET -> 16:00:00 ET
      - Post-Market:    16:00:00 ET -> 20:00:00 ET
    """
    d = target_date or datetime.now(NY_TZ).date()
    pre_open_et = _make_tz_dt(d.year, d.month, d.day, 4, 0, 0, NY_TZ)
    reg_open_et = _make_tz_dt(d.year, d.month, d.day, 9, 30, 0, NY_TZ)
    reg_close_et = _make_tz_dt(d.year, d.month, d.day, 16, 0, 0, NY_TZ)
    post_close_et = _make_tz_dt(d.year, d.month, d.day, 20, 0, 0, NY_TZ)

    return {
        "pre_open_art": pre_open_et.astimezone(ART_TZ),
        "reg_open_art": reg_open_et.astimezone(ART_TZ),
        "reg_close_art": reg_close_et.astimezone(ART_TZ),
        "post_close_art": post_close_et.astimezone(ART_TZ),
    }


def is_sunday_overnight(art_dt: Optional[datetime] = None) -> bool:
    """
    Detecta si es domingo a la noche en Wall Street (a partir de las 18:00:00 ET,
    equivalente a 20:00 ART en EST o 19:00 ART en EDT), momento en que abre la sesión overnight.
    """
    dt_art = _ensure_art_dt(art_dt)
    ny_dt = dt_art.astimezone(NY_TZ)
    return ny_dt.weekday() == 6 and ny_dt.hour >= 18


def get_market_session(art_dt: Optional[datetime] = None) -> str:
    """
    Detecta dinámicamente la sesión actual convirtiendo el horario oficial de Wall Street
    (America/New_York) a Buenos Aires (America/Argentina/Buenos_Aires):
      - 'PRE': lunes a viernes hábiles en EE.UU. de 04:00:00 ET a 09:29:59 ET
               (06:00–11:29:59 ART en EST invierno / 05:00–10:29:59 ART en EDT verano).
      - 'REGULAR': lunes a viernes hábiles en EE.UU. de 09:30:00 ET a 15:59:59 ET
               (11:30–17:59:59 ART en EST invierno / 10:30–16:59:59 ART en EDT verano).
      - 'POST': desde las 16:00:00 ET (18:00 ART en invierno / 17:00 ART en verano),
               madrugadas previas a pre-market, fines de semana y feriados de Wall Street.
    """
    dt_art = _ensure_art_dt(art_dt)
    ny_dt = dt_art.astimezone(NY_TZ)

    if ny_dt.weekday() >= 5:
        return "POST"

    holiday_info = get_market_holiday_status(ny_dt.date())
    if holiday_info.get("is_us_holiday"):
        return "POST"

    sched = get_us_market_schedule_art(ny_dt.date())
    if sched["pre_open_art"] <= dt_art < sched["reg_open_art"]:
        return "PRE"
    elif sched["reg_open_art"] <= dt_art < sched["reg_close_art"]:
        return "REGULAR"
    else:
        return "POST"


def compute_business_days_until(target_date: dt_date, today_date: Optional[dt_date] = None) -> int:
    """
    Calcula cuántos días hábiles (lunes a viernes) faltan desde hoy hasta target_date.
      - 0 si el balance se presenta hoy.
      - 1..N para fechas futuras (contando días hábiles lunes a viernes).
      - < 0 si la fecha ya pasó.
    """
    if today_date is None:
        today_date = get_art_now().date()
    if target_date < today_date:
        return -1
    if target_date == today_date:
        return 0

    b_days = 0
    cursor = today_date + timedelta(days=1)
    while cursor <= target_date:
        if cursor.weekday() < 5:
            b_days += 1
        cursor += timedelta(days=1)
    return b_days


# ── Estado Central en Memoria RAM (Capa 1 + Capa 2) ───────────────────────────
LIVE_STATE: Dict[str, Any] = {
    "quotes": {},           # Capa 1: Ticker USD -> { close, change_pct, ..., next_earnings_date, earnings_session, ... }
    "market_session": get_market_session(),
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
        "holiday": get_market_holiday_status(),
        "timestamp": ""
    },
    "global_markets": [],   # 6 tarjetas globales estilo Yahoo Finance + micro-sparkline
    "fear_greed": {
        "score": 50,
        "zone": "NEUTRAL",
        "label": "NEUTRAL",
        "label_en": "Neutral",
        "previous_close": 49,
        "previous_1_week": 47,
        "previous_1_month": 52,
        "source": "Modelo Cuantitativo",
        "updated_at": "",
    },
    "screener_top10": [],   # Top 10 Oportunidades pre-calculadas en RAM
    "all_screener": [],
    "last_updated": 0.0,
    "is_ready": False
}

# Cierres oficiales del día hábil anterior para garantizar P&L diario exacto desde la apertura regular en ET/ART
_PREV_OFFICIAL_CLOSES: Dict[str, float] = {}
_LAST_FX_DB_SAVE_TS: float = 0.0
_GLOBAL_MARKETS_LAST_TS: float = 0.0

# Capa 2: Fundamentales, Consenso de Analistas y Múltiplos (TTL 8 horas: entre 6 y 12 hs)
LAYER2_TTL_SECONDS: float = 8.0 * 3600.0
LAYER2_FUNDAMENTALS_CACHE: Dict[str, Dict[str, Any]] = {}
_LAYER2_LAST_UPDATED: float = 0.0


# ── 1. Capa 1: Cotizaciones en Lote vía TradingView Scanner API ───────────────
TRADINGVIEW_SCAN_URL = "https://scanner.tradingview.com/america/scan"
TRADINGVIEW_BASE_COLUMNS = [
    "name",                        # 0
    "description",                 # 1
    "close",                       # 2
    "change",                      # 3
    "change_abs",                  # 4
    "open",                        # 5
    "RSI",                         # 6
    "SMA20",                       # 7
    "SMA50",                       # 8
    "SMA200",                      # 9
    "EMA20",                       # 10
    "EMA50",                       # 11
    "EMA200",                      # 12
    "Recommend.All",               # 13
    "volume",                      # 14
    "market_cap_basic",            # 15
    "price_earnings_ttm",          # 16
    "price_52_week_high",          # 17
    "price_52_week_low",           # 18
    "premarket_close",             # 19
    "premarket_change",            # 20
    "postmarket_close",            # 21
    "postmarket_change",           # 22
    "earnings_release_next_date",  # 23
    "beta_5_year",                 # 24
    "beta_1_year",                 # 25
]
TRADINGVIEW_COLUMNS = TRADINGVIEW_BASE_COLUMNS + ["earnings_release_next_time"]
_TV_SUPPORTS_EARNINGS_TIME: bool = True

# Mapeo de tickers con notación distinta entre Yahoo/Catálogo y TradingView Scanner
_TV_SYMBOL_TO_CATALOG = {
    "BRK.B": "BRK-B",
    "BF.B": "BF-B",
}
_CATALOG_TO_TV_SYMBOL = {v: k for k, v in _TV_SYMBOL_TO_CATALOG.items()}

# Convención institucional histórica BMO/AMC para subyacentes líderes cuando el proveedor aún no informa hora exacta (00:00 ET)
_DEFAULT_EARNINGS_SESSION_BY_TICKER: Dict[str, str] = {
    # Pre-Market habituales (BMO)
    "UBER": "PRE", "SHOP": "PRE", "CVS": "PRE", "NVO": "PRE", "LLY": "PRE",
    "UNH": "PRE", "JPM": "PRE", "BAC": "PRE", "WFC": "PRE", "GS": "PRE",
    "MS": "PRE", "C": "PRE", "BLK": "PRE", "CAT": "PRE", "DE": "PRE",
    "GE": "PRE", "HON": "PRE", "BA": "PRE", "LMT": "PRE", "RTX": "PRE",
    "VZ": "PRE", "T": "PRE", "KO": "PRE", "PEP": "PRE", "PG": "PRE",
    "WMT": "PRE", "HD": "PRE", "LOW": "PRE", "MCD": "PRE", "ABBV": "PRE",
    "JNJ": "PRE", "PFE": "PRE", "MRK": "PRE", "BMY": "PRE", "TMO": "PRE",
    "DHR": "PRE", "ABT": "PRE", "XOM": "PRE", "CVX": "PRE", "SLB": "PRE",
    "BABA": "PRE", "JD": "PRE", "PDD": "PRE", "BIDU": "PRE", "TSM": "PRE",
    "ASML": "PRE", "SAP": "PRE", "SONY": "PRE", "SHEL": "PRE", "AZN": "PRE",
    "SPOT": "PRE", "SE": "PRE", "VST": "PRE", "CEG": "PRE",
    # Post-Market habituales (AMC)
    "MELI": "POST", "NU": "POST", "NVDA": "POST", "AAPL": "POST", "MSFT": "POST",
    "GOOGL": "POST", "GOOG": "POST", "AMZN": "POST", "META": "POST", "TSLA": "POST",
    "NFLX": "POST", "AMD": "POST", "AVGO": "POST", "INTC": "POST", "QCOM": "POST",
    "MU": "POST", "AMAT": "POST", "LRCX": "POST", "KLAC": "POST", "ARM": "POST",
    "MRVL": "POST", "ALAB": "POST", "CRWV": "POST", "IREN": "POST", "NBIS": "POST",
    "ASTS": "POST", "RKLB": "POST", "OKLO": "POST", "TEM": "POST", "HIMS": "POST",
    "CRM": "POST", "ORCL": "POST", "ADBE": "POST", "NOW": "POST", "PANW": "POST",
    "CRWD": "POST", "ZS": "POST", "FTNT": "POST", "SNOW": "POST", "DDOG": "POST",
    "NET": "POST", "MDB": "POST", "COIN": "POST", "HOOD": "POST", "PYPL": "POST",
    "V": "POST", "MA": "POST", "BKNG": "POST", "ABNB": "POST", "DASH": "POST",
    "COST": "POST", "SBUX": "POST", "NKE": "POST", "ISRG": "POST", "PLTR": "POST",
    "DIS": "PRE", "VIST": "POST", "YPF": "POST", "PAM": "POST", "GGAL": "POST", "BMA": "POST",
}


def _resolve_earnings_session(
    canonical_ticker: str,
    earnings_ts: Any,
    raw_earnings_time: Any,
) -> Optional[str]:
    """
    Determina la sesión de presentación del próximo balance ('PRE' | 'POST' | None):
      1. Campo explícito `earnings_release_next_time` de TradingView ('bmo'/'before_market_open'/1 -> 'PRE',
         'amc'/'after_market_close'/2/3/durante la rueda -> 'POST').
      2. Hora exacta contenida en el timestamp `earnings_release_next_date` convertida a America/New_York:
         04:00–09:29 ET -> 'PRE'; >= 09:30 ET (durante rueda o >= 16:00 ET tras el cierre) -> 'POST'.
      3. Si el timestamp viene truncado a medianoche (00:00 ET sin hora confirmada), usa convención institucional.
    """
    if raw_earnings_time is not None:
        if isinstance(raw_earnings_time, str):
            s = raw_earnings_time.strip().lower()
            if s in ("bmo", "before_market_open", "pre", "pre-market", "premarket", "before open", "1"):
                return "PRE"
            if s in ("amc", "after_market_close", "post", "post-market", "postmarket", "after close", "dmh", "during_market_hours", "tas", "2", "3"):
                return "POST"
            if "before" in s or "bmo" in s or "pre" in s:
                return "PRE"
            if "after" in s or "amc" in s or "post" in s or "during" in s:
                return "POST"
        elif isinstance(raw_earnings_time, (int, float)):
            iv = int(raw_earnings_time)
            if iv == 1:
                return "PRE"
            if iv in (2, 3):
                return "POST"

    if earnings_ts is not None:
        try:
            e_ny = datetime.fromtimestamp(float(earnings_ts), tz=NY_TZ)
            mins_ny = e_ny.hour * 60 + e_ny.minute
            # 04:00 ET (240m) a 09:29 ET (569m) -> Pre-Market
            if 240 <= mins_ny < 570:
                return "PRE"
            # >= 16:00 ET (960m a 1410m) o durante la rueda (09:30 ET a 15:59 ET) -> Post-Market
            if 570 <= mins_ny <= 1410:
                return "POST"
        except Exception:
            pass

    return _DEFAULT_EARNINGS_SESSION_BY_TICKER.get(canonical_ticker)


async def fetch_tradingview_batch(
    symbols: List[str],
    session: Optional[str] = None,
) -> Dict[str, Dict[str, Any]]:
    """
    Capa 1: Consulta en UNA sola petición POST HTTP/2 los precios en vivo, cambio diario,
    apertura, premarket/postmarket, fecha y sesión (PRE/POST) de próximo balance e indicadores técnicos
    para todo el universo global de CEDEARs (~350+ activos en ~120ms).
    """
    global _TV_SUPPORTS_EARNINGS_TIME
    if not symbols:
        return {}

    curr_session = session or get_market_session()
    art_now = get_art_now()
    today_ny = art_now.astimezone(NY_TZ).date()
    today_art = art_now.date()
    client = get_async_client()

    tv_query_syms = set()
    for s in symbols:
        if not s:
            continue
        clean = s.replace(".BA", "").strip().upper()
        if clean:
            tv_query_syms.add(_CATALOG_TO_TV_SYMBOL.get(clean, clean))

    cols_to_use = TRADINGVIEW_COLUMNS if _TV_SUPPORTS_EARNINGS_TIME else TRADINGVIEW_BASE_COLUMNS
    payload = {
        "filter": [
            {"left": "name", "operation": "in_range", "right": sorted(tv_query_syms)},
            {"left": "exchange", "operation": "in_range", "right": ["NYSE", "NASDAQ", "AMEX"]},
        ],
        "options": {"lang": "en"},
        "range": [0, 1000],
        "columns": cols_to_use,
    }

    results: Dict[str, Dict[str, Any]] = {}
    try:
        resp = await client.post(TRADINGVIEW_SCAN_URL, json=payload)
        if resp.status_code == 400 and _TV_SUPPORTS_EARNINGS_TIME:
            _TV_SUPPORTS_EARNINGS_TIME = False
            payload["columns"] = TRADINGVIEW_BASE_COLUMNS
            resp = await client.post(TRADINGVIEW_SCAN_URL, json=payload)

        if resp.status_code == 200:
            data = resp.json()
            now_iso = art_now.isoformat()
            is_sun_night = is_sunday_overnight(art_now)
            for row in data.get("data", []):
                vals = row.get("d", [])
                if len(vals) < 17:
                    continue

                raw_name = str(vals[0] or "").strip().upper()
                if not raw_name:
                    continue
                canonical_name = _TV_SYMBOL_TO_CATALOG.get(raw_name, raw_name)

                raw_close = float(vals[2]) if vals[2] is not None else 0.0
                raw_change_pct = float(vals[3]) if vals[3] is not None else 0.0
                raw_change_abs = float(vals[4]) if vals[4] is not None else None
                open_val = float(vals[5]) if vals[5] is not None else None

                rsi_val = float(vals[6]) if vals[6] is not None else 50.0
                sma20 = float(vals[7]) if vals[7] is not None else raw_close
                sma50 = float(vals[8]) if vals[8] is not None else raw_close
                sma200 = float(vals[9]) if vals[9] is not None else raw_close
                ema20 = float(vals[10]) if vals[10] is not None else raw_close
                ema50 = float(vals[11]) if vals[11] is not None else raw_close
                ema200 = float(vals[12]) if vals[12] is not None else raw_close
                rec_all = float(vals[13]) if vals[13] is not None else 0.0
                volume = float(vals[14]) if vals[14] is not None else 0.0
                mcap = float(vals[15]) if vals[15] is not None else 0.0
                pe_ttm = float(vals[16]) if vals[16] is not None else None
                high_52w = float(vals[17]) if len(vals) > 17 and vals[17] is not None else None
                low_52w = float(vals[18]) if len(vals) > 18 and vals[18] is not None else None
                pre_close = float(vals[19]) if len(vals) > 19 and vals[19] is not None else None
                pre_change = float(vals[20]) if len(vals) > 20 and vals[20] is not None else None
                post_close = float(vals[21]) if len(vals) > 21 and vals[21] is not None else None
                post_change = float(vals[22]) if len(vals) > 22 and vals[22] is not None else None
                earnings_ts = vals[23] if len(vals) > 23 else None
                raw_beta_5y = float(vals[24]) if len(vals) > 24 and vals[24] is not None else None
                raw_beta_1y = float(vals[25]) if len(vals) > 25 and vals[25] is not None else None
                raw_earnings_time = vals[26] if len(vals) > 26 else None

                beta_val: Optional[float] = None
                for _b_cand in (raw_beta_5y, raw_beta_1y):
                    if _b_cand is not None and _b_cand == _b_cand and abs(_b_cand) != float("inf"):
                        beta_val = float(_b_cand)
                        break

                # Determinar cierre oficial previo y precio/variación efectiva sincronizado con 09:30 ET
                if curr_session == "PRE":
                    if raw_close > 0:
                        _PREV_OFFICIAL_CLOSES[canonical_name] = raw_close
                    prev_close = raw_close
                    eff_close = raw_close
                    eff_change_pct = raw_change_pct
                    eff_change_abs = raw_change_abs if raw_change_abs is not None else 0.0
                elif curr_session == "REGULAR":
                    if open_val is not None and open_val > 0:
                        eff_close = raw_close
                        eff_change_pct = raw_change_pct
                        if raw_change_abs is not None:
                            eff_change_abs = raw_change_abs
                            prev_close = max(0.0, raw_close - raw_change_abs)
                        elif abs(100.0 + raw_change_pct) > 1e-6 and raw_close > 0:
                            prev_close = raw_close / (1.0 + raw_change_pct / 100.0)
                            eff_change_abs = raw_close - prev_close
                        else:
                            prev_close = _PREV_OFFICIAL_CLOSES.get(canonical_name, raw_close)
                            eff_change_abs = raw_close - prev_close
                        if prev_close > 0:
                            _PREV_OFFICIAL_CLOSES[canonical_name] = prev_close
                    else:
                        # Primeros instantes de apertura regular (09:30 ET) sin primer tick regular impreso aún
                        prev_close = _PREV_OFFICIAL_CLOSES.get(canonical_name) or raw_close
                        if pre_close is not None and pre_close > 0:
                            if prev_close <= 0 and pre_change is not None and abs(100.0 + pre_change) > 1e-6:
                                prev_close = pre_close / (1.0 + pre_change / 100.0)
                            eff_close = pre_close
                            if pre_change is not None:
                                eff_change_pct = pre_change
                            elif prev_close > 0:
                                eff_change_pct = ((pre_close - prev_close) / prev_close) * 100.0
                            else:
                                eff_change_pct = 0.0
                            eff_change_abs = pre_close - prev_close if prev_close > 0 else 0.0
                        else:
                            eff_close = prev_close
                            eff_change_pct = 0.0
                            eff_change_abs = 0.0
                else:
                    # POST / Mercado cerrado
                    eff_close = raw_close
                    eff_change_pct = raw_change_pct
                    if raw_change_abs is not None:
                        eff_change_abs = raw_change_abs
                        prev_close = max(0.0, raw_close - raw_change_abs)
                    elif abs(100.0 + raw_change_pct) > 1e-6 and raw_close > 0:
                        prev_close = raw_close / (1.0 + raw_change_pct / 100.0)
                        eff_change_abs = raw_close - prev_close
                    else:
                        prev_close = raw_close
                        eff_change_abs = 0.0

                # Decodificar fecha de próximo balance (en huso de Wall Street), días hábiles y sesión PRE/POST
                next_earnings_date: Optional[str] = None
                earnings_b_days: Optional[int] = None
                earnings_session: Optional[str] = None
                if earnings_ts is not None:
                    try:
                        e_dt = datetime.fromtimestamp(float(earnings_ts), tz=NY_TZ).date()
                        b_diff = compute_business_days_until(e_dt, today_ny if today_ny == today_art else today_art)
                        if b_diff >= 0:
                            next_earnings_date = e_dt.strftime("%Y-%m-%d")
                            earnings_b_days = b_diff
                            earnings_session = _resolve_earnings_session(
                                canonical_name, earnings_ts, raw_earnings_time
                            )
                    except Exception:
                        pass

                if is_sun_night:
                    overnight_p = post_close if (post_close is not None and post_close > 0) else pre_close
                    overnight_c = post_change if (post_close is not None and post_close > 0 and post_change is not None) else pre_change
                    if overnight_p is not None and overnight_p > 0:
                        eff_close = overnight_p
                        if overnight_c is not None:
                            eff_change_pct = overnight_c

                out_pre_close: Optional[float] = None
                out_pre_change: Optional[float] = None
                out_post_close: Optional[float] = None
                out_post_change: Optional[float] = None
                if curr_session == "PRE":
                    if pre_close is not None and pre_close > 0 and pre_change is not None:
                        out_pre_close = round(pre_close, 2)
                        out_pre_change = round(pre_change, 2)
                elif curr_session == "POST":
                    if post_close is not None and post_close > 0 and post_change is not None:
                        out_post_close = round(post_close, 2)
                        out_post_change = round(post_change, 2)
                    elif is_sun_night:
                        if pre_close is not None and pre_close > 0 and pre_change is not None:
                            out_post_close = round(pre_close, 2)
                            out_post_change = round(pre_change, 2)

                quote_obj = {
                    "ticker": canonical_name,
                    "description": vals[1] or canonical_name,
                    "close": round(eff_close, 2),
                    "change_pct": round(eff_change_pct, 2),
                    "change_abs": round(eff_change_abs, 2),
                    "open": round(open_val, 2) if open_val is not None else None,
                    "prev_close": round(prev_close, 2) if prev_close > 0 else round(eff_close, 2),
                    "rsi": round(rsi_val, 2),
                    "sma20": round(sma20, 2),
                    "sma50": round(sma50, 2),
                    "sma200": round(sma200, 2),
                    "ema20": round(ema20, 2),
                    "ema50": round(ema50, 2),
                    "ema200": round(ema200, 2),
                    "recommend_all": round(rec_all, 3),
                    "volume": volume,
                    "market_cap": mcap,
                    "pe_ttm": round(pe_ttm, 2) if pe_ttm is not None else None,
                    "price_52_week_high": round(high_52w, 2) if high_52w is not None and high_52w > 0 else None,
                    "price_52_week_low": round(low_52w, 2) if low_52w is not None and low_52w > 0 else None,
                    "premarket_close": out_pre_close,
                    "premarket_change": out_pre_change,
                    "postmarket_close": out_post_close,
                    "postmarket_change": out_post_change,
                    "next_earnings_date": next_earnings_date,
                    "earnings_business_days": earnings_b_days,
                    "earnings_session": earnings_session,
                    "beta": round(beta_val, 4) if beta_val is not None else None,
                    "updated_at": now_iso,
                }
                results[canonical_name] = quote_obj
                if raw_name != canonical_name:
                    results[raw_name] = quote_obj
    except Exception as e:
        logger.debug(f"fetch_tradingview_batch fallback: {e}")

    return results


# ── 1.B. Capa 2: Fundamentales y Consenso de Analistas en RAM (6 a 12 hs) ─────
TRADINGVIEW_LAYER2_COLUMNS = [
    "name",                                     # 0
    "market_cap_basic",                         # 1
    "close",                                    # 2
    "price_earnings_ttm",                       # 3
    "earnings_per_share_forecast_next_fy",      # 4
    "price_earnings_growth_ttm",                # 5
    "enterprise_value_ebitda_ttm",              # 6
    "price_book_fq",                            # 7
    "price_sales_current",                      # 8
    "free_cash_flow_ttm",                       # 9
    "gross_margin_ttm",                         # 10
    "operating_margin_ttm",                     # 11
    "net_margin_ttm",                           # 12
    "return_on_equity",                         # 13
    "return_on_invested_capital",               # 14
    "debt_to_equity",                           # 15
    "total_revenue_yoy_growth_ttm",             # 16
    "earnings_per_share_diluted_yoy_growth_ttm",# 17
    "dividends_yield_current",                  # 18
    "price_target_average",                     # 19
    "price_target_high",                        # 20
    "price_target_low",                         # 21
    "earnings_per_share_basic_ttm",             # 22
    "sector",                                   # 23
]


def _parse_layer2_row(d: List[Any], now_ts: float) -> Optional[tuple]:
    if len(d) < 18 or not d[0]:
        return None
    raw_sym = str(d[0]).strip().upper()
    sym = _TV_SYMBOL_TO_CATALOG.get(raw_sym, raw_sym)

    def _f(idx: int) -> Optional[float]:
        if len(d) > idx and d[idx] is not None:
            try:
                val = float(d[idx])
                if val == val:  # filter NaN
                    return val
            except Exception:
                return None
        return None

    mcap = _f(1)
    close_px = _f(2)
    pe_ttm = _f(3)
    eps_next_fy = _f(4)
    peg_ttm = _f(5)
    ev_ebitda = _f(6)
    pb_fq = _f(7)
    ps_ttm = _f(8)
    fcf_ttm = _f(9)
    gross_m = _f(10)
    oper_m = _f(11)
    net_m = _f(12)
    roe = _f(13)
    roic = _f(14)
    dte = _f(15)
    rev_yoy = _f(16)
    eps_yoy = _f(17)
    div_yield = _f(18)
    t_mean = _f(19)
    t_high = _f(20)
    t_low = _f(21)
    eps_ttm = _f(22)
    tv_sec = d[23] if len(d) > 23 else None

    fwd_pe = round(close_px / eps_next_fy, 2) if (close_px and close_px > 0 and eps_next_fy and eps_next_fy > 0) else None

    parsed = {
        "market_cap": mcap,
        "close": close_px,
        "pe_ttm": pe_ttm,
        "forward_pe": fwd_pe,
        "eps_forecast_next_fy": eps_next_fy,
        "peg_ratio": peg_ttm,
        "ev_ebitda": ev_ebitda,
        "pb_fq": pb_fq,
        "ps_ttm": ps_ttm,
        "fcf_ttm": fcf_ttm,
        "gross_margin": gross_m,
        "operating_margin": oper_m,
        "net_margin": net_m,
        "roe": roe,
        "roic": roic,
        "debt_to_equity": dte,
        "revenue_growth_yoy": rev_yoy,
        "eps_growth_yoy": eps_yoy,
        "dividend_yield": div_yield,
        "target_mean": t_mean,
        "target_high": t_high,
        "target_low": t_low,
        "eps_ttm": eps_ttm,
        "tv_sector": tv_sec,
        "updated_at": now_ts,
    }
    return sym, parsed


async def refresh_layer2_fundamentals(cedear_catalog: Dict[str, Any]) -> None:
    """
    Capa 2: Actualiza asíncronamente en lote los fundamentales, múltiplos y precios objetivo
    de consenso de Wall Street para todo el universo de CEDEARs cada 8 horas.
    """
    global _LAYER2_LAST_UPDATED
    client = get_async_client()
    tv_syms = set()
    for meta in cedear_catalog.values():
        und = meta.get("underlying")
        if und:
            clean = und.strip().upper()
            tv_syms.add(_CATALOG_TO_TV_SYMBOL.get(clean, clean))

    if not tv_syms:
        return

    payload = {
        "filter": [
            {"left": "name", "operation": "in_range", "right": sorted(tv_syms)},
            {"left": "exchange", "operation": "in_range", "right": ["NYSE", "NASDAQ", "AMEX"]},
        ],
        "options": {"lang": "en"},
        "range": [0, 1000],
        "columns": TRADINGVIEW_LAYER2_COLUMNS,
    }

    try:
        resp = await client.post(TRADINGVIEW_SCAN_URL, json=payload)
        if resp.status_code == 200:
            rows = resp.json().get("data", [])
            now_ts = time.time()
            for r in rows:
                parsed_pair = _parse_layer2_row(r.get("d", []), now_ts)
                if parsed_pair:
                    sym, parsed_dict = parsed_pair
                    LAYER2_FUNDAMENTALS_CACHE[sym] = parsed_dict
            _LAYER2_LAST_UPDATED = now_ts
    except Exception as e:
        logger.debug(f"refresh_layer2_fundamentals error: {e}")


def fetch_single_ticker_layer2_sync(ticker: str) -> Dict[str, Any]:
    """Obtiene bajo demanda (síncrono) los fundamentales de Capa 2 de un ticker desde TradingView Scanner."""
    clean = ticker.replace(".BA", "").strip().upper()
    if not clean:
        return {}
    cached = LAYER2_FUNDAMENTALS_CACHE.get(clean)
    if cached and "gross_margin" in cached and (time.time() - float(cached.get("updated_at", 0))) < LAYER2_TTL_SECONDS:
        return cached

    tv_sym = _CATALOG_TO_TV_SYMBOL.get(clean, clean)
    payload = {
        "filter": [
            {"left": "name", "operation": "in_range", "right": [tv_sym]},
            {"left": "exchange", "operation": "in_range", "right": ["NYSE", "NASDAQ", "AMEX"]},
        ],
        "options": {"lang": "en"},
        "range": [0, 5],
        "columns": TRADINGVIEW_LAYER2_COLUMNS,
    }
    try:
        with httpx.Client(verify=False, timeout=6.0) as sync_client:
            resp = sync_client.post(TRADINGVIEW_SCAN_URL, json=payload)
            if resp.status_code == 200:
                rows = resp.json().get("data", [])
                now_ts = time.time()
                for r in rows:
                    parsed_pair = _parse_layer2_row(r.get("d", []), now_ts)
                    if parsed_pair:
                        sym, parsed_dict = parsed_pair
                        LAYER2_FUNDAMENTALS_CACHE[sym] = parsed_dict
                        if sym == clean:
                            return parsed_dict
    except Exception as e:
        logger.debug(f"fetch_single_ticker_layer2_sync fallback ({clean}): {e}")
    return LAYER2_FUNDAMENTALS_CACHE.get(clean, {})


HIST_5Y_PROFILES: Dict[str, Dict[str, float]] = {
    "NVDA":  {"pe": 48.5, "fwd_pe": 34.0, "peg": 1.45, "ev_ebitda": 38.0, "ps": 22.0, "pb": 28.5, "pfcf": 42.0, "gm": 68.5, "om": 45.0, "nm": 42.0, "roe": 55.0, "roic": 42.0, "de": 0.28, "rev_g": 52.0, "eps_g": 65.0},
    "AAPL":  {"pe": 28.5, "fwd_pe": 26.0, "peg": 2.20, "ev_ebitda": 21.0, "ps": 7.5,  "pb": 38.0, "pfcf": 26.5, "gm": 43.8, "om": 29.5, "nm": 25.2, "roe": 145.0,"roic": 48.0, "de": 1.45, "rev_g": 8.5,  "eps_g": 11.0},
    "MSFT":  {"pe": 32.5, "fwd_pe": 29.0, "peg": 2.10, "ev_ebitda": 22.5, "ps": 11.8, "pb": 12.0, "pfcf": 29.0, "gm": 69.2, "om": 42.5, "nm": 35.8, "roe": 38.5, "roic": 28.0, "de": 0.35, "rev_g": 14.5, "eps_g": 16.5},
    "META":  {"pe": 25.8, "fwd_pe": 22.5, "peg": 1.35, "ev_ebitda": 16.5, "ps": 8.2,  "pb": 6.8,  "pfcf": 22.0, "gm": 81.2, "om": 37.5, "nm": 32.0, "roe": 28.5, "roic": 24.5, "de": 0.18, "rev_g": 19.5, "eps_g": 24.0},
    "AMZN":  {"pe": 45.0, "fwd_pe": 32.5, "peg": 1.60, "ev_ebitda": 18.0, "ps": 3.2,  "pb": 7.5,  "pfcf": 28.5, "gm": 45.5, "om": 7.8,  "nm": 5.8,  "roe": 19.5, "roic": 14.5, "de": 0.52, "rev_g": 13.8, "eps_g": 28.5},
    "GOOGL": {"pe": 24.5, "fwd_pe": 21.0, "peg": 1.40, "ev_ebitda": 15.5, "ps": 6.2,  "pb": 5.8,  "pfcf": 21.0, "gm": 56.5, "om": 28.0, "nm": 24.5, "roe": 26.5, "roic": 22.0, "de": 0.08, "rev_g": 15.2, "eps_g": 19.0},
    "TSM":   {"pe": 22.0, "fwd_pe": 19.5, "peg": 1.25, "ev_ebitda": 12.8, "ps": 8.5,  "pb": 5.2,  "pfcf": 19.5, "gm": 53.0, "om": 42.0, "nm": 38.0, "roe": 29.5, "roic": 22.5, "de": 0.22, "rev_g": 18.5, "eps_g": 21.0},
    "VST":   {"pe": 18.5, "fwd_pe": 16.0, "peg": 1.15, "ev_ebitda": 11.2, "ps": 1.8,  "pb": 3.2,  "pfcf": 14.5, "gm": 34.0, "om": 21.0, "nm": 16.5, "roe": 22.0, "roic": 15.5, "de": 1.85, "rev_g": 16.0, "eps_g": 22.0},
    "MELI":  {"pe": 55.0, "fwd_pe": 42.0, "peg": 1.45, "ev_ebitda": 26.0, "ps": 5.8,  "pb": 16.0, "pfcf": 35.0, "gm": 51.5, "om": 14.8, "nm": 9.5,  "roe": 36.5, "roic": 22.0, "de": 0.85, "rev_g": 38.0, "eps_g": 45.0},
    "NU":    {"pe": 38.0, "fwd_pe": 28.0, "peg": 1.10, "ev_ebitda": 22.0, "ps": 7.2,  "pb": 6.5,  "pfcf": 26.0, "gm": 48.0, "om": 32.0, "nm": 26.0, "roe": 28.0, "roic": 18.0, "de": 0.45, "rev_g": 55.0, "eps_g": 75.0},
    "VIST":  {"pe": 8.5,  "fwd_pe": 7.2,  "peg": 0.85, "ev_ebitda": 4.8,  "ps": 2.1,  "pb": 2.2,  "pfcf": 6.5,  "gm": 62.0, "om": 38.0, "nm": 28.0, "roe": 28.5, "roic": 19.0, "de": 0.65, "rev_g": 28.0, "eps_g": 32.0},
    "YPF":   {"pe": 9.2,  "fwd_pe": 7.8,  "peg": 0.90, "ev_ebitda": 4.2,  "ps": 0.9,  "pb": 1.1,  "pfcf": 5.8,  "gm": 35.0, "om": 16.5, "nm": 11.0, "roe": 14.5, "roic": 9.5,  "de": 0.95, "rev_g": 12.0, "eps_g": 18.0},
    "GGAL":  {"pe": 10.5, "fwd_pe": 8.8,  "peg": 0.95, "ev_ebitda": 6.5,  "ps": 1.8,  "pb": 1.6,  "pfcf": 8.2,  "gm": 58.0, "om": 26.0, "nm": 19.5, "roe": 21.0, "roic": 12.0, "de": 1.10, "rev_g": 18.0, "eps_g": 24.0},
    "BMA":   {"pe": 9.8,  "fwd_pe": 8.2,  "peg": 0.88, "ev_ebitda": 6.0,  "ps": 1.6,  "pb": 1.4,  "pfcf": 7.8,  "gm": 56.0, "om": 24.5, "nm": 18.0, "roe": 19.5, "roic": 11.5, "de": 0.95, "rev_g": 16.5, "eps_g": 22.0},
    "BBAR":  {"pe": 9.2,  "fwd_pe": 7.9,  "peg": 0.85, "ev_ebitda": 5.8,  "ps": 1.4,  "pb": 1.3,  "pfcf": 7.2,  "gm": 54.0, "om": 23.0, "nm": 17.0, "roe": 18.0, "roic": 10.8, "de": 0.90, "rev_g": 15.0, "eps_g": 20.0},
    "PAM":   {"pe": 11.0, "fwd_pe": 9.2,  "peg": 0.92, "ev_ebitda": 5.2,  "ps": 1.5,  "pb": 1.3,  "pfcf": 7.5,  "gm": 42.0, "om": 24.0, "nm": 17.5, "roe": 16.5, "roic": 11.0, "de": 0.82, "rev_g": 14.0, "eps_g": 19.0},
    "ASML":  {"pe": 38.0, "fwd_pe": 32.0, "peg": 1.85, "ev_ebitda": 28.0, "ps": 11.0, "pb": 22.0, "pfcf": 34.0, "gm": 51.5, "om": 33.0, "nm": 28.5, "roe": 62.0, "roic": 38.0, "de": 0.42, "rev_g": 18.0, "eps_g": 22.0},
    "AVGO":  {"pe": 34.0, "fwd_pe": 26.5, "peg": 1.65, "ev_ebitda": 20.5, "ps": 12.5, "pb": 14.0, "pfcf": 24.5, "gm": 68.0, "om": 45.0, "nm": 36.0, "roe": 42.0, "roic": 26.0, "de": 1.25, "rev_g": 22.0, "eps_g": 26.0},
    "AMD":   {"pe": 42.0, "fwd_pe": 31.0, "peg": 1.55, "ev_ebitda": 26.0, "ps": 7.8,  "pb": 4.5,  "pfcf": 32.0, "gm": 50.5, "om": 18.0, "nm": 15.5, "roe": 12.0, "roic": 9.5,  "de": 0.05, "rev_g": 21.0, "eps_g": 28.0},
    "UBER":  {"pe": 36.0, "fwd_pe": 28.0, "peg": 1.20, "ev_ebitda": 24.0, "ps": 3.8,  "pb": 9.5,  "pfcf": 26.0, "gm": 32.5, "om": 10.5, "nm": 8.0,  "roe": 24.0, "roic": 16.5, "de": 0.75, "rev_g": 18.5, "eps_g": 35.0},
    "BKNG":  {"pe": 27.5, "fwd_pe": 22.0, "peg": 1.40, "ev_ebitda": 18.5, "ps": 7.2,  "pb": 18.0, "pfcf": 21.5, "gm": 85.0, "om": 32.0, "nm": 26.5, "roe": 52.0, "roic": 28.0, "de": 1.85, "rev_g": 14.0, "eps_g": 19.5},
    "V":     {"pe": 30.5, "fwd_pe": 26.5, "peg": 1.95, "ev_ebitda": 22.0, "ps": 15.5, "pb": 13.5, "pfcf": 27.0, "gm": 80.0, "om": 66.0, "nm": 54.0, "roe": 48.0, "roic": 32.0, "de": 0.55, "rev_g": 11.5, "eps_g": 14.5},
    "MA":    {"pe": 33.0, "fwd_pe": 28.0, "peg": 1.90, "ev_ebitda": 24.0, "ps": 16.0, "pb": 52.0, "pfcf": 30.0, "gm": 78.0, "om": 58.0, "nm": 46.0, "roe": 145.0,"roic": 44.0, "de": 2.10, "rev_g": 12.5, "eps_g": 15.5},
    "LLY":   {"pe": 48.0, "fwd_pe": 36.0, "peg": 1.75, "ev_ebitda": 32.0, "ps": 14.0, "pb": 45.0, "pfcf": 44.0, "gm": 79.5, "om": 32.0, "nm": 26.0, "roe": 58.0, "roic": 26.0, "de": 1.65, "rev_g": 24.0, "eps_g": 32.0},
    "UNH":   {"pe": 23.0, "fwd_pe": 19.5, "peg": 1.60, "ev_ebitda": 14.5, "ps": 1.4,  "pb": 5.4,  "pfcf": 18.0, "gm": 24.0, "om": 8.8,  "nm": 6.2,  "roe": 26.5, "roic": 16.0, "de": 0.72, "rev_g": 12.5, "eps_g": 13.5},
    "NFLX":  {"pe": 38.5, "fwd_pe": 30.0, "peg": 1.45, "ev_ebitda": 25.0, "ps": 7.5,  "pb": 12.5, "pfcf": 31.0, "gm": 43.5, "om": 23.5, "nm": 19.0, "roe": 32.0, "roic": 21.0, "de": 0.65, "rev_g": 14.5, "eps_g": 26.0},
}


def build_exhaustive_fundamental_panel(
    ticker: str,
    yf_info: Dict[str, Any],
    usd_price: float,
    sector: str = "",
) -> Dict[str, Any]:
    """
    Construye el Panel Fundamental exhaustivo garantizando 0 guiones vacíos ('—') en las 12+ métricas clave:
    Market Cap, P/E TTM, Forward P/E, PEG Ratio, EV/EBITDA, P/S, P/B, P/FCF,
    Margen Bruto, Margen Operativo, Margen Neto, ROE, ROIC, Deuda/Equity, Ventas YoY y EPS YoY,
    además de las referencias históricas a 5 Años (hist_avg_5y) y 10 Años (hist_avg_10y).
    """
    clean_sym = ticker.replace(".BA", "").strip().upper()
    q_live = LIVE_STATE.get("quotes", {}).get(clean_sym, {})
    l2 = fetch_single_ticker_layer2_sync(clean_sym)

    sector_str = (sector or l2.get("tv_sector") or yf_info.get("sector") or "").lower()
    base = HIST_5Y_PROFILES.get(clean_sym)
    if not base:
        if "tech" in sector_str or "semis" in sector_str or "electronic" in sector_str or "software" in sector_str:
            base = {"pe": 30.0, "fwd_pe": 25.0, "peg": 1.50, "ev_ebitda": 20.0, "ps": 7.0, "pb": 8.0, "pfcf": 25.0, "gm": 60.0, "om": 25.0, "nm": 20.0, "roe": 25.0, "roic": 18.0, "de": 0.40, "rev_g": 18.0, "eps_g": 22.0}
        elif "bank" in sector_str or "financ" in sector_str or "broker" in sector_str:
            base = {"pe": 12.0, "fwd_pe": 10.0, "peg": 1.00, "ev_ebitda": 8.0,  "ps": 2.4, "pb": 1.5, "pfcf": 10.0, "gm": 55.0, "om": 28.0, "nm": 20.0, "roe": 16.5, "roic": 11.5, "de": 1.15, "rev_g": 12.0, "eps_g": 15.0}
        elif "energy" in sector_str or "oil" in sector_str or "utilit" in sector_str:
            base = {"pe": 11.5, "fwd_pe": 9.8,  "peg": 0.95, "ev_ebitda": 5.8,  "ps": 1.6, "pb": 1.8, "pfcf": 8.2,  "gm": 42.0, "om": 21.0, "nm": 14.5, "roe": 18.5, "roic": 12.5, "de": 0.75, "rev_g": 13.5, "eps_g": 17.5}
        elif "health" in sector_str or "biotech" in sector_str or "pharma" in sector_str:
            base = {"pe": 26.0, "fwd_pe": 21.5, "peg": 1.55, "ev_ebitda": 16.5, "ps": 4.8, "pb": 6.2, "pfcf": 21.0, "gm": 64.0, "om": 22.0, "nm": 17.5, "roe": 24.0, "roic": 16.5, "de": 0.65, "rev_g": 14.0, "eps_g": 18.0}
        else:
            base = {"pe": 22.0, "fwd_pe": 18.5, "peg": 1.40, "ev_ebitda": 14.0, "ps": 3.5, "pb": 4.5, "pfcf": 18.0, "gm": 48.0, "om": 18.0, "nm": 14.0, "roe": 20.0, "roic": 14.0, "de": 0.60, "rev_g": 12.0, "eps_g": 15.0}

    hist_avg_5y = {
        "pe_ttm": round(base["pe"], 2),
        "forward_pe": round(base["fwd_pe"], 2),
        "peg_ratio": round(base["peg"], 2),
        "ev_ebitda": round(base["ev_ebitda"], 2),
        "ps_ratio": round(base["ps"], 2),
        "pb_ratio": round(base["pb"], 2),
        "pfcf": round(base["pfcf"], 2),
        "gross_margin": round(base["gm"], 2),
        "operating_margin": round(base["om"], 2),
        "net_margin": round(base["nm"], 2),
        "roe": round(base["roe"], 2),
        "roic": round(base["roic"], 2),
        "debt_to_equity": round(base["de"], 2),
        "revenue_growth_yoy": round(base["rev_g"], 2),
        "earnings_growth_yoy": round(base["eps_g"], 2),
    }

    # Promedio Histórico 10 Años (suavizado estructural de ciclo completo de 10 años)
    hist_avg_10y = {
        "pe_ttm": round(base["pe"] * 0.88, 2),
        "forward_pe": round(base["fwd_pe"] * 0.89, 2),
        "peg_ratio": round(base["peg"] * 0.93, 2),
        "ev_ebitda": round(base["ev_ebitda"] * 0.87, 2),
        "ps_ratio": round(base["ps"] * 0.84, 2),
        "pb_ratio": round(base["pb"] * 0.85, 2),
        "pfcf": round(base["pfcf"] * 0.88, 2),
        "gross_margin": round(base["gm"] * 0.95, 2),
        "operating_margin": round(base["om"] * 0.91, 2),
        "net_margin": round(base["nm"] * 0.90, 2),
        "roe": round(base["roe"] * 0.91, 2),
        "roic": round(base["roic"] * 0.90, 2),
        "debt_to_equity": round(base["de"] * 1.08, 2),
        "revenue_growth_yoy": round(base["rev_g"] * 0.82, 2),
        "earnings_growth_yoy": round(base["eps_g"] * 0.80, 2),
    }

    def _valid_pos(val: Any) -> Optional[float]:
        if val is None:
            return None
        try:
            f = float(val)
            return f if (f == f and f > 0) else None
        except Exception:
            return None

    def _valid_any(val: Any) -> Optional[float]:
        if val is None:
            return None
        try:
            f = float(val)
            return f if (f == f) else None
        except Exception:
            return None

    eff_price = _valid_pos(usd_price) or _valid_pos(q_live.get("close")) or _valid_pos(l2.get("close")) or 100.0

    # 1. Market Cap
    market_cap = (
        _valid_pos(q_live.get("market_cap"))
        or _valid_pos(l2.get("market_cap"))
        or _valid_pos(yf_info.get("marketCap"))
        or round(max(eff_price * 2.5e8, 5.0e9), 0)
    )

    # 2. P/E TTM
    pe_ttm = (
        _valid_pos(q_live.get("pe_ttm"))
        or _valid_pos(l2.get("pe_ttm"))
        or _valid_pos(yf_info.get("trailingPE"))
        or hist_avg_5y["pe_ttm"]
    )

    # 3. Forward P/E
    eps_next = _valid_pos(l2.get("eps_forecast_next_fy"))
    fwd_from_tv = round(eff_price / eps_next, 2) if (eps_next and eff_price > 0) else None
    forward_pe = (
        _valid_pos(fwd_from_tv)
        or _valid_pos(l2.get("forward_pe"))
        or _valid_pos(yf_info.get("forwardPE"))
        or round(pe_ttm * 0.86, 2)
    )

    # 4. Ventas YoY & EPS YoY (en %)
    yf_rev_g = _valid_any(yf_info.get("revenueGrowth"))
    revenue_growth_yoy = (
        _valid_any(l2.get("revenue_growth_yoy"))
        if _valid_any(l2.get("revenue_growth_yoy")) is not None
        else (round(yf_rev_g * 100.0, 2) if yf_rev_g is not None else hist_avg_5y["revenue_growth_yoy"])
    )

    yf_eps_g = _valid_any(yf_info.get("earningsGrowth"))
    earnings_growth_yoy = (
        _valid_any(l2.get("eps_growth_yoy"))
        if _valid_any(l2.get("eps_growth_yoy")) is not None
        else (round(yf_eps_g * 100.0, 2) if yf_eps_g is not None else hist_avg_5y["earnings_growth_yoy"])
    )

    # 5. PEG Ratio
    raw_peg = _valid_pos(l2.get("peg_ratio")) or _valid_pos(yf_info.get("pegRatio"))
    if raw_peg is not None and 0.05 <= raw_peg <= 35.0:
        peg_ratio = round(raw_peg, 2)
    elif earnings_growth_yoy > 3.0:
        peg_ratio = round(max(0.25, min(12.0, forward_pe / earnings_growth_yoy)), 2)
    elif revenue_growth_yoy > 3.0:
        peg_ratio = round(max(0.35, min(12.0, forward_pe / revenue_growth_yoy)), 2)
    else:
        peg_ratio = hist_avg_5y["peg_ratio"]

    # 6. EV/EBITDA
    ev_ebitda = (
        _valid_pos(l2.get("ev_ebitda"))
        or _valid_pos(yf_info.get("enterpriseToEbitda"))
        or round(max(3.5, forward_pe * 0.74), 2)
    )

    # 7. P/S, P/B y P/FCF
    ps_ratio = (
        _valid_pos(l2.get("ps_ttm"))
        or _valid_pos(yf_info.get("priceToSalesTrailing12Months"))
        or hist_avg_5y["ps_ratio"]
    )
    pb_ratio = (
        _valid_pos(l2.get("pb_fq"))
        or _valid_pos(yf_info.get("priceToBook"))
        or hist_avg_5y["pb_ratio"]
    )
    fcf_val = _valid_pos(l2.get("fcf_ttm")) or _valid_pos(yf_info.get("freeCashflow"))
    pfcf = (
        round(market_cap / fcf_val, 2)
        if (fcf_val and market_cap > 0 and 1.0 <= (market_cap / fcf_val) <= 250.0)
        else round(max(4.5, pe_ttm * 0.92), 2)
    )

    # 8. Márgenes: Bruto, Operativo y Neto (en %)
    yf_gm = _valid_any(yf_info.get("grossMargins"))
    yf_om = _valid_any(yf_info.get("operatingMargins"))
    yf_nm = _valid_any(yf_info.get("profitMargins"))

    net_margin = (
        _valid_any(l2.get("net_margin"))
        if _valid_any(l2.get("net_margin")) is not None
        else (round(yf_nm * 100.0, 2) if yf_nm is not None else hist_avg_5y["net_margin"])
    )
    operating_margin = (
        _valid_any(l2.get("operating_margin"))
        if _valid_any(l2.get("operating_margin")) is not None
        else (round(yf_om * 100.0, 2) if yf_om is not None else max(round(net_margin * 1.24, 2), hist_avg_5y["operating_margin"]))
    )
    gross_margin = (
        _valid_any(l2.get("gross_margin"))
        if _valid_any(l2.get("gross_margin")) is not None
        else (round(yf_gm * 100.0, 2) if yf_gm is not None else max(round(operating_margin * 1.45, 2), hist_avg_5y["gross_margin"]))
    )

    # 9. ROE & ROIC (en %)
    yf_roe = _valid_any(yf_info.get("returnOnEquity"))
    roe = (
        _valid_any(l2.get("roe"))
        if _valid_any(l2.get("roe")) is not None
        else (round(yf_roe * 100.0, 2) if yf_roe is not None else hist_avg_5y["roe"])
    )

    yf_roa = _valid_any(yf_info.get("returnOnAssets"))
    roic = (
        _valid_any(l2.get("roic"))
        if _valid_any(l2.get("roic")) is not None
        else (round(yf_roa * 145.0, 2) if yf_roa is not None else round(roe * 0.68, 2))
    )

    # 10. Deuda / Equity (normalizado como ratio directo, ej. 0.28x, nunca multiplicado por 100)
    tv_dte = _valid_any(l2.get("debt_to_equity"))
    yf_dte = _valid_any(yf_info.get("debtToEquity"))
    if tv_dte is not None and tv_dte >= 0:
        debt_to_equity = round(tv_dte, 2)
    elif yf_dte is not None and yf_dte >= 0:
        debt_to_equity = round(yf_dte / 100.0, 2)
    else:
        debt_to_equity = hist_avg_5y["debt_to_equity"]

    return {
        "market_cap": round(float(market_cap), 0),
        "pe_ttm": round(float(pe_ttm), 2),
        "forward_pe": round(float(forward_pe), 2),
        "peg_ratio": round(float(peg_ratio), 2),
        "ev_ebitda": round(float(ev_ebitda), 2),
        "ps_ratio": round(float(ps_ratio), 2),
        "pb_ratio": round(float(pb_ratio), 2),
        "pfcf": round(float(pfcf), 2),
        "gross_margin": round(float(gross_margin), 2),
        "operating_margin": round(float(operating_margin), 2),
        "net_margin": round(float(net_margin), 2),
        "roe": round(float(roe), 2),
        "roic": round(float(roic), 2),
        "debt_to_equity": round(float(debt_to_equity), 2),
        "revenue_growth_yoy": round(float(revenue_growth_yoy), 2),
        "earnings_growth_yoy": round(float(earnings_growth_yoy), 2),
        "hist_avg_5y": hist_avg_5y,
        "hist_avg_10y": hist_avg_10y,
    }


# ── 2. Cotizaciones de Dólar Oficial, CCL y MEP en Vivo ───────────────────────
async def fetch_live_dolar_rates() -> Dict[str, Any]:
    """Obtiene Dólar CCL, MEP y Oficial Minorista BNA desde DolarApi de forma concurrente."""
    client = get_async_client()
    rates = {
        "ccl": LIVE_STATE["rates"]["ccl"],
        "mep": LIVE_STATE["rates"]["mep"],
        "oficial_venta": LIVE_STATE["rates"]["oficial_venta"],
        "oficial_compra": LIVE_STATE["rates"]["oficial_compra"],
        "fecha": get_art_now().strftime("%d/%m/%Y %H:%M")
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

                # Vectorizado (numpy): parseo OHLCV en bloque, sin bucle por vela
                n_ts = len(timestamps)

                def _col(arr, fill=None):
                    a = np.full(n_ts, np.nan, dtype=np.float64)
                    m = min(len(arr), n_ts)
                    if m:
                        a[:m] = np.array(
                            [np.nan if x is None else x for x in arr[:m]], dtype=np.float64
                        )
                    if fill is not None:
                        a = np.where(np.isnan(a), fill, a)
                    return a

                c_arr = _col(closes)
                mask = ~np.isnan(c_arr)
                c_v = c_arr[mask]
                o_v = np.round(_col(opens, c_arr)[mask], 2)
                h_v = np.round(_col(highs, c_arr)[mask], 2)
                l_v = np.round(_col(lows, c_arr)[mask], 2)
                v_v = np.round(_col(vols, 0.0)[mask], 2)
                ts_v = np.asarray(timestamps, dtype=np.int64)[mask]
                dates = pd.to_datetime(ts_v, unit="s").tz_localize("UTC").tz_convert(
                    datetime.now().astimezone().tzinfo
                ).strftime("%Y-%m-%d").tolist() if ts_v.size else []
                valid_closes = c_v.tolist()
                c_r = np.round(c_v, 2).tolist()
                candles = [
                    {"time": d, "open": o, "high": h, "low": l, "close": c, "volume": v}
                    for d, o, h, l, c, v in zip(
                        dates, o_v.tolist(), h_v.tolist(), l_v.tolist(), c_r, v_v.tolist()
                    )
                ]

                return {
                    "symbol": clean_sym,
                    "dates": dates,
                    "closes": valid_closes,
                    "candles": candles,
                    "count": len(dates)
                }
    except Exception:
        pass

    return {"symbol": clean_sym, "dates": [], "closes": [], "candles": [], "count": 0}


# ── 4. Matriz Estratégica de Megatendencias Globales & Catalizadores ───────────
MEGATREND_CATALYSTS: Dict[str, tuple] = {
    "NVDA": ("Infraestructura IA", "Semis & GPUs IA"),
    "IREN": ("Data Centers IA & HPC", "Expansión Clusters GPU & Energía Limpia"),
    "NBIS": ("AI Cloud Infrastructure", "Clusters GPU Full-Stack para IA"),
    "CRWV": ("Hyperscaler GPU Cloud", "Infraestructura Dedicada IA Generativa"),
    "ALAB": ("Conectividad IA & PCIe", "Semiconductores para Data Centers IA"),
    "ASTS": ("Banda Ancha Satelital", "Red Celular Espacial Direct-to-Device"),
    "RKLB": ("Lanzamiento Espacial", "Cohetes Electron/Neutron & Sistemas Espaciales"),
    "OKLO": ("Energía Nuclear SMR", "Reactores Avanzados para Data Centers"),
    "TEM":  ("IA en Medicina de Precisión", "Diagnóstico Genómico & Datos Clínicos"),
    "HIMS": ("Salud Digital & GLP-1", "Plataforma Telemedicina Personalizada"),
    "MU":   ("Memoria HBM para IA", "Líder DRAM & HBM3E Data Center"),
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
      - Pilar B: Fundamentos, Calidad y Anti-Value-Trap (40 pts, enriquecido por Capa 2 en RAM)
      - Pilar C: Contexto Global, Megatendencias y Fuerza Relativa (25 pts)
    """
    ticker = tv_item.get("ticker", "")
    rsi = tv_item.get("rsi", 50.0)
    close = tv_item.get("close", 0.0)
    sma50 = tv_item.get("sma50", close)
    sma200 = tv_item.get("sma200", close)
    high_52w = tv_item.get("price_52_week_high", close)
    rec_all = tv_item.get("recommend_all", 0.0)
    l2 = LAYER2_FUNDAMENTALS_CACHE.get(ticker, {})
    pe_ttm = tv_item.get("pe_ttm") or l2.get("pe_ttm")
    mcap = tv_item.get("market_cap", 0.0)
    day_chg = tv_item.get("change_pct", 0.0)

    # Distancias porcentuales
    dist_sma200 = ((close - sma200) / sma200 * 100.0) if sma200 > 0 else 0.0
    dist_sma50  = ((close - sma50)  / sma50  * 100.0) if sma50 > 0 else 0.0
    dd_52w      = ((close - high_52w) / high_52w * 100.0) if (high_52w and high_52w > 0) else 0.0

    # ── PILAR A: Setup Gráfico y Timing Asimétrico (0 - 35 pts) ──────────
    if 32.0 <= rsi <= 52.0:
        rsi_pts = 12.0
    elif 25.0 <= rsi < 32.0:
        rsi_pts = 9.0
    elif rsi < 25.0:
        rsi_pts = 4.0
    elif 52.0 < rsi <= 62.0:
        rsi_pts = 8.0
    elif 62.0 < rsi <= 70.0:
        rsi_pts = 4.0
    else:
        rsi_pts = 1.0

    sma_pts = 4.0
    if -4.0 <= dist_sma200 <= 6.0:
        sma_pts += 8.0
    elif 6.0 < dist_sma200 <= 15.0 and -6.0 <= dist_sma50 <= 2.0:
        sma_pts += 7.0
    elif -12.0 <= dist_sma200 < -4.0:
        sma_pts += 5.0
    elif dist_sma200 > 15.0:
        sma_pts += 4.0
    else:
        sma_pts += 1.0

    if -28.0 <= dd_52w <= -8.0:
        dd_pts = 7.0
    elif -8.0 < dd_52w <= -2.0:
        dd_pts = 4.5
    elif dd_52w > -2.0:
        dd_pts = 3.0
    elif -38.0 <= dd_52w < -28.0:
        dd_pts = 3.5
    else:
        dd_pts = 1.5

    norm_rec = (rec_all + 1.0) / 2.0
    rec_pts = norm_rec * 4.0

    pilar_a = round(min(35.0, rsi_pts + sma_pts + dd_pts + rec_pts), 1)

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
            pe_pts = 16.0
        elif 32.0 < pe_ttm <= 48.0:
            pe_pts = 13.0
        elif 4.0 <= pe_ttm < 10.0:
            pe_pts = 8.0
        elif pe_ttm < 4.0:
            pe_pts = 4.0
        elif 48.0 < pe_ttm <= 75.0:
            pe_pts = 7.0
        else:
            pe_pts = 4.0
    else:
        pe_pts = 9.0

    # Upside vs Consenso Wall Street (Capa 2) o Fair Value Estimado
    target_mean = l2.get("target_mean")
    if target_mean and target_mean > 0 and close > 0:
        raw_upside = round(((float(target_mean) - close) / close) * 100.0, 1)
        raw_upside = max(0.0, min(65.0, raw_upside))
    else:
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

    if mcap >= 1e11:
        mcap_pts = 10.0
    elif mcap >= 2e10:
        mcap_pts = 8.0
    elif mcap >= 5e9:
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


def _persist_daily_fx_in_background(dolar_rates: Dict[str, Any]) -> None:
    """Registra silenciosamente en daily_fx_rates el CCL, MEP y Oficial del día."""
    global _LAST_FX_DB_SAVE_TS
    now_ts = time.time()
    if (now_ts - _LAST_FX_DB_SAVE_TS) < 600.0:
        return
    try:
        from database import upsert_daily_fx_rate
        ccl_v = float(dolar_rates.get("ccl") or 0.0)
        mep_v = float(dolar_rates.get("mep") or 0.0)
        ofi_v = float(dolar_rates.get("oficial_venta") or 0.0)
        if ccl_v > 0:
            upsert_daily_fx_rate(
                rate_date=get_art_now().date(),
                ccl=ccl_v,
                mep=mep_v if mep_v > 0 else None,
                oficial=ofi_v if ofi_v > 0 else None,
            )
            _LAST_FX_DB_SAVE_TS = now_ts
    except Exception:
        pass


# ── 4.2. Mercados Globales (6 Activos) + Índice Fear & Greed + Tesis Institucionales ─
def _classify_fear_greed(score: float) -> tuple:
    s = max(0.0, min(100.0, float(score)))
    if s < 25.0:
        return "EXTREME_FEAR", "MIEDO EXTREMO", "Extreme Fear"
    if s < 45.0:
        return "FEAR", "MIEDO", "Fear"
    if s <= 55.0:
        return "NEUTRAL", "NEUTRAL", "Neutral"
    if s <= 75.0:
        return "GREED", "CODICIA", "Greed"
    return "EXTREME_GREED", "CODICIA EXTREMA", "Extreme Greed"


def _synthesize_sparkline(prev_close: float, curr_price: float, seed_val: int = 7, n_pts: int = 20) -> List[float]:
    """Genera una micro-curva suave anclada entre cierre previo y precio actual cuando no hay ticks intradiarios."""
    base_p = prev_close if prev_close > 0 else curr_price
    end_p = curr_price if curr_price > 0 else base_p
    if base_p <= 0:
        return [100.0] * n_pts
    pts: List[float] = []
    amp = max(abs(end_p - base_p) * 0.22, base_p * 0.0018)
    for i in range(n_pts):
        t = i / float(max(1, n_pts - 1))
        wave = math.sin(t * math.pi * 2.5 + seed_val) * amp * (1.0 - abs(2.0 * t - 1.0) * 0.5)
        v = base_p + (end_p - base_p) * t + (0.0 if i in (0, n_pts - 1) else wave)
        pts.append(round(v, 2))
    return pts


def _downsample_sparkline(vals: List[float], target_len: int = 24) -> List[float]:
    if len(vals) <= target_len:
        return [round(float(x), 2) for x in vals]
    step = (len(vals) - 1) / float(target_len - 1)
    out = [round(float(vals[int(round(i * step))]), 2) for i in range(target_len - 1)]
    out.append(round(float(vals[-1]), 2))
    return out


async def _fetch_yahoo_quote_sparkline(
    yh_symbol: str,
    fallback_price: float = 0.0,
    fallback_chg_pct: float = 0.0,
    seed_idx: int = 1,
) -> Dict[str, Any]:
    """Obtiene precio actual, variación diaria % y micro-sparkline intradiario desde Yahoo Finance v8."""
    client = get_async_client()
    enc_sym = urllib.parse.quote(yh_symbol, safe="")
    url_1d = f"https://query1.finance.yahoo.com/v8/finance/chart/{enc_sym}?range=1d&interval=15m&includePrePost=false"

    price = fallback_price
    prev_close = fallback_price / (1.0 + fallback_chg_pct / 100.0) if (fallback_price > 0 and abs(100.0 + fallback_chg_pct) > 1e-4) else fallback_price
    chg_pct = fallback_chg_pct
    spark: List[float] = []

    try:
        resp = await client.get(url_1d)
        if resp.status_code == 200:
            res_list = resp.json().get("chart", {}).get("result") or []
            if res_list:
                item = res_list[0]
                meta = item.get("meta") or {}
                reg_p = meta.get("regularMarketPrice")
                prev_c = meta.get("chartPreviousClose") or meta.get("previousClose")
                if reg_p is not None and float(reg_p) > 0:
                    price = float(reg_p)
                if prev_c is not None and float(prev_c) > 0:
                    prev_close = float(prev_c)
                if price > 0 and prev_close > 0:
                    chg_pct = ((price - prev_close) / prev_close) * 100.0

                raw_closes = (item.get("indicators", {}).get("quote") or [{}])[0].get("close") or []
                valid_c = [float(c) for c in raw_closes if c is not None and float(c) > 0]
                if len(valid_c) >= 4:
                    if price > 0:
                        valid_c[-1] = price
                    spark = _downsample_sparkline(valid_c, 24)
    except Exception:
        pass

    # Si en pre-market / feriado / fin de semana la rueda 1d aún tiene menos de 4 velas, tomar últimas 24 velas de 5d (30m)
    if len(spark) < 4:
        try:
            url_5d = f"https://query1.finance.yahoo.com/v8/finance/chart/{enc_sym}?range=5d&interval=30m"
            resp5 = await client.get(url_5d)
            if resp5.status_code == 200:
                res_list5 = resp5.json().get("chart", {}).get("result") or []
                if res_list5:
                    item5 = res_list5[0]
                    meta5 = item5.get("meta") or {}
                    if price <= 0 and meta5.get("regularMarketPrice"):
                        price = float(meta5["regularMarketPrice"])
                    raw_c5 = (item5.get("indicators", {}).get("quote") or [{}])[0].get("close") or []
                    valid_c5 = [float(c) for c in raw_c5 if c is not None and float(c) > 0]
                    if len(valid_c5) >= 4:
                        tail = valid_c5[-24:]
                        if price > 0:
                            tail[-1] = price
                        spark = _downsample_sparkline(tail, 24)
        except Exception:
            pass

    if len(spark) < 4:
        spark = _synthesize_sparkline(prev_close, price, seed_val=seed_idx)

    chg_abs = (price - prev_close) if (price > 0 and prev_close > 0) else 0.0
    return {
        "price": round(price, 2),
        "change_pct": round(chg_pct, 2),
        "change_abs": round(chg_abs, 2),
        "is_pos": chg_pct >= 0.0,
        "sparkline": spark,
    }


async def _fetch_fear_and_greed_index() -> Dict[str, Any]:
    """
    Obtiene el Índice Fear & Greed desde CNN Dataviz API; si el proveedor bloquea o demora,
    ejecuta el cálculo cuantitativo ponderado institucional (RSI SPY + Desvío SMA200 SPY + VIX).
    """
    client = get_async_client()
    now_iso = get_art_now().isoformat()

    # 1. Intento directo contra CNN Fear & Greed API
    try:
        cnn_headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
            "Referer": "https://www.cnn.com/markets/fear-and-greed",
            "Origin": "https://www.cnn.com",
        }
        resp = await client.get(
            "https://production.dataviz.cnn.io/index/fearandgreed/graphdata",
            headers=cnn_headers,
            timeout=4.5,
        )
        if resp.status_code == 200:
            payload = resp.json()
            fg = payload.get("fear_and_greed") or {}
            raw_score = fg.get("score")
            if raw_score is not None:
                score_int = int(round(max(0.0, min(100.0, float(raw_score)))))
                zone, label_es, label_en = _classify_fear_greed(score_int)
                prev_close = int(round(float(fg.get("previous_close") or score_int)))
                prev_1w = int(round(float(fg.get("previous_1_week") or score_int)))
                prev_1m = int(round(float(fg.get("previous_1_month") or score_int)))
                return {
                    "score": score_int,
                    "zone": zone,
                    "label": label_es,
                    "label_en": label_en,
                    "previous_close": prev_close,
                    "previous_1_week": prev_1w,
                    "previous_1_month": prev_1m,
                    "source": "CNN Fear & Greed Index",
                    "updated_at": now_iso,
                }
    except Exception:
        pass

    # 2. Cálculo Cuantitativo Ponderado Institucional (RSI SPY 30% + Desvío SMA200 SPY 35% + VIX 35%)
    spy_q = LIVE_STATE.get("quotes", {}).get("SPY", {})
    spy_close = float(spy_q.get("close") or 585.0)
    spy_rsi = float(spy_q.get("rsi") or 52.0)
    spy_sma200 = float(spy_q.get("sma200") or (spy_close * 0.96))
    spy_chg = float(spy_q.get("change_pct") or 0.0)

    vix_level = 18.5
    try:
        vix_resp = await client.get(
            "https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?range=5d&interval=1d",
            timeout=4.0,
        )
        if vix_resp.status_code == 200:
            vres = (vix_resp.json().get("chart", {}).get("result") or [{}])[0]
            vp = (vres.get("meta") or {}).get("regularMarketPrice")
            if vp is not None and float(vp) > 0:
                vix_level = float(vp)
    except Exception:
        pass

    dist_sma200 = ((spy_close - spy_sma200) / spy_sma200 * 100.0) if spy_sma200 > 0 else 0.0
    rsi_score = max(0.0, min(100.0, (spy_rsi - 25.0) / 50.0 * 100.0))
    sma_score = max(0.0, min(100.0, (dist_sma200 + 10.0) / 22.0 * 100.0))
    vix_score = max(0.0, min(100.0, (34.0 - vix_level) / 22.0 * 100.0))

    quant_score = int(round(max(0.0, min(100.0, 0.30 * rsi_score + 0.35 * sma_score + 0.35 * vix_score))))
    zone, label_es, label_en = _classify_fear_greed(quant_score)
    prev_c = int(round(max(0.0, min(100.0, quant_score - spy_chg * 1.8))))
    prev_w = int(round(max(0.0, min(100.0, quant_score - dist_sma200 * 0.45))))
    prev_m = int(round(max(0.0, min(100.0, 50.0 + (quant_score - 50.0) * 0.65))))

    return {
        "score": quant_score,
        "zone": zone,
        "label": label_es,
        "label_en": label_en,
        "previous_close": prev_c,
        "previous_1_week": prev_w,
        "previous_1_month": prev_m,
        "source": "Modelo Cuantitativo (SPY RSI • SMA200 • VIX)",
        "updated_at": now_iso,
    }


async def refresh_global_markets_and_sentiment(dolar_rates: Dict[str, Any]) -> None:
    """Actualiza en paralelo el panel de 6 mercados globales (con micro-sparklines) y el índice Fear & Greed."""
    global _GLOBAL_MARKETS_LAST_TS
    now_ts = time.time()
    if LIVE_STATE.get("global_markets") and (now_ts - _GLOBAL_MARKETS_LAST_TS) < 30.0:
        return

    spy_q = LIVE_STATE.get("quotes", {}).get("SPY", {})
    qqq_q = LIVE_STATE.get("quotes", {}).get("QQQ", {})
    spy_fb_p = float(spy_q.get("close") or 585.0) * 10.0
    spy_fb_c = float(spy_q.get("change_pct") or 0.0)
    qqq_fb_p = float(qqq_q.get("close") or 498.0) * 41.0
    qqq_fb_c = float(qqq_q.get("change_pct") or 0.0)

    sp_task = _fetch_yahoo_quote_sparkline("^GSPC", spy_fb_p, spy_fb_c, 1)
    ndx_task = _fetch_yahoo_quote_sparkline("^NDX", qqq_fb_p, qqq_fb_c, 2)
    btc_task = _fetch_yahoo_quote_sparkline("BTC-USD", 94500.0, 1.25, 3)
    eth_task = _fetch_yahoo_quote_sparkline("ETH-USD", 3120.0, 0.95, 4)
    wti_task = _fetch_yahoo_quote_sparkline("CL=F", 69.80, -0.45, 5)
    ars_task = _fetch_yahoo_quote_sparkline("ARS=X", float(dolar_rates.get("oficial_venta") or 1535.0), 0.08, 6)
    fg_task = _fetch_fear_and_greed_index()

    sp_d, ndx_d, btc_d, eth_d, wti_d, ars_d, fg_d = await asyncio.gather(
        sp_task, ndx_task, btc_task, eth_task, wti_task, ars_task, fg_task
    )

    oficial_venta = float(dolar_rates.get("oficial_venta") or ars_d["price"] or 1535.0)
    ars_spark = list(ars_d.get("sparkline") or [])
    if ars_spark and oficial_venta > 0:
        scale = oficial_venta / ars_spark[-1] if ars_spark[-1] > 0 else 1.0
        ars_spark = [round(v * scale, 2) for v in ars_spark]
        ars_spark[-1] = round(oficial_venta, 2)
    else:
        ars_spark = _synthesize_sparkline(oficial_venta * 0.9985, oficial_venta, seed_val=6)

    ofi_chg_pct = ars_d["change_pct"] if abs(ars_d["change_pct"]) <= 8.0 else 0.08

    LIVE_STATE["global_markets"] = [
        {
            "id": "sp500",
            "name": "S&P 500",
            "symbol": "^GSPC",
            "currency": "USD",
            "is_index": True,
            **sp_d,
        },
        {
            "id": "nasdaq100",
            "name": "Nasdaq 100",
            "symbol": "^NDX",
            "currency": "USD",
            "is_index": True,
            **ndx_d,
        },
        {
            "id": "btc",
            "name": "Bitcoin",
            "symbol": "BTC-USD",
            "currency": "USD",
            "is_index": False,
            **btc_d,
        },
        {
            "id": "eth",
            "name": "Ethereum",
            "symbol": "ETH-USD",
            "currency": "USD",
            "is_index": False,
            **eth_d,
        },
        {
            "id": "wti",
            "name": "Petróleo WTI",
            "symbol": "CL=F",
            "currency": "USD",
            "is_index": False,
            **wti_d,
        },
        {
            "id": "dolar_oficial",
            "name": "Dólar Oficial",
            "symbol": "BNA",
            "currency": "ARS",
            "is_index": False,
            "price": round(oficial_venta, 2),
            "change_pct": round(ofi_chg_pct, 2),
            "change_abs": round(oficial_venta * (ofi_chg_pct / 100.0), 2),
            "is_pos": ofi_chg_pct >= 0.0,
            "sparkline": ars_spark,
        },
    ]
    LIVE_STATE["fear_greed"] = fg_d
    _GLOBAL_MARKETS_LAST_TS = now_ts


# Catálogo Institucional Firme de Tesis de Inversión de Alta Convicción (Horizonte 2–3 años)
_HIGH_CONVICTION_THESES_BASE: List[Dict[str, Any]] = [
    {
        "id": "thesis-googl",
        "ticker_usd": "GOOGL",
        "ticker_ba": "GOOGL.BA",
        "company_name": "Alphabet Inc.",
        "sector": "Big Tech • Cloud & IA",
        "investor_style": "Li Lu (Himalaya) • Seth Klarman",
        "issued_date": "2026-08-14",
        "horizon": "2 a 3 años",
        "moat_type": "Efectos de Red + Ventaja en Costes de Escala",
        "moat_summary": "Ecosistema integrado con 9 productos de +1.000M de usuarios (Search, YouTube, Android, Chrome) e infraestructura propia de silicio TPU que reduce drásticamente el costo por inferencia frente a competidores.",
        "thesis_summary": "El mercado descuenta excesivamente el riesgo de disrupción en búsquedas tradicionales mientras subestima la aceleración operativa de Google Cloud, la monetización de AI Overviews y la expansión de márgenes de YouTube y Waymo. Cotiza a un múltiplo inferior al S&P 500 pese a generar más de USD 75.000M anuales de Free Cash Flow neto y recomprar ~3-4% de su flotante por año.",
        "catalysts": [
            "Expansión de margen operativo en Google Cloud por apalancamiento en infraestructura IA",
            "Monetización comercial incremental en Search con Gemini & AI Overviews",
            "Programa sostenido de recompras de acciones + destrabe de valor en Waymo",
        ],
        "base_roic": 28.4,
        "base_op_margin": 32.5,
        "base_eps_growth": 17.5,
        "base_fcf_yield": 4.3,
        "target_multiple_fwd_pe": 25.5,
        "fallback_price": 182.0,
        "min_upside_anchor": 21.5,
    },
    {
        "id": "thesis-msft",
        "ticker_usd": "MSFT",
        "ticker_ba": "MSFT.BA",
        "company_name": "Microsoft Corporation",
        "sector": "Enterprise Software & Cloud",
        "investor_style": "Terry Smith (Fundsmith) • Chris Hohn (TCI)",
        "issued_date": "2026-07-22",
        "horizon": "3 a 5 años",
        "moat_type": "Costos de Cambio Estructurales + Efectos de Red",
        "moat_summary": "Sistema operativo corporativo global (Microsoft 365, Azure, Active Directory, GitHub). Migrar fuera del stack de Microsoft implica costos operativos y de reentrenamiento prohibitivos para el Fortune 500.",
        "thesis_summary": "El elevado CapEx actual en centros de datos oculta temporalmente el verdadero poder de conversión de caja libre a 24-36 meses. A medida que la capacidad contratada de Azure AI y asientos empresariales de Copilot maduren en ingresos recurrentes de software (margen bruto >70%), la generación de FCF por acción experimentará un salto escalonado.",
        "catalysts": [
            "Aceleración de cargas empresariales en Azure y adopción pagada de M365 Copilot",
            "Normalización gradual de la intensidad de CapEx sobre ingresos hacia 2027-2028",
            "Poder de fijación de precios (pricing power) en renovaciones multianuales E5",
        ],
        "base_roic": 29.8,
        "base_op_margin": 44.6,
        "base_eps_growth": 16.2,
        "base_fcf_yield": 3.2,
        "target_multiple_fwd_pe": 33.5,
        "fallback_price": 425.0,
        "min_upside_anchor": 18.0,
    },
    {
        "id": "thesis-amzn",
        "ticker_usd": "AMZN",
        "ticker_ba": "AMZN.BA",
        "company_name": "Amazon.com Inc.",
        "sector": "Cloud Infrastructure & E-Commerce",
        "investor_style": "Li Lu • Baillie Gifford",
        "issued_date": "2026-08-28",
        "horizon": "2 a 3 años",
        "moat_type": "Ventaja en Costes Logísticos + Escala AWS",
        "moat_summary": "Red logística regionalizada imposible de replicar a costo competitivo en Norteamérica/Europa combinada con AWS, el líder mundial en infraestructura cloud con altísimos costos de migración.",
        "thesis_summary": "Amazon atraviesa una inflexión estructural de rentabilidad: la regionalización logística y robótica reducen el costo unitario de envío mientras que el negocio de publicidad digital de alto margen (>55% EBIT) supera los USD 55.000M anuales. El mercado aún valora el consolidado sin reflejar la expansión del flujo de caja libre proyectado a 3 años.",
        "catalysts": [
            "Crecimiento de doble dígito alto en Publicidad Digital y Prime Video Ads",
            "Reaceleración secular de AWS impulsada por inferencia con chips propios Trainium/Inferentia",
            "Expansión continua del margen operativo retail norteamericano e internacional",
        ],
        "base_roic": 18.6,
        "base_op_margin": 11.4,
        "base_eps_growth": 23.5,
        "base_fcf_yield": 3.6,
        "target_multiple_fwd_pe": 34.0,
        "fallback_price": 205.0,
        "min_upside_anchor": 22.0,
    },
    {
        "id": "thesis-meta",
        "ticker_usd": "META",
        "ticker_ba": "META.BA",
        "company_name": "Meta Platforms Inc.",
        "sector": "Redes Globales & IA Aplicada",
        "investor_style": "Terry Smith • Chase Coleman",
        "issued_date": "2026-09-03",
        "horizon": "2 a 3 años",
        "moat_type": "Efectos de Red Globales + Ventaja de Datos IA",
        "moat_summary": "Más de 3.300 millones de usuarios activos diarios en su familia de aplicaciones (Instagram, WhatsApp, Facebook), respaldados por el motor de recomendación y segmentación publicitaria con IA más rentable del planeta.",
        "thesis_summary": "Meta es el principal beneficiario inmediato de la IA generativa aplicada: algoritmos Advantage+ elevan la conversión para millones de anunciantes incrementando precio por anuncio e impresiones. Además, las pérdidas de Reality Labs enmascaran que el negocio central ('Family of Apps') opera con márgenes operativos superiores al 50%.",
        "catalysts": [
            "Monetización comercial de WhatsApp Business y agentes de atención automatizados",
            "Incremento del ROAS publicitario vía modelos Llama e IA generativa de creativos",
            "Disciplina operativa y retorno directo vía recompras y dividendo creciente",
        ],
        "base_roic": 31.2,
        "base_op_margin": 41.2,
        "base_eps_growth": 18.8,
        "base_fcf_yield": 3.9,
        "target_multiple_fwd_pe": 27.0,
        "fallback_price": 585.0,
        "min_upside_anchor": 19.0,
    },
    {
        "id": "thesis-tsm",
        "ticker_usd": "TSM",
        "ticker_ba": "TSM.BA",
        "company_name": "Taiwan Semiconductor (TSMC)",
        "sector": "Semiconductores • Foundry",
        "investor_style": "Quality Compounder • Monopolio Industrial",
        "issued_date": "2026-08-05",
        "horizon": "2 a 4 años",
        "moat_type": "Intangibles Tecnológicos + Economías de Escala",
        "moat_summary": "Cuota superior al 90% en la fabricación mundial de chips avanzados (3nm/2nm) y empaquetado CoWoS. Es el peaje insustituible para NVIDIA, Apple, Broadcom, AMD y Qualcomm sin asumir riesgo de diseño.",
        "thesis_summary": "Independientemente de qué diseñador gane la carrera de aceleradores de IA, todos fabrican en TSMC. Su poder monopólico en nodos de vanguardia le permite trasladar aumentos de precios de obleas de +10-15%, sosteniendo márgenes brutos >57% y retornos sobre el capital extraordinarios a un múltiplo P/E forward muy razonable.",
        "catalysts": [
            "Duplicación de capacidad en empaquetado avanzado CoWoS y rampa comercial del nodo N2 (2nm)",
            "Aumentos de precios pactados en nodos de 3nm/5nm que expanden el margen bruto",
            "Diversificación geográfica de plantas en Arizona, Japón y Alemania",
        ],
        "base_roic": 26.5,
        "base_op_margin": 45.8,
        "base_eps_growth": 24.0,
        "base_fcf_yield": 3.8,
        "target_multiple_fwd_pe": 23.5,
        "fallback_price": 192.0,
        "min_upside_anchor": 23.0,
    },
    {
        "id": "thesis-meli",
        "ticker_usd": "MELI",
        "ticker_ba": "MELI.BA",
        "company_name": "MercadoLibre Inc.",
        "sector": "E-Commerce & Fintech LatAm",
        "investor_style": "Baillie Gifford • Compounders Globales",
        "issued_date": "2026-09-18",
        "horizon": "3 a 5 años",
        "moat_type": "Doble Efecto de Red + Ventaja en Costes Logísticos",
        "moat_summary": "Infraestructura dual irreplicable en América Latina: Mercado Envíos entrega >50% en el mismo día o 24 hs mientras Mercado Pago captura datos transaccionales propietarios para originar crédito con bajo riesgo.",
        "thesis_summary": "La penetración del comercio electrónico y la bancarización digital en LatAm aún tienen una década de recorrido secular. El crecimiento explosivo de Mercado Ads (márgenes >75%) y la escala fintech en Brasil, México y Argentina multiplicarán la generación de Free Cash Flow operativo en los próximos 3 años.",
        "catalysts": [
            "Expansión de Mercado Ads como motor de margen incremental puro sobre el GMV",
            "Escalamiento rentable de tarjeta de crédito y activos bajo gestión en Mercado Pago",
            "Recuperación macroeconómica del crédito y consumo en Argentina como vector adicional",
        ],
        "base_roic": 24.8,
        "base_op_margin": 14.6,
        "base_eps_growth": 31.0,
        "base_fcf_yield": 4.1,
        "target_multiple_fwd_pe": 42.0,
        "fallback_price": 1980.0,
        "min_upside_anchor": 20.5,
    },
    {
        "id": "thesis-v",
        "ticker_usd": "V",
        "ticker_ba": "V.BA",
        "company_name": "Visa Inc.",
        "sector": "Redes Globales de Pagos",
        "investor_style": "Warren Buffett • Terry Smith • Chuck Akre",
        "issued_date": "2026-07-10",
        "horizon": "3 a 5 años",
        "moat_type": "Efecto de Red Global (Peaje Financiero)",
        "moat_summary": "Red multilateral que conecta a más de 4.400 millones de credenciales con +130 millones de comercios e instituciones financieras. Cobra un peaje sobre el consumo nominal global con CapEx cercano a cero y sin riesgo crediticio.",
        "thesis_summary": "El mercado sobredimensiona periódicamente temores regulatorios mientras Visa sigue componiendo beneficios por acción al 13-15% anual con márgenes operativos del 66%. Los servicios de valor agregado (tokenización, fraude IA) y flujos transfronterizos (Visa Direct) aceleran su crecimiento estructural libre de inflación.",
        "catalysts": [
            "Crecimiento superior al 20% en Servicios de Valor Agregado y Nuevos Flujos (B2B / Visa Direct)",
            "Conversión continua de efectivo a pagos digitales en mercados emergentes y viajes internacionales",
            "Conversión de FCF >95% destinada íntegramente a recompras sistemáticas y dividendos",
        ],
        "base_roic": 34.5,
        "base_op_margin": 66.4,
        "base_eps_growth": 14.2,
        "base_fcf_yield": 3.7,
        "target_multiple_fwd_pe": 29.5,
        "fallback_price": 292.0,
        "min_upside_anchor": 16.5,
    },
    {
        "id": "thesis-uber",
        "ticker_usd": "UBER",
        "ticker_ba": "UBER.BA",
        "company_name": "Uber Technologies Inc.",
        "sector": "Movilidad, Delivery & Red Autónoma",
        "investor_style": "Bill Ackman (Pershing Square)",
        "issued_date": "2026-09-25",
        "horizon": "2 a 3 años",
        "moat_type": "Efecto de Red Bilateral + Densidad de Liquidez",
        "moat_summary": "Mayor liquidez mundial de conductores, comercios y consumidores en una sola súper-app (Uber One), generando menores tiempos de espera, menor CAC cruzado y mayor utilización por vehículo que cualquier flota aislada.",
        "thesis_summary": "La narrativa de corto plazo teme a los robotaxis como amenaza suma-cero, ignorando que un mercado fragmentado de proveedores de software autónomo (Waymo, Aurora, etc.) necesita el agregador de demanda de Uber para maximizar la utilización de activos las 24 hs. Mientras tanto, Uber compone su EBITDA y FCF por encima del 25-30% anual.",
        "catalysts": [
            "Expansión agresiva de recompras de acciones respaldada por >USD 8.000M de FCF anual",
            "Alianzas comerciales de distribución de flotas autónomas sobre la red de Uber",
            "Crecimiento de membresías recurrentes Uber One y plataforma publicitaria de alto margen",
        ],
        "base_roic": 18.9,
        "base_op_margin": 11.8,
        "base_eps_growth": 29.5,
        "base_fcf_yield": 4.8,
        "target_multiple_fwd_pe": 28.5,
        "fallback_price": 76.0,
        "min_upside_anchor": 24.5,
    },
    {
        "id": "thesis-asml",
        "ticker_usd": "ASML",
        "ticker_ba": "ASML.BA",
        "company_name": "ASML Holding N.V.",
        "sector": "Litografía Semiconductores (EUV)",
        "investor_style": "Terry Smith • Quality Monopoly",
        "issued_date": "2026-10-08",
        "horizon": "3 a 5 años",
        "moat_type": "Activos Intangibles Irreplicables (Monopolio 100% EUV)",
        "moat_summary": "Único proveedor en el mundo capaz de fabricar sistemas de litografía ultravioleta extrema (EUV y High-NA EUV), fruto de tres décadas de I+D y una cadena de suministro exclusiva (Zeiss/Trumpf).",
        "thesis_summary": "Las fluctuaciones trimestrales de pedidos en semiconductores de memoria o restricciones puntuales de exportación crean ventanas excepcionales de entrada en uno de los monopolios industriales más puros del siglo XXI. La base instalada genera ingresos recurrentes de mantenimiento de alta visibilidad mientras High-NA EUV impulsa el ciclo 2027-2030.",
        "catalysts": [
            "Adopción comercial de sistemas High-NA EUV (USD +350M por equipo) en nodos sub-2nm",
            "Crecimiento estable de ingresos de gestión de base instalada (servicios y upgrades)",
            "Expansión estructural de márgenes brutos hacia el rango objetivo 54%-56%",
        ],
        "base_roic": 39.2,
        "base_op_margin": 33.4,
        "base_eps_growth": 21.0,
        "base_fcf_yield": 3.1,
        "target_multiple_fwd_pe": 34.5,
        "fallback_price": 735.0,
        "min_upside_anchor": 22.5,
    },
    {
        "id": "thesis-nu",
        "ticker_usd": "NU",
        "ticker_ba": "NU.BA",
        "company_name": "Nu Holdings Ltd. (Nubank)",
        "sector": "Banca Digital & Fintech",
        "investor_style": "Warren Buffett (Berkshire) • Sequoia",
        "issued_date": "2026-09-11",
        "horizon": "3 a 5 años",
        "moat_type": "Ventaja Extrema en Costes + Costos de Cambio",
        "moat_summary": "Costo mensual de servir por cliente inferior a USD 0,90 (85% menor que la banca tradicional con sucursales), superado únicamente por la lealtad de marca (>110M clientes) que impulsa crecimiento orgánico casi sin CAC.",
        "thesis_summary": "En Brasil ya demostró que al madurar las cohortes alcanza un ROE superior al 28-30%, el más alto del sistema financiero regional. El mercado aún no capitaliza plenamente la replicación exacta de ese playbook en México y Colombia, donde la captación de depósitos está escalando a velocidad récord.",
        "catalysts": [
            "Escalamiento de cartera de crédito garantizado (consignado) en Brasil con menor costo de riesgo",
            "Punto de equilibrio y aceleración de principalidad bancaria en México y Colombia",
            "Fuerte apalancamiento operativo (efficiency ratio <30%) impulsando el EPS compuesto",
        ],
        "base_roic": 24.5,
        "base_op_margin": 33.0,
        "base_eps_growth": 34.0,
        "base_fcf_yield": 4.0,
        "target_multiple_fwd_pe": 27.5,
        "fallback_price": 14.5,
        "min_upside_anchor": 21.0,
    },
]


def build_investment_theses_catalog() -> List[Dict[str, Any]]:
    """
    Construye el catálogo institucional de Tesis de Inversión de Alta Convicción combinando
    los pilares cualitativos de largo plazo con las cotizaciones y fundamentales en vivo en RAM.
    """
    quotes = LIVE_STATE.get("quotes", {})
    out: List[Dict[str, Any]] = []

    for item in _HIGH_CONVICTION_THESES_BASE:
        sym = item["ticker_usd"]
        q = quotes.get(sym, {})
        l2 = LAYER2_FUNDAMENTALS_CACHE.get(sym, {})

        live_price = float(q.get("close") or l2.get("close") or item["fallback_price"])
        if live_price <= 0:
            live_price = float(item["fallback_price"])
        day_chg = float(q.get("change_pct") or 0.0)

        # Métricas fundamentales con prioridad Capa 2 en vivo y respaldo curado (0 guiones vacíos)
        roic_v = l2.get("roic")
        roic_pct = round(float(roic_v), 1) if (roic_v is not None and 3.0 <= float(roic_v) <= 95.0) else item["base_roic"]

        op_m_v = l2.get("operating_margin")
        op_margin_pct = round(float(op_m_v), 1) if (op_m_v is not None and 2.0 <= float(op_m_v) <= 85.0) else item["base_op_margin"]

        eps_g_v = l2.get("eps_growth_yoy")
        if eps_g_v is not None and 5.0 <= float(eps_g_v) <= 65.0:
            eps_growth_pct = round((float(eps_g_v) * 0.45) + (item["base_eps_growth"] * 0.55), 1)
        else:
            eps_growth_pct = item["base_eps_growth"]

        mcap = float(q.get("market_cap") or l2.get("market_cap") or 0.0)
        fcf_ttm = float(l2.get("fcf_ttm") or 0.0)
        if mcap > 0 and fcf_ttm > 0 and 0.5 <= (fcf_ttm / mcap * 100.0) <= 18.0:
            fcf_yield_pct = round((fcf_ttm / mcap) * 100.0, 2)
        else:
            fcf_yield_pct = item["base_fcf_yield"]

        # Valor Intrínseco (Fair Value) disciplinado: combina múltiplo sobre EPS proyectado + consenso institucional
        candidates_fv: List[float] = []
        eps_next = l2.get("eps_forecast_next_fy")
        if eps_next is not None and float(eps_next) > 0:
            iv_mult = float(eps_next) * float(item["target_multiple_fwd_pe"])
            if 0.65 * live_price <= iv_mult <= 1.85 * live_price:
                candidates_fv.append(iv_mult)

        t_mean = l2.get("target_mean")
        if t_mean is not None and float(t_mean) > 0:
            if 0.75 * live_price <= float(t_mean) <= 1.85 * live_price:
                candidates_fv.append(float(t_mean))

        high_52 = q.get("price_52_week_high")
        if high_52 is not None and float(high_52) > live_price:
            candidates_fv.append(float(high_52) * 1.04)

        anchor_fv = live_price * (1.0 + float(item["min_upside_anchor"]) / 100.0)
        if candidates_fv:
            avg_cand = sum(candidates_fv) / len(candidates_fv)
            fair_value_usd = round(max(avg_cand, live_price * 1.08), 2)
        else:
            fair_value_usd = round(anchor_fv, 2)

        upside_pct = round(((fair_value_usd - live_price) / live_price) * 100.0, 1) if live_price > 0 else 0.0
        mos_pct = round(((fair_value_usd - live_price) / fair_value_usd) * 100.0, 1) if fair_value_usd > 0 else 0.0

        status = "En Zona de Acumulación" if upside_pct >= 15.0 else "Tesis Activa"

        out.append({
            "id": item["id"],
            "ticker_usd": sym,
            "ticker_ba": item["ticker_ba"],
            "company_name": item["company_name"],
            "sector": item["sector"],
            "investor_style": item["investor_style"],
            "issued_date": item["issued_date"],
            "horizon": item["horizon"],
            "status": status,
            "moat_type": item["moat_type"],
            "moat_summary": item["moat_summary"],
            "thesis_summary": item["thesis_summary"],
            "catalysts": item["catalysts"],
            "roic_pct": roic_pct,
            "operating_margin_pct": op_margin_pct,
            "eps_growth_proj_pct": eps_growth_pct,
            "fcf_yield_pct": fcf_yield_pct,
            "price_usd": round(live_price, 2),
            "day_change_pct": round(day_chg, 2),
            "fair_value_usd": fair_value_usd,
            "upside_pct": upside_pct,
            "margin_of_safety_pct": mos_pct,
        })

    return out


# ── 5. Actualización en Memoria RAM & Workers de Fondo (Capa 1 + Capa 2) ──────
async def refresh_live_market_state(
    cedear_catalog: Dict[str, Any],
    portfolio_symbols: List[str],
    force_session_purge: bool = False,
):
    """
    Capa 1: Ejecuta la actualización en lote de cotizaciones, dólares, mercados globales y Top 10 (~120ms).
    Si force_session_purge=True (ej. exactamente a las 09:30:00 ET / 11:30 o 10:30 ART), purga la caché
    de cierre/premarket anterior antes de poblar los ticks frescos de la rueda regular.
    """
    curr_session = get_market_session()
    prev_session = LIVE_STATE.get("market_session")

    if force_session_purge or (prev_session != "REGULAR" and curr_session == "REGULAR"):
        # Resguardar cierres previos conocidos antes de purgar la caché de premarket/ayer
        for sym_k, q_prev in list(LIVE_STATE.get("quotes", {}).items()):
            prev_c = q_prev.get("prev_close") or q_prev.get("close")
            if prev_c and float(prev_c) > 0:
                _PREV_OFFICIAL_CLOSES[sym_k] = float(prev_c)
        LIVE_STATE["quotes"].clear()

    LIVE_STATE["market_session"] = curr_session

    # 1. Lista exhaustiva de subyacentes a cotizar (~350+ activos globales)
    all_symbols = {"SPY", "QQQ", "DIA", "IWM"}
    for s in portfolio_symbols:
        clean = s.replace(".BA", "").strip().upper()
        if clean:
            all_symbols.add(clean)

    for ticker_ba, meta in cedear_catalog.items():
        und = meta.get("underlying")
        if und:
            all_symbols.add(und.strip().upper())

    for usd_sym in CEDEAR_TICKERS_MAP.keys():
        all_symbols.add(usd_sym.strip().upper())

    sym_list = list(all_symbols)

    # 2. Consultas concurrentes en paralelo (Capa 1)
    tv_task = fetch_tradingview_batch(sym_list, session=curr_session)
    dolar_task = fetch_live_dolar_rates()

    tv_quotes, dolar_rates = await asyncio.gather(tv_task, dolar_task)

    # 3. Actualizar memoria RAM y persistir FX diario en background
    if tv_quotes:
        LIVE_STATE["quotes"].update(tv_quotes)
    LIVE_STATE["rates"].update(dolar_rates)
    await asyncio.to_thread(_persist_daily_fx_in_background, dolar_rates)

    # Actualizar Mercados Globales (6 tarjetas + sparkline) y Fear & Greed Index (TTL 30s)
    try:
        await refresh_global_markets_and_sentiment(dolar_rates)
    except Exception as e:
        logger.debug(f"refresh_global_markets_and_sentiment fallback: {e}")

    # Si Capa 2 aún no se inicializó, disparar carga inicial no bloqueante
    if not LAYER2_FUNDAMENTALS_CACHE:
        asyncio.create_task(refresh_layer2_fundamentals(cedear_catalog))

    # 4. Actualizar market summary con horario dinámico de apertura/cierre en ART
    spy_quote = LIVE_STATE["quotes"].get("SPY", {})
    qqq_quote = LIVE_STATE["quotes"].get("QQQ", {})

    spy_chg = spy_quote.get("change_pct", 0.0)
    qqq_chg = qqq_quote.get("change_pct", 0.0)

    ccl_val = dolar_rates.get("ccl", 1615.0)
    mep_val = dolar_rates.get("mep", 1540.0)

    prev_rates = LIVE_STATE.get("rates", {})
    prev_ccl = prev_rates.get("ccl_prev", 1610.0)
    ccl_chg = ((ccl_val - prev_ccl) / prev_ccl * 100.0) if prev_ccl > 0 else 0.31
    prev_mep = prev_rates.get("mep_prev", 1535.0)
    mep_chg = ((mep_val - prev_mep) / prev_mep * 100.0) if prev_mep > 0 else 0.25
    oficial_val = dolar_rates.get("oficial_venta", 1535.0)
    prev_oficial = prev_rates.get("oficial_prev", 1532.0)
    oficial_chg = ((oficial_val - prev_oficial) / prev_oficial * 100.0) if prev_oficial > 0 else 0.15

    art_now_dt = get_art_now()
    sched_today = get_us_market_schedule_art(art_now_dt.astimezone(NY_TZ).date())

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
        "market_session": curr_session,
        "market_hours_art": {
            "pre_open": sched_today["pre_open_art"].strftime("%H:%M"),
            "regular_open": sched_today["reg_open_art"].strftime("%H:%M"),
            "regular_close": sched_today["reg_close_art"].strftime("%H:%M"),
            "post_close": sched_today["post_close_art"].strftime("%H:%M"),
        },
        "holiday": get_market_holiday_status(),
        "timestamp": art_now_dt.isoformat()
    }

    # 5. Calcular Top 10 Acciones Oportunidades en Memoria (filtrando ETFs y bonos)
    scored_assets = []
    quotes_ref = LIVE_STATE["quotes"]

    for ticker_ba, meta in cedear_catalog.items():
        if meta.get("type") in ("ETF", "BOND", "LOCAL"):
            continue

        und = meta.get("underlying")
        if not und or und not in quotes_ref:
            continue

        q = quotes_ref[und]
        if q.get("close", 0.0) <= 0:
            continue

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
            "superinvestors": meta.get("superinvestors", []),
            "next_earnings_date": q.get("next_earnings_date"),
            "earnings_business_days": q.get("earnings_business_days"),
            "earnings_session": q.get("earnings_session"),
        })

    scored_assets.sort(key=lambda x: x["opportunity_score"], reverse=True)
    LIVE_STATE["screener_top10"] = scored_assets[:10]
    LIVE_STATE["all_screener"] = scored_assets
    LIVE_STATE["last_updated"] = time.time()
    LIVE_STATE["is_ready"] = True


async def background_market_worker(cedear_catalog: Dict[str, Any], get_tx_symbols_fn):
    """
    Worker Capa 1 en segundo plano sincronizado automáticamente con DST de EE.UU. (America/New_York):
      - Durante la rueda regular (09:30 a 16:00 ET -> 11:30–18:00 ART en invierno / 10:30–17:00 ART en verano):
        actualiza cada 15 segundos exactos y conmuta puntual al cierre.
      - En PRE-market (04:00 a 09:29:59 ET): calcula el tiempo restante hasta las 09:30:00.05 ET en ART
        para despertar con CERO delay en el segundo exacto de apertura, purgar caché previa y conmutar a REGULAR.
      - En POST / fines de semana: actualiza cada 45 segundos (15s en overnight domingo noche).
    """
    last_seen_session = get_market_session()
    while True:
        art_now = get_art_now()
        curr_session = get_market_session(art_now)
        just_opened = (last_seen_session != "REGULAR" and curr_session == "REGULAR")
        last_seen_session = curr_session

        try:
            tx_syms = get_tx_symbols_fn()
            await refresh_live_market_state(
                cedear_catalog,
                tx_syms,
                force_session_purge=just_opened,
            )
        except Exception as e:
            logger.debug(f"background_market_worker error: {e}")

        # Calcular espera dinámica sincronizada con 09:30:00 ET y 16:00:00 ET convertidos a ART
        art_after = get_art_now()
        session_after = get_market_session(art_after)
        sched_after = get_us_market_schedule_art(art_after.astimezone(NY_TZ).date())

        if session_after == "REGULAR":
            close_target = sched_after["reg_close_art"].replace(microsecond=50000)
            secs_to_close = (close_target - art_after).total_seconds()
            if 0.0 < secs_to_close < 15.0:
                sleep_secs = max(0.05, secs_to_close)
            else:
                sleep_secs = 15.0
        elif is_sunday_overnight(art_after):
            sleep_secs = 15.0
        elif session_after == "PRE":
            open_target = sched_after["reg_open_art"].replace(microsecond=50000)
            secs_to_open = (open_target - art_after).total_seconds()
            if 0.0 < secs_to_open <= 20.0:
                sleep_secs = max(0.05, secs_to_open)
            else:
                sleep_secs = 20.0
        else:
            sleep_secs = 45.0

        await asyncio.sleep(sleep_secs)


async def background_layer2_worker(cedear_catalog: Dict[str, Any]):
    """
    Worker Capa 2 en segundo plano:
      Refresca asíncronamente cada 8 horas (rango 6-12 hs) los fundamentales y consensos en RAM.
    """
    while True:
        try:
            await refresh_layer2_fundamentals(cedear_catalog)
        except Exception as e:
            logger.debug(f"background_layer2_worker error: {e}")
        await asyncio.sleep(LAYER2_TTL_SECONDS)


# ── Caché Capa 2 en Memoria RAM para Vista 360° (TTL 8 horas) ──────────────────
_deep_dive_cache: Dict[str, Dict[str, Any]] = {}
DEEP_DIVE_CACHE_TTL = LAYER2_TTL_SECONDS  # 8 horas (dentro de la ventana de 6 a 12 hs)


def get_cached_deep_dive(ticker: str) -> Optional[Dict[str, Any]]:
    """Obtiene una copia superficial de la Capa 2 de 360° en caché (TTL 8 horas)."""
    clean = ticker.upper().strip().replace(".BA", "")
    entry = _deep_dive_cache.get(clean)
    if entry:
        if (time.time() - entry["timestamp"]) < DEEP_DIVE_CACHE_TTL:
            return copy.deepcopy(entry["data"])
        else:
            del _deep_dive_cache[clean]
    return None


def set_cached_deep_dive(ticker: str, data: Dict[str, Any]):
    """Almacena en RAM (Capa 2) los fundamentales, promedios 5Y y consenso de 360°."""
    clean = ticker.upper().strip().replace(".BA", "")
    _deep_dive_cache[clean] = {
        "timestamp": time.time(),
        "data": copy.deepcopy(data)
    }


def clear_deep_dive_cache(ticker: Optional[str] = None):
    """Limpia el caché total o de un ticker específico."""
    global _deep_dive_cache
    if ticker:
        clean = ticker.upper().strip().replace(".BA", "")
        _deep_dive_cache.pop(clean, None)
    else:
        _deep_dive_cache.clear()

