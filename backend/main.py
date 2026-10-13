# -*- coding: utf-8 -*-
"""
main.py — AlphaCEDEAR Pro Terminal v2
FastAPI REST API con:
  - 2 Portafolios (portfolio_1 / portfolio_2) con transacciones en SQLite.
  - Cartera bimoneda ARS / USD_CCL / USD_OFICIAL.
  - Valuación Fair Value Híbrido + Score 50/50.
  - Screener 32 activos rankeados.
  - Deep Dive 360° por activo.
  - Scanner de Swing Trading SMC LONG/SHORT.
  - Performance TWR diaria con benchmark SPY.
"""

import os
import shutil
import csv
import io
import time
from datetime import datetime
from pathlib import Path
from typing import Optional, List, Dict, Any

from fastapi import FastAPI, UploadFile, File, Query, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
import numpy as np
import yfinance as yf

# Nucleo y Motores Cuantitativos
from core_backend_init import (
    ASSET_UNIVERSE,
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
from engines.performance_engine import compute_portfolio_performance
from database import (
    get_cached, set_cached, clear_cache,
    get_transactions, add_transaction, delete_transaction,
    get_portfolios_meta, update_portfolio_name, seed_portfolio_from_csv,
    PortfolioTransaction, SessionLocal,
)

# ── Rutas ─────────────────────────────────────────────────────────────────────
BACKEND_DIR        = Path(__file__).parent
DATA_DIR           = BACKEND_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
PORTFOLIO_CSV_PATH = DATA_DIR / "portfolio.csv"

from concurrent.futures import ThreadPoolExecutor

# ── Capa de Caché en Memoria de Alta Velocidad (TTL ~4 segundos) ────────────────
try:
    from cachetools import TTLCache
    _MEMORY_PORTFOLIO_CACHE = TTLCache(maxsize=32, ttl=4.0)
    _MEMORY_GENERAL_CACHE   = TTLCache(maxsize=128, ttl=4.0)
except ImportError:
    class _SimpleTTLCache(dict):
        def __init__(self, maxsize=64, ttl=4.0):
            super().__init__()
            self._ttl = ttl
            self._times = {}
        def __getitem__(self, key):
            if key in self and (time.time() - self._times.get(key, 0) < self._ttl):
                return super().__getitem__(key)
            if key in self:
                del self[key]
                self._times.pop(key, None)
            raise KeyError(key)
        def __setitem__(self, key, value):
            self._times[key] = time.time()
            super().__setitem__(key, value)
        def get(self, key, default=None):
            try:
                return self[key]
            except KeyError:
                return default
        def clear(self):
            super().clear()
            self._times.clear()

    _MEMORY_PORTFOLIO_CACHE = _SimpleTTLCache(maxsize=32, ttl=4.0)
    _MEMORY_GENERAL_CACHE   = _SimpleTTLCache(maxsize=128, ttl=4.0)

# ── App FastAPI ────────────────────────────────────────────────────────────────
app = FastAPI(
    title="AlphaCEDEAR Pro Terminal API v2",
    description=(
        "Terminal Cuantitativa Bimoneda ARS/USD. "
        "2 portafolios, transacciones manuales, valuación híbrida, screener 50/50, "
        "swing scanner SMC y performance TWR."
    ),
    version="2.0.0"
)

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
    trade_date:       str                   # YYYYMMDD
    transaction_type: str                   # BUY | SELL
    quantity:         float
    purchase_price:   float                 # ARS por CEDEAR
    commission:       float = 0.0
    comment:          str   = ""


class PortfolioNameUpdate(BaseModel):
    name: str


# ── Serialización JSON ─────────────────────────────────────────────────────────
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


# ── Helpers ────────────────────────────────────────────────────────────────────

def get_usd_price_with_fallback(usd_sym: str, price_ars: float = 0.0,
                                ratio: float = 1.0, implied_ccl: float = 1615.0) -> tuple:
    """
    Descarga el precio USD del subyacente con fallback:
    1. currentPrice / regularMarketPrice de yfinance info.
    2. Último cierre de los últimos 5 días (history period=5d).
    3. Estimación: (price_ars * ratio) / implied_ccl.
    Retorna (usd_price: float, info: dict).
    """
    info: Dict = {}
    usd_price = 0.0
    try:
        tk = yf.Ticker(usd_sym)
        info = tk.info or {}
        usd_price = float(info.get("currentPrice") or info.get("regularMarketPrice") or 0.0)
    except Exception:
        info = {}

    # Fallback 1: history 5d
    if usd_price <= 0:
        try:
            hist = yf.Ticker(usd_sym).history(period="5d")
            if not hist.empty:
                usd_price = float(hist["Close"].iloc[-1])
        except Exception:
            pass

    # Fallback 2: estimación ARS → USD
    if usd_price <= 0 and price_ars > 0 and ratio > 0 and implied_ccl > 0:
        usd_price = (price_ars * ratio) / implied_ccl

    return usd_price, info


def fetch_open_positions_market_data(open_positions: List[Dict], median_ccl: float = 1615.0) -> Dict[str, tuple]:
    """
    Descarga en paralelo (ThreadPoolExecutor) la cotización y metadata de yfinance
    para todas las posiciones abiertas en una única ráfaga concurrente.
    """
    def _fetch_single(pos):
        sym = pos["symbol_ba"]
        uinfo = ASSET_UNIVERSE.get(sym, {})
        ratio = uinfo.get("ratio", pos.get("conversion_ratio", 1.0))
        usd_sym = uinfo.get("underlying", sym.replace(".BA", ""))
        price_ars = pos.get("current_price_ars", 0.0)
        usd_price, info = get_usd_price_with_fallback(
            usd_sym, price_ars=price_ars, ratio=ratio, implied_ccl=median_ccl
        )
        return sym, (usd_price, info)

    results = {}
    if not open_positions:
        return results

    workers = min(16, len(open_positions))
    with ThreadPoolExecutor(max_workers=workers) as executor:
        futures = [executor.submit(_fetch_single, p) for p in open_positions]
        for f in futures:
            try:
                sym, data = f.result()
                results[sym] = data
            except Exception:
                pass
    return results


def compute_median_ccl_from_market_data(open_positions: List[Dict], market_data: Dict[str, tuple]) -> float:
    """Calcula la mediana del CCL implícito a partir de las cotizaciones ya pre-descargadas."""
    ccls = []
    for pos in open_positions:
        sym = pos["symbol_ba"]
        if sym in market_data:
            usd_price, _ = market_data[sym]
            uinfo = ASSET_UNIVERSE.get(sym, {})
            ratio = uinfo.get("ratio", pos.get("conversion_ratio", 1.0))
            price_ars = pos.get("current_price_ars", 0.0)
            if usd_price > 0 and price_ars > 0 and ratio > 0:
                ccls.append((price_ars * ratio) / usd_price)
    return float(np.median(ccls)) if ccls else 1615.0


def compute_median_ccl_from_positions(open_positions: List[Dict]) -> float:
    """Calcula la mediana del CCL implícito de las posiciones abiertas (fallback secuencial)."""
    ccls = []
    for pos in open_positions:
        sym       = pos["symbol_ba"]
        uinfo     = ASSET_UNIVERSE.get(sym, {})
        ratio     = uinfo.get("ratio", pos.get("conversion_ratio", 1.0))
        usd_sym   = uinfo.get("underlying")
        price_ars = pos.get("current_price_ars", 0.0)

        if usd_sym and price_ars > 0 and ratio > 0:
            try:
                tk = yf.Ticker(usd_sym)
                info = tk.info or {}
                p_usd = float(info.get("currentPrice") or info.get("regularMarketPrice") or 0.0)
                if p_usd <= 0:
                    hist = tk.history(period="5d")
                    if not hist.empty:
                        p_usd = float(hist["Close"].iloc[-1])
                if p_usd > 0:
                    ccls.append((price_ars * ratio) / p_usd)
            except Exception:
                pass

    return float(np.median(ccls)) if ccls else 1615.0



def parse_transactions_to_portfolio(transactions: List[Dict], refresh: bool = False) -> Dict:
    """
    Ejecuta el mismo algoritmo cronológico del parser CSV original,
    pero sobre una lista de transacciones obtenidas de SQLite.
    Calcula P&L y costos en moneda dura (USD histórico) para eliminar la distorsión cambiaria.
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
                    open_qty      = 0.0
                    open_cost_ars = 0.0
                    open_cost_usd = 0.0

        mapping = ASSET_UNIVERSE.get(symbol, {
            "underlying": symbol.replace(".BA", ""), "ratio": 1.0,
            "type": "UNKNOWN", "sector": "Other", "superinvestors": []
        })
        ratio = float(mapping.get("ratio", 1.0))
        underlying_shares = (open_qty / ratio) if ratio > 0 else open_qty
        ppc_cedear_usd     = (open_cost_usd / open_qty) if open_qty > 0 else 0.0
        ppc_underlying_usd = ppc_cedear_usd * ratio

        # Precio actual ARS desde la última fila del grupo
        curr_price = float(group.sort_values("Trade_Date_Parsed").iloc[-1]["Purchase_Price"])
        # Intentar desde el CSV original si está disponible
        if PORTFOLIO_CSV_PATH.exists():
            try:
                import csv as _csv
                with open(PORTFOLIO_CSV_PATH, newline="", encoding="utf-8") as f:
                    for line in _csv.DictReader(f):
                        if line.get("Symbol", "").strip() == symbol:
                            cp = float(line.get("Current Price") or line.get("current_price") or 0)
                            if cp > 0:
                                curr_price = cp
                            break
            except Exception:
                pass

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
            # Moneda dura USD sin distorsión cambiaria
            "ppc_cedear_usd":     round(ppc_cedear_usd, 4),
            "ppc_underlying_usd": round(ppc_underlying_usd, 2),
            "open_cost_usd":      round(open_cost_usd, 2),
            "realized_pnl_usd":   round(realized_pnl_usd, 2),
        }

        if open_qty > 0:
            open_positions.append(record)
        else:
            closed_positions.append(record)

    return {
        "open_positions":  open_positions,
        "closed_positions": closed_positions,
        "anomalies":        anomalies,
    }


def enrich_open_positions(
    open_pos: List[Dict],
    median_ccl: float,
    oficial_rate: float,
    oficial_history,
    all_transactions: List[Dict],
    market_data: Optional[Dict[str, tuple]] = None,
) -> tuple:
    """
    Enriquece las posiciones abiertas con datos USD y valuación.
    Retorna (enriched_open, kpi_totals).
    """
    enriched = []
    totals = {
        "cost_ars": 0.0, "val_ars": 0.0,
        "cost_usd_ccl": 0.0, "val_usd_ccl": 0.0,
        "cost_usd_oficial": 0.0, "val_usd_oficial": 0.0,
        "day_change_ars": 0.0, "day_change_usd": 0.0,
    }

    for pos in open_pos:
        sym       = pos["symbol_ba"]
        uinfo     = ASSET_UNIVERSE.get(sym, {})
        ratio     = uinfo.get("ratio", pos.get("conversion_ratio", 1.0))
        usd_sym   = uinfo.get("underlying", sym.replace(".BA", ""))
        price_ars = pos["current_price_ars"]

        # Obtener precio USD y metadatos (desde pre-fetch paralelo o con fallback)
        if market_data and sym in market_data:
            usd_price, info = market_data[sym]
        else:
            usd_price, info = get_usd_price_with_fallback(
                usd_sym, price_ars=price_ars, ratio=ratio, implied_ccl=median_ccl
            )

        val = calculate_fair_value_and_arbitrage(
            yf_info=info,
            price_ars=price_ars,
            conversion_ratio=ratio,
            median_market_ccl=median_ccl
        )

        implied_ccl = val.get("implied_ccl_ars") or median_ccl
        qty         = pos["open_qty"]
        cost_ars    = pos["open_cost_ars"]
        val_ars     = pos["current_value_ars"]

        # Shares subyacentes = CEDEARs / ratio
        underlying_shares = (qty / ratio) if ratio > 0 else qty

        # ── Precios por CEDEAR y por subyacente (Moneda dura USD histórica) ──
        cost_usd_ccl = float(pos.get("open_cost_usd", 0.0))
        if cost_usd_ccl <= 0 and cost_ars > 0 and implied_ccl > 0:
            cost_usd_ccl = cost_ars / implied_ccl

        ppc_cedear_usd     = float(pos.get("ppc_cedear_usd", 0.0)) or ((cost_usd_ccl / qty) if qty > 0 else 0.0)
        ppc_underlying_usd = float(pos.get("ppc_underlying_usd", 0.0)) or (ppc_cedear_usd * ratio)
        price_underlying_usd = usd_price  # precio en NYSE de 1 acción subyacente
        price_cedear_usd   = (usd_price / ratio) if (usd_price > 0 and ratio > 0) else ((price_ars / implied_ccl) if implied_ccl > 0 else 0.0)

        # ── Valor y costo en USD CCL ──
        val_usd_ccl  = (underlying_shares * usd_price) if usd_price > 0 else (val_ars / implied_ccl)

        # ── Valor y costo en USD Oficial ──
        # Costo histórico: reconstruir desde transacciones usando la tasa oficial de cada fecha
        cost_usd_oficial = 0.0
        for tx in all_transactions:
            if tx["symbol"] != sym or tx["transaction_type"].upper() != "BUY":
                continue
            rate_at_tx = get_oficial_rate_at_date(tx["trade_date"], oficial_history)
            cost_usd_oficial += (tx["quantity"] * tx["purchase_price"]) / rate_at_tx if rate_at_tx > 0 else 0.0

        # Ajustar por ventas parciales (simplificado: proporción de qty abierta)
        total_bought = sum(
            tx["quantity"] for tx in all_transactions
            if tx["symbol"] == sym and tx["transaction_type"].upper() == "BUY"
        )
        if total_bought > 0:
            open_ratio = qty / total_bought
            cost_usd_oficial *= open_ratio

        val_usd_oficial = (underlying_shares * usd_price) / (oficial_rate / implied_ccl) \
            if (usd_price > 0 and oficial_rate > 0) \
            else val_ars / oficial_rate if oficial_rate > 0 else 0.0

        # Simplificado: valor en USD oficial = ARS / tasa oficial
        val_usd_oficial = val_ars / oficial_rate if oficial_rate > 0 else 0.0

        pnl_usd_ccl     = val_usd_ccl - cost_usd_ccl
        pnl_pct_usd_ccl = ((val_usd_ccl / cost_usd_ccl) - 1.0) * 100.0 if cost_usd_ccl > 0 else 0.0
        pnl_usd_oficial = val_usd_oficial - cost_usd_oficial
        pnl_pct_usd_oficial = ((val_usd_oficial / cost_usd_oficial) - 1.0) * 100.0 if cost_usd_oficial > 0 else 0.0

        totals["cost_ars"]          += cost_ars
        totals["val_ars"]           += val_ars
        totals["cost_usd_ccl"]      += cost_usd_ccl
        totals["val_usd_ccl"]       += val_usd_ccl
        totals["cost_usd_oficial"]  += cost_usd_oficial
        totals["val_usd_oficial"]   += val_usd_oficial
        # Cambio del día (%) en vivo
        day_change_pct = 0.0
        if "regularMarketChangePercent" in info and info["regularMarketChangePercent"] is not None:
            day_change_pct = round(float(info["regularMarketChangePercent"]), 2)
        elif "previousClose" in info and info.get("previousClose", 0) > 0 and usd_price > 0:
            prev_c = float(info["previousClose"])
            day_change_pct = round(((usd_price - prev_c) / prev_c) * 100.0, 2)

        # Monto ganado/perdido hoy en ARS y USD
        denom_chg = 1.0 + (day_change_pct / 100.0)
        prev_val_ars_i = (val_ars / denom_chg) if denom_chg != 0 else val_ars
        day_chg_ars_i  = val_ars - prev_val_ars_i
        prev_val_usd_i = (val_usd_ccl / denom_chg) if denom_chg != 0 else val_usd_ccl
        day_chg_usd_i  = val_usd_ccl - prev_val_usd_i

        totals["day_change_ars"] += day_chg_ars_i
        totals["day_change_usd"] += day_chg_usd_i

        item = {
                **pos,
                "underlying_usd":       usd_sym,
                "conversion_ratio":     ratio,
                # Cantidades
                "underlying_shares":    round(underlying_shares, 6),
                # Precios por 1 CEDEAR nominal
                "ppc_cedear_usd":       round(ppc_cedear_usd, 4),
                "price_cedear_usd":     round(price_cedear_usd, 4),
                # Precios por 1 acción subyacente
                "ppc_underlying_usd":   round(ppc_underlying_usd, 2),
                "price_underlying_usd": round(price_underlying_usd, 2),
                # Current price USD (para compatibilidad frontend)
                "current_price_usd":        round(usd_price, 2),
                "day_change_pct":           day_change_pct,
                "day_change_ars":           round(day_chg_ars_i, 2),
                "day_change_usd":           round(day_chg_usd_i, 2),
                "ppc_usd":                  round(ppc_cedear_usd, 4),
                "ppc_usd_underlying":       round(ppc_underlying_usd, 2),
                "current_value_usd":        round(val_usd_ccl, 2),
                "cost_usd":                 round(cost_usd_ccl, 2),
                "unrealized_pnl_usd":       round(pnl_usd_ccl, 2),
                "unrealized_pct_usd":       round(pnl_pct_usd_ccl, 2),
                # USD CCL (Dólar Contado con Liqui)
                "current_value_usd_ccl":    round(val_usd_ccl, 2),
                "cost_usd_ccl":             round(cost_usd_ccl, 2),
                "unrealized_pnl_usd_ccl":   round(pnl_usd_ccl, 2),
                "unrealized_pct_usd_ccl":   round(pnl_pct_usd_ccl, 2),
                # USD Oficial
                "current_value_usd_oficial":  round(val_usd_oficial, 2),
                "cost_usd_oficial":           round(cost_usd_oficial, 2),
                "unrealized_pnl_usd_oficial": round(pnl_usd_oficial, 2),
                "unrealized_pct_usd_oficial": round(pnl_pct_usd_oficial, 2),
                # Realized PnL en posición
                "realized_pnl_usd":         round(float(pos.get("realized_pnl_usd", 0.0)), 2),
                "realized_pnl_ars":         round(float(pos.get("realized_pnl_ars", 0.0)), 2),
                # CCL
                "implied_ccl":              round(implied_ccl, 2),
                "ccl_spread_pct":           val.get("ccl_spread_vs_market_pct", 0.0),
                "cedear_arbitrage_status":  val.get("cedear_arbitrage_status", "PARIDAD NORMAL"),
                # Valuación
                "valuation_status":         val.get("valuation_status", "EN PRECIO JUSTO"),
                "composite_fair_value_usd": val.get("composite_fair_value_usd"),
                "upside_potential_pct":     val.get("upside_potential_pct", 0.0),
            }
        enriched.append(item)

    return enriched, totals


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
# ENDPOINT 0.1: Market Summary para Header (SPY, QQQ, Dólar Oficial BNA)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/market-summary")
def get_market_summary():
    """Retorna las cotizaciones del Header en tiempo real: SPY, QQQ y Dólar Oficial BNA."""
    cache_key = "market_summary_cache"
    cached = _MEMORY_GENERAL_CACHE.get(cache_key)
    if cached:
        return cached

    bna = get_bna_rates()
    dolar_bna_venta = float(bna.get("venta") or get_dolar_oficial_hoy() or 1020.5)

    spy_data = {"name": "SPY", "price": 585.20, "change_pct": "+0.38%", "is_pos": True}
    qqq_data = {"name": "QQQ", "price": 498.40, "change_pct": "+0.52%", "is_pos": True}

    try:
        spy_info = yf.Ticker("SPY").fast_info
        p = float(getattr(spy_info, "last_price", 0) or 0)
        prev = float(getattr(spy_info, "previous_close", 0) or 0)
        if p > 0 and prev > 0:
            chg = ((p - prev) / prev) * 100.0
            spy_data = {
                "name": "SPY",
                "price": round(p, 2),
                "change_pct": f"{'+' if chg >= 0 else ''}{round(chg, 2)}%",
                "is_pos": chg >= 0
            }
    except Exception:
        pass

    try:
        qqq_info = yf.Ticker("QQQ").fast_info
        p = float(getattr(qqq_info, "last_price", 0) or 0)
        prev = float(getattr(qqq_info, "previous_close", 0) or 0)
        if p > 0 and prev > 0:
            chg = ((p - prev) / prev) * 100.0
            qqq_data = {
                "name": "QQQ",
                "price": round(p, 2),
                "change_pct": f"{'+' if chg >= 0 else ''}{round(chg, 2)}%",
                "is_pos": chg >= 0
            }
    except Exception:
        pass

    res = {
        "oficial_bna": {
            "name": "Oficial BNA",
            "venta": dolar_bna_venta,
            "compra": float(bna.get("compra") or 0.0),
            "fecha": bna.get("fecha", ""),
        },
        "spy": spy_data,
        "qqq": qqq_data,
        "timestamp": datetime.now().isoformat()
    }
    _MEMORY_GENERAL_CACHE[cache_key] = res
    return res


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 1: Listado de Portafolios
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/portfolios")
def list_portfolios():
    """Lista los 2 portafolios disponibles con resumen rápido de transacciones."""
    meta = get_portfolios_meta()
    result = []
    for m in meta:
        pid = m["portfolio_id"]
        txs = get_transactions(pid)
        # Resumen rápido sin llamadas a yfinance
        buys  = [t for t in txs if t["transaction_type"].upper() == "BUY"]
        sells = [t for t in txs if t["transaction_type"].upper() == "SELL"]
        symbols = list({t["symbol"] for t in txs})
        result.append({
            "portfolio_id":     pid,
            "name":             m["name"],
            "created_at":       m["created_at"],
            "total_transactions": len(txs),
            "total_buys":       len(buys),
            "total_sells":      len(sells),
            "symbols":          symbols,
        })
    return {"portfolios": result}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 2: Portafolio Completo Bimoneda (ARS / USD_CCL / USD_OFICIAL)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/portfolio")
def get_portfolio(
    portfolio_id: str  = Query("portfolio_1", description="ID del portafolio"),
    refresh:      bool = Query(False,          description="Forzar actualización")
):
    cache_key = f"portfolio_{portfolio_id}"
    if not refresh:
        mem_cached = _MEMORY_PORTFOLIO_CACHE.get(cache_key)
        if mem_cached:
            return mem_cached

    # Obtener transacciones desde SQLite
    transactions = get_transactions(portfolio_id)
    if not transactions:
        # Si portfolio_1 y CSV existe, intentar re-sembrar
        if portfolio_id == "portfolio_1" and PORTFOLIO_CSV_PATH.exists():
            seeded = seed_portfolio_from_csv(portfolio_id)
            if seeded > 0:
                transactions = get_transactions(portfolio_id)

    if not transactions:
        empty_res = sanitize_for_json({
            "kpi": {}, "open_positions": [], "closed_positions": [],
            "anomalies": [], "transactions": [],
            "updated_at": datetime.now().isoformat()
        })
        _MEMORY_PORTFOLIO_CACHE[cache_key] = empty_res
        return empty_res

    # Parsear posiciones
    parsed    = parse_transactions_to_portfolio(transactions, refresh=refresh)
    open_pos  = parsed["open_positions"]
    closed_pos = parsed["closed_positions"]
    anomalies = parsed["anomalies"]

    # Pre-descarga concurrente ultra-rápida de mercado (yfinance)
    market_data = fetch_open_positions_market_data(open_pos)

    # Tipos de cambio (a partir de datos pre-descargados concurrentemente)
    median_ccl   = compute_median_ccl_from_market_data(open_pos, market_data)
    oficial_rate = get_dolar_oficial_hoy()
    try:
        oficial_history = get_dolar_oficial_history()
    except Exception:
        oficial_history = None

    # Enriquecer posiciones abiertas reutilizando datos de mercado pre-descargados
    enriched_open, totals = enrich_open_positions(
        open_pos, median_ccl, oficial_rate, oficial_history, transactions, market_data=market_data
    )

    # Totales y P&L base
    cost_ars        = totals["cost_ars"]
    val_ars         = totals["val_ars"]
    cost_usd_ccl    = totals["cost_usd_ccl"]
    val_usd_ccl     = totals["val_usd_ccl"]
    cost_usd_of     = totals["cost_usd_oficial"]
    val_usd_of      = totals["val_usd_oficial"]

    # P&L Realizado: sumar tanto posiciones 100% cerradas como ventas parciales en posiciones abiertas
    realized_pnl_ars = sum(p.get("realized_pnl_ars", 0.0) for p in closed_pos) + sum(p.get("realized_pnl_ars", 0.0) for p in enriched_open)
    realized_pnl_usd = sum(p.get("realized_pnl_usd", 0.0) for p in closed_pos) + sum(p.get("realized_pnl_usd", 0.0) for p in enriched_open)

    def pnl_pct(v, c):
        return round(((v / c) - 1.0) * 100.0, 2) if c > 0 else 0.0

    # Variación del día de la cartera total
    day_chg_ars = totals.get("day_change_ars", 0.0)
    day_chg_usd = totals.get("day_change_usd", 0.0)
    prev_total_ars = val_ars - day_chg_ars
    day_change_pct = round((day_chg_ars / prev_total_ars) * 100.0, 2) if prev_total_ars > 0 else 0.0

    # P&L ARS
    unrealized_pnl_ars = round(val_ars - cost_ars, 2)
    realized_pnl_ars   = round(realized_pnl_ars, 2)
    total_pnl_ars      = round(unrealized_pnl_ars + realized_pnl_ars, 2)
    total_ret_pct_ars  = round((total_pnl_ars / cost_ars) * 100.0, 2) if cost_ars > 0 else 0.0

    # P&L USD CCL (Moneda dura histórica sin distorsión cambiaria)
    unrealized_pnl_usd = round(val_usd_ccl - cost_usd_ccl, 2)
    realized_pnl_usd   = round(realized_pnl_usd, 2)
    total_pnl_usd      = round(unrealized_pnl_usd + realized_pnl_usd, 2)
    total_ret_pct_usd  = round((total_pnl_usd / cost_usd_ccl) * 100.0, 2) if cost_usd_ccl > 0 else 0.0

    # Enriquecer posiciones cerradas con P&L en USD CCL histórico
    for cp in closed_pos:
        cp["realized_pnl_usd_ccl"] = round(cp.get("realized_pnl_usd", 0.0), 2)
        cp["realized_pnl_usd"]     = round(cp.get("realized_pnl_usd", 0.0), 2)

    kpi = {
        # Variación del día de la cartera entera
        "day_change_ars":            round(day_chg_ars, 2),
        "day_change_usd":            round(day_chg_usd, 2),
        "day_change_pct":            round(day_change_pct, 2),

        # ARS ($)
        "total_value_ars":           round(val_ars, 2),
        "total_cost_ars":            round(cost_ars, 2),
        "unrealized_pnl_ars":        unrealized_pnl_ars,
        "unrealized_pct_ars":        pnl_pct(val_ars, cost_ars),
        "realized_pnl_ars":          realized_pnl_ars,
        "total_pnl_ars":             total_pnl_ars,
        "total_return_pct_ars":      total_ret_pct_ars,

        # Dólar Contado con Liqui (USD CCL)
        "total_value_usd_ccl":       round(val_usd_ccl, 2),
        "total_cost_usd_ccl":        round(cost_usd_ccl, 2),
        "unrealized_pnl_usd_ccl":    unrealized_pnl_usd,
        "unrealized_pct_usd_ccl":    pnl_pct(val_usd_ccl, cost_usd_ccl),
        "realized_pnl_usd_ccl":      realized_pnl_usd,
        "total_pnl_usd_ccl":         total_pnl_usd,
        "total_return_pct_usd_ccl":  total_ret_pct_usd,

        # Compatibilidad frontend estándar (USD -> CCL)
        "total_value_usd":           round(val_usd_ccl, 2),
        "total_cost_usd":            round(cost_usd_ccl, 2),
        "unrealized_pnl_usd":        unrealized_pnl_usd,
        "unrealized_pct_usd":        pnl_pct(val_usd_ccl, cost_usd_ccl),
        "realized_pnl_usd":          realized_pnl_usd,
        "total_pnl_usd":             total_pnl_usd,
        "total_return_pct_usd":      total_ret_pct_usd,

        # Cotizaciones & Referencias
        "median_ccl":                round(median_ccl, 2),
        "dolar_oficial":             round(oficial_rate, 2),
        "dolar_oficial_bna":         round(oficial_rate, 2),
        "bna_rates":                 get_bna_rates(),

        # Monedas canónicas para operar CEDEARs: ARS y USD (CCL)
        "currency_labels": {
            "ARS": "ARS",
            "USD": "USD ($ CCL)",
            "USD_CCL": "Dólar Contado con Liqui",
            "USD_OFICIAL": "Dólar Oficial",
        },
        "supported_currencies": [
            {"id": "ARS", "label": "ARS ($)", "symbol": "$ ARS"},
            {"id": "USD", "alias": "USD_CCL", "label": "USD ($ CCL)", "symbol": "USD CCL", "rate": round(median_ccl, 2)},
        ],
        # Conteos
        "open_count":      len(enriched_open),
        "closed_count":    len(closed_pos),
        "anomalies_count": len(anomalies),
    }

    response_data = {
        "portfolio_id":    portfolio_id,
        "kpi":             kpi,
        "open_positions":  enriched_open,
        "closed_positions": closed_pos,
        "anomalies":       anomalies,
        "transactions":    transactions,  # lista completa para auditoría
        "updated_at":      datetime.now().isoformat()
    }

    sanitized = sanitize_for_json(response_data)
    _MEMORY_PORTFOLIO_CACHE[cache_key] = sanitized
    set_cached(cache_key, sanitized, ttl_seconds=900)
    return sanitized


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 3: Agregar Transacción Manual
# ═══════════════════════════════════════════════════════════════════════════════
@app.post("/api/portfolio/transaction")
def create_transaction(tx: TransactionCreate):
    """Agrega una transacción BUY/SELL manual y recalcula el portafolio."""
    if tx.transaction_type.upper() not in ("BUY", "SELL"):
        raise HTTPException(400, "transaction_type debe ser BUY o SELL.")
    if tx.quantity <= 0 or tx.purchase_price <= 0:
        raise HTTPException(400, "quantity y purchase_price deben ser > 0.")

    try:
        new_tx = add_transaction(
            portfolio_id=tx.portfolio_id,
            symbol=tx.symbol,
            trade_date=tx.trade_date,
            transaction_type=tx.transaction_type.upper(),
            quantity=tx.quantity,
            purchase_price=tx.purchase_price,
            commission=tx.commission,
            comment=tx.comment,
            source="manual"
        )
    except RuntimeError as e:
        raise HTTPException(500, str(e))

    # Invalidar caché en memoria y persistente del portafolio
    _MEMORY_PORTFOLIO_CACHE.clear()
    clear_cache(f"portfolio_{tx.portfolio_id}")
    return {"ok": True, "transaction": new_tx}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 4: Eliminar Transacción
# ═══════════════════════════════════════════════════════════════════════════════
@app.delete("/api/portfolio/transaction/{tx_id}")
def remove_transaction(tx_id: int, portfolio_id: str = Query("portfolio_1")):
    """Elimina una transacción manual por ID y recalcula el portafolio."""
    try:
        ok = delete_transaction(tx_id)
    except RuntimeError as e:
        raise HTTPException(500, str(e))
    if not ok:
        raise HTTPException(404, f"Transacción {tx_id} no encontrada.")

    _MEMORY_PORTFOLIO_CACHE.clear()
    clear_cache(f"portfolio_{portfolio_id}")
    return {"ok": True, "deleted_id": tx_id}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 5: Upload CSV al Portafolio
# ═══════════════════════════════════════════════════════════════════════════════
@app.post("/api/portfolio/upload")
async def upload_portfolio_csv(
    file:         UploadFile = File(...),
    portfolio_id: str  = Query("portfolio_1"),
    mode:         str  = Query("replace", description="replace | append")
):
    """
    Sube un CSV de Yahoo Finance al portafolio indicado.
    mode=replace: borra las transacciones CSV existentes del portafolio y las reemplaza.
    mode=append:  agrega las transacciones del CSV a las existentes.
    """
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(400, "El archivo debe ser .csv")

    content = await file.read()
    text    = content.decode("utf-8-sig", errors="replace")

    # Si es portfolio_1, guardar también en data/portfolio.csv para compatibilidad
    if portfolio_id == "portfolio_1":
        with open(PORTFOLIO_CSV_PATH, "w", encoding="utf-8", newline="") as f:
            f.write(text)

    # Parsear CSV en memoria
    reader = csv.DictReader(io.StringIO(text))
    rows   = list(reader)

    if not rows:
        raise HTTPException(400, "El CSV está vacío o no tiene encabezados válidos.")

    # Si mode=replace, eliminar transacciones CSV previas del portafolio
    if mode == "replace":
        db = SessionLocal()
        try:
            db.query(PortfolioTransaction).filter(
                PortfolioTransaction.portfolio_id == portfolio_id,
                PortfolioTransaction.source == "csv"
            ).delete(synchronize_session=False)
            db.commit()
        finally:
            db.close()

    # Insertar filas del CSV
    inserted = 0
    now_iso  = datetime.now().isoformat()
    db = SessionLocal()
    try:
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

    _MEMORY_PORTFOLIO_CACHE.clear()
    clear_cache(f"portfolio_{portfolio_id}")
    return {
        "ok": True, "portfolio_id": portfolio_id,
        "mode": mode, "rows_inserted": inserted
    }


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 6: Actualizar Nombre del Portafolio
# ═══════════════════════════════════════════════════════════════════════════════
@app.patch("/api/portfolios/{portfolio_id}/name")
def rename_portfolio(portfolio_id: str, body: PortfolioNameUpdate):
    ok = update_portfolio_name(portfolio_id, body.name)
    if not ok:
        raise HTTPException(404, f"Portafolio {portfolio_id} no encontrado.")
    return {"ok": True, "portfolio_id": portfolio_id, "name": body.name}


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 7: Performance TWR
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/portfolio/performance")
def get_performance(
    portfolio_id: str = Query("portfolio_1"),
    period:       str = Query("YTD",      description="1D|1M|6M|YTD|1Y|ALL"),
    currency:     str = Query("ARS",      description="ARS|USD_CCL|USD_OFICIAL"),
    refresh:      bool = Query(False)
):
    """Retorna la serie diaria TWR y KPIs de performance del portafolio."""
    cache_key = f"perf_{portfolio_id}_{period}_{currency}"
    if not refresh:
        mem_cached = _MEMORY_GENERAL_CACHE.get(cache_key)
        if mem_cached:
            return mem_cached
        cached = get_cached(cache_key)
        if cached:
            _MEMORY_GENERAL_CACHE[cache_key] = cached
            return cached

    transactions = get_transactions(portfolio_id)
    if not transactions:
        return sanitize_for_json({
            "period": period, "currency": currency,
            "period_return_pct": 0.0, "period_pnl_amount": 0.0,
            "benchmark_return_pct": None, "alpha_pct": None,
            "series": [], "computed_at": datetime.now().isoformat()
        })

    # Calcular CCL mediana vigente
    try:
        parsed     = parse_transactions_to_portfolio(transactions)
        median_ccl = compute_median_ccl_from_positions(parsed["open_positions"])
    except Exception:
        median_ccl = 1615.0

    try:
        result = compute_portfolio_performance(
            transactions=transactions,
            asset_universe=ASSET_UNIVERSE,
            period=period,
            currency=currency,
            median_ccl=median_ccl,
        )
    except Exception as e:
        raise HTTPException(500, f"Error calculando performance: {e}")

    sanitized = sanitize_for_json(result)
    _MEMORY_GENERAL_CACHE[cache_key] = sanitized
    set_cached(cache_key, sanitized, ttl_seconds=900)
    return sanitized


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 8: Screener & Ranking 50/50 (32 activos)
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/screener")
def get_screener(refresh: bool = Query(False)):
    cache_key = "screener_data"
    if not refresh:
        cached = get_cached(cache_key)
        if cached:
            return cached

    median_ccl = 1615.0
    try:
        txs    = get_transactions("portfolio_1")
        parsed = parse_transactions_to_portfolio(txs)
        median_ccl = compute_median_ccl_from_positions(parsed["open_positions"])
    except Exception:
        pass

    results = []
    for sym_ba, meta in ASSET_UNIVERSE.items():
        usd_sym = meta.get("underlying")
        if not usd_sym:
            continue

        ratio  = meta.get("ratio", 1.0)
        sector = meta.get("sector", "Other")

        usd_price, info = get_usd_price_with_fallback(usd_sym, implied_ccl=median_ccl)
        ars_price = (usd_price * median_ccl / ratio) if (usd_price > 0 and ratio > 0) else None

        val = calculate_fair_value_and_arbitrage(
            yf_info=info, price_ars=ars_price,
            conversion_ratio=ratio, median_market_ccl=median_ccl
        )
        score_res = compute_hybrid_score(
            ticker_ba=sym_ba, ticker_usd=usd_sym, yf_info=info,
            valuation=val, median_ccl=median_ccl, price_ars=ars_price, ratio=ratio
        )

        day_change = round(float(info.get("regularMarketChangePercent", 0) or 0), 2)
        results.append({
            "ticker_ba":           sym_ba,
            "ticker_usd":          usd_sym,
            "company_name":        meta.get("company_name", info.get("longName", usd_sym)),
            "sector":              sector,
            "region":              meta.get("region", "EE.UU."),
            "day_change_pct":      day_change,
            "price_usd":           round(usd_price, 2),
            "ratio":               ratio,
            "ws_target_mean":      val.get("ws_target_mean_usd"),
            "math_intrinsic":      val.get("math_intrinsic_usd"),
            "composite_fair_value": val.get("composite_fair_value_usd"),
            "upside_pct":          val.get("upside_potential_pct", 0.0),
            "margin_of_safety_pct": val.get("margin_of_safety_pct", 0.0),
            "drawdown_52w_pct":    val.get("drawdown_52w_pct", 0.0),
            "valuation_status":    val.get("valuation_status", "EN PRECIO JUSTO"),
            "ccl_spread_pct":      val.get("ccl_spread_vs_market_pct", 0.0),
            "cedear_arbitrage_status": val.get("cedear_arbitrage_status", "PARIDAD NORMAL"),
            "hybrid_score":        score_res.get("hybrid_score", 0.0),
            "fundamental_pts":     score_res.get("fundamental_pts", 0.0),
            "technical_pts":       score_res.get("technical_pts", 0.0),
            "signal":              score_res.get("signal", "MANTENER"),
            "superinvestors":      meta.get("superinvestors", []),
        })

    results.sort(key=lambda x: x["hybrid_score"], reverse=True)

    payload = {
        "total_assets": len(results),
        "median_ccl":   round(median_ccl, 2),
        "top_20":       results[:20],
        "assets":       results,
        "updated_at":   datetime.now().isoformat()
    }
    sanitized = sanitize_for_json(payload)
    set_cached(cache_key, sanitized, ttl_seconds=900)
    return sanitized


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 8.1: Búsqueda Dinámica de CEDEARs
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/screener/search")
def search_screener(q: str = Query(..., description="Ticker o nombre de activo")):
    clean_q = q.upper().strip()
    if not clean_q:
        raise HTTPException(400, "Query no puede estar vacío.")

    from cedear_catalog import lookup_cedear
    found = lookup_cedear(clean_q)

    if found:
        sym_ba  = found["ticker_ba"]
        usd_sym = found.get("underlying") or clean_q.replace(".BA", "")
        ratio   = found.get("ratio", 1.0)
        sector  = found.get("sector", "Other")
        region  = found.get("region", "Emergentes / Global")
        name    = found.get("name", sym_ba)
    else:
        usd_sym = clean_q.replace(".BA", "")
        sym_ba  = f"{usd_sym}.BA"
        ratio   = 1.0
        sector  = "General"
        region  = "Global"
        name    = usd_sym

    median_ccl = 1615.0
    usd_price, info = get_usd_price_with_fallback(usd_sym, implied_ccl=median_ccl)
    if usd_price <= 0 and not info:
        raise HTTPException(404, f"No se encontraron datos para el activo {q}")

    ars_price = (usd_price * median_ccl / ratio) if (usd_price > 0 and ratio > 0) else None

    val = calculate_fair_value_and_arbitrage(
        yf_info=info, price_ars=ars_price,
        conversion_ratio=ratio, median_market_ccl=median_ccl
    )
    score_res = compute_hybrid_score(
        ticker_ba=sym_ba, ticker_usd=usd_sym, yf_info=info,
        valuation=val, median_ccl=median_ccl, price_ars=ars_price, ratio=ratio
    )
    day_change = round(float(info.get("regularMarketChangePercent", 0) or 0), 2)

    item = {
        "ticker_ba":           sym_ba,
        "ticker_usd":          usd_sym,
        "company_name":        info.get("longName", name),
        "sector":              info.get("sector", sector),
        "region":              region,
        "price_usd":           round(usd_price, 2),
        "day_change_pct":      day_change,
        "ratio":               ratio,
        "ws_target_mean":      val.get("ws_target_mean_usd"),
        "math_intrinsic":      val.get("math_intrinsic_usd"),
        "composite_fair_value": val.get("composite_fair_value_usd"),
        "upside_pct":          val.get("upside_potential_pct", 0.0),
        "margin_of_safety_pct": val.get("margin_of_safety_pct", 0.0),
        "drawdown_52w_pct":    val.get("drawdown_52w_pct", 0.0),
        "valuation_status":    val.get("valuation_status", "EN PRECIO JUSTO"),
        "ccl_spread_pct":      val.get("ccl_spread_vs_market_pct", 0.0),
        "cedear_arbitrage_status": val.get("cedear_arbitrage_status", "PARIDAD NORMAL"),
        "hybrid_score":        score_res.get("hybrid_score", 0.0),
        "fundamental_pts":     score_res.get("fundamental_pts", 0.0),
        "technical_pts":       score_res.get("technical_pts", 0.0),
        "signal":              score_res.get("signal", "MANTENER"),
        "superinvestors":      [],
    }
    return sanitize_for_json({"asset": item})


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 9: Deep Dive Activo 360°
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/asset/{ticker}")
def get_asset_detail(
    ticker: str,
    period: str = Query("5y", description="Rango temporal (1mo, 6mo, 1y, 5y, max)"),
    interval: str = Query("1d", description="Intervalo (1d, 1wk)"),
    refresh: bool = Query(False)
):
    clean_ticker = ticker.upper().strip()
    cache_key    = f"asset_360_{clean_ticker}_{period}_{interval}"

    if not refresh:
        cached = get_cached(cache_key)
        if cached:
            return cached

    ba_ticker  = clean_ticker if clean_ticker.endswith(".BA") else f"{clean_ticker}.BA"
    usd_ticker = clean_ticker.replace(".BA", "")

    if ba_ticker not in ASSET_UNIVERSE:
        from cedear_catalog import lookup_cedear
        c_found = lookup_cedear(clean_ticker)
        if c_found:
            ASSET_UNIVERSE[ba_ticker] = {
                "underlying": c_found.get("underlying", usd_ticker),
                "ratio": c_found.get("ratio", 1.0),
                "type": c_found.get("type", "CEDEAR"),
                "sector": c_found.get("sector", "General"),
                "region": c_found.get("region", "Global"),
                "superinvestors": []
            }
        else:
            ASSET_UNIVERSE[ba_ticker] = {
                "underlying": usd_ticker, "ratio": 1.0,
                "type": "CEDEAR", "sector": "General", "superinvestors": []
            }

    a360 = get_asset_360(ba_ticker, period=period, interval=interval)
    if "error" in a360:
        raise HTTPException(404, a360["error"])

    usd_price, info = get_usd_price_with_fallback(a360["usd_ticker"])
    median_ccl = 1615.0
    val = calculate_fair_value_and_arbitrage(
        yf_info=info, price_ars=None,
        conversion_ratio=ASSET_UNIVERSE.get(ba_ticker, {}).get("ratio", 1.0),
        median_market_ccl=median_ccl
    )
    score_res = compute_hybrid_score(
        ticker_ba=ba_ticker, ticker_usd=a360["usd_ticker"],
        yf_info=info, valuation=val, median_ccl=median_ccl,
        ratio=ASSET_UNIVERSE.get(ba_ticker, {}).get("ratio", 1.0)
    )
    swing_res = scan_swing_setups(a360["usd_ticker"])

    combined = {
        **a360,
        "valuation": val,
        "score":     score_res,
        "swing": {
            "longs":  swing_res.get("longs", []),
            "shorts": swing_res.get("shorts", []),
            "smc":    swing_res.get("smc", {}),
        },
        "updated_at": datetime.now().isoformat()
    }

    sanitized = sanitize_for_json(combined)
    set_cached(cache_key, sanitized, ttl_seconds=900)
    return sanitized


# ═══════════════════════════════════════════════════════════════════════════════
# ENDPOINT 10: Scanner de Swing Trading SMC LONG/SHORT
# ═══════════════════════════════════════════════════════════════════════════════
@app.get("/api/swing")
def get_swing_scanner(refresh: bool = Query(False)):
    cache_key = "swing_scanner_data"
    if not refresh:
        cached = get_cached(cache_key)
        if cached:
            return cached

    all_longs, all_shorts = [], []
    scanned = 0

    for sym_ba, meta in ASSET_UNIVERSE.items():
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

    payload = {
        "scanned_assets":    scanned,
        "total_longs":       len(all_longs),
        "total_shorts":      len(all_shorts),
        "long_opportunities":  all_longs,
        "short_opportunities": all_shorts,
        "updated_at":        datetime.now().isoformat()
    }
    sanitized = sanitize_for_json(payload)
    set_cached(cache_key, sanitized, ttl_seconds=900)
    return sanitized


# ═══════════════════════════════════════════════════════════════════════════════
# SERVIR FRONTEND ESTÁTICO COMPILADO (PWA / SPA FALLBACK) PARA RENDER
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

