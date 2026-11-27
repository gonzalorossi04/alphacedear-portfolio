# -*- coding: utf-8 -*-
"""
performance_engine.py — AlphaCEDEAR Pro Terminal
Motor Cuantitativo de Performance Histórica (TWR Puro - Zero Dividends):
  - Retorno ponderado en el tiempo (Time-Weighted Return - TWR) sin distorsión por dividendos ni flujos de caja.
  - Descarga directa y ultra-rápida vía Yahoo Finance v8 JSON API (Zero Rate-Limit, Zero Crumb Error).
  - Motor invisible de Dólar CCL Diario desde PostgreSQL/SQLite (daily_fx_rates) con backfill histórico.
  - Períodos soportados de forma limpia y exclusiva: YTD, ALL, CUSTOM (start_date / end_date).
  - Empalme en tiempo real (<5ms) del punto de hoy usando precios e índices en RAM.
  - Años dinámicos (available_years) basados estrictamente en las transacciones de la cartera solicitada.
  - Doble Benchmark: S&P 500 (SPY) y Nasdaq 100 (QQQ) con cálculo de Alphas (alpha_sp500, alpha_nasdaq).
  - Retornos mensuales estructurados: { "year": 2026, "month": "Ene", "portfolio": 4.2, "sp500": 1.6, "nasdaq": 2.3 }.
"""

import asyncio
from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional
import numpy as np
import pandas as pd

from bna_exchange import get_dolar_oficial_hoy
from live_market_engine import fetch_yahoo_v8_history, get_art_now
from core_backend_init import resolve_asset_info

CANONICAL_CURRENCIES = ("ARS", "Dólar Oficial", "Dólar Contado con Liqui")

CURRENCY_NORM_MAP = {
    "ARS": "ARS",
    "PESOS": "ARS",
    "DÓLAR OFICIAL": "Dólar Oficial",
    "DOLAR OFICIAL": "Dólar Oficial",
    "USD_OFICIAL": "Dólar Oficial",
    "OFICIAL": "Dólar Oficial",
    "DÓLAR CONTADO CON LIQUI": "Dólar Contado con Liqui",
    "DOLAR CONTADO CON LIQUI": "Dólar Contado con Liqui",
    "CONTADO CON LIQUI": "Dólar Contado con Liqui",
    "LIQUI": "Dólar Contado con Liqui",
    "USD_CCL": "Dólar Contado con Liqui",
    "CCL": "Dólar Contado con Liqui",
    "USD": "Dólar Contado con Liqui",
}

VALID_PERIODS = {"YTD", "ALL", "CUSTOM"}
MONTH_NAMES_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]


def normalize_currency_label(currency: str) -> str:
    cleaned = str(currency).strip().upper()
    if cleaned in CURRENCY_NORM_MAP:
        return CURRENCY_NORM_MAP[cleaned]
    for k, v in CURRENCY_NORM_MAP.items():
        if k in cleaned:
            return v
    return "ARS"


def _clean_series(s: pd.Series, full_range: pd.DatetimeIndex) -> pd.Series:
    """Normaliza índice temporal eliminando timezone y reindexando a full_range con ffill/bfill."""
    if s.empty:
        return pd.Series(0.0, index=full_range)
    s = s.copy()
    idx = pd.to_datetime(s.index)
    if hasattr(idx, "tz") and idx.tz is not None:
        idx = idx.tz_localize(None)
    s.index = idx.normalize()
    s = s[~s.index.duplicated(keep="last")]
    return s.reindex(full_range).ffill().bfill()


def _lookup_uinfo(sym: str, asset_universe: Dict[str, Any]) -> Dict[str, Any]:
    if sym in asset_universe:
        return asset_universe[sym]
    return resolve_asset_info(sym)


async def compute_portfolio_performance(
    transactions: List[Dict],
    asset_universe: Dict,
    period: str = "YTD",
    currency: str = "ARS",
    median_ccl: float = 1615.0,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Any]:
    canonical_currency = normalize_currency_label(currency)
    period_upper = str(period).strip().upper()

    # Normalizar períodos legacy (1D, 1M, 6M, 1Y -> YTD o ALL)
    if period_upper not in VALID_PERIODS:
        if period_upper in ("1D", "1M", "3M", "6M"):
            period_upper = "YTD"
        elif period_upper in ("1Y", "ALL"):
            period_upper = "ALL"
        else:
            period_upper = "YTD"

    if not transactions:
        return _empty_result(period_upper, currency, canonical_currency)

    # ── 1. Parsear transacciones y extraer años dinámicos ────────────────────────
    tx_df = pd.DataFrame(transactions)
    tx_df["date"] = pd.to_datetime(tx_df["trade_date"].astype(str).str[:8], format="%Y%m%d", errors="coerce")
    tx_df = tx_df.dropna(subset=["date"])

    if tx_df.empty:
        return _empty_result(period_upper, currency, canonical_currency)

    # Años dinámicos con transacciones reales de este portfolio específico
    available_years = sorted(list(set(tx_df["date"].dt.year.dropna().astype(int))), reverse=True)
    if not available_years:
        available_years = [get_art_now().year]

    tx_df["qty_signed"] = tx_df.apply(
        lambda r: r["quantity"] if str(r["transaction_type"]).upper() == "BUY" else -r["quantity"],
        axis=1
    )

    first_date = tx_df["date"].min().to_pydatetime()
    today = get_art_now().replace(tzinfo=None)

    # Rango de fechas según período exclusivo (YTD, ALL, CUSTOM)
    if period_upper == "YTD":
        period_start_dt = datetime(today.year, 1, 1)
        period_end_dt   = today
    elif period_upper == "ALL":
        period_start_dt = first_date
        period_end_dt   = today
    elif period_upper == "CUSTOM":
        try:
            period_start_dt = pd.to_datetime(start_date).to_pydatetime() if start_date else first_date
        except Exception:
            period_start_dt = first_date
        try:
            period_end_dt = pd.to_datetime(end_date).to_pydatetime() if end_date else today
        except Exception:
            period_end_dt = today
    else:
        period_start_dt = datetime(today.year, 1, 1)
        period_end_dt   = today

    full_range = pd.date_range(start=first_date, end=today, freq="B").normalize()
    if len(full_range) == 0:
        full_range = pd.date_range(start=today - timedelta(days=5), end=today, freq="B").normalize()

    # ── 2. Descarga rápida vía Yahoo Finance v8 JSON API + Motor CCL Diario ────
    valid_symbols = [
        sym for sym in tx_df["symbol"].unique()
        if _lookup_uinfo(sym, asset_universe).get("underlying")
    ]
    usd_symbols = list({_lookup_uinfo(s, asset_universe)["underlying"] for s in valid_symbols if _lookup_uinfo(s, asset_universe).get("underlying")})

    aligned_usd: Dict[str, pd.Series] = {}
    aligned_spy: Optional[pd.Series] = None
    aligned_qqq: Optional[pd.Series] = None
    raw_oficial_s: pd.Series = pd.Series(dtype=float)
    raw_ggal_usd: pd.Series = pd.Series(dtype=float)
    raw_ggal_ba: pd.Series = pd.Series(dtype=float)

    download_list = list(set(usd_symbols + ["SPY", "QQQ", "ARS=X", "GGAL", "GGAL.BA"]))
    p1 = int((first_date - timedelta(days=15)).timestamp())
    p2 = int((today + timedelta(days=2)).timestamp())

    try:
        tasks = [
            fetch_yahoo_v8_history(sym, interval="1d", period1=p1, period2=p2)
            for sym in download_list
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        for sym, res in zip(download_list, results):
            if isinstance(res, dict) and res.get("dates") and res.get("closes"):
                dates = pd.to_datetime(res["dates"])
                s = pd.Series(res["closes"], index=dates)
                if sym == "SPY":
                    aligned_spy = _clean_series(s, full_range)
                elif sym == "QQQ":
                    aligned_qqq = _clean_series(s, full_range)
                elif sym == "ARS=X":
                    raw_oficial_s = s[~s.index.duplicated(keep="last")]
                elif sym == "GGAL":
                    raw_ggal_usd = s[~s.index.duplicated(keep="last")]
                elif sym == "GGAL.BA":
                    raw_ggal_ba = s[~s.index.duplicated(keep="last")]
                else:
                    aligned_usd[sym] = _clean_series(s, full_range)
                if sym == "GGAL" and "GGAL" in usd_symbols:
                    aligned_usd["GGAL"] = _clean_series(s, full_range)
    except Exception:
        pass

    oficial_hoy = get_dolar_oficial_hoy()

    # Construir serie diaria de CCL y Oficial integrando la tabla daily_fx_rates (PostgreSQL/SQLite)
    try:
        from database import get_daily_fx_rates_map, bulk_upsert_daily_fx_rates
        db_fx_map = await asyncio.to_thread(
            get_daily_fx_rates_map,
            first_date.strftime("%Y-%m-%d"),
            today.strftime("%Y-%m-%d"),
        )
    except Exception:
        db_fx_map = {}

    if not raw_ggal_usd.empty and not raw_ggal_ba.empty:
        common_idx = raw_ggal_ba.index.intersection(raw_ggal_usd.index)
        raw_ccl_s = (raw_ggal_ba.loc[common_idx] * 10.0 / raw_ggal_usd.loc[common_idx]).dropna()
    else:
        raw_ccl_s = pd.Series(dtype=float)

    fx_backfill_records: List[Dict[str, Any]] = []
    for dt_idx, ccl_v in raw_ccl_s.items():
        d_key = dt_idx.strftime("%Y-%m-%d")
        if d_key not in db_fx_map and ccl_v > 0:
            ofi_v = float(raw_oficial_s.loc[dt_idx]) if dt_idx in raw_oficial_s.index else None
            fx_backfill_records.append({"date": d_key, "ccl": float(ccl_v), "oficial": ofi_v})

    for d_key, fx_vals in db_fx_map.items():
        ts_k = pd.Timestamp(d_key)
        if fx_vals.get("ccl", 0) > 0:
            raw_ccl_s.loc[ts_k] = float(fx_vals["ccl"])
        if fx_vals.get("oficial", 0) > 0:
            raw_oficial_s.loc[ts_k] = float(fx_vals["oficial"])

    if fx_backfill_records:
        try:
            await asyncio.to_thread(bulk_upsert_daily_fx_rates, fx_backfill_records)
        except Exception:
            pass

    aligned_ccl = _clean_series(raw_ccl_s, full_range) if not raw_ccl_s.empty else pd.Series(median_ccl, index=full_range)
    aligned_oficial = _clean_series(raw_oficial_s, full_range) if not raw_oficial_s.empty else pd.Series(oficial_hoy, index=full_range)

    def _ccl_on(ts_val: pd.Timestamp) -> float:
        ts_n = ts_val.normalize()
        if ts_n in aligned_ccl.index:
            v = float(aligned_ccl.loc[ts_n])
            if v > 0:
                return v
        idx_le = aligned_ccl.index[aligned_ccl.index <= ts_n]
        if len(idx_le) > 0:
            v = float(aligned_ccl.loc[idx_le[-1]])
            if v > 0:
                return v
        return median_ccl if median_ccl > 0 else 1615.0

    def _oficial_on(ts_val: pd.Timestamp) -> float:
        ts_n = ts_val.normalize()
        if ts_n in aligned_oficial.index:
            v = float(aligned_oficial.loc[ts_n])
            if v > 0:
                return v
        idx_le = aligned_oficial.index[aligned_oficial.index <= ts_n]
        if len(idx_le) > 0:
            v = float(aligned_oficial.loc[idx_le[-1]])
            if v > 0:
                return v
        return oficial_hoy if oficial_hoy > 0 else 1535.0

    # Pre-calcular costo histórico en USD CCL y USD Oficial de cada transacción usando el FX de su fecha
    tx_df["tx_ccl"] = tx_df["date"].apply(_ccl_on)
    tx_df["tx_oficial"] = tx_df["date"].apply(_oficial_on)

    # ── 3. Flujos de caja y serie diaria de valor ─────────────────────────────
    portfolio_values: List[float] = []
    invested_capitals: List[float] = []
    daily_dates: List[str] = []
    cashflow_map: Dict[str, float] = {}

    for _, row in tx_df.iterrows():
        d_str = row["date"].strftime("%Y-%m-%d")
        sym   = row["symbol"]
        qty   = float(row["quantity"])
        p_ars = float(row["purchase_price"])
        cost_ars = qty * p_ars
        tx_type = str(row["transaction_type"]).upper()
        day_ccl = float(row["tx_ccl"])
        day_ofi = float(row["tx_oficial"])

        if canonical_currency == "ARS":
            amount = cost_ars
        elif canonical_currency == "Dólar Contado con Liqui":
            uinfo = _lookup_uinfo(sym, asset_universe)
            ratio = float(uinfo.get("ratio", 1.0))
            usd_sym = uinfo.get("underlying")
            if usd_sym and usd_sym in aligned_usd:
                d_norm = row["date"].normalize()
                idx_le = aligned_usd[usd_sym].index[aligned_usd[usd_sym].index <= d_norm]
                p_u = float(aligned_usd[usd_sym].loc[idx_le[-1]]) if len(idx_le) > 0 else float(aligned_usd[usd_sym].iloc[0])
                amount = (qty / ratio) * p_u if (p_u > 0 and ratio > 0) else (cost_ars / day_ccl if day_ccl > 0 else 0.0)
            else:
                amount = cost_ars / day_ccl if day_ccl > 0 else 0.0
        elif canonical_currency == "Dólar Oficial":
            amount = cost_ars / day_ofi if day_ofi > 0 else 0.0
        else:
            amount = cost_ars

        sign = 1.0 if tx_type == "BUY" else -1.0
        cashflow_map[d_str] = cashflow_map.get(d_str, 0.0) + sign * amount

    # Reconstrucción diaria de holdings y valor de cartera con FX histórico diario
    for d in full_range:
        d_str = d.strftime("%Y-%m-%d")
        daily_dates.append(d_str)

        day_tx = tx_df[tx_df["date"] <= d]
        holdings: Dict[str, float] = {}
        last_price_ars_map: Dict[str, float] = {}
        for sym, grp in day_tx.groupby("symbol"):
            net = grp["qty_signed"].sum()
            if net > 1e-5:
                holdings[sym] = net
                last_price_ars_map[sym] = float(grp.iloc[-1]["purchase_price"])

        if not holdings:
            portfolio_values.append(0.0)
            invested_capitals.append(0.0)
            continue

        day_ccl = _ccl_on(d)
        day_ofi = _oficial_on(d)
        port_val = 0.0

        for sym, net_qty in holdings.items():
            uinfo = _lookup_uinfo(sym, asset_universe)
            ratio = float(uinfo.get("ratio", 1.0))
            usd_sym = uinfo.get("underlying")

            if usd_sym and usd_sym in aligned_usd:
                p_usd = float(aligned_usd[usd_sym].get(d, 0.0))
            else:
                p_usd = 0.0

            underlying_qty = (net_qty / ratio) if ratio > 0 else net_qty

            if canonical_currency == "ARS":
                if p_usd > 0 and ratio > 0:
                    p_ars = p_usd * day_ccl / ratio
                else:
                    p_ars = last_price_ars_map.get(sym, 0.0)
                port_val += net_qty * p_ars

            elif canonical_currency == "Dólar Contado con Liqui":
                if p_usd > 0:
                    port_val += underlying_qty * p_usd
                else:
                    p_ars = last_price_ars_map.get(sym, 0.0)
                    port_val += (net_qty * p_ars) / day_ccl if day_ccl > 0 else 0.0

            elif canonical_currency == "Dólar Oficial":
                if p_usd > 0 and ratio > 0:
                    p_ars = p_usd * day_ccl / ratio
                else:
                    p_ars = last_price_ars_map.get(sym, 0.0)
                port_val += (net_qty * p_ars) / day_ofi if day_ofi > 0 else 0.0

        # Capital invertido neto acumulado usando el tipo de cambio histórico de cada operación
        buys_df = day_tx[day_tx["transaction_type"].str.upper() == "BUY"]
        sells_df = day_tx[day_tx["transaction_type"].str.upper() == "SELL"]

        if canonical_currency == "ARS":
            buys_cost = float((buys_df["quantity"] * buys_df["purchase_price"]).sum())
            sells_val = float((sells_df["quantity"] * sells_df["purchase_price"]).sum())
            inv_cap = max(0.0, buys_cost - sells_val)
        elif canonical_currency == "Dólar Contado con Liqui":
            buys_usd = float(((buys_df["quantity"] * buys_df["purchase_price"]) / buys_df["tx_ccl"]).sum()) if not buys_df.empty else 0.0
            sells_usd = float(((sells_df["quantity"] * sells_df["purchase_price"]) / sells_df["tx_ccl"]).sum()) if not sells_df.empty else 0.0
            inv_cap = max(0.0, buys_usd - sells_usd)
        elif canonical_currency == "Dólar Oficial":
            buys_ofi = float(((buys_df["quantity"] * buys_df["purchase_price"]) / buys_df["tx_oficial"]).sum()) if not buys_df.empty else 0.0
            sells_ofi = float(((sells_df["quantity"] * sells_df["purchase_price"]) / sells_df["tx_oficial"]).sum()) if not sells_df.empty else 0.0
            inv_cap = max(0.0, buys_ofi - sells_ofi)
        else:
            inv_cap = 0.0

        portfolio_values.append(port_val)
        invested_capitals.append(inv_cap)

    # ── 4. Calcular TWR Geométrico Puro ───────────────────────────────────────
    # Vectorizado (numpy): retornos diarios en bloque + producto acumulado
    pv_arr = np.asarray(portfolio_values, dtype=np.float64)
    if pv_arr.size > 1:
        flows = np.fromiter(
            (cashflow_map.get(d, 0.0) for d in daily_dates[1:]),
            dtype=np.float64,
            count=pv_arr.size - 1,
        )
        v_prev_arr = pv_arr[:-1]
        v_curr_arr = pv_arr[1:]
        denom_arr = v_prev_arr + np.maximum(flows, 0.0)
        valid = denom_arr > 0
        safe_denom = np.where(valid, denom_arr, 1.0)
        r_arr = (v_curr_arr - (v_prev_arr + flows)) / safe_denom
        r_arr = np.clip(r_arr, -0.5, 0.5)  # clamp diario prudencial
        r_arr = np.where(valid, r_arr, 0.0)
        twr_arr = (np.cumprod(1.0 + r_arr) - 1.0) * 100.0
        twr_cumulative = [0.0] + np.round(twr_arr, 4).tolist()
    else:
        twr_cumulative = [0.0]

    # ── 5. Filtrar al período exclusivo solicitado ────────────────────────────
    period_start_str = period_start_dt.strftime("%Y-%m-%d")
    period_end_str   = period_end_dt.strftime("%Y-%m-%d")

    filtered_idx = [
        i for i, d in enumerate(daily_dates)
        if period_start_str <= d <= period_end_str
    ]

    if not filtered_idx:
        filtered_idx = [len(daily_dates) - 1]

    offset = twr_cumulative[filtered_idx[0]]
    series_out = []

    # Benchmarks SPY y QQQ para el período
    spy_start_val: Optional[float] = None
    qqq_start_val: Optional[float] = None
    first_filtered_date = pd.Timestamp(daily_dates[filtered_idx[0]])

    if aligned_spy is not None:
        if first_filtered_date in aligned_spy.index:
            spy_start_val = float(aligned_spy.loc[first_filtered_date])
        elif not aligned_spy.empty:
            spy_start_val = float(aligned_spy.iloc[0])

    if aligned_qqq is not None:
        if first_filtered_date in aligned_qqq.index:
            qqq_start_val = float(aligned_qqq.loc[first_filtered_date])
        elif not aligned_qqq.empty:
            qqq_start_val = float(aligned_qqq.iloc[0])

    for i in filtered_idx:
        d_str = daily_dates[i]
        d_ts  = pd.Timestamp(d_str)
        ret_pct = round(twr_cumulative[i] - offset, 4)
        pv = round(portfolio_values[i], 2)
        ic = round(invested_capitals[i], 2)

        spy_pct = None
        if aligned_spy is not None and spy_start_val and spy_start_val > 0:
            curr_spy = float(aligned_spy.get(d_ts, 0.0))
            if curr_spy > 0:
                spy_pct = round(((curr_spy / spy_start_val) - 1.0) * 100.0, 4)

        qqq_pct = None
        if aligned_qqq is not None and qqq_start_val and qqq_start_val > 0:
            curr_qqq = float(aligned_qqq.get(d_ts, 0.0))
            if curr_qqq > 0:
                qqq_pct = round(((curr_qqq / qqq_start_val) - 1.0) * 100.0, 4)

        series_out.append({
            "date": d_str,
            "return_pct": ret_pct,
            "portfolio_value": pv,
            "invested_capital": ic,
            "benchmark_pct": spy_pct,       # Compatibilidad SPY
            "benchmark_spy_pct": spy_pct,   # S&P 500
            "benchmark_qqq_pct": qqq_pct,   # Nasdaq 100
        })

    period_return_pct = round(twr_cumulative[filtered_idx[-1]] - offset, 4) if filtered_idx else 0.0
    period_pnl = round(portfolio_values[filtered_idx[-1]] - portfolio_values[filtered_idx[0]], 2) if filtered_idx else 0.0
    bench_spy_final = series_out[-1]["benchmark_spy_pct"] if series_out and series_out[-1]["benchmark_spy_pct"] is not None else None
    bench_qqq_final = series_out[-1]["benchmark_qqq_pct"] if series_out and series_out[-1]["benchmark_qqq_pct"] is not None else None
    alpha_spy = round(period_return_pct - bench_spy_final, 4) if bench_spy_final is not None else None
    alpha_qqq = round(period_return_pct - bench_qqq_final, 4) if bench_qqq_final is not None else None

    # ── 6. Retornos Mensuales y Anuales con Doble Benchmark (SPY + QQQ) ─────────
    monthly_returns: List[Dict[str, Any]] = []
    yearly_returns: List[Dict[str, Any]] = []

    try:
        calc_df = pd.DataFrame({
            "date": pd.to_datetime(daily_dates),
            "compound": [(1.0 + tc / 100.0) for tc in twr_cumulative],
        })
        calc_df["year"] = calc_df["date"].dt.year
        calc_df["month"] = calc_df["date"].dt.month

        # Retornos mensuales
        for (y, m), grp in calc_df.groupby(["year", "month"]):
            first_idx = grp.index[0]
            last_idx  = grp.index[-1]

            base_compound = calc_df.loc[first_idx - 1, "compound"] if first_idx > 0 else 1.0
            last_compound = calc_df.loc[last_idx, "compound"]
            m_ret = ((last_compound / base_compound) - 1.0) * 100.0 if base_compound > 0 else 0.0

            # SPY mensual
            spy_m = None
            if aligned_spy is not None and not aligned_spy.empty:
                d_prev = calc_df.loc[first_idx - 1, "date"] if first_idx > 0 else calc_df.loc[first_idx, "date"]
                d_curr = calc_df.loc[last_idx, "date"]
                s0 = float(aligned_spy.get(d_prev, 0.0))
                s1 = float(aligned_spy.get(d_curr, 0.0))
                if s0 > 0 and s1 > 0:
                    spy_m = ((s1 / s0) - 1.0) * 100.0

            # QQQ mensual
            qqq_m = None
            if aligned_qqq is not None and not aligned_qqq.empty:
                d_prev = calc_df.loc[first_idx - 1, "date"] if first_idx > 0 else calc_df.loc[first_idx, "date"]
                d_curr = calc_df.loc[last_idx, "date"]
                q0 = float(aligned_qqq.get(d_prev, 0.0))
                q1 = float(aligned_qqq.get(d_curr, 0.0))
                if q0 > 0 and q1 > 0:
                    qqq_m = ((q1 / q0) - 1.0) * 100.0

            port_val = round(float(m_ret), 2)
            spy_val  = round(float(spy_m), 2) if spy_m is not None else 0.0
            qqq_val  = round(float(qqq_m), 2) if qqq_m is not None else 0.0

            monthly_returns.append({
                "year": int(y),
                "month": MONTH_NAMES_ES[m - 1],    # Formato requerido: { "year": 2026, "month": "Ene", ... }
                "month_num": int(m),
                "month_name": MONTH_NAMES_ES[m - 1],
                "label": f"{MONTH_NAMES_ES[m - 1]} {y}",
                "portfolio": port_val,             # Formato requerido
                "sp500": spy_val,                  # Formato requerido
                "nasdaq": qqq_val,                 # Formato requerido
                "return_pct": port_val,            # Alias compatibilidad frontend
                "spy_pct": spy_val,
                "qqq_pct": qqq_val,
            })

        # Retornos anuales
        for y, grp in calc_df.groupby("year"):
            first_idx = grp.index[0]
            last_idx  = grp.index[-1]
            base_compound = calc_df.loc[first_idx - 1, "compound"] if first_idx > 0 else 1.0
            last_compound = calc_df.loc[last_idx, "compound"]
            y_ret = ((last_compound / base_compound) - 1.0) * 100.0 if base_compound > 0 else 0.0

            spy_y = None
            if aligned_spy is not None and not aligned_spy.empty:
                d_prev = calc_df.loc[first_idx - 1, "date"] if first_idx > 0 else calc_df.loc[first_idx, "date"]
                d_curr = calc_df.loc[last_idx, "date"]
                s0 = float(aligned_spy.get(d_prev, 0.0))
                s1 = float(aligned_spy.get(d_curr, 0.0))
                if s0 > 0 and s1 > 0:
                    spy_y = ((s1 / s0) - 1.0) * 100.0

            qqq_y = None
            if aligned_qqq is not None and not aligned_qqq.empty:
                d_prev = calc_df.loc[first_idx - 1, "date"] if first_idx > 0 else calc_df.loc[first_idx, "date"]
                d_curr = calc_df.loc[last_idx, "date"]
                q0 = float(aligned_qqq.get(d_prev, 0.0))
                q1 = float(aligned_qqq.get(d_curr, 0.0))
                if q0 > 0 and q1 > 0:
                    qqq_y = ((q1 / q0) - 1.0) * 100.0

            y_port = round(float(y_ret), 2)
            y_spy  = round(float(spy_y), 2) if spy_y is not None else 0.0
            y_qqq  = round(float(qqq_y), 2) if qqq_y is not None else 0.0

            yearly_returns.append({
                "year": int(y),
                "label": str(y),
                "portfolio": y_port,
                "sp500": y_spy,
                "nasdaq": y_qqq,
                "return_pct": y_port,
                "spy_pct": y_spy,
                "qqq_pct": y_qqq,
            })
    except Exception:
        pass

    # Metadatos internos livianos para empalme en vivo (<5ms) del punto de hoy, mes actual y año actual desde RAM
    active_years = set(available_years)
    for d_s, pv_val in zip(daily_dates, portfolio_values):
        if pv_val > 0:
            active_years.add(int(d_s[:4]))
    if portfolio_values and portfolio_values[-1] > 0:
        active_years.add(today.year)
    available_years = sorted(list(active_years), reverse=True) if active_years else [today.year]

    today_str = today.strftime("%Y-%m-%d")
    if len(daily_dates) >= 2 and daily_dates[-1] == today_str:
        prev_idx = -2
    else:
        prev_idx = -1

    last_hist_usd: Dict[str, float] = {
        sym: float(s.iloc[-1])
        for sym, s in aligned_usd.items()
        if s is not None and not s.empty
    }
    last_hist_spy = float(aligned_spy.iloc[-1]) if (aligned_spy is not None and not aligned_spy.empty) else 0.0
    last_hist_qqq = float(aligned_qqq.iloc[-1]) if (aligned_qqq is not None and not aligned_qqq.empty) else 0.0

    # Base de inicio del mes en curso = último día hábil de cierre del mes anterior (ej. cierre Octubre 2026)
    month_start_str = f"{today.year:04d}-{today.month:02d}-01"
    pm_indices = [i for i, d in enumerate(daily_dates) if d < month_start_str]
    if pm_indices:
        pm_i = pm_indices[-1]
        pm_ts = pd.Timestamp(daily_dates[pm_i])
        month_base_pv = float(portfolio_values[pm_i])
        month_base_compound = 1.0 + (float(twr_cumulative[pm_i]) / 100.0)
        month_base_spy = float(aligned_spy.get(pm_ts, 0.0)) if aligned_spy is not None else 0.0
        month_base_qqq = float(aligned_qqq.get(pm_ts, 0.0)) if aligned_qqq is not None else 0.0
        month_has_cashflow = bool(any(abs(v) > 1e-6 for dk, v in cashflow_map.items() if dk >= month_start_str))
    else:
        pm_ts = pd.Timestamp(daily_dates[0]) if daily_dates else pd.Timestamp(today_str)
        month_base_pv = float(invested_capitals[0] or portfolio_values[0] or 0.0) if portfolio_values else 0.0
        month_base_compound = 1.0
        month_base_spy = float(aligned_spy.get(pm_ts, 0.0)) if aligned_spy is not None else 0.0
        month_base_qqq = float(aligned_qqq.get(pm_ts, 0.0)) if aligned_qqq is not None else 0.0
        # Si la cartera nació este mes, el flujo inicial de apertura es la base y las posteriores operaciones cuentan como flujo
        first_d_str = daily_dates[0] if daily_dates else today_str
        month_has_cashflow = bool(any(abs(v) > 1e-6 for dk, v in cashflow_map.items() if dk > first_d_str))

    # Base de inicio del año en curso = último día hábil de cierre del año anterior
    year_start_str = f"{today.year:04d}-01-01"
    yr_indices = [i for i, d in enumerate(daily_dates) if d < year_start_str]
    if yr_indices:
        yr_i = yr_indices[-1]
        yr_ts = pd.Timestamp(daily_dates[yr_i])
        year_base_pv = float(portfolio_values[yr_i])
        year_base_compound = 1.0 + (float(twr_cumulative[yr_i]) / 100.0)
        year_base_spy = float(aligned_spy.get(yr_ts, 0.0)) if aligned_spy is not None else 0.0
        year_base_qqq = float(aligned_qqq.get(yr_ts, 0.0)) if aligned_qqq is not None else 0.0
        year_has_cashflow = bool(any(abs(v) > 1e-6 for dk, v in cashflow_map.items() if dk >= year_start_str))
    else:
        yr_ts = pd.Timestamp(daily_dates[0]) if daily_dates else pd.Timestamp(today_str)
        year_base_pv = float(invested_capitals[0] or portfolio_values[0] or 0.0) if portfolio_values else 0.0
        year_base_compound = 1.0
        year_base_spy = float(aligned_spy.get(yr_ts, 0.0)) if aligned_spy is not None else 0.0
        year_base_qqq = float(aligned_qqq.get(yr_ts, 0.0)) if aligned_qqq is not None else 0.0
        first_d_str = daily_dates[0] if daily_dates else today_str
        year_has_cashflow = bool(any(abs(v) > 1e-6 for dk, v in cashflow_map.items() if dk > first_d_str))

    splice_meta = {
        "spy_start_val": spy_start_val,
        "qqq_start_val": qqq_start_val,
        "prev_date": daily_dates[prev_idx] if daily_dates else today_str,
        "prev_pv": portfolio_values[prev_idx] if portfolio_values else 0.0,
        "prev_ic": invested_capitals[-1] if invested_capitals else 0.0,
        "prev_ret_pct": round(twr_cumulative[prev_idx] - offset, 4) if twr_cumulative else 0.0,
        "prev_abs_compound": (1.0 + (float(twr_cumulative[prev_idx]) / 100.0)) if twr_cumulative else 1.0,
        "start_pv": portfolio_values[filtered_idx[0]] if filtered_idx else 0.0,
        "today_cashflow": cashflow_map.get(today_str, 0.0),
        "last_hist_usd": last_hist_usd,
        "last_hist_spy": last_hist_spy,
        "last_hist_qqq": last_hist_qqq,
        "month_key": f"{today.year:04d}-{today.month:02d}",
        "month_base_pv": month_base_pv,
        "month_base_compound": month_base_compound,
        "month_base_spy": month_base_spy,
        "month_base_qqq": month_base_qqq,
        "month_has_cashflow": month_has_cashflow,
        "year_key": int(today.year),
        "year_base_pv": year_base_pv,
        "year_base_compound": year_base_compound,
        "year_base_spy": year_base_spy,
        "year_base_qqq": year_base_qqq,
        "year_has_cashflow": year_has_cashflow,
        "last_close_pv": float(portfolio_values[prev_idx]) if portfolio_values else 0.0,
        "last_close_compound": (1.0 + (float(twr_cumulative[prev_idx]) / 100.0)) if twr_cumulative else 1.0,
    }

    return {
        "period": period_upper,
        "currency": currency,
        "currency_label": canonical_currency,
        "available_years": available_years,
        "period_return_pct": period_return_pct,
        "period_pnl_amount": period_pnl,
        "benchmark_return_pct": bench_spy_final,
        "benchmark_spy_pct": bench_spy_final,
        "benchmark_qqq_pct": bench_qqq_final,
        "alpha_pct": alpha_spy,
        "alpha_sp500": alpha_spy,
        "alpha_spy_pct": alpha_spy,
        "alpha_nasdaq": alpha_qqq,
        "alpha_qqq_pct": alpha_qqq,
        "series": series_out,
        "monthly_returns": monthly_returns,
        "yearly_returns": yearly_returns,
        "_splice_meta": splice_meta,
        "computed_at": datetime.now().isoformat()
    }


def splice_live_today_into_performance(
    base_perf: Dict[str, Any],
    open_positions_raw: List[Dict[str, Any]],
    live_quotes: Dict[str, Dict[str, Any]],
    live_rates: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Empalma en tiempo real (<1ms) el punto de hoy sobre la curva pre-calculada en RAM
    usando las cotizaciones en vivo de LIVE_STATE['quotes'] y LIVE_STATE['rates'].
    """
    if not base_perf or not base_perf.get("series"):
        return {k: v for k, v in base_perf.items() if k != "_splice_meta"}

    meta = base_perf.get("_splice_meta")
    if not meta:
        return {k: v for k, v in base_perf.items() if k != "_splice_meta"}

    canonical_currency = base_perf.get("currency_label", "ARS")
    live_ccl = float(live_rates.get("ccl") or 1615.0)
    live_ofi = float(live_rates.get("oficial_venta") or 1535.0)
    last_hist_usd = meta.get("last_hist_usd") or {}

    # Calcular valuación en vivo de las posiciones abiertas hoy
    live_pv = 0.0
    for pos in open_positions_raw:
        qty = float(pos.get("open_qty") or 0.0)
        if qty <= 0:
            continue
        ratio = float(pos.get("conversion_ratio") or 1.0)
        und = (pos.get("underlying_usd") or "").strip().upper()
        und_shares = (qty / ratio) if ratio > 0 else qty
        q_live = (
            live_quotes.get(und)
            or live_quotes.get(und.replace("-", "."))
            or live_quotes.get(und.replace(".", "-"))
            or {}
        ) if und else {}
        p_usd = float(q_live.get("close") or 0.0)
        if p_usd <= 0 and und:
            p_usd = float(
                last_hist_usd.get(und)
                or last_hist_usd.get(und.replace("-", "."))
                or last_hist_usd.get(und.replace(".", "-"))
                or 0.0
            )

        if canonical_currency == "ARS":
            if p_usd > 0 and ratio > 0:
                live_pv += qty * (p_usd * live_ccl / ratio)
            else:
                live_pv += qty * float(pos.get("current_price_ars") or pos.get("ppc_ars") or 0.0)
        elif canonical_currency == "Dólar Contado con Liqui":
            if p_usd > 0:
                live_pv += und_shares * p_usd
            else:
                p_ars = float(pos.get("current_price_ars") or pos.get("ppc_ars") or 0.0)
                live_pv += (qty * p_ars) / live_ccl if live_ccl > 0 else 0.0
        elif canonical_currency == "Dólar Oficial":
            if p_usd > 0 and ratio > 0:
                p_ars = p_usd * live_ccl / ratio
            else:
                p_ars = float(pos.get("current_price_ars") or pos.get("ppc_ars") or 0.0)
            live_pv += (qty * p_ars) / live_ofi if live_ofi > 0 else 0.0

    if live_pv <= 0:
        return {k: v for k, v in base_perf.items() if k != "_splice_meta"}

    now_art = get_art_now()
    today_str = now_art.strftime("%Y-%m-%d")
    v_prev = float(meta.get("prev_pv") or 0.0)
    net_flow = float(meta.get("today_cashflow") or 0.0)
    prev_ret_pct = float(meta.get("prev_ret_pct") or 0.0)
    prev_abs_compound = float(meta.get("prev_abs_compound") or 1.0)
    denom = v_prev + max(net_flow, 0.0)

    if denom > 0 and today_str != meta.get("prev_date"):
        r_today = max(-0.5, min((live_pv - (v_prev + net_flow)) / denom, 0.5))
        prev_compound = 1.0 + (prev_ret_pct / 100.0)
        today_ret_pct = round(((prev_compound * (1.0 + r_today)) - 1.0) * 100.0, 4)
        live_abs_compound = prev_abs_compound * (1.0 + r_today)
    else:
        today_ret_pct = prev_ret_pct
        live_abs_compound = prev_abs_compound

    spy_start = meta.get("spy_start_val")
    qqq_start = meta.get("qqq_start_val")
    spy_live = float(live_quotes.get("SPY", {}).get("close") or meta.get("last_hist_spy") or 0.0)
    qqq_live = float(live_quotes.get("QQQ", {}).get("close") or meta.get("last_hist_qqq") or 0.0)

    spy_pct = round(((spy_live / spy_start) - 1.0) * 100.0, 4) if (spy_start and spy_start > 0 and spy_live > 0) else base_perf.get("benchmark_spy_pct")
    qqq_pct = round(((qqq_live / qqq_start) - 1.0) * 100.0, 4) if (qqq_start and qqq_start > 0 and qqq_live > 0) else base_perf.get("benchmark_qqq_pct")

    live_point = {
        "date": today_str,
        "return_pct": today_ret_pct,
        "portfolio_value": round(live_pv, 2),
        "invested_capital": round(float(meta.get("prev_ic") or 0.0), 2),
        "benchmark_pct": spy_pct,
        "benchmark_spy_pct": spy_pct,
        "benchmark_qqq_pct": qqq_pct,
    }

    series_copy = list(base_perf["series"])
    if series_copy and series_copy[-1]["date"] == today_str:
        series_copy[-1] = live_point
    elif series_copy and series_copy[-1]["date"] < today_str:
        series_copy.append(live_point)

    # ── Empalme en vivo del Mes Actual (ej. Nov 2026 en USD y ARS) y Año Actual ──
    cur_year = int(now_art.year)
    cur_month = int(now_art.month)
    cur_month_key = f"{cur_year:04d}-{cur_month:02d}"
    cur_month_name = MONTH_NAMES_ES[cur_month - 1]

    if cur_month_key == meta.get("month_key"):
        m_base_pv = float(meta.get("month_base_pv") or 0.0)
        m_base_comp = float(meta.get("month_base_compound") or 1.0)
        m_base_spy = float(meta.get("month_base_spy") or 0.0)
        m_base_qqq = float(meta.get("month_base_qqq") or 0.0)
        m_has_cf = bool(meta.get("month_has_cashflow"))
    else:
        # Cambio de mes antes de refresco de caché: la base es el último cierre hábil registrado
        m_base_pv = float(meta.get("last_close_pv") or v_prev or 0.0)
        m_base_comp = float(meta.get("last_close_compound") or prev_abs_compound or 1.0)
        m_base_spy = float(meta.get("last_hist_spy") or 0.0)
        m_base_qqq = float(meta.get("last_hist_qqq") or 0.0)
        m_has_cf = False

    if not m_has_cf and m_base_pv > 0:
        cur_m_ret = ((live_pv / m_base_pv) - 1.0) * 100.0
    elif m_base_comp > 0:
        cur_m_ret = ((live_abs_compound / m_base_comp) - 1.0) * 100.0
    else:
        cur_m_ret = 0.0

    cur_m_spy = ((spy_live / m_base_spy) - 1.0) * 100.0 if (m_base_spy > 0 and spy_live > 0) else 0.0
    cur_m_qqq = ((qqq_live / m_base_qqq) - 1.0) * 100.0 if (m_base_qqq > 0 and qqq_live > 0) else 0.0

    live_month_item = {
        "year": cur_year,
        "month": cur_month_name,
        "month_num": cur_month,
        "month_name": cur_month_name,
        "label": f"{cur_month_name} {cur_year}",
        "portfolio": round(float(cur_m_ret), 2),
        "sp500": round(float(cur_m_spy), 2),
        "nasdaq": round(float(cur_m_qqq), 2),
        "return_pct": round(float(cur_m_ret), 2),
        "spy_pct": round(float(cur_m_spy), 2),
        "qqq_pct": round(float(cur_m_qqq), 2),
    }

    monthly_copy = [dict(m) for m in (base_perf.get("monthly_returns") or [])]
    replaced_month = False
    for idx_m, m_item in enumerate(monthly_copy):
        if int(m_item.get("year") or 0) == cur_year and (
            int(m_item.get("month_num") or 0) == cur_month
            or str(m_item.get("month") or "") == cur_month_name
        ):
            monthly_copy[idx_m] = live_month_item
            replaced_month = True
            break
    if not replaced_month:
        monthly_copy.append(live_month_item)

    if cur_year == int(meta.get("year_key") or cur_year):
        y_base_pv = float(meta.get("year_base_pv") or 0.0)
        y_base_comp = float(meta.get("year_base_compound") or 1.0)
        y_base_spy = float(meta.get("year_base_spy") or 0.0)
        y_base_qqq = float(meta.get("year_base_qqq") or 0.0)
        y_has_cf = bool(meta.get("year_has_cashflow"))
    else:
        y_base_pv = float(meta.get("last_close_pv") or v_prev or 0.0)
        y_base_comp = float(meta.get("last_close_compound") or prev_abs_compound or 1.0)
        y_base_spy = float(meta.get("last_hist_spy") or 0.0)
        y_base_qqq = float(meta.get("last_hist_qqq") or 0.0)
        y_has_cf = False

    if not y_has_cf and y_base_pv > 0:
        cur_y_ret = ((live_pv / y_base_pv) - 1.0) * 100.0
    elif y_base_comp > 0:
        cur_y_ret = ((live_abs_compound / y_base_comp) - 1.0) * 100.0
    else:
        cur_y_ret = 0.0

    cur_y_spy = ((spy_live / y_base_spy) - 1.0) * 100.0 if (y_base_spy > 0 and spy_live > 0) else 0.0
    cur_y_qqq = ((qqq_live / y_base_qqq) - 1.0) * 100.0 if (y_base_qqq > 0 and qqq_live > 0) else 0.0

    live_year_item = {
        "year": cur_year,
        "label": str(cur_year),
        "portfolio": round(float(cur_y_ret), 2),
        "sp500": round(float(cur_y_spy), 2),
        "nasdaq": round(float(cur_y_qqq), 2),
        "return_pct": round(float(cur_y_ret), 2),
        "spy_pct": round(float(cur_y_spy), 2),
        "qqq_pct": round(float(cur_y_qqq), 2),
    }

    yearly_copy = [dict(y) for y in (base_perf.get("yearly_returns") or [])]
    replaced_year = False
    for idx_y, y_item in enumerate(yearly_copy):
        if int(y_item.get("year") or 0) == cur_year:
            yearly_copy[idx_y] = live_year_item
            replaced_year = True
            break
    if not replaced_year:
        yearly_copy.append(live_year_item)

    avail_years = list(base_perf.get("available_years") or [])
    if cur_year not in avail_years:
        avail_years = sorted(list(set(avail_years + [cur_year])), reverse=True)

    start_pv = float(meta.get("start_pv") or series_copy[0]["portfolio_value"])
    period_pnl = round(live_pv - start_pv, 2)
    alpha_spy = round(today_ret_pct - spy_pct, 4) if spy_pct is not None else None
    alpha_qqq = round(today_ret_pct - qqq_pct, 4) if qqq_pct is not None else None

    out = {k: v for k, v in base_perf.items() if k != "_splice_meta"}
    out["available_years"] = avail_years
    out["series"] = series_copy
    out["monthly_returns"] = monthly_copy
    out["yearly_returns"] = yearly_copy
    out["period_return_pct"] = today_ret_pct
    out["period_pnl_amount"] = period_pnl
    out["benchmark_return_pct"] = spy_pct
    out["benchmark_spy_pct"] = spy_pct
    out["benchmark_qqq_pct"] = qqq_pct
    out["alpha_pct"] = alpha_spy
    out["alpha_sp500"] = alpha_spy
    out["alpha_spy_pct"] = alpha_spy
    out["alpha_nasdaq"] = alpha_qqq
    out["alpha_qqq_pct"] = alpha_qqq
    out["computed_at"] = now_art.isoformat()
    return out


def _empty_result(period: str, currency: str, canonical_currency: str) -> Dict[str, Any]:
    return {
        "period": period,
        "currency": currency,
        "currency_label": canonical_currency,
        "available_years": [get_art_now().year],
        "period_return_pct": 0.0,
        "period_pnl_amount": 0.0,
        "benchmark_return_pct": None,
        "benchmark_spy_pct": None,
        "benchmark_qqq_pct": None,
        "alpha_pct": None,
        "alpha_sp500": None,
        "alpha_nasdaq": None,
        "alpha_spy_pct": None,
        "alpha_qqq_pct": None,
        "series": [],
        "monthly_returns": [],
        "yearly_returns": [],
        "computed_at": datetime.now().isoformat()
    }
