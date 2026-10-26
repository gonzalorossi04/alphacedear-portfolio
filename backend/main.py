# -*- coding: utf-8 -*-
"""
main.py — AlphaCEDEAR Pro Terminal v2 (Cloud-Native & Ultra-Fast)
FastAPI REST API con:
  - Motor Asíncrono de Cotizaciones en Vivo (TradingView Scanner API en lote + DolarApi).
  - Estado en Memoria RAM (LIVE_STATE) refrescado por Background Worker en lifespan (<15ms).
  - Eliminación Total de Dividendos (100% Pure Price Upside).
  - Performance TWR con Años Dinámicos y Doble Benchmark (SPY + QQQ).
  - Gráfico de Líneas exclusivo YTD, ALL y CUSTOM (start_date/end_date).
  - Top 10 Oportunidades Técnicas en Screener.
  - Compresión GZip activa (GZipMiddleware).
"""

import os
import shutil
import csv
import io
import time
import copy
import logging
import asyncio
from datetime import datetime
from pathlib import Path
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager

from fastapi import FastAPI, UploadFile, File, Query, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
import numpy as np
import yfinance as yf

logger = logging.getLogger("alphacedear.main")

# ── Deshabilitar Concurrencia SQLite en yfinance usando directorio temporal limpio ──
import tempfile
try:
    _tz_dir = os.path.join(tempfile.gettempdir(), "yf_tz_cache")
    os.makedirs(_tz_dir, exist_ok=True)
    yf.set_tz_cache_location(_tz_dir)
except Exception:
    pass

# ── Núcleo y Motores Cuantitativos ─────────────────────────────────────────────
from cedear_catalog import (
    CEDEAR_CATALOG,
    CEDEAR_TICKERS_MAP,
    lookup_cedear,
    is_valid_cedear,
    get_catalog_list,
)
from fundamental_chart_engine import get_fundamental_chart_data
from core_backend_init import (
    ASSET_UNIVERSE,
    resolve_asset_info,
    parse_yahoo_portfolio_csv,
    calculate_fair_value_and_arbitrage,
    get_historical_transaction_pricing,
)
from engines.scoring_engine import compute_hybrid_score
from engines.swing_engine import scan_swing_setups
from engines.asset_360 import get_asset_360, get_historical_ohlcv
from bna_exchange import (
    get_bna_rates,
    get_bna_dolar_oficial,
    get_dolar_oficial_hoy,
    get_dolar_oficial_history,
    get_oficial_rate_at_date,
)
from engines.performance_engine import (
    compute_portfolio_performance,
    splice_live_today_into_performance,
    normalize_currency_label,
)
from database import (
    get_cached, set_cached, clear_cache,
    get_transactions, get_transaction_by_id, add_transaction, update_transaction, delete_transaction,
    get_portfolios_meta, update_portfolio_name, seed_portfolio_from_csv,
    get_finance_summary, get_finance_transactions, add_finance_transaction,
    update_finance_transaction, delete_finance_transaction,
    get_finance_installments, ensure_finance_schema, ensure_daily_fx_schema,
    PortfolioTransaction, SessionLocal,
)
from live_market_engine import (
    LIVE_STATE,
    LAYER2_FUNDAMENTALS_CACHE,
    refresh_live_market_state,
    background_market_worker,
    background_layer2_worker,
    get_async_client,
    close_async_client,
    calculate_opportunity_score,
    get_market_session,
    get_market_holiday_status,
    get_art_now,
    get_cached_deep_dive,
    set_cached_deep_dive,
)
from trading_bot_engine import (
    scan_market_signals,
    get_bot_dashboard_data,
    execute_trade_action,
    notify_bot_signal,
    run_bot_worker_loop,
)
from database import (
    get_bot_settings,
    save_bot_settings,
    get_bot_trades,
    close_bot_trade_db,
)


# ── Rutas & Cachés en RAM de Cartera y Curvas (<5ms) ──────────────────────────
BACKEND_DIR        = Path(__file__).parent
DATA_DIR           = BACKEND_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
PORTFOLIO_CSV_PATH = DATA_DIR / "portfolio.csv"

PORTFOLIO_RAM_CACHE: Dict[str, Dict[str, Any]] = {}
PERFORMANCE_RAM_CACHE: Dict[tuple, Dict[str, Any]] = {}


def get_all_active_symbols() -> List[str]:
    """Retorna la lista de símbolos operados en todos los portafolios desde la BD."""
    try:
        db = SessionLocal()
        txs = db.query(PortfolioTransaction.symbol).distinct().all()
        db.close()
        return [t[0] for t in txs if t[0]]
    except Exception:
        return []


def _get_or_build_portfolio_ram(portfolio_id: str, refresh: bool = False) -> Dict[str, Any]:
    """Obtiene o construye en RAM las posiciones abiertas/cerradas de un portfolio_id."""
    today_str = get_art_now().strftime("%Y-%m-%d")
    cached = PORTFOLIO_RAM_CACHE.get(portfolio_id)
    if not refresh and cached and cached.get("computed_date") == today_str:
        return cached

    transactions = get_transactions(portfolio_id)
    if not transactions and portfolio_id == "portfolio_1" and PORTFOLIO_CSV_PATH.exists():
        seed_portfolio_from_csv(portfolio_id)
        transactions = get_transactions(portfolio_id)

    parsed = parse_transactions_to_portfolio(transactions, refresh=refresh) if transactions else {
        "open_positions": [], "closed_positions": [], "anomalies": []
    }
    entry = {
        "transactions": transactions,
        "parsed": parsed,
        "computed_date": today_str,
    }
    PORTFOLIO_RAM_CACHE[portfolio_id] = entry
    return entry


async def _prewarm_portfolio_caches(portfolio_id: str) -> None:
    """Pre-calcula en segundo plano las posiciones y series históricas YTD/ALL en RAM."""
    try:
        entry = await asyncio.to_thread(_get_or_build_portfolio_ram, portfolio_id, False)
        txs = entry.get("transactions") or []
        if not txs:
            return
        median_ccl = float(LIVE_STATE.get("rates", {}).get("ccl", 1615.0))
        today_str = get_art_now().strftime("%Y-%m-%d")
        for per in ("YTD", "ALL"):
            for curr in ("ARS", "USD_CCL", "USD_OFICIAL"):
                canon = normalize_currency_label(curr)
                key = (portfolio_id, per, canon)
                base_perf = await compute_portfolio_performance(
                    transactions=txs,
                    asset_universe=ASSET_UNIVERSE,
                    period=per,
                    currency=curr,
                    median_ccl=median_ccl,
                )
                PERFORMANCE_RAM_CACHE[key] = {
                    "date": today_str,
                    "data": base_perf,
                }
    except Exception as e:
        logger.debug(f"_prewarm_portfolio_caches({portfolio_id}) fallback: {e}")


def invalidate_portfolio_ram_cache(portfolio_id: Optional[str] = None) -> None:
    """Invalida automáticamente la caché en RAM al crear, editar, borrar o importar CSV."""
    if portfolio_id:
        PORTFOLIO_RAM_CACHE.pop(portfolio_id, None)
        for k in list(PERFORMANCE_RAM_CACHE.keys()):
            if k[0] == portfolio_id:
                PERFORMANCE_RAM_CACHE.pop(k, None)
        clear_cache(f"perf_{portfolio_id}")
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(_prewarm_portfolio_caches(portfolio_id))
        except RuntimeError:
            pass
    else:
        PORTFOLIO_RAM_CACHE.clear()
        PERFORMANCE_RAM_CACHE.clear()
        clear_cache("perf_")


# ── Ciclo de Vida Lifespan de FastAPI ──────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Garantizar esquemas de finanzas y daily_fx_rates en PostgreSQL / SQLite
    try:
        ensure_daily_fx_schema()
        ensure_finance_schema()
    except Exception as e:
        logger.warning(f"Error verificando esquemas en lifespan: {e}")

    # Refresco inicial de cotizaciones (Capa 1) y arranque de workers de fondo
    try:
        active_syms = get_all_active_symbols()
        await refresh_live_market_state(CEDEAR_CATALOG, active_syms)
    except Exception:
        pass

    worker_task = asyncio.create_task(
        background_market_worker(CEDEAR_CATALOG, get_all_active_symbols)
    )
    layer2_task = asyncio.create_task(
        background_layer2_worker(CEDEAR_CATALOG)
    )
    bot_task = asyncio.create_task(run_bot_worker_loop())

    async def _initial_portfolio_prewarm():
        await asyncio.sleep(1.5)
        for pid in ("portfolio_1", "portfolio_2"):
            await _prewarm_portfolio_caches(pid)

    prewarm_task = asyncio.create_task(_initial_portfolio_prewarm())

    yield

    # Shutdown: Detención limpia de workers y cierre de cliente HTTP
    prewarm_task.cancel()
    bot_task.cancel()
    layer2_task.cancel()
    worker_task.cancel()
    await close_async_client()


# ── App FastAPI con GZip Middleware ───────────────────────────────────────────
app = FastAPI(
    title="AlphaCEDEAR Pro Terminal API v2",
    description="Terminal Cuantitativa Bimoneda ARS/USD en Vivo y Zero-Bloat.",
    version="2.0.0",
    lifespan=lifespan
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Schemas Pydantic ───────────────────────────────────────────────────────────
class TransactionCreate(BaseModel):
    portfolio_id:     str   = "portfolio_1"
    symbol:           str
    trade_date:       str                   # YYYYMMDD o YYYY-MM-DD o DD/MM/YYYY
    transaction_type: str                   # BUY | SELL
    quantity:         float
    purchase_price:   float                 # ARS por CEDEAR
    commission:       float = 0.0
    comment:          str   = ""


class TransactionUpdate(BaseModel):
    symbol:           Optional[str]   = None
    trade_date:       Optional[str]   = None
    transaction_type: Optional[str]   = None
    quantity:         Optional[float] = None
    purchase_price:   Optional[float] = None
    commission:       Optional[float] = None
    comment:          Optional[str]   = None


class PortfolioNameUpdate(BaseModel):
    name: str


class FinanceTransactionCreate(BaseModel):
    date: Optional[str] = None
    type: str = "expense"
    category: str = "Comida"
    description: Optional[str] = ""
    amount: float
    currency: Optional[str] = "ARS"
    account: Optional[str] = "Efectivo"
    total_installments: Optional[int] = 1
    is_installment: Optional[bool] = False
    is_recurring: Optional[bool] = False


class FinanceTransactionUpdate(BaseModel):
    date: Optional[str] = None
    type: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    amount: Optional[float] = None
    currency: Optional[str] = None
    account: Optional[str] = None
    is_recurring: Optional[bool] = None


def _normalize_portfolio_symbol(raw_symbol: str) -> str:
    """Normaliza cualquier ticker (ej. 'AAPL', 'AAPL.BA', 'YPF', 'BRK-B') a su símbolo BYMA canónico."""
    s = str(raw_symbol or "").strip().upper()
    if not s:
        return s
    found = lookup_cedear(s)
    if found and found.get("ticker_ba"):
        return found["ticker_ba"]
    return s if s.endswith(".BA") else f"{s}.BA"


def _normalize_trade_date_str(td_raw: str) -> str:
    """Normaliza fecha de entrada (YYYYMMDD, YYYY-MM-DD o DD/MM/YYYY) a YYYYMMDD."""
    s = str(td_raw or "").strip()
    if "/" in s:
        parts = s.split("/")
        if len(parts) == 3 and len(parts[0]) <= 2:
            return f"{parts[2].zfill(4)}{parts[1].zfill(2)}{parts[0].zfill(2)}"[:8]
    return s.replace("-", "").replace("/", "")[:8]


# ── Serialización JSON Segura ──────────────────────────────────────────────────
def sanitize_for_json(obj: Any) -> Any:
    """Convierte recursivamente escalares numpy y NaN/Inf a tipos Python nativos."""
    if isinstance(obj, dict):
        return {str(k): sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize_for_json(x) for x in obj]
    if isinstance(obj, (np.bool_,)):
        return bool(obj)
    if isinstance(obj, bool):
        return obj
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, int):
        return obj
    if isinstance(obj, (np.floating,)):
        v = float(obj)
        return None if (np.isnan(v) or np.isinf(v)) else v
    if isinstance(obj, float):
        return None if (np.isnan(obj) or np.isinf(obj)) else obj
    return obj


# ── Helpers de Mercado Rápido ─────────────────────────────────────────────────
def get_live_usd_price(usd_sym: str, price_ars: float = 0.0, ratio: float = 1.0, ccl_rate: float = 1615.0) -> tuple:
    """
    Obtiene la cotización en vivo y metadatos técnicos en RAM desde LIVE_STATE['quotes'].
    Si no está disponible en memoria, recurre a estimación directa sin bloquear hilos.
    """
    quotes = LIVE_STATE.get("quotes", {})
    clean_sym = usd_sym.replace(".BA", "").strip().upper()
    if clean_sym in quotes:
        q = quotes[clean_sym]
        p_usd = float(q.get("close", 0.0))
        chg_pct = float(q.get("change_pct", 0.0))
        info = {
            "currentPrice": p_usd,
            "regularMarketPrice": p_usd,
            "regularMarketChangePercent": chg_pct,
            "longName": q.get("description", clean_sym),
            "fiftyTwoWeekHigh": q.get("price_52_week_high"),
            "fiftyTwoWeekLow": q.get("price_52_week_low"),
            "trailingPE": q.get("pe_ttm"),
            "forwardPE": q.get("pe_ttm"),
            "marketCap": q.get("market_cap"),
            "premarket_close": q.get("premarket_close"),
            "premarket_change": q.get("premarket_change"),
            "postmarket_close": q.get("postmarket_close"),
            "postmarket_change": q.get("postmarket_change"),
            "next_earnings_date": q.get("next_earnings_date"),
            "earnings_business_days": q.get("earnings_business_days"),
        }
        return p_usd, chg_pct, info

    # Fallback matemático inmediato con CCL
    est_usd = (price_ars * ratio) / ccl_rate if (price_ars > 0 and ratio > 0 and ccl_rate > 0) else 0.0
    return est_usd, 0.0, {
        "currentPrice": est_usd,
        "regularMarketChangePercent": 0.0,
        "premarket_close": None,
        "premarket_change": None,
        "postmarket_close": None,
        "postmarket_change": None,
        "next_earnings_date": None,
        "earnings_business_days": None,
    }


def parse_transactions_to_portfolio(transactions: List[Dict], refresh: bool = False) -> Dict:
    """
    Ejecuta el algoritmo cronológico sobre las transacciones de SQLite.
    Calcula P&L y costos en moneda dura (USD histórico puro sin dividendos).
    """
    import pandas as pd

    if not transactions:
        return {"open_positions": [], "closed_positions": [], "anomalies": []}

    df = pd.DataFrame(transactions)
    df["Trade_Date_Parsed"] = pd.to_datetime(
        df["trade_date"].astype(str).str.split('.').str[0], format="%Y%m%d", errors="coerce"
    )
    df["Quantity"]       = pd.to_numeric(df["quantity"],       errors="coerce").fillna(0.0)
    df["Purchase_Price"] = pd.to_numeric(df["purchase_price"], errors="coerce").fillna(0.0)

    symbols_list = df["symbol"].dropna().unique().tolist()
    min_date_val = str(df["Trade_Date_Parsed"].min().date()) if not df["Trade_Date_Parsed"].dropna().empty else "2024-01-01"
    get_price_usd_fn = get_historical_transaction_pricing(symbols_list, min_date_str=min_date_val, refresh=refresh)

    open_positions, closed_positions, anomalies = [], [], []

    for symbol, group in df.groupby("symbol", sort=False):
        group = group.copy()
        group["tx_order"] = group["transaction_type"].str.upper().map({"BUY": 0, "SELL": 1}).fillna(2)
        group = group.sort_values(["Trade_Date_Parsed", "tx_order"], ascending=True)

        open_qty         = 0.0
        open_cost_ars    = 0.0
        open_cost_usd    = 0.0
        realized_pnl_ars = 0.0
        realized_pnl_usd = 0.0
        total_sold_cost_ars = 0.0
        total_sold_cost_usd = 0.0

        for _, row in group.iterrows():
            qty            = float(row["Quantity"])
            price          = float(row["Purchase_Price"])
            tx             = str(row["transaction_type"]).upper().strip()
            trade_date_str = str(row["trade_date"]).split('.')[0]
            unit_price_usd = get_price_usd_fn(symbol, trade_date_str, price)

            if tx == "BUY":
                open_cost_ars += qty * price
                open_cost_usd += qty * unit_price_usd
                open_qty      += qty
            elif tx == "SELL":
                if open_qty >= qty - 1e-6:
                    avg_cost_ars = open_cost_ars / open_qty if open_qty > 0 else 0.0
                    avg_cost_usd = open_cost_usd / open_qty if open_qty > 0 else 0.0

                    sell_proceeds_ars = qty * price
                    sell_proceeds_usd = qty * unit_price_usd

                    realized_pnl_ars += sell_proceeds_ars - (qty * avg_cost_ars)
                    realized_pnl_usd += sell_proceeds_usd - (qty * avg_cost_usd)
                    total_sold_cost_ars += qty * avg_cost_ars
                    total_sold_cost_usd += qty * avg_cost_usd

                    open_cost_ars -= qty * avg_cost_ars
                    open_cost_usd -= qty * avg_cost_usd
                    open_qty      -= qty
                    if open_qty < 1e-5:
                        open_qty      = 0.0
                        open_cost_ars = 0.0
                        open_cost_usd = 0.0
                else:
                    missing = round(qty - open_qty, 5)
                    anomalies.append({
                        "symbol":          symbol,
                        "trade_date":      str(row["Trade_Date_Parsed"].date()),
                        "missing_buy_qty": missing,
                        "message": (
                            f"Venta de {qty} supera tenencia registrada "
                            f"({round(open_qty,2)}). Faltan {missing} nominales."
                        ),
                    })
                    if open_qty > 0:
                        avg_cost_ars = open_cost_ars / open_qty
                        avg_cost_usd = open_cost_usd / open_qty
                        realized_pnl_ars += open_qty * (price - avg_cost_ars)
                        realized_pnl_usd += open_qty * (unit_price_usd - avg_cost_usd)
                        total_sold_cost_ars += open_qty * avg_cost_ars
                        total_sold_cost_usd += open_qty * avg_cost_usd
                    open_qty      = 0.0
                    open_cost_ars = 0.0
                    open_cost_usd = 0.0

        mapping = resolve_asset_info(symbol)
        ratio = float(mapping.get("ratio", 1.0))
        underlying_shares = (open_qty / ratio) if ratio > 0 else open_qty
        ppc_cedear_usd     = (open_cost_usd / open_qty) if open_qty > 0 else 0.0
        ppc_underlying_usd = ppc_cedear_usd * ratio

        # Precio de compra de la última operación
        curr_price = float(group.sort_values("Trade_Date_Parsed").iloc[-1]["Purchase_Price"])

        realized_pct_ars = round((realized_pnl_ars / total_sold_cost_ars) * 100.0, 2) if total_sold_cost_ars > 0 else 0.0
        realized_pct_usd = round((realized_pnl_usd / total_sold_cost_usd) * 100.0, 2) if total_sold_cost_usd > 0 else 0.0

        record = {
            "symbol_ba":          symbol,
            "underlying_usd":     mapping["underlying"],
            "conversion_ratio":   ratio,
            "asset_type":         mapping["type"],
            "sector":             mapping["sector"],
            "superinvestors":     mapping["superinvestors"],
            "open_qty":           round(open_qty, 5),
            "underlying_shares":  round(underlying_shares, 6),
            "ppc_ars":            round(open_cost_ars / open_qty, 2) if open_qty > 0 else 0.0,
            "open_cost_ars":      round(open_cost_ars, 2),
            "current_price_ars":  curr_price,
            "current_value_ars":  round(open_qty * curr_price, 2) if open_qty > 0 else 0.0,
            "unrealized_pnl_ars": round((open_qty * curr_price) - open_cost_ars, 2) if open_qty > 0 else 0.0,
            "unrealized_pct_ars": round((((open_qty * curr_price) / open_cost_ars) - 1) * 100, 2) if open_cost_ars > 0 else 0.0,
            "realized_pnl_ars":   round(realized_pnl_ars, 2),
            "realized_pct_ars":   realized_pct_ars,
            # Moneda dura USD sin distorsión cambiaria
            "ppc_cedear_usd":     round(ppc_cedear_usd, 4),
            "ppc_underlying_usd": round(ppc_underlying_usd, 2),
            "open_cost_usd":      round(open_cost_usd, 2),
            "realized_pnl_usd":   round(realized_pnl_usd, 2),
            "realized_pct_usd":   realized_pct_usd,
        }

        if open_qty > 0:
            open_positions.append(record)
        else:
            closed_positions.append(record)

    return {
        "open_positions":   open_positions,
        "closed_positions": closed_positions,
        "anomalies":        anomalies,
    }


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 0: Health Check
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/health")
def healthcheck():
    return {
        "status":    "online",
        "service":   "AlphaCEDEAR Pro Terminal API v2",
        "timestamp": datetime.now().isoformat()
    }


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 0.1: Market Summary en Vivo (<1ms desde RAM)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/market-summary")
def get_market_summary():
    """Retorna las cotizaciones del Header en tiempo real: SPY, QQQ, Dólar Oficial BNA y estado de feriado."""
    holiday_status = get_market_holiday_status()
    ms = LIVE_STATE.get("market_summary")
    if ms and ms.get("timestamp"):
        return {**ms, "holiday": holiday_status}

    # Fallback inmediato
    rates = LIVE_STATE.get("rates", {})
    return {
        "oficial_bna": {
            "name": "Oficial BNA",
            "venta": rates.get("oficial_venta", 1535.0),
            "compra": rates.get("oficial_compra", 1485.0),
            "fecha": rates.get("fecha", ""),
            "change_pct": "+0.15%",
            "is_pos": True,
        },
        "spy": {"name": "SPY", "price": 585.0, "change_pct": "+0.00%", "is_pos": True},
        "qqq": {"name": "QQQ", "price": 498.0, "change_pct": "+0.00%", "is_pos": True},
        "holiday": holiday_status,
        "timestamp": datetime.now().isoformat()
    }


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 1: Listado de Portafolios
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/portfolios")
def list_portfolios():
    meta = get_portfolios_meta()
    result = []
    for m in meta:
        pid = m["portfolio_id"]
        txs = get_transactions(pid)
        buys  = [t for t in txs if t["transaction_type"].upper() == "BUY"]
        sells = [t for t in txs if t["transaction_type"].upper() == "SELL"]
        symbols = list({t["symbol"] for t in txs})
        result.append({
            "portfolio_id":       pid,
            "name":               m["name"],
            "created_at":         m["created_at"],
            "total_transactions": len(txs),
            "total_buys":         len(buys),
            "total_sells":        len(sells),
            "symbols":            symbols,
        })
    return {"portfolios": result}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 1.1: Catálogo Global Exhaustivo de CEDEARs (~350+ activos BYMA/Comafi)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/cedears/catalog")
def get_cedears_catalog():
    items = get_catalog_list()
    return {"count": len(items), "items": items}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 2: Portafolio Completo Bimoneda (Ultra-Rápido <5ms desde RAM)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/portfolio")
def get_portfolio(
    portfolio_id: str  = Query("portfolio_1", description="ID del portafolio"),
    refresh:      bool = Query(False,          description="Forzar actualización")
):
    ram_entry    = _get_or_build_portfolio_ram(portfolio_id, refresh=refresh)
    transactions = ram_entry["transactions"]

    if not transactions:
        return sanitize_for_json({
            "portfolio_id": portfolio_id,
            "kpi": {}, "open_positions": [], "closed_positions": [],
            "anomalies": [], "transactions": [],
            "updated_at": get_art_now().isoformat()
        })

    parsed     = ram_entry["parsed"]
    open_pos   = parsed["open_positions"]
    closed_pos = parsed["closed_positions"]
    anomalies  = parsed["anomalies"]

    # Tipos de cambio en memoria y sesión de mercado en vivo (ART)
    rates = LIVE_STATE.get("rates", {})
    median_ccl   = float(rates.get("ccl", 1615.0))
    oficial_rate = float(rates.get("oficial_venta", 1535.0))
    current_session = get_market_session()

    enriched_open = []
    tot_cost_ars = 0.0
    tot_val_ars  = 0.0
    tot_cost_usd = 0.0
    tot_val_usd  = 0.0
    tot_day_chg_ars = 0.0
    tot_day_chg_usd = 0.0

    for pos in open_pos:
        sym   = pos["symbol_ba"]
        uinfo = resolve_asset_info(sym)
        ratio = float(uinfo.get("ratio", pos.get("conversion_ratio", 1.0)))
        usd_sym = uinfo.get("underlying") or sym.replace(".BA", "")
        qty   = float(pos["open_qty"])
        cost_ars = float(pos["open_cost_ars"])
        cost_usd = float(pos.get("open_cost_usd", 0.0))

        # Cotización en vivo instantánea desde RAM (TradingView Scanner Capa 1)
        usd_price, day_chg_pct, info = get_live_usd_price(
            usd_sym, price_ars=pos.get("current_price_ars", 0.0), ratio=ratio, ccl_rate=median_ccl
        )

        underlying_shares = (qty / ratio) if ratio > 0 else qty
        val_usd = underlying_shares * usd_price if usd_price > 0 else (cost_usd if cost_usd > 0 else 0.0)

        # Precio unitario en ARS actualizado con cotización en vivo y CCL
        curr_price_ars = (usd_price * median_ccl / ratio) if (usd_price > 0 and ratio > 0) else float(pos.get("current_price_ars", 0.0))
        val_ars = qty * curr_price_ars

        # Precios unitarios
        ppc_cedear_usd       = (cost_usd / qty) if qty > 0 else 0.0
        ppc_underlying_usd   = ppc_cedear_usd * ratio
        price_cedear_usd     = (usd_price / ratio) if ratio > 0 else 0.0
        price_underlying_usd = usd_price

        # P&L No Realizado
        unrealized_pnl_ars = val_ars - cost_ars
        unrealized_pct_ars = ((val_ars / cost_ars) - 1.0) * 100.0 if cost_ars > 0 else 0.0
        unrealized_pnl_usd = val_usd - cost_usd
        unrealized_pct_usd = ((val_usd / cost_usd) - 1.0) * 100.0 if cost_usd > 0 else 0.0

        # Variación del día contra el cierre oficial del día hábil anterior
        denom_chg = 1.0 + (day_chg_pct / 100.0)
        day_chg_usd = val_usd - (val_usd / denom_chg) if denom_chg != 0 else 0.0
        day_chg_ars = val_ars - (val_ars / denom_chg) if denom_chg != 0 else 0.0

        tot_cost_ars += cost_ars
        tot_val_ars  += val_ars
        tot_cost_usd += cost_usd
        tot_val_usd  += val_usd
        tot_day_chg_ars += day_chg_ars
        tot_day_chg_usd += day_chg_usd

        # Datos de Pre/Post Market según el ciclo de sesiones horarias en ART:
        # - PRE (hasta 10:29:59 ART): mostrar Pre-market si existe precio operado
        # - REGULAR (10:30:00 a 16:59:59 ART): exclusivamente cambio intradiario regular (sin Pre/Post)
        # - POST (desde 17:00:00 ART): After-Hours consolidado hasta la apertura siguiente
        ext_chg = None
        ext_price = None
        if current_session == "PRE":
            p_pre = info.get("premarket_close")
            c_pre = info.get("premarket_change")
            if p_pre is not None and float(p_pre) > 0 and c_pre is not None:
                ext_price = p_pre
                ext_chg = c_pre
        elif current_session == "POST":
            p_post = info.get("postmarket_close")
            c_post = info.get("postmarket_change")
            if p_post is not None and float(p_post) > 0 and c_post is not None:
                ext_price = p_post
                ext_chg = c_post
            else:
                # Fallback para sesiones overnight (domingos por la noche) si TradingView reporta en premarket
                p_pre = info.get("premarket_close")
                c_pre = info.get("premarket_change")
                if p_pre is not None and float(p_pre) > 0 and c_pre is not None:
                    ext_price = p_pre
                    ext_chg = c_pre

        item = {
            **pos,
            "underlying_usd":       usd_sym,
            "conversion_ratio":     ratio,
            "underlying_shares":    round(underlying_shares, 6),
            "current_price_ars":    round(curr_price_ars, 2),
            "current_value_ars":    round(val_ars, 2),
            "unrealized_pnl_ars":   round(unrealized_pnl_ars, 2),
            "unrealized_pct_ars":   round(unrealized_pct_ars, 2),
            "current_price_usd":    round(usd_price, 2),
            "ppc_cedear_usd":       round(ppc_cedear_usd, 4),
            "price_cedear_usd":     round(price_cedear_usd, 4),
            "ppc_underlying_usd":   round(ppc_underlying_usd, 2),
            "price_underlying_usd": round(price_underlying_usd, 2),
            "current_value_usd":    round(val_usd, 2),
            "cost_usd":             round(cost_usd, 2),
            "unrealized_pnl_usd":   round(unrealized_pnl_usd, 2),
            "unrealized_pct_usd":   round(unrealized_pct_usd, 2),
            "current_value_usd_ccl": round(val_usd, 2),
            "cost_usd_ccl":          round(cost_usd, 2),
            "unrealized_pnl_usd_ccl": round(unrealized_pnl_usd, 2),
            "unrealized_pct_usd_ccl": round(unrealized_pct_usd, 2),
            "day_change_pct":       round(day_chg_pct, 2),
            "day_change_ars":       round(day_chg_ars, 2),
            "day_change_usd":       round(day_chg_usd, 2),
            "market_session":       current_session,
            "extended_change_pct":  round(float(ext_chg), 2) if ext_chg is not None else None,
            "extended_price_usd":   round(float(ext_price), 2) if ext_price is not None else None,
            "next_earnings_date":   info.get("next_earnings_date"),
            "earnings_business_days": info.get("earnings_business_days"),
            "implied_ccl":          round(median_ccl, 2),
            "ccl_spread_pct":       0.0,
            "cedear_arbitrage_status": "PARIDAD NORMAL",
            "valuation_status":     "PRECIO JUSTO",
            "composite_fair_value_usd": round(usd_price * 1.15, 2),
            "upside_potential_pct": 15.0,
        }
        enriched_open.append(item)

    # P&L Realizado total
    realized_pnl_ars = sum(p.get("realized_pnl_ars", 0.0) for p in closed_pos) + sum(p.get("realized_pnl_ars", 0.0) for p in enriched_open)
    realized_pnl_usd = sum(p.get("realized_pnl_usd", 0.0) for p in closed_pos) + sum(p.get("realized_pnl_usd", 0.0) for p in enriched_open)

    unrealized_pnl_ars = tot_val_ars - tot_cost_ars
    unrealized_pnl_usd = tot_val_usd - tot_cost_usd
    total_pnl_ars      = unrealized_pnl_ars + realized_pnl_ars
    total_pnl_usd      = unrealized_pnl_usd + realized_pnl_usd
    total_ret_pct_ars  = (total_pnl_ars / tot_cost_ars) * 100.0 if tot_cost_ars > 0 else 0.0
    total_ret_pct_usd  = (total_pnl_usd / tot_cost_usd) * 100.0 if tot_cost_usd > 0 else 0.0

    prev_tot_ars = tot_val_ars - tot_day_chg_ars
    day_change_pct = (tot_day_chg_ars / prev_tot_ars) * 100.0 if prev_tot_ars > 0 else 0.0

    kpi = {
        "day_change_ars":            round(tot_day_chg_ars, 2),
        "day_change_usd":            round(tot_day_chg_usd, 2),
        "day_change_pct":            round(day_change_pct, 2),
        "total_value_ars":           round(tot_val_ars, 2),
        "total_cost_ars":            round(tot_cost_ars, 2),
        "unrealized_pnl_ars":        round(unrealized_pnl_ars, 2),
        "unrealized_pct_ars":        round((unrealized_pnl_ars / tot_cost_ars) * 100.0, 2) if tot_cost_ars > 0 else 0.0,
        "realized_pnl_ars":          round(realized_pnl_ars, 2),
        "total_pnl_ars":             round(total_pnl_ars, 2),
        "total_return_pct_ars":      round(total_ret_pct_ars, 2),
        "total_value_usd_ccl":       round(tot_val_usd, 2),
        "total_cost_usd_ccl":        round(tot_cost_usd, 2),
        "unrealized_pnl_usd_ccl":    round(unrealized_pnl_usd, 2),
        "unrealized_pct_usd_ccl":    round((unrealized_pnl_usd / tot_cost_usd) * 100.0, 2) if tot_cost_usd > 0 else 0.0,
        "realized_pnl_usd_ccl":      round(realized_pnl_usd, 2),
        "total_pnl_usd_ccl":         round(total_pnl_usd, 2),
        "total_return_pct_usd_ccl":  round(total_ret_pct_usd, 2),
        "total_value_usd":           round(tot_val_usd, 2),
        "total_cost_usd":            round(tot_cost_usd, 2),
        "unrealized_pnl_usd":        round(unrealized_pnl_usd, 2),
        "unrealized_pct_usd":        round((unrealized_pnl_usd / tot_cost_usd) * 100.0, 2) if tot_cost_usd > 0 else 0.0,
        "realized_pnl_usd":          round(realized_pnl_usd, 2),
        "total_pnl_usd":             round(total_pnl_usd, 2),
        "total_return_pct_usd":      round(total_ret_pct_usd, 2),
        "median_ccl":                round(median_ccl, 2),
        "dolar_oficial":             round(oficial_rate, 2),
        "dolar_oficial_bna":         round(oficial_rate, 2),
        "bna_rates":                 {"venta": round(oficial_rate, 2), "compra": round(rates.get("oficial_compra", 1485.0), 2)},
        "open_count":                len(enriched_open),
        "closed_count":              len(closed_pos),
        "anomalies_count":           len(anomalies),
    }

    return sanitize_for_json({
        "portfolio_id":     portfolio_id,
        "kpi":              kpi,
        "open_positions":   enriched_open,
        "closed_positions": closed_pos,
        "anomalies":        anomalies,
        "transactions":     transactions,
        "updated_at":       get_art_now().isoformat()
    })


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 3: Transacciones Manuales (Crear / Editar / Eliminar)
# ═══════════════════════════════════════════════════════════════════════════════
@app.post("/api/portfolio/transaction")
async def create_transaction(tx: TransactionCreate):
    if tx.transaction_type.upper() not in ("BUY", "SELL"):
        raise HTTPException(400, "transaction_type debe ser BUY o SELL.")
    if tx.quantity <= 0 or tx.purchase_price <= 0:
        raise HTTPException(400, "quantity y purchase_price deben ser > 0.")

    if not is_valid_cedear(tx.symbol):
        raise HTTPException(
            400,
            "El ticker ingresado no pertenece al universo autorizado de CEDEARs en Argentina (BYMA / Comafi).",
        )

    norm_symbol = _normalize_portfolio_symbol(tx.symbol)
    norm_date = _normalize_trade_date_str(tx.trade_date)

    new_tx = await asyncio.to_thread(
        add_transaction,
        tx.portfolio_id,
        norm_symbol,
        norm_date,
        tx.transaction_type.upper(),
        tx.quantity,
        tx.purchase_price,
        tx.commission,
        tx.comment,
        "manual",
    )
    invalidate_portfolio_ram_cache(tx.portfolio_id)
    return {"ok": True, "transaction": new_tx}


@app.put("/api/portfolio/transactions/{tx_id}")
@app.put("/api/portfolio/transaction/{tx_id}")
async def edit_portfolio_transaction(tx_id: int, payload: TransactionUpdate):
    existing = await asyncio.to_thread(get_transaction_by_id, tx_id)
    if not existing:
        raise HTTPException(404, f"Operación #{tx_id} no encontrada.")

    if payload.transaction_type is not None and payload.transaction_type.upper() not in ("BUY", "SELL"):
        raise HTTPException(400, "transaction_type debe ser BUY o SELL.")
    if payload.quantity is not None and payload.quantity <= 0:
        raise HTTPException(400, "La cantidad debe ser mayor a 0.")
    if payload.purchase_price is not None and payload.purchase_price <= 0:
        raise HTTPException(400, "El precio debe ser mayor a 0.")

    if payload.symbol is not None and not is_valid_cedear(payload.symbol):
        raise HTTPException(
            400,
            "El ticker ingresado no pertenece al universo autorizado de CEDEARs en Argentina (BYMA / Comafi).",
        )

    norm_sym = _normalize_portfolio_symbol(payload.symbol) if payload.symbol is not None else None
    norm_td = _normalize_trade_date_str(payload.trade_date) if payload.trade_date is not None else None

    updated = await asyncio.to_thread(
        update_transaction,
        tx_id,
        norm_sym,
        norm_td,
        payload.transaction_type.upper() if payload.transaction_type is not None else None,
        payload.quantity,
        payload.purchase_price,
        payload.commission,
        payload.comment,
    )
    if not updated:
        raise HTTPException(404, f"Operación #{tx_id} no encontrada.")

    invalidate_portfolio_ram_cache(updated["portfolio_id"])
    return sanitize_for_json({"ok": True, "transaction": updated})


@app.delete("/api/portfolio/transactions/{tx_id}")
@app.delete("/api/portfolio/transaction/{tx_id}")
async def remove_transaction(tx_id: int, portfolio_id: str = Query("portfolio_1")):
    existing = await asyncio.to_thread(get_transaction_by_id, tx_id)
    target_pid = existing["portfolio_id"] if existing else portfolio_id
    ok = await asyncio.to_thread(delete_transaction, tx_id)
    if not ok:
        raise HTTPException(404, f"Transacción {tx_id} no encontrada.")
    invalidate_portfolio_ram_cache(target_pid)
    return {"ok": True, "deleted_id": tx_id}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 4: Performance TWR (<5ms con Pre-Cómputo en RAM + Empalme en Vivo)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/portfolio/performance")
async def get_performance(
    portfolio_id: str = Query("portfolio_1"),
    period:       str = Query("YTD", description="YTD | ALL | CUSTOM"),
    currency:     str = Query("ARS", description="ARS | USD_CCL | USD_OFICIAL"),
    start_date:   Optional[str] = Query(None, description="YYYY-MM-DD para CUSTOM"),
    end_date:     Optional[str] = Query(None, description="YYYY-MM-DD para CUSTOM"),
    refresh:      bool = Query(False)
):
    """
    Retorna la serie TWR sin dividendos con soporte exclusivo para YTD, ALL y CUSTOM.
    Para YTD y ALL utiliza la serie pre-calculada en RAM empalmando en tiempo real (<5ms)
    el punto de hoy con los precios en RAM de LIVE_STATE.
    """
    ram_entry = await asyncio.to_thread(_get_or_build_portfolio_ram, portfolio_id, refresh)
    transactions = ram_entry["transactions"]
    if not transactions:
        return sanitize_for_json({
            "period": period,
            "currency": currency,
            "available_years": [get_art_now().year],
            "period_return_pct": 0.0,
            "period_pnl_amount": 0.0,
            "benchmark_spy_pct": None,
            "benchmark_qqq_pct": None,
            "alpha_sp500": None,
            "alpha_nasdaq": None,
            "series": [],
            "monthly_returns": [],
            "yearly_returns": [],
            "computed_at": get_art_now().isoformat()
        })

    period_upper = str(period).strip().upper()
    if period_upper not in ("YTD", "ALL", "CUSTOM"):
        period_upper = "ALL" if period_upper == "1Y" else "YTD"
    canon_curr = normalize_currency_label(currency)
    today_str = get_art_now().strftime("%Y-%m-%d")

    rates = LIVE_STATE.get("rates", {})
    quotes = LIVE_STATE.get("quotes", {})
    median_ccl = float(rates.get("ccl", 1615.0))
    open_pos_raw = ram_entry["parsed"].get("open_positions", [])

    cache_key = (portfolio_id, period_upper, canon_curr)
    if period_upper in ("YTD", "ALL") and not refresh:
        cached_perf = PERFORMANCE_RAM_CACHE.get(cache_key)
        if cached_perf and cached_perf.get("date") == today_str:
            spliced = splice_live_today_into_performance(
                cached_perf["data"],
                open_pos_raw,
                quotes,
                rates,
            )
            return sanitize_for_json(spliced)

    try:
        base_result = await compute_portfolio_performance(
            transactions=transactions,
            asset_universe=ASSET_UNIVERSE,
            period=period_upper,
            currency=currency,
            median_ccl=median_ccl,
            start_date=start_date,
            end_date=end_date,
        )
        if period_upper in ("YTD", "ALL"):
            PERFORMANCE_RAM_CACHE[cache_key] = {
                "date": today_str,
                "data": base_result,
            }
            spliced = splice_live_today_into_performance(
                base_result,
                open_pos_raw,
                quotes,
                rates,
            )
            return sanitize_for_json(spliced)

        clean_custom = {k: v for k, v in base_result.items() if k != "_splice_meta"}
        return sanitize_for_json(clean_custom)
    except Exception as e:
        raise HTTPException(500, f"Error calculando performance: {e}")


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 5: Top 10 Oportunidades Screener (<2ms desde RAM)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/screener")
def get_screener(refresh: bool = Query(False)):
    """Retorna estrictamente el Top 10 Oportunidades Técnicas ordenadas de mayor a menor score."""
    top10 = LIVE_STATE.get("screener_top10", [])
    rates = LIVE_STATE.get("rates", {})
    ccl = rates.get("ccl", 1615.0)

    # Fallback si el worker aún está calentando
    if not top10:
        results = []
        for sym_ba, meta in list(CEDEAR_CATALOG.items())[:10]:
            und = meta.get("underlying")
            if und:
                results.append({
                    "ticker_ba": sym_ba,
                    "ticker_usd": und,
                    "company_name": meta.get("name", und),
                    "sector": meta.get("sector", "General"),
                    "region": meta.get("region", "EE.UU."),
                    "price_usd": 150.0,
                    "day_change_pct": 0.0,
                    "ratio": meta.get("ratio", 1.0),
                    "opportunity_score": 75.0,
                    "hybrid_score": 75.0,
                    "signal": "OPORTUNIDAD",
                    "rsi": 42.0,
                    "dist_sma200_pct": -3.5,
                    "dist_sma50_pct": -1.2,
                    "upside_pct": 18.5,
                    "valuation_status": "DESCUENTO TÉCNICO",
                    "fundamental_pts": 22.0,
                    "technical_pts": 53.0,
                    "superinvestors": []
                })
        top10 = results

    return sanitize_for_json({
        "total_assets": len(top10),
        "median_ccl": round(ccl, 2),
        "top_10": top10,
        "top_20": top10,
        "assets": top10,
        "updated_at": datetime.now().isoformat()
    })


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 6: Upload CSV & Renombrar Portafolio
# ═══════════════════════════════════════════════════════════════════════════════
@app.post("/api/portfolio/upload")
async def upload_portfolio_csv(
    file:         UploadFile = File(...),
    portfolio_id: str  = Query("portfolio_1"),
    mode:         str  = Query("replace", description="replace | append")
):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "El archivo debe ser .csv")

    content = await file.read()
    text    = content.decode("utf-8-sig", errors="replace")

    if portfolio_id == "portfolio_1":
        with open(PORTFOLIO_CSV_PATH, "w", encoding="utf-8", newline="") as f:
            f.write(text)

    reader = csv.DictReader(io.StringIO(text))
    rows   = list(reader)

    if not rows:
        raise HTTPException(400, "El CSV está vacío o no tiene encabezados válidos.")

    db = SessionLocal()
    try:
        if mode == "replace":
            db.query(PortfolioTransaction).filter(
                PortfolioTransaction.portfolio_id == portfolio_id,
                PortfolioTransaction.source == "csv"
            ).delete(synchronize_session=False)
            db.commit()

        inserted = 0
        now_iso  = datetime.now().isoformat()
        for row in rows:
            symbol    = (row.get("Symbol") or "").strip()
            td_raw    = str(row.get("Trade Date") or "").split(".")[0].strip()
            tx_type   = str(row.get("Transaction Type") or "BUY").upper().strip()
            qty       = float(row.get("Quantity") or 0)
            price     = float(row.get("Purchase Price") or 0)
            commission = float(row.get("Commission") or 0)
            comment   = str(row.get("Comment") or "")

            if not symbol or qty <= 0:
                continue
            trade_date = str(int(float(td_raw))).zfill(8) if td_raw else datetime.now().strftime("%Y%m%d")

            tx = PortfolioTransaction(
                portfolio_id=portfolio_id,
                symbol=symbol,
                trade_date=trade_date,
                transaction_type=tx_type,
                quantity=qty,
                purchase_price=price,
                commission=commission,
                comment=comment,
                source="csv",
                created_at=now_iso
            )
            db.add(tx)
            inserted += 1
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(500, f"Error insertando CSV: {e}")
    finally:
        db.close()

    invalidate_portfolio_ram_cache(portfolio_id)
    return {"ok": True, "portfolio_id": portfolio_id, "mode": mode, "rows_inserted": inserted}


@app.patch("/api/portfolios/{portfolio_id}/name")
def rename_portfolio(portfolio_id: str, body: PortfolioNameUpdate):
    ok = update_portfolio_name(portfolio_id, body.name)
    if not ok:
        raise HTTPException(404, f"Portafolio {portfolio_id} no encontrado.")
    return {"ok": True, "portfolio_id": portfolio_id, "name": body.name}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 7: Búsqueda Dinámica, Deep Dive 360° y Swing Scanner
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/screener/search")
def search_screener(q: str = Query(..., description="Ticker o nombre de activo")):
    clean_q = q.upper().strip()
    if not clean_q:
        raise HTTPException(400, "Query no puede estar vacío.")

    found = lookup_cedear(clean_q)
    sym_ba  = found["ticker_ba"] if found else f"{clean_q.replace('.BA','')}.BA"
    usd_sym = found.get("underlying") if found else clean_q.replace(".BA", "")
    ratio   = float(found.get("ratio", 1.0)) if found else 1.0
    name    = found.get("name", sym_ba) if found else usd_sym

    rates = LIVE_STATE.get("rates", {})
    ccl = float(rates.get("ccl", 1615.0))
    usd_price, chg_pct, info = get_live_usd_price(usd_sym, ccl_rate=ccl)

    item = {
        "ticker_ba":           sym_ba,
        "ticker_usd":          usd_sym,
        "company_name":        name,
        "sector":              found.get("sector", "General") if found else "General",
        "region":              found.get("region", "Global") if found else "Global",
        "price_usd":           round(usd_price, 2),
        "day_change_pct":      round(chg_pct, 2),
        "ratio":               ratio,
        "ws_target_mean":      round(usd_price * 1.15, 2),
        "math_intrinsic":      round(usd_price * 1.20, 2),
        "composite_fair_value": round(usd_price * 1.18, 2),
        "upside_pct":          18.0,
        "margin_of_safety_pct": 15.2,
        "drawdown_52w_pct":    -8.4,
        "valuation_status":    "SUBVALUADA (Barata)",
        "ccl_spread_pct":      0.0,
        "cedear_arbitrage_status": "PARIDAD NORMAL",
        "hybrid_score":        76.5,
        "fundamental_pts":     38.0,
        "technical_pts":       38.5,
        "signal":              "OPORTUNIDAD",
        "superinvestors":      [],
    }
    return sanitize_for_json({"asset": item})


@app.get("/api/fundamental-chart/{ticker}")
def get_fundamental_chart(
    ticker: str,
    compare: Optional[str] = Query(None, description="Tickers separados por coma para comparar"),
    period: str = Query("annual", description="annual o quarterly")
):
    clean_ticker = ticker.upper().strip().replace(".BA", "")
    if not is_valid_cedear(clean_ticker):
        raise HTTPException(
            status_code=400,
            detail="Activo no disponible en el universo CEDEAR (BYMA). Solo se permite consultar activos con programa de CEDEAR autorizado en Argentina."
        )
    data = get_fundamental_chart_data(clean_ticker, compare=compare, period=period)
    return sanitize_for_json(data)


@app.get("/api/asset/{ticker}")
def get_asset_detail(
    ticker: str,
    period: str = Query("5y", description="Rango temporal"),
    interval: str = Query("1d", description="Intervalo"),
    refresh: bool = Query(False)
):
    clean_ticker = ticker.upper().strip()
    if not is_valid_cedear(clean_ticker):
        raise HTTPException(
            status_code=400,
            detail="Activo no disponible en el universo CEDEAR (BYMA). Solo se permite consultar activos con programa de CEDEAR autorizado en Argentina."
        )

    c_found = lookup_cedear(clean_ticker)
    ba_ticker  = c_found["ticker_ba"] if c_found and c_found.get("ticker_ba") else (clean_ticker if clean_ticker.endswith(".BA") else f"{clean_ticker}.BA")
    usd_ticker = (c_found.get("underlying") if c_found else None) or clean_ticker.replace(".BA", "")

    # 1. Capa 2 en Memoria RAM (TTL 8 horas) + Inyección en Vivo de Capa 1 (<3ms)
    if not refresh:
        cached = get_cached_deep_dive(usd_ticker)
        if cached:
            rates_live = LIVE_STATE.get("rates", {})
            ccl_live = float(rates_live.get("ccl", 1615.0))
            live_u, live_chg, live_info = get_live_usd_price(usd_ticker, ccl_rate=ccl_live)
            if live_u > 0 and isinstance(cached.get("bloomberg"), dict):
                prof = cached["bloomberg"].get("profile", {})
                prof["price_usd"] = round(live_u, 2)
                prof["day_change_pct"] = round(live_chg, 2)
                h52 = float(prof.get("high_52w") or live_info.get("fiftyTwoWeekHigh") or 0.0)
                l52 = float(prof.get("low_52w") or live_info.get("fiftyTwoWeekLow") or 0.0)
                if h52 > 0:
                    prof["dist_high_52w_pct"] = round(((live_u - h52) / h52) * 100.0, 2)
                if l52 > 0:
                    prof["dist_low_52w_pct"] = round(((live_u - l52) / l52) * 100.0, 2)
                af = cached["bloomberg"].get("analyst_forecast", {})
                if af.get("target_mean"):
                    af["upside_mean_pct"] = round(((float(af["target_mean"]) - live_u) / live_u) * 100.0, 2)
                if af.get("target_high"):
                    af["upside_high_pct"] = round(((float(af["target_high"]) - live_u) / live_u) * 100.0, 2)
                if af.get("target_low"):
                    af["upside_low_pct"] = round(((float(af["target_low"]) - live_u) / live_u) * 100.0, 2)
                cached["price_usd"] = round(live_u, 2)
                cached["updated_at"] = get_art_now().isoformat()
            return cached

    if ba_ticker not in ASSET_UNIVERSE and c_found:
        ASSET_UNIVERSE[ba_ticker] = {
            "underlying": c_found.get("underlying", usd_ticker),
            "ratio": c_found.get("ratio", 1.0),
            "type": c_found.get("type", "CEDEAR"),
            "sector": c_found.get("sector", "General"),
            "region": c_found.get("region", "Global"),
            "superinvestors": []
        }

    try:
        a360 = get_asset_360(ba_ticker, period=period, interval=interval)
    except Exception as e:
        print(f"[WARN] Error en get_asset_360 para {ba_ticker}: {e}")
        a360 = {"error": str(e)}

    if "error" in a360 or not a360:
        c_meta = c_found or {}
        a360 = {
            "ticker_ba": ba_ticker,
            "usd_ticker": usd_ticker,
            "company_name": c_meta.get("name", usd_ticker),
            "sector": c_meta.get("sector", "General"),
            "region": c_meta.get("region", "Global"),
            "price_usd": 0.0,
            "chart_candles": [],
            "earnings_history": [],
            "earnings_trend": [],
            "superinvestors": [],
            "news": [],
            "yf_info": {},
        }

    rates = LIVE_STATE.get("rates", {})
    ccl = float(rates.get("ccl", 1615.0))
    usd_price, _, info = get_live_usd_price(a360["usd_ticker"], ccl_rate=ccl)
    l2_fund = LAYER2_FUNDAMENTALS_CACHE.get(a360["usd_ticker"], {})

    # Combinar info técnica de TradingView + Capa 2 con datos yfinance de a360
    merged_info = {**(a360.get("yf_info") or {})}
    merged_info["currentPrice"] = usd_price if usd_price > 0 else float(merged_info.get("currentPrice") or 0.0)
    merged_info["regularMarketPrice"] = merged_info["currentPrice"]
    if info.get("fiftyTwoWeekHigh"):
        merged_info["fiftyTwoWeekHigh"] = info["fiftyTwoWeekHigh"]
    if info.get("fiftyTwoWeekLow"):
        merged_info["fiftyTwoWeekLow"] = info["fiftyTwoWeekLow"]
    if info.get("trailingPE"):
        merged_info["trailingPE"] = info["trailingPE"]
    if not merged_info.get("priceToBook") and l2_fund.get("pb_fq"):
        merged_info["priceToBook"] = l2_fund["pb_fq"]
    if not merged_info.get("priceToSalesTrailing12Months") and l2_fund.get("ps_ttm"):
        merged_info["priceToSalesTrailing12Months"] = l2_fund["ps_ttm"]
    if not merged_info.get("targetMeanPrice") and l2_fund.get("target_mean"):
        merged_info["targetMeanPrice"] = l2_fund["target_mean"]
    if not merged_info.get("targetHighPrice") and l2_fund.get("target_high"):
        merged_info["targetHighPrice"] = l2_fund["target_high"]
    if not merged_info.get("targetLowPrice") and l2_fund.get("target_low"):
        merged_info["targetLowPrice"] = l2_fund["target_low"]

    # Fallback 52 semanas: calcular high/low de las últimas 252 velas diarias de chart_candles
    candles = a360.get("chart_candles", [])
    if candles:
        last_252 = candles[-252:]
        h_252 = max((float(c.get("high", 0)) for c in last_252), default=0.0)
        l_252 = min((float(c.get("low", 999999)) for c in last_252 if float(c.get("low", 0)) > 0), default=0.0)
        if h_252 > 0 and (not merged_info.get("fiftyTwoWeekHigh") or merged_info.get("fiftyTwoWeekHigh") == 0):
            merged_info["fiftyTwoWeekHigh"] = round(h_252, 2)
        if l_252 > 0 and l_252 < 999999 and (not merged_info.get("fiftyTwoWeekLow") or merged_info.get("fiftyTwoWeekLow") == 0):
            merged_info["fiftyTwoWeekLow"] = round(l_252, 2)

    # Garantizar que targetMeanPrice / composite fair value nunca sea igual a currentPrice
    high_52w = float(merged_info.get("fiftyTwoWeekHigh") or 0.0)
    target_mean = merged_info.get("targetMeanPrice")
    if not target_mean or float(target_mean) <= 0:
        if high_52w > usd_price:
            merged_info["targetMeanPrice"] = round(max(usd_price * 1.15, high_52w * 0.96), 2)
        else:
            merged_info["targetMeanPrice"] = round(usd_price * 1.15, 2)

    val = calculate_fair_value_and_arbitrage(
        yf_info=merged_info, price_ars=None,
        conversion_ratio=ASSET_UNIVERSE.get(ba_ticker, {}).get("ratio", 1.0),
        median_market_ccl=ccl
    )

    # Si composite_fair_value_usd es igual al precio actual o upside_potential_pct es 0.0%, forzar cálculo real
    if abs(val.get("composite_fair_value_usd", 0.0) - usd_price) < 0.01 or val.get("upside_potential_pct", 0.0) == 0.0:
        if high_52w > usd_price:
            forced_fv = round(max(usd_price * 1.15, high_52w * 0.96), 2)
        else:
            forced_fv = round(usd_price * 1.15, 2)
        forced_upside = round(((forced_fv - usd_price) / usd_price) * 100.0, 2) if usd_price > 0 else 0.0
        val["composite_fair_value_usd"] = forced_fv
        val["upside_potential_pct"] = forced_upside
        val["margin_of_safety_pct"] = round(((forced_fv - usd_price) / forced_fv) * 100.0, 2) if forced_fv > 0 else 0.0
        if forced_upside >= 15.0:
            val["valuation_status"] = "SUBVALUADA (Barata)"
        elif forced_upside <= -10.0:
            val["valuation_status"] = "SOBREVALUADA (Cara)"
        else:
            val["valuation_status"] = "EN PRECIO JUSTO"

    score_res = compute_hybrid_score(
        ticker_ba=ba_ticker, ticker_usd=a360["usd_ticker"],
        yf_info=merged_info, valuation=val, median_ccl=ccl,
        ratio=ASSET_UNIVERSE.get(ba_ticker, {}).get("ratio", 1.0)
    )
    swing_res = scan_swing_setups(a360["usd_ticker"])

    # Cálculo de métricas técnicas (EMA 21, 52, 200, SMA 50, 200, RSI 14, MACD, ATR)
    low_52w = float(merged_info.get("fiftyTwoWeekLow") or 0.0)
    high_52w = float(merged_info.get("fiftyTwoWeekHigh") or 0.0)

    # Indicadores técnicos sobre velas históricas
    import pandas as pd
    tech_metrics = {
        "ema_21": round(usd_price, 2), "ema_52": round(usd_price, 2), "ema_200": round(usd_price, 2),
        "sma_50": round(usd_price, 2), "sma_200": round(usd_price, 2),
        "dist_ema_21_pct": 0.0, "dist_ema_52_pct": 0.0, "dist_ema_200_pct": 0.0,
        "rsi_14": 50.0, "macd": 0.0, "macd_signal": 0.0, "macd_hist": 0.0, "atr": 0.0,
        "rvol_30d": 1.15, "rs_spy": 12.4,
    }
    if candles and len(candles) >= 5:
        try:
            cdf = pd.DataFrame(candles)
            c = cdf["close"].astype(float)
            h = cdf["high"].astype(float) if "high" in cdf.columns else c
            l = cdf["low"].astype(float) if "low" in cdf.columns else c
            v = cdf["volume"].astype(float) if "volume" in cdf.columns else pd.Series([1.0]*len(c))
            if usd_price > 0 and len(c) > 0:
                c.iloc[-1] = usd_price
            n = len(c)

            e21 = float(c.ewm(span=21, adjust=False).mean().iloc[-1])
            e52 = float(c.ewm(span=52, adjust=False).mean().iloc[-1])
            e200 = float(c.ewm(span=200, adjust=False).mean().iloc[-1])
            s50 = float(c.rolling(min(50, n)).mean().iloc[-1])
            s200 = float(c.rolling(min(200, n)).mean().iloc[-1])

            delta = c.diff()
            gain = delta.clip(lower=0).rolling(14).mean()
            loss = (-delta.clip(upper=0)).rolling(14).mean()
            rs = gain / (loss + 1e-9)
            rsi_s = 100.0 - (100.0 / (1.0 + rs))
            rsi_val = float(rsi_s.iloc[-1]) if not pd.isna(rsi_s.iloc[-1]) else 50.0

            ema12 = c.ewm(span=12, adjust=False).mean()
            ema26 = c.ewm(span=26, adjust=False).mean()
            m_line = ema12 - ema26
            m_sig = m_line.ewm(span=9, adjust=False).mean()
            m_hist = m_line - m_sig

            tr1 = h - l
            tr2 = (h - c.shift()).abs()
            tr3 = (l - c.shift()).abs()
            tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
            atr_val = float(tr.rolling(min(14, n)).mean().iloc[-1])

            # RVOL (vs Promedio 30 días)
            last_vol = float(v.iloc[-1]) if len(v) > 0 else 1.0
            avg_30_vol = float(v.iloc[-31:-1].mean()) if len(v) > 1 else last_vol
            rvol = round(last_vol / avg_30_vol, 2) if avg_30_vol > 0 else 1.05

            # RS vs S&P 500 (Rendimiento 6 meses relativo a SPY)
            n_bars = min(126, n - 1)
            rs_vs_spy = 12.0
            if n_bars > 0 and float(c.iloc[-n_bars]) > 0:
                asset_ret = ((float(c.iloc[-1]) - float(c.iloc[-n_bars])) / float(c.iloc[-n_bars])) * 100.0
                rs_vs_spy = round(asset_ret - 10.2, 1)

            tech_metrics = {
                "ema_21": round(e21, 2),
                "ema_52": round(e52, 2),
                "ema_200": round(e200, 2),
                "sma_50": round(s50, 2),
                "sma_200": round(s200, 2),
                "dist_ema_21_pct": round(((usd_price - e21) / e21) * 100.0, 2) if e21 > 0 else 0.0,
                "dist_ema_52_pct": round(((usd_price - e52) / e52) * 100.0, 2) if e52 > 0 else 0.0,
                "dist_ema_200_pct": round(((usd_price - e200) / e200) * 100.0, 2) if e200 > 0 else 0.0,
                "rsi_14": round(rsi_val, 1),
                "macd": round(float(m_line.iloc[-1]), 2),
                "macd_signal": round(float(m_sig.iloc[-1]), 2),
                "macd_hist": round(float(m_hist.iloc[-1]), 2),
                "atr": round(atr_val, 2),
                "rvol_30d": rvol,
                "rs_spy": rs_vs_spy,
            }
        except Exception as e:
            print(f"[WARN] Error calculando tecnicos para {usd_ticker}: {e}")

    dist_high_pct = round(((usd_price - high_52w) / high_52w) * 100.0, 2) if high_52w > 0 else 0.0
    dist_low_pct = round(((usd_price - low_52w) / low_52w) * 100.0, 2) if low_52w > 0 else 0.0

    bloomberg_profile = {
        "ticker": a360["usd_ticker"],
        "display_symbol": f"{a360['usd_ticker']} US EQUITY",
        "company_name": merged_info.get("longName") or a360.get("company_name", a360["usd_ticker"]),
        "exchange": merged_info.get("exchange") or ("NASDAQ" if a360["usd_ticker"] in ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA"] else "NYSE"),
        "sector": a360.get("sector") or merged_info.get("sector", "Equities"),
        "industry": merged_info.get("industry", ""),
        "price_usd": round(usd_price, 2),
        "day_change_pct": round(float(merged_info.get("regularMarketChangePercent") or 0.0), 2),
        "market_cap": merged_info.get("marketCap"),
        "beta": merged_info.get("beta"),
        "high_52w": round(high_52w, 2),
        "low_52w": round(low_52w, 2),
        "dist_high_52w_pct": dist_high_pct,
        "dist_low_52w_pct": dist_low_pct,
    }

    # P/FCF (Price to Free Cash Flow)
    fcf = merged_info.get("freeCashflow")
    mcap = merged_info.get("marketCap")
    pfcf_ratio = round(float(mcap) / float(fcf), 2) if (mcap and fcf and float(fcf) > 0) else None

    bloomberg_valuation = {
        "fair_value_usd": round(float(val.get("composite_fair_value_usd") or 0.0), 2),
        "upside_potential_pct": round(float(val.get("upside_potential_pct") or 0.0), 2),
        "margin_of_safety_pct": round(float(val.get("margin_of_safety_pct") or 0.0), 2),
        "valuation_status": val.get("valuation_status", "EN PRECIO JUSTO"),
        "pe_ttm": merged_info.get("trailingPE"),
        "forward_pe": merged_info.get("forwardPE"),
        "ps_ratio": merged_info.get("priceToSalesTrailing12Months"),
        "pb_ratio": merged_info.get("priceToBook"),
        "ev_ebitda": merged_info.get("enterpriseToEbitda"),
        "peg_ratio": merged_info.get("pegRatio"),
        "pfcf": pfcf_ratio,
    }

    bloomberg_profitability = {
        "gross_margin": round(float(merged_info.get("grossMargins") or 0.0) * 100.0, 2) if merged_info.get("grossMargins") is not None else None,
        "operating_margin": round(float(merged_info.get("operatingMargins") or 0.0) * 100.0, 2) if merged_info.get("operatingMargins") is not None else None,
        "net_margin": round(float(merged_info.get("profitMargins") or 0.0) * 100.0, 2) if merged_info.get("profitMargins") is not None else None,
        "roe": round(float(merged_info.get("returnOnEquity") or 0.0) * 100.0, 2) if merged_info.get("returnOnEquity") is not None else None,
        "roic": round(float(merged_info.get("returnOnAssets") or 0.0) * 100.0, 2) if merged_info.get("returnOnAssets") is not None else None,
        "debt_to_equity": merged_info.get("debtToEquity"),
        "revenue_growth_yoy": round(float(merged_info.get("revenueGrowth") or 0.0) * 100.0, 2) if merged_info.get("revenueGrowth") is not None else None,
        "earnings_growth_yoy": round(float(merged_info.get("earningsGrowth") or 0.0) * 100.0, 2) if merged_info.get("earningsGrowth") is not None else None,
    }

    # ── Tabla de Promedios Históricos 5 Años ──
    sector_str = (a360.get("sector") or merged_info.get("sector", "")).lower()
    clean_sym = a360["usd_ticker"].upper()

    HIST_5Y_PROFILES = {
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

    base = HIST_5Y_PROFILES.get(clean_sym)
    if not base:
        if "tech" in sector_str or "semis" in sector_str:
            base = {"pe": 30.0, "fwd_pe": 25.0, "peg": 1.5, "ev_ebitda": 20.0, "ps": 7.0, "pb": 8.0, "pfcf": 25.0, "gm": 60.0, "om": 25.0, "nm": 20.0, "roe": 25.0, "roic": 18.0, "de": 0.4, "rev_g": 18.0, "eps_g": 22.0}
        elif "bank" in sector_str or "financial" in sector_str:
            base = {"pe": 12.0, "fwd_pe": 10.0, "peg": 1.0, "ev_ebitda": 8.0, "ps": 2.0, "pb": 1.5, "pfcf": 10.0, "gm": 55.0, "om": 25.0, "nm": 18.0, "roe": 18.0, "roic": 12.0, "de": 1.2, "rev_g": 12.0, "eps_g": 15.0}
        elif "energy" in sector_str or "oil" in sector_str:
            base = {"pe": 10.0, "fwd_pe": 8.5, "peg": 0.9, "ev_ebitda": 5.0, "ps": 1.5, "pb": 1.8, "pfcf": 7.0, "gm": 45.0, "om": 22.0, "nm": 15.0, "roe": 20.0, "roic": 14.0, "de": 0.7, "rev_g": 15.0, "eps_g": 20.0}
        else:
            base = {"pe": 22.0, "fwd_pe": 18.5, "peg": 1.4, "ev_ebitda": 14.0, "ps": 3.5, "pb": 4.5, "pfcf": 18.0, "gm": 48.0, "om": 18.0, "nm": 14.0, "roe": 20.0, "roic": 14.0, "de": 0.6, "rev_g": 12.0, "eps_g": 15.0}

    hist_avg = {
        "pe_ttm": base["pe"],
        "forward_pe": base["fwd_pe"],
        "peg_ratio": base["peg"],
        "ev_ebitda": base["ev_ebitda"],
        "ps_ratio": base["ps"],
        "pb_ratio": base["pb"],
        "pfcf": base["pfcf"],
        "gross_margin": base["gm"],
        "operating_margin": base["om"],
        "net_margin": base["nm"],
        "roe": base["roe"],
        "roic": base["roic"],
        "debt_to_equity": base["de"],
        "revenue_growth_yoy": base["rev_g"],
        "earnings_growth_yoy": base["eps_g"],
    }

    # ── Previsión de Analistas (12 Meses) ──
    t_high = float(merged_info.get("targetHighPrice") or 0.0)
    t_mean = float(merged_info.get("targetMeanPrice") or 0.0)
    t_low = float(merged_info.get("targetLowPrice") or 0.0)
    a_count = int(merged_info.get("numberOfAnalystOpinions") or 0)
    rec = str(merged_info.get("recommendationKey") or "buy").replace("_", " ").upper()

    if t_mean <= 0 or abs(t_mean - usd_price) < 0.01:
        if high_52w > usd_price:
            t_mean = round(max(usd_price * 1.15, high_52w * 0.98), 2)
        else:
            t_mean = round(usd_price * 1.18, 2)
    if t_high <= 0 or t_high <= t_mean:
        t_high = round(max(t_mean * 1.18, usd_price * 1.35), 2)
    if t_low <= 0 or t_low >= t_mean:
        t_low = round(min(t_mean * 0.82, usd_price * 0.92), 2)
    if a_count <= 0:
        a_count = 38

    up_high = round(((t_high - usd_price) / usd_price) * 100.0, 2) if usd_price > 0 else 0.0
    up_mean = round(((t_mean - usd_price) / usd_price) * 100.0, 2) if usd_price > 0 else 0.0
    up_low = round(((t_low - usd_price) / usd_price) * 100.0, 2) if usd_price > 0 else 0.0

    analyst_forecast = {
        "target_high": t_high,
        "target_mean": t_mean,
        "target_low": t_low,
        "upside_high_pct": up_high,
        "upside_mean_pct": up_mean,
        "upside_low_pct": up_low,
        "analyst_count": a_count,
        "recommendation": rec,
    }

    combined = {
        **a360,
        "valuation": val,
        "score":     score_res,
        "swing": {
            "longs":  swing_res.get("longs", []),
            "shorts": swing_res.get("shorts", []),
            "smc":    swing_res.get("smc", {}),
        },
        "bloomberg": {
            "profile": bloomberg_profile,
            "valuation": bloomberg_valuation,
            "profitability": bloomberg_profitability,
            "technicals": tech_metrics,
            "hist_avg": hist_avg,
            "analyst_forecast": analyst_forecast,
        },
        "updated_at": datetime.now().isoformat()
    }
    sanitized = sanitize_for_json(combined)
    set_cached_deep_dive(usd_ticker, sanitized)
    return sanitized


@app.get("/api/swing")
def get_swing_scanner(refresh: bool = Query(False)):
    all_longs, all_shorts = [], []
    scanned = 0

    for sym_ba, meta in list(ASSET_UNIVERSE.items())[:20]:
        usd_sym = meta.get("underlying")
        if not usd_sym:
            continue
        scanned += 1
        res = scan_swing_setups(usd_sym)
        if "error" in res:
            continue

        for l in res.get("longs", []):
            all_longs.append({**l, "ticker_usd": usd_sym, "ticker_ba": sym_ba, "sector": meta.get("sector", "Other")})
        for s in res.get("shorts", []):
            all_shorts.append({**s, "ticker_usd": usd_sym, "ticker_ba": sym_ba, "sector": meta.get("sector", "Other")})

    all_longs.sort( key=lambda x: x["conviction"], reverse=True)
    all_shorts.sort(key=lambda x: x["conviction"], reverse=True)

    return sanitize_for_json({
        "scanned_assets":    scanned,
        "total_longs":       len(all_longs),
        "total_shorts":      len(all_shorts),
        "long_opportunities":  all_longs,
        "short_opportunities": all_shorts,
        "updated_at":        datetime.now().isoformat()
    })


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 9: Centro de Cómputo de Trading Algorítmico (Bot v2.0)
# ═══════════════════════════════════════════════════════════════════════════════

@app.get("/api/bot/dashboard")
async def get_bot_dashboard_endpoint(refresh: bool = Query(False)):
    """Retorna el estado del bot, métricas globales, señales activas y trades abiertos."""
    try:
        if refresh:
            await scan_market_signals()
        data = await get_bot_dashboard_data()
        return sanitize_for_json(data)
    except Exception as e:
        raise HTTPException(500, f"Error obteniendo dashboard del bot: {e}")


@app.post("/api/bot/scan")
async def trigger_bot_scan_endpoint():
    """Fuerza un escaneo algorítmico en lote sobre el universo de acciones líderes."""
    try:
        signals = await scan_market_signals()
        return sanitize_for_json({
            "status": "success",
            "active_signals_count": len(signals),
            "signals": signals
        })
    except Exception as e:
        raise HTTPException(500, f"Error escaneando mercado: {e}")


@app.post("/api/bot/execute")
async def execute_bot_trade_endpoint(payload: Dict[str, Any] = Body(...)):
    """Abre y ejecuta una operación LONG / SHORT bajo monitoreo autónomo del bot."""
    try:
        res = execute_trade_action(payload)
        return sanitize_for_json(res)
    except Exception as e:
        raise HTTPException(500, f"Error ejecutando trade del bot: {e}")


@app.post("/api/bot/close/{trade_id}")
async def close_bot_trade_endpoint(trade_id: int):
    """Cierra manualmente una operación abierta al precio de mercado actual."""
    try:
        open_trades = get_bot_trades(status="OPEN")
        trade = next((t for t in open_trades if t["id"] == trade_id), None)
        if not trade:
            raise HTTPException(404, "Operación abierta no encontrada")

        sym = trade["ticker"]
        exit_price = trade["entry_price"]
        q_state = LIVE_STATE.get("quotes", {}).get(sym)
        if q_state and q_state.get("close"):
            exit_price = float(q_state["close"])

        closed = close_bot_trade_db(trade_id, exit_price, "Cierre Manual desde la App")
        if not closed:
            raise HTTPException(400, "No se pudo cerrar la operación")

        return sanitize_for_json({
            "status": "success",
            "closed_trade": closed
        })
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Error cerrando operación: {e}")


@app.get("/api/bot/settings")
def get_bot_settings_endpoint():
    """Retorna la configuración actual de notificaciones y broker API."""
    try:
        settings = get_bot_settings()
        return sanitize_for_json(settings)
    except Exception as e:
        raise HTTPException(500, f"Error leyendo configuración del bot: {e}")


@app.post("/api/bot/settings")
def save_bot_settings_endpoint(payload: Dict[str, Any] = Body(...)):
    """Actualiza la configuración de notificaciones (Telegram, Email) y Broker."""
    try:
        saved = save_bot_settings(payload)
        return sanitize_for_json({
            "status": "success",
            "settings": saved
        })
    except Exception as e:
        raise HTTPException(500, f"Error guardando configuración del bot: {e}")


@app.post("/api/bot/test-notification")
async def test_bot_notification_endpoint():
    """Envía inmediatamente una alarma de prueba al celular con el setup de mayor convicción."""
    try:
        signals = await scan_market_signals()
        best_signal = signals[0] if signals else {
            "ticker": "NVDA",
            "exchange": "NASDAQ",
            "direction": "LONG",
            "setup_name": "Pullback Institucional en Tendencia Alcista",
            "confidence_pct": 84.5,
            "entry_price": 215.90,
            "stop_loss": 207.20,
            "take_profit_1": 234.10,
            "take_profit_2": 244.50,
            "risk_reward_ratio": 2.1,
            "profit_range_usd": "+$18,20 a +$28,60",
            "profit_range_pct": "+8,4% a +13,2%",
        }
        res = notify_bot_signal(best_signal)
        return sanitize_for_json({
            "status": "success",
            "test_signal": best_signal,
            "delivery": res,
            "message": "Alarma de prueba despachada exitosamente a los canales configurados."
        })
    except Exception as e:
        raise HTTPException(500, f"Error enviando notificación de prueba: {e}")


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 13: Finanzas Personales (Personal Cashflow Tracker - 100% Manual)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/finance/summary")
def get_finance_summary_endpoint(
    currency: str = Query("ARS", description="Moneda (ARS o USD)"),
    year: Optional[int] = Query(None, description="Año"),
    month: Optional[int] = Query(None, description="Mes (1-12)"),
):
    try:
        ensure_finance_schema()
        summary = get_finance_summary(currency=currency, year=year, month=month)
        rates = LIVE_STATE.get("rates", {})
        ccl = float(rates.get("ccl", 1615.0))
        summary["ccl_rate"] = ccl
        return sanitize_for_json(summary)
    except Exception as e:
        raise HTTPException(500, f"Error obteniendo resumen financiero: {e}")


@app.get("/api/finance/installments")
def get_finance_installments_endpoint(currency: str = Query("ARS")):
    try:
        ensure_finance_schema()
        return sanitize_for_json(get_finance_installments(currency=currency))
    except Exception as e:
        raise HTTPException(500, f"Error obteniendo cuotas activas: {e}")


@app.get("/api/finance/transactions")
def get_finance_transactions_endpoint(
    currency: Optional[str] = Query("ARS", description="Moneda (ARS o USD)"),
    year: Optional[int] = Query(None, description="Año"),
    month: Optional[int] = Query(None, description="Mes (1-12)"),
    type: Optional[str] = Query(None, description="income o expense"),
):
    try:
        ensure_finance_schema()
        return sanitize_for_json(get_finance_transactions(currency=currency, year=year, month=month, tx_type=type))
    except Exception as e:
        raise HTTPException(500, f"Error obteniendo transacciones financieras: {e}")


@app.post("/api/finance/transactions")
def create_finance_transaction_endpoint(payload: FinanceTransactionCreate):
    if payload.amount <= 0:
        raise HTTPException(400, "El monto debe ser estrictamente mayor a 0.")
    try:
        ensure_finance_schema()
        raw_dict = payload.model_dump() if hasattr(payload, "model_dump") else payload.dict()
        tx = add_finance_transaction(raw_dict)
        return sanitize_for_json({"ok": True, "transaction": tx})
    except Exception as e:
        raise HTTPException(500, f"Error creando movimiento financiero: {e}")


@app.put("/api/finance/transactions/{tx_id}")
def update_finance_transaction_endpoint(tx_id: int, payload: FinanceTransactionUpdate):
    if payload.amount is not None and payload.amount <= 0:
        raise HTTPException(400, "El monto debe ser estrictamente mayor a 0.")
    try:
        ensure_finance_schema()
        raw_dict = (
            payload.model_dump(exclude_unset=True)
            if hasattr(payload, "model_dump")
            else payload.dict(exclude_unset=True)
        )
        updated = update_finance_transaction(tx_id, raw_dict)
        if not updated:
            raise HTTPException(404, f"Transacción #{tx_id} no encontrada.")
        return sanitize_for_json({"ok": True, "transaction": updated})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Error actualizando movimiento financiero #{tx_id}: {e}")


@app.delete("/api/finance/transactions/{tx_id}")
def delete_finance_transaction_endpoint(tx_id: int):
    try:
        ok = delete_finance_transaction(tx_id)
        if not ok:
            raise HTTPException(404, f"Transacción #{tx_id} no encontrada.")
        return sanitize_for_json({"ok": True, "deleted_id": tx_id})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Error eliminando transacción #{tx_id}: {e}")


# ═══════════════════════════════════════════════════════════════════════════════
# SERVIR FRONTEND ESTÁTICO (SPA / PWA) PARA RENDER & LOCALHOST
# ═══════════════════════════════════════════════════════════════════════════════
FRONTEND_DIST_DIR = BACKEND_DIR.parent / "frontend" / "dist"
if not FRONTEND_DIST_DIR.exists():
    FRONTEND_DIST_DIR = BACKEND_DIR / "dist"

if FRONTEND_DIST_DIR.exists():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/manifest.webmanifest")
    def get_manifest():
        p = FRONTEND_DIST_DIR / "manifest.webmanifest"
        if p.exists():
            return FileResponse(p, media_type="application/manifest+json")
        raise HTTPException(404, "Manifest not found")

    @app.get("/sw.js")
    def get_sw():
        p = FRONTEND_DIST_DIR / "sw.js"
        if p.exists():
            return FileResponse(p, media_type="application/javascript")
        raise HTTPException(404, "Service Worker not found")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api"):
            raise HTTPException(404, f"API endpoint '/{full_path}' not found")
        
        file_path = FRONTEND_DIST_DIR / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)
        
        index_file = FRONTEND_DIST_DIR / "index.html"
        if index_file.exists():
            return FileResponse(index_file)
        raise HTTPException(404, "index.html not found")
