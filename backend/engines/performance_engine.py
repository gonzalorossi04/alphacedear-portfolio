# -*- coding: utf-8 -*-
"""
performance_engine.py — Motor de Performance Histórica (TWR)
Reconstruye la serie diaria de la cartera y calcula el Time-Weighted Return (TWR)
con benchmark SPY para los períodos: 1D, 1M, 6M, YTD, 1Y, ALL.

Monedas soportadas:
  - "ARS": Pesos argentinos
  - "Dólar Oficial": Dólar oficial cotizado por Banco Nación (BNA)
  - "Dólar Contado con Liqui": Dólar implícito CCL libre de mercado

Fórmula TWR:
    r_t = (V_close_t - (V_close_{t-1} + Compras_t - Ventas_t)) / (V_close_{t-1} + Compras_t)
    Retorno acumulado = Producto geométrico de (1 + r_t)
"""

from datetime import datetime, timedelta
from typing import Dict, List, Any, Optional
import numpy as np
import pandas as pd
import yfinance as yf

from bna_exchange import (
    get_dolar_oficial_history,
    get_oficial_rate_at_date,
    get_dolar_oficial_hoy,
)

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
    "USD_CCL": "Dólar Contado con Liqui",
    "CCL": "Dólar Contado con Liqui",
    "USD": "Dólar Contado con Liqui",
}

PERIOD_DAYS: Dict[str, Optional[int]] = {
    "1D":  5,     # 5 días para asegurar al menos 2 ruedas hábiles consecutivas
    "1M":  30,
    "6M":  182,
    "YTD": None,
    "1Y":  365,
    "ALL": None,
}


def normalize_currency_label(currency: str) -> str:
    cleaned = str(currency).strip().upper()
    if cleaned in CURRENCY_NORM_MAP:
        return CURRENCY_NORM_MAP[cleaned]
    for k, v in CURRENCY_NORM_MAP.items():
        if k in cleaned:
            return v
    return "ARS"


def _period_start(period: str, first_date: datetime) -> datetime:
    today = datetime.today()
    if period == "1D":
        return today - timedelta(days=7)
    if period == "YTD":
        return datetime(today.year, 1, 1)
    if period == "ALL":
        return first_date
    days = PERIOD_DAYS.get(period, 365) or 365
    return today - timedelta(days=days)


def _clean_series(s: pd.Series, full_range: pd.DatetimeIndex) -> pd.Series:
    """Normaliza índice temporal eliminando timezone y reindexando a full_range con ffill/bfill."""
    if s.empty:
        return pd.Series(0.0, index=full_range)
    s = s.copy()
    idx = pd.to_datetime(s.index)
    if hasattr(idx, "tz") and idx.tz is not None:
        idx = idx.tz_localize(None)
    s.index = idx.normalize()
    # Eliminar duplicados si hay
    s = s[~s.index.duplicated(keep="last")]
    return s.reindex(full_range).ffill().bfill()


def compute_portfolio_performance(
    transactions: List[Dict],
    asset_universe: Dict,
    period: str = "YTD",
    currency: str = "ARS",
    median_ccl: float = 1615.0,
) -> Dict[str, Any]:
    canonical_currency = normalize_currency_label(currency)

    if period not in PERIOD_DAYS and period != "YTD" and period != "ALL":
        raise ValueError(f"Período no soportado: {period}")

    if not transactions:
        return _empty_result(period, currency, canonical_currency)

    # ── 1. Parsear transacciones ──────────────────────────────────────────────
    tx_df = pd.DataFrame(transactions)
    tx_df["date"] = pd.to_datetime(tx_df["trade_date"].astype(str).str[:8], format="%Y%m%d", errors="coerce")
    tx_df = tx_df.dropna(subset=["date"])
    tx_df["qty_signed"] = tx_df.apply(
        lambda r: r["quantity"] if str(r["transaction_type"]).upper() == "BUY" else -r["quantity"],
        axis=1
    )

    first_date = tx_df["date"].min().to_pydatetime()
    today = datetime.today()

    period_start_dt = _period_start(period, first_date)
    download_start  = (first_date - timedelta(days=10)).strftime("%Y-%m-%d")
    download_end    = (today + timedelta(days=1)).strftime("%Y-%m-%d")

    full_range = pd.date_range(start=first_date, end=today, freq="B").normalize()
    if len(full_range) == 0:
        full_range = pd.date_range(start=today - timedelta(days=5), end=today, freq="B").normalize()

    # ── 2. Descargar precios de subyacentes y SPY ─────────────────────────────
    valid_symbols = [
        sym for sym in tx_df["symbol"].unique()
        if asset_universe.get(sym, {}).get("underlying")
    ]
    usd_symbols = list({asset_universe[s]["underlying"] for s in valid_symbols if asset_universe.get(s, {}).get("underlying")})

    aligned_usd: Dict[str, pd.Series] = {}
    aligned_spy: Optional[pd.Series] = None
    aligned_qqq: Optional[pd.Series] = None
    aligned_oficial: Optional[pd.Series] = None

    download_list = list(set(usd_symbols + ["SPY", "QQQ"]))
    try:
        raw = yf.download(download_list, start=download_start, end=download_end, progress=False, auto_adjust=True)
        if not raw.empty:
            close_data = raw["Close"] if "Close" in raw.columns else raw
            if isinstance(close_data, pd.DataFrame):
                for sym in download_list:
                    if sym in close_data.columns:
                        col_series = close_data[sym].dropna()
                        if not col_series.empty:
                            aligned = _clean_series(col_series, full_range)
                            if sym == "SPY":
                                aligned_spy = aligned
                            elif sym == "QQQ":
                                aligned_qqq = aligned
                            else:
                                aligned_usd[sym] = aligned
            elif isinstance(close_data, pd.Series):
                sym = download_list[0]
                aligned = _clean_series(close_data.dropna(), full_range)
                if sym == "SPY":
                    aligned_spy = aligned
                elif sym == "QQQ":
                    aligned_qqq = aligned
                else:
                    aligned_usd[sym] = aligned
    except Exception as e:
        print(f"[WARN] performance_engine: Error descargando yfinance: {e}")

    # Serie oficial de Banco Nación / ARS=X
    try:
        raw_oficial = get_dolar_oficial_history(start=download_start)
        if raw_oficial is not None and not raw_oficial.empty:
            aligned_oficial = _clean_series(raw_oficial, full_range)
    except Exception:
        pass

    oficial_hoy = get_dolar_oficial_hoy()

    # ── 3. Construir serie diaria de valor y flujos de caja ────────────────────
    portfolio_values: List[float] = []
    invested_capitals: List[float] = []
    daily_dates: List[str] = []
    cashflow_map: Dict[str, float] = {}

    # Pre-calcular flujos de caja en la moneda seleccionada
    for _, row in tx_df.iterrows():
        d_str = row["date"].strftime("%Y-%m-%d")
        sym   = row["symbol"]
        qty   = float(row["quantity"])
        p_ars = float(row["purchase_price"])
        cost_ars = qty * p_ars
        tx_type = str(row["transaction_type"]).upper()

        if canonical_currency == "ARS":
            amount = cost_ars
        elif canonical_currency == "Dólar Contado con Liqui":
            uinfo = asset_universe.get(sym, {})
            ratio = uinfo.get("ratio", 1.0)
            usd_sym = uinfo.get("underlying")
            if usd_sym and usd_sym in aligned_usd:
                p_u = float(aligned_usd[usd_sym].get(row["date"], 0.0))
                amount = (qty / ratio) * p_u if (p_u > 0 and ratio > 0) else (cost_ars / median_ccl if median_ccl > 0 else 0.0)
            else:
                amount = cost_ars / median_ccl if median_ccl > 0 else 0.0
        elif canonical_currency == "Dólar Oficial":
            rate = float(aligned_oficial.get(row["date"], oficial_hoy)) if aligned_oficial is not None else oficial_hoy
            amount = cost_ars / rate if rate > 0 else 0.0
        else:
            amount = cost_ars

        sign = 1.0 if tx_type == "BUY" else -1.0
        cashflow_map[d_str] = cashflow_map.get(d_str, 0.0) + sign * amount

    # Reconstrucción diaria de holdings y valor de cartera
    for d in full_range:
        d_str = d.strftime("%Y-%m-%d")
        daily_dates.append(d_str)

        day_tx = tx_df[tx_df["date"] <= d]
        holdings: Dict[str, float] = {}
        for sym, grp in day_tx.groupby("symbol"):
            net = grp["qty_signed"].sum()
            if net > 1e-5:
                holdings[sym] = net

        if not holdings:
            portfolio_values.append(0.0)
            invested_capitals.append(0.0)
            continue

        port_val = 0.0
        for sym, net_qty in holdings.items():
            uinfo = asset_universe.get(sym, {})
            ratio = uinfo.get("ratio", 1.0)
            usd_sym = uinfo.get("underlying")

            if usd_sym and usd_sym in aligned_usd:
                p_usd = float(aligned_usd[usd_sym].get(d, 0.0))
            else:
                p_usd = 0.0

            underlying_qty = (net_qty / ratio) if ratio > 0 else net_qty

            if canonical_currency == "ARS":
                p_ars = (p_usd * median_ccl / ratio) if (p_usd > 0 and ratio > 0) else 0.0
                port_val += net_qty * p_ars

            elif canonical_currency == "Dólar Contado con Liqui":
                port_val += underlying_qty * p_usd

            elif canonical_currency == "Dólar Oficial":
                rate = float(aligned_oficial.get(d, oficial_hoy)) if aligned_oficial is not None else oficial_hoy
                p_ars = (p_usd * rate / ratio) if (p_usd > 0 and ratio > 0) else 0.0
                port_val += (net_qty * p_ars) / rate if rate > 0 else 0.0

        # Capital invertido acumulado
        buys_cost = sum(
            row["quantity"] * row["purchase_price"]
            for _, row in day_tx[day_tx["transaction_type"].str.upper() == "BUY"].iterrows()
        )
        sells_val = sum(
            row["quantity"] * row["purchase_price"]
            for _, row in day_tx[day_tx["transaction_type"].str.upper() == "SELL"].iterrows()
        )
        net_invested_ars = max(0.0, buys_cost - sells_val)

        if canonical_currency == "ARS":
            inv_cap = net_invested_ars
        elif canonical_currency == "Dólar Contado con Liqui":
            inv_cap = net_invested_ars / median_ccl if median_ccl > 0 else 0.0
        elif canonical_currency == "Dólar Oficial":
            rate = float(aligned_oficial.get(d, oficial_hoy)) if aligned_oficial is not None else oficial_hoy
            inv_cap = net_invested_ars / rate if rate > 0 else 0.0
        else:
            inv_cap = net_invested_ars

        portfolio_values.append(port_val)
        invested_capitals.append(inv_cap)

    # ── 4. Calcular TWR Geométrico ────────────────────────────────────────────
    twr_cumulative = [0.0]
    compound = 1.0

    for i in range(1, len(portfolio_values)):
        v_prev = portfolio_values[i - 1]
        v_curr = portfolio_values[i]
        d_curr = daily_dates[i]

        net_flow = cashflow_map.get(d_curr, 0.0)
        denom = v_prev + max(net_flow, 0.0)

        if denom > 0:
            r_t = (v_curr - (v_prev + net_flow)) / denom
            r_t = max(-0.5, min(r_t, 0.5))  # clamp diario
            compound *= (1.0 + r_t)
        twr_cumulative.append(round((compound - 1.0) * 100.0, 4))

    # ── 5. Filtrar al período solicitado ──────────────────────────────────────
    period_start_str = period_start_dt.strftime("%Y-%m-%d")

    if period == "1D":
        # Para 1D tomar los últimos 2 puntos para reflejar la variación de la última rueda
        filtered_idx = list(range(max(0, len(daily_dates) - 2), len(daily_dates)))
    else:
        filtered_idx = [i for i, d in enumerate(daily_dates) if d >= period_start_str]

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
            "benchmark_pct": spy_pct,       # Compatibilidad (SPY)
            "benchmark_spy_pct": spy_pct,   # S&P 500
            "benchmark_qqq_pct": qqq_pct,   # Nasdaq 100
        })

    period_return_pct = round(twr_cumulative[filtered_idx[-1]] - offset, 4) if filtered_idx else 0.0
    period_pnl = round(portfolio_values[filtered_idx[-1]] - portfolio_values[filtered_idx[0]], 2) if filtered_idx else 0.0
    bench_spy_final = series_out[-1]["benchmark_spy_pct"] if series_out and series_out[-1]["benchmark_spy_pct"] is not None else None
    bench_qqq_final = series_out[-1]["benchmark_qqq_pct"] if series_out and series_out[-1]["benchmark_qqq_pct"] is not None else None
    alpha_spy = round(period_return_pct - bench_spy_final, 4) if bench_spy_final is not None else None
    alpha_qqq = round(period_return_pct - bench_qqq_final, 4) if bench_qqq_final is not None else None

    # ── 6. Calcular Retornos Mensuales y Anuales (para Gráfico de Barras Bento) ─────
    MONTH_NAMES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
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
            last_idx = grp.index[-1]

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

            monthly_returns.append({
                "year": int(y),
                "month": int(m),
                "month_name": MONTH_NAMES[m - 1],
                "label": f"{MONTH_NAMES[m - 1]} {y}",
                "return_pct": round(m_ret, 2),
                "spy_pct": round(spy_m, 2) if spy_m is not None else 0.0,
                "qqq_pct": round(qqq_m, 2) if qqq_m is not None else 0.0,
            })

        # Retornos anuales
        for y, grp in calc_df.groupby("year"):
            first_idx = grp.index[0]
            last_idx = grp.index[-1]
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

            yearly_returns.append({
                "year": int(y),
                "label": str(y),
                "return_pct": round(y_ret, 2),
                "spy_pct": round(spy_y, 2) if spy_y is not None else 0.0,
                "qqq_pct": round(qqq_y, 2) if qqq_y is not None else 0.0,
            })
    except Exception as e:
        print(f"[WARN] performance_engine: Error calculando monthly/yearly returns: {e}")

    return {
        "period": period,
        "currency": currency,
        "currency_label": canonical_currency,
        "period_return_pct": period_return_pct,
        "period_pnl_amount": period_pnl,
        "benchmark_return_pct": bench_spy_final,   # Compatibilidad
        "benchmark_spy_pct": bench_spy_final,      # S&P 500
        "benchmark_qqq_pct": bench_qqq_final,      # Nasdaq 100
        "alpha_pct": alpha_spy,                    # Compatibilidad
        "alpha_spy_pct": alpha_spy,
        "alpha_qqq_pct": alpha_qqq,
        "series": series_out,
        "monthly_returns": monthly_returns,
        "yearly_returns": yearly_returns,
        "computed_at": datetime.now().isoformat()
    }


def _empty_result(period: str, currency: str, canonical_currency: str) -> Dict:
    return {
        "period": period,
        "currency": currency,
        "currency_label": canonical_currency,
        "period_return_pct": 0.0,
        "period_pnl_amount": 0.0,
        "benchmark_return_pct": None,
        "alpha_pct": None,
        "series": [],
        "monthly_returns": [],
        "yearly_returns": [],
        "computed_at": datetime.now().isoformat()
    }
