# core_backend_init.py
import pandas as pd
import numpy as np
from typing import Dict, Any, List, Optional

# =====================================================================
# 1. UNIVERSO PRE-CARGADO (32 ACTIVOS: CARTERA + HISTORIAL + WATCHLIST)
# =====================================================================
ASSET_UNIVERSE: Dict[str, Dict[str, Any]] = {
    # Posiciones Abiertas Actuales
    "META.BA":  {"underlying": "META",  "ratio": 24.0,  "type": "CEDEAR",  "sector": "Big Tech",        "superinvestors": ["Chase Coleman • Tiger Global (14,2%)", "David Tepper • Appaloosa (11,5%)", "Terry Smith • Fundsmith (7,4%)"]},
    "NVDA.BA":  {"underlying": "NVDA",  "ratio": 24.0,  "type": "CEDEAR",  "sector": "Semis / AI",      "superinvestors": ["Stanley Druckenmiller • Duquesne (11,8%)", "Ken Griffin • Citadel (2,9%)", "Baillie Gifford (6,4%)"]},
    "VST.BA":   {"underlying": "VST",   "ratio": 26.0,  "type": "CEDEAR",  "sector": "Utilities / AI",  "superinvestors": ["Stanley Druckenmiller • Duquesne (12,4%)", "Daniel Loeb • Third Point (7,2%)"]},
    "NU.BA":    {"underlying": "NU",    "ratio": 2.0,   "type": "CEDEAR",  "sector": "Fintech",         "superinvestors": ["Baillie Gifford (4,8%)", "Chase Coleman • Tiger Global (6,1%)", "Warren Buffett • Berkshire (2,8%)"]},

    # Historial Operado en el CSV
    "TSM.BA":   {"underlying": "TSM",   "ratio": 9.0,   "type": "CEDEAR",  "sector": "Semis / AI",      "superinvestors": ["David Tepper • Appaloosa (7,8%)", "Stanley Druckenmiller • Duquesne (4,1%)", "Ken Fisher • Fisher Asset (3,2%)"]},
    "MSFT.BA":  {"underlying": "MSFT",  "ratio": 30.0,  "type": "CEDEAR",  "sector": "Big Tech",        "superinvestors": ["Bill & Melinda Gates Trust (32,1%)", "Terry Smith • Fundsmith (8,3%)", "Chris Hohn • TCI (10,5%)"]},
    "GOOGL.BA": {"underlying": "GOOGL", "ratio": 58.0,  "type": "CEDEAR",  "sector": "Big Tech",        "superinvestors": ["Bill Ackman • Pershing Square (15,8%)", "Seth Klarman • Baupost (8,4%)", "Li Lu • Himalaya (24,1%)"]},
    "AMZN.BA":  {"underlying": "AMZN",  "ratio": 144.0, "type": "CEDEAR",  "sector": "Big Tech",        "superinvestors": ["David Tepper • Appaloosa (9,6%)", "Chase Coleman • Tiger Global (8,2%)", "Ken Fisher • Fisher Asset (3,4%)"]},
    "MELI.BA":  {"underlying": "MELI",  "ratio": 120.0, "type": "CEDEAR",  "sector": "E-Commerce",      "superinvestors": ["Baillie Gifford (8,5%)", "Stanley Druckenmiller • Duquesne (5,2%)"]},
    "VIST.BA":  {"underlying": "VIST",  "ratio": 3.0,   "type": "CEDEAR",  "sector": "Energy",          "superinvestors": ["Rob Citrone • Discovery Capital (14,6%)", "Fidelity Institutional (4,2%)"]},
    "JD.BA":    {"underlying": "JD",    "ratio": 4.0,   "type": "CEDEAR",  "sector": "China Tech",      "superinvestors": ["Michael Burry • Scion (9,8%)", "David Tepper • Appaloosa (6,5%)"]},
    "YPFD.BA":  {"underlying": "YPF",   "ratio": 1.0,   "type": "ARG_ADR", "sector": "Argentina Energy","superinvestors": ["Stanley Druckenmiller • Duquesne (6,8%)", "Rob Citrone • Discovery (8,4%)"]},
    "GGAL.BA":  {"underlying": "GGAL",  "ratio": 10.0,  "type": "ARG_ADR", "sector": "Argentina Banks", "superinvestors": ["Rob Citrone • Discovery (11,2%)", "BlackRock LatAm (3,9%)"]},
    "BMA.BA":   {"underlying": "BMA",   "ratio": 10.0,  "type": "ARG_ADR", "sector": "Argentina Banks", "superinvestors": ["Discovery Capital (7,4%)", "Redwood Capital (5,1%)"]},
    "BBAR.BA":  {"underlying": "BBAR",  "ratio": 3.0,   "type": "ARG_ADR", "sector": "Argentina Banks", "superinvestors": ["Fidelity Emerging Markets (4,5%)"]},
    "PAMPB.BA": {"underlying": "PAM",   "ratio": 25.0,  "type": "ARG_ADR", "sector": "Argentina Energy","superinvestors": ["Rob Citrone • Discovery (7,8%)", "PointState Capital (5,9%)"]},
    "EDN.BA":   {"underlying": "EDN",   "ratio": 20.0,  "type": "ARG_ADR", "sector": "Argentina Util.", "superinvestors": ["Fidelity LatAm (3,8%)"]},
    "BYMA.BA":  {"underlying": None,    "ratio": 1.0,   "type": "LOCAL",   "sector": "Argentina Mkt",   "superinvestors": ["Local Institutional (8,2%)"]},
    "GD35X.BA": {"underlying": None,    "ratio": 1.0,   "type": "BOND",    "sector": "Sovereign Bond",  "superinvestors": ["Fixed Income Funds (12,0%)"]},

    # Watchlist Pre-cargada de Mercado
    "ASML.BA":  {"underlying": "ASML",  "ratio": 146.0, "type": "CEDEAR",  "sector": "Semis / AI",      "superinvestors": ["Baillie Gifford (7,1%)", "Ken Fisher • Fisher Asset (3,8%)"]},
    "AVGO.BA":  {"underlying": "AVGO",  "ratio": 39.0,  "type": "CEDEAR",  "sector": "Semis / AI",      "superinvestors": ["Stanley Druckenmiller • Duquesne (8,9%)", "Ken Griffin • Citadel (3,5%)"]},
    "AMD.BA":   {"underlying": "AMD",   "ratio": 10.0,  "type": "CEDEAR",  "sector": "Semis / AI",      "superinvestors": ["Ken Griffin • Citadel (4,2%)", "Philippe Laffont • Coatue (6,8%)"]},
    "UBER.BA":  {"underlying": "UBER",  "ratio": 2.0,   "type": "CEDEAR",  "sector": "Mobility / Tech", "superinvestors": ["Bill Ackman • Pershing (9,2%)", "David Tepper • Appaloosa (7,4%)", "Brad Gerstner • Altimeter (11,0%)"]},
    "BKNG.BA":  {"underlying": "BKNG",  "ratio": 700.0, "type": "CEDEAR",  "sector": "Travel / Tech",   "superinvestors": ["Pat Dorsey • Dorsey Asset (14,5%)", "Wedgewood Partners (8,2%)"]},
    "V.BA":     {"underlying": "V",     "ratio": 18.0,  "type": "CEDEAR",  "sector": "Payments",        "superinvestors": ["Warren Buffett • Berkshire (2,9%)", "Chris Hohn • TCI (12,1%)", "Chuck Akre • Akre Capital (8,7%)"]},
    "MA.BA":    {"underlying": "MA",    "ratio": 33.0,  "type": "CEDEAR",  "sector": "Payments",        "superinvestors": ["Warren Buffett • Berkshire (1,8%)", "Chuck Akre (9,4%)", "Terry Smith • Fundsmith (7,1%)"]},
    "XLV.BA":   {"underlying": "XLV",   "ratio": 29.0,  "type": "CEDEAR",  "sector": "Healthcare ETF",  "superinvestors": ["Institutional Sector ETF (10,0%)"]},
    "LLY.BA":   {"underlying": "LLY",   "ratio": 56.0,  "type": "CEDEAR",  "sector": "Healthcare",      "superinvestors": ["Ken Fisher • Fisher Asset (4,5%)", "Vanguard Health Care (6,2%)"]},
    "UNH.BA":   {"underlying": "UNH",   "ratio": 33.0,  "type": "CEDEAR",  "sector": "Healthcare",      "superinvestors": ["Dodge & Cox (5,8%)", "Chris Davis • Davis Selected (6,4%)"]},
    "AAPL.BA":  {"underlying": "AAPL",  "ratio": 20.0,  "type": "CEDEAR",  "sector": "Big Tech",        "superinvestors": ["Warren Buffett • Berkshire (22,4%)", "Ken Fisher • Fisher Asset (4,1%)"]},
    "NFLX.BA":  {"underlying": "NFLX",  "ratio": 48.0,  "type": "CEDEAR",  "sector": "Media / Tech",    "superinvestors": ["Philippe Laffont • Coatue (8,4%)", "Chase Coleman • Tiger Global (6,9%)"]},
    "BRKB.BA":  {"underlying": "BRK-B", "ratio": 22.0,  "type": "CEDEAR",  "sector": "Conglomerate",    "superinvestors": ["Warren Buffett (100,0%)", "Bill & Melinda Gates Trust (16,8%)"]},
    "SPY.BA":   {"underlying": "SPY",   "ratio": 20.0,  "type": "CEDEAR",  "sector": "Benchmark ETF",   "superinvestors": ["S&P 500 Benchmark"]},
    "QQQ.BA":   {"underlying": "QQQ",   "ratio": 20.0,  "type": "CEDEAR",  "sector": "Benchmark ETF",   "superinvestors": ["Nasdaq 100 Benchmark"]}
}

from cedear_catalog import CEDEAR_CATALOG, lookup_cedear

# Combinar catálogo universal en ASSET_UNIVERSE enriqueciendo regiones y nombres
for ticker_ba, cat_data in CEDEAR_CATALOG.items():
    if ticker_ba not in ASSET_UNIVERSE:
        ASSET_UNIVERSE[ticker_ba] = {
            "underlying": cat_data.get("underlying"),
            "ratio": cat_data.get("ratio", 1.0),
            "type": cat_data.get("type", "CEDEAR"),
            "sector": cat_data.get("sector", "Other"),
            "region": cat_data.get("region", "Emergentes / Global"),
            "company_name": cat_data.get("name", ticker_ba),
            "superinvestors": []
        }
    else:
        ASSET_UNIVERSE[ticker_ba]["region"] = cat_data.get("region", "EE.UU.")
        ASSET_UNIVERSE[ticker_ba]["company_name"] = cat_data.get("name", ticker_ba)


def resolve_asset_info(symbol: str) -> Dict[str, Any]:
    """Resuelve metadatos de cualquier símbolo BYMA o ADR subyacente contra ASSET_UNIVERSE y CEDEAR_CATALOG."""
    s = str(symbol or "").strip().upper()
    if s in ASSET_UNIVERSE:
        return ASSET_UNIVERSE[s]
    s_ba = s if s.endswith(".BA") else f"{s}.BA"
    if s_ba in ASSET_UNIVERSE:
        return ASSET_UNIVERSE[s_ba]
    cat = lookup_cedear(s)
    if cat:
        return {
            "underlying": cat.get("underlying"),
            "ratio": float(cat.get("ratio", 1.0)),
            "type": cat.get("type", "CEDEAR"),
            "sector": cat.get("sector", "Other"),
            "region": cat.get("region", "EE.UU."),
            "company_name": cat.get("name", s),
            "superinvestors": [],
        }
    return {
        "underlying": s.replace(".BA", ""),
        "ratio": 1.0,
        "type": "CEDEAR",
        "sector": "Other",
        "region": "EE.UU.",
        "company_name": s.replace(".BA", ""),
        "superinvestors": [],
    }


import time
from datetime import datetime
import httpx
import yfinance as yf

# Caché en memoria de precios históricos para no repetir descargas de yfinance
_HIST_PRICES_CACHE: Dict[str, Any] = {
    "close_df": None,
    "ccl_series": None,
    "timestamp": 0.0,
    "symbols_hash": "",
    "ttl_seconds": 900  # 15 minutos
}


def get_historical_transaction_pricing(symbols: List[str], min_date_str: str = "2024-01-01", refresh: bool = False):
    """
    Descarga y cachea la matriz histórica de precios de cierre para los subyacentes en NYSE
    y la serie histórica de CCL de mercado libre (daily_fx_rates + GGAL.BA * 10 / GGAL).
    Devuelve un helper `get_unit_price_usd(symbol, trade_date_str, price_ars) -> float`
    que retorna el precio unitario real en USD de 1 CEDEAR en la fecha exacta de la transacción.
    """
    now = time.time()
    symbols_clean = [s for s in symbols if s]
    symbols_key = ",".join(sorted(set(symbols_clean)))
    cached = _HIST_PRICES_CACHE

    if (
        not refresh
        and cached["close_df"] is not None
        and (now - cached["timestamp"] < cached["ttl_seconds"])
        and cached["symbols_hash"] == symbols_key
    ):
        close_df = cached["close_df"]
        ccl_series = cached["ccl_series"]
    else:
        underlyings = sorted(set(
            resolve_asset_info(s).get("underlying")
            for s in symbols_clean
            if resolve_asset_info(s).get("underlying") and isinstance(resolve_asset_info(s).get("underlying"), str)
        ))
        download_list = list(set(underlyings + ["GGAL", "GGAL.BA", "ARS=X"]))
        start_dt = min_date_str if min_date_str else "2024-01-01"
        try:
            from database import get_daily_fx_rates_map, bulk_upsert_daily_fx_rates
            db_fx_map = get_daily_fx_rates_map(start_date=start_dt)
        except Exception:
            db_fx_map = {}

        try:
            p1 = int(pd.to_datetime(start_dt).timestamp())
            p2 = int(datetime.now().timestamp()) + 86400
            series_dict = {}
            with httpx.Client(verify=False, timeout=8.0, headers={"User-Agent": "Mozilla/5.0"}) as client:
                for sym in download_list:
                    try:
                        url = f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?period1={p1}&period2={p2}&interval=1d"
                        r = client.get(url)
                        if r.status_code == 200:
                            data = r.json().get("chart", {}).get("result", [{}])[0]
                            ts = data.get("timestamp", [])
                            closes = data.get("indicators", {}).get("quote", [{}])[0].get("close", [])
                            if ts and closes:
                                dates = pd.to_datetime([datetime.fromtimestamp(t).strftime("%Y-%m-%d") for t in ts])
                                series_dict[sym] = pd.Series(closes, index=dates).dropna()
                    except Exception:
                        pass
            close_df = pd.DataFrame(series_dict)
            if "GGAL" in close_df.columns and "GGAL.BA" in close_df.columns:
                ccl_series = (close_df["GGAL.BA"] * 10.0 / close_df["GGAL"]).dropna()
            else:
                ccl_series = pd.Series(dtype=float)

            # Superponer registros de daily_fx_rates (PostgreSQL/SQLite) y persistir históricos faltantes
            fx_to_save = []
            ofi_col = close_df["ARS=X"].dropna() if "ARS=X" in close_df.columns else pd.Series(dtype=float)
            for dt_idx, ccl_v in ccl_series.items():
                d_key = dt_idx.strftime("%Y-%m-%d")
                if d_key not in db_fx_map and ccl_v > 0:
                    ofi_v = float(ofi_col.loc[dt_idx]) if dt_idx in ofi_col.index else None
                    fx_to_save.append({"date": d_key, "ccl": float(ccl_v), "oficial": ofi_v})

            for d_key, fx_vals in db_fx_map.items():
                if fx_vals.get("ccl", 0) > 0:
                    ccl_series.loc[pd.Timestamp(d_key)] = float(fx_vals["ccl"])

            if not ccl_series.empty:
                ccl_series = ccl_series.sort_index().ffill().bfill()
            else:
                ccl_series = pd.Series(1615.0, index=close_df.index if not close_df.empty else pd.date_range("2024-01-01", datetime.now().strftime("%Y-%m-%d")))

            if fx_to_save:
                try:
                    bulk_upsert_daily_fx_rates(fx_to_save)
                except Exception:
                    pass
        except Exception:
            close_df = pd.DataFrame()
            ccl_series = pd.Series(1615.0, index=pd.date_range("2024-01-01", datetime.now().strftime("%Y-%m-%d")))

        _HIST_PRICES_CACHE["close_df"] = close_df
        _HIST_PRICES_CACHE["ccl_series"] = ccl_series
        _HIST_PRICES_CACHE["timestamp"] = now
        _HIST_PRICES_CACHE["symbols_hash"] = symbols_key

    def get_unit_price_usd(symbol: str, trade_date_str: str, purchase_price_ars: float) -> float:
        """Determina el precio unitario en USD de 1 CEDEAR en la fecha de la transacción."""
        mapping = resolve_asset_info(symbol)
        ratio = float(mapping.get("ratio", 1.0))
        und = mapping.get("underlying")
        ds = str(trade_date_str).replace("-", "").replace("/", "")[:8]
        try:
            dt = pd.Timestamp(f"{ds[:4]}-{ds[4:6]}-{ds[6:8]}")
        except Exception:
            dt = pd.Timestamp.now()

        # 1. Prioridad: Cierre real del subyacente en NYSE dividido el ratio oficial
        if und and not close_df.empty and und in close_df.columns:
            sub = close_df[und].dropna()
            idx = sub.index[sub.index <= dt]
            if len(idx) > 0:
                p_usd_und = float(sub.loc[idx[-1]])
            elif len(sub) > 0:
                p_usd_und = float(sub.iloc[0])
            else:
                p_usd_und = 0.0
            if p_usd_und > 0 and ratio > 0:
                return p_usd_und / ratio

        # 2. Fallback: Activos locales o bonos divididos por el CCL implícito histórico de esa fecha
        if not ccl_series.empty:
            idx_ccl = ccl_series.index[ccl_series.index <= dt]
            if len(idx_ccl) > 0:
                ccl_val = float(ccl_series.loc[idx_ccl[-1]])
            else:
                ccl_val = float(ccl_series.iloc[0])
            if ccl_val > 0:
                return purchase_price_ars / ccl_val

        return purchase_price_ars / 1615.0

    return get_unit_price_usd


# =====================================================================
# 2. PARSER CRONOLÓGICO DE YAHOO FINANCE CSV (BIMONEDA ARS / USD HISTÓRICO)
# =====================================================================
def parse_yahoo_portfolio_csv(filepath: str, refresh: bool = False) -> Dict[str, Any]:
    df = pd.read_csv(filepath)
    
    df['Trade_Date_Parsed'] = pd.to_datetime(
        df['Trade Date'].astype(str).str.split('.').str[0],
        format='%Y%m%d',
        errors='coerce'
    )
    df['Quantity'] = pd.to_numeric(df['Quantity'], errors='coerce').fillna(0.0)
    df['Purchase Price'] = pd.to_numeric(df['Purchase Price'], errors='coerce').fillna(0.0)
    df['Current Price'] = pd.to_numeric(df['Current Price'], errors='coerce')
    
    symbols_list = df['Symbol'].dropna().unique().tolist()
    min_date_val = str(df['Trade_Date_Parsed'].min().date()) if not df['Trade_Date_Parsed'].dropna().empty else "2024-01-01"
    get_price_usd_fn = get_historical_transaction_pricing(symbols_list, min_date_str=min_date_val, refresh=refresh)

    open_positions, closed_positions, anomalies = [], [], []

    for symbol, group in df.groupby('Symbol', sort=False):
        group = group.copy()
        group['tx_order'] = group['Transaction Type'].map({'BUY': 0, 'SELL': 1}).fillna(2)
        group = group.sort_values(['Trade_Date_Parsed', 'tx_order'], ascending=[True, True])
        
        open_qty = 0.0
        open_cost_ars = 0.0
        open_cost_usd = 0.0
        realized_pnl_ars = 0.0
        realized_pnl_usd = 0.0
        
        for _, row in group.iterrows():
            qty = float(row['Quantity'])
            price = float(row['Purchase Price'])
            tx_type = str(row['Transaction Type']).upper().strip()
            trade_date_str = str(row['Trade Date']).split('.')[0]
            unit_price_usd = get_price_usd_fn(symbol, trade_date_str, price)
            
            if tx_type == 'BUY':
                open_cost_ars += qty * price
                open_cost_usd += qty * unit_price_usd
                open_qty += qty
            elif tx_type == 'SELL':
                if open_qty >= qty - 1e-6:
                    avg_cost_ars = open_cost_ars / open_qty if open_qty > 0 else 0.0
                    avg_cost_usd = open_cost_usd / open_qty if open_qty > 0 else 0.0
                    
                    sell_proceeds_ars = qty * price
                    sell_proceeds_usd = qty * unit_price_usd
                    
                    realized_pnl_ars += sell_proceeds_ars - (qty * avg_cost_ars)
                    realized_pnl_usd += sell_proceeds_usd - (qty * avg_cost_usd)
                    
                    open_cost_ars -= qty * avg_cost_ars
                    open_cost_usd -= qty * avg_cost_usd
                    open_qty -= qty
                    if open_qty < 1e-5:
                        open_qty = 0.0
                        open_cost_ars = 0.0
                        open_cost_usd = 0.0
                else:
                    missing_qty = round(qty - open_qty, 5)
                    anomalies.append({
                        "symbol": symbol,
                        "trade_date": str(row['Trade_Date_Parsed'].date()),
                        "missing_buy_qty": missing_qty,
                        "message": f"Venta de {qty} supera tenencia registrada ({round(open_qty, 2)}). Faltan {missing_qty} nominales de compra."
                    })
                    if open_qty > 0:
                        avg_cost_ars = open_cost_ars / open_qty
                        avg_cost_usd = open_cost_usd / open_qty
                        realized_pnl_ars += open_qty * (price - avg_cost_ars)
                        realized_pnl_usd += open_qty * (unit_price_usd - avg_cost_usd)
                    open_qty = 0.0
                    open_cost_ars = 0.0
                    open_cost_usd = 0.0

        curr_price = float(group['Current Price'].dropna().iloc[0]) if not group['Current Price'].dropna().empty else 0.0
        mapping = resolve_asset_info(symbol)
        ratio = float(mapping.get("ratio", 1.0))
        underlying_shares = (open_qty / ratio) if ratio > 0 else open_qty
        ppc_cedear_usd = (open_cost_usd / open_qty) if open_qty > 0 else 0.0
        ppc_underlying_usd = ppc_cedear_usd * ratio
        
        record = {
            "symbol_ba": symbol,
            "underlying_usd": mapping["underlying"],
            "conversion_ratio": ratio,
            "asset_type": mapping["type"],
            "sector": mapping["sector"],
            "superinvestors": mapping["superinvestors"],
            "open_qty": round(open_qty, 5),
            "underlying_shares": round(underlying_shares, 6),
            "ppc_ars": round(open_cost_ars / open_qty, 2) if open_qty > 0 else 0.0,
            "open_cost_ars": round(open_cost_ars, 2),
            "current_price_ars": curr_price,
            "current_value_ars": round(open_qty * curr_price, 2) if open_qty > 0 else 0.0,
            "unrealized_pnl_ars": round((open_qty * curr_price) - open_cost_ars, 2) if open_qty > 0 else 0.0,
            "unrealized_pct_ars": round((((open_qty * curr_price) / open_cost_ars) - 1) * 100, 2) if open_cost_ars > 0 else 0.0,
            "realized_pnl_ars": round(realized_pnl_ars, 2),
            # Moneda dura USD sin distorsión cambiaria
            "ppc_cedear_usd": round(ppc_cedear_usd, 4),
            "ppc_underlying_usd": round(ppc_underlying_usd, 2),
            "open_cost_usd": round(open_cost_usd, 2),
            "realized_pnl_usd": round(realized_pnl_usd, 2),
        }
        
        if open_qty > 0:
            open_positions.append(record)
        else:
            closed_positions.append(record)
            
    return {
        "open_positions": open_positions,
        "closed_positions": closed_positions,
        "anomalies": anomalies
    }


# =====================================================================
# 3. MOTOR DE VALOR INTRÍNSECO HÍBRIDO (WALL STREET + DCF/GRAHAM) & CCL
# =====================================================================
def calculate_fair_value_and_arbitrage(
    yf_info: Dict[str, Any],
    price_ars: Optional[float],
    conversion_ratio: float,
    median_market_ccl: float,
    aaa_bond_yield: float = 4.4,
    wacc: float = 0.095,
    terminal_growth: float = 0.035
) -> Dict[str, Any]:
    """
    Calcula:
    1. Fair Value Wall Street (Target Mean Price de analistas).
    2. Valor Intrínseco Matemático (Promedio entre DCF a 5 años y Fórmula de Benjamin Graham Revisada).
    3. Fair Value Compuesto (50% Wall Street + 50% Matemático) y Margen de Seguridad.
    4. Descuento desde el máximo de 52 semanas (52W Drawdown).
    5. Arbitraje local del CEDEAR (CCL implícito vs. Mediana del Mercado).
    """
    current_usd = float(yf_info.get("currentPrice") or yf_info.get("regularMarketPrice") or 0.0)
    if current_usd <= 0 and price_ars and price_ars > 0 and conversion_ratio > 0 and median_market_ccl > 0:
        current_usd = (price_ars * conversion_ratio) / median_market_ccl
    high_52w = float(yf_info.get("fiftyTwoWeekHigh") or current_usd)
    low_52w = float(yf_info.get("fiftyTwoWeekLow") or current_usd)

    # --- A. Consenso de Wall Street ---
    ws_target_mean = yf_info.get("targetMeanPrice")
    ws_target_high = yf_info.get("targetHighPrice")
    ws_target_low = yf_info.get("targetLowPrice")

    # --- B. Valor Intrínseco Matemático (DCF 5Y + Benjamin Graham) ---
    eps = yf_info.get("trailingEps") or yf_info.get("forwardEps") or 0.0
    fcf = yf_info.get("freeCashflow") or 0.0
    shares = yf_info.get("sharesOutstanding") or 0.0
    fcf_per_share = (fcf / shares) if (fcf > 0 and shares > 0) else 0.0

    # Tasa de crecimiento anual esperada (en % para Graham, en decimal para DCF)
    raw_growth = yf_info.get("earningsGrowth") or yf_info.get("revenueGrowth") or 0.10
    growth_pct = max(0.0, min(float(raw_growth) * 100.0, 20.0))  # Tope prudencial en 20% para Graham
    growth_dec = max(0.02, min(float(raw_growth), 0.25))         # Tope en 25% para DCF 5Y

    # 1. Fórmula de Benjamin Graham Revisada: V = (EPS * (8.5 + 2g) * 4.4) / Y
    graham_iv = 0.0
    if eps and eps > 0:
        graham_iv = (float(eps) * (8.5 + 2.0 * growth_pct) * 4.4) / aaa_bond_yield

    # 2. Modelo DCF Simplificado a 5 años por acción
    dcf_iv = 0.0
    fin_currency = str(yf_info.get("financialCurrency") or "USD").upper().strip()
    # Si la moneda financiera no es USD (ej. TSM en TWD o JD en CNY), el FCF viene en moneda local y distorsiona el DCF
    if fin_currency == "USD" and fcf_per_share > 0 and wacc > terminal_growth:
        pv_fcfs = sum(
            (fcf_per_share * ((1.0 + growth_dec) ** t)) / ((1.0 + wacc) ** t)
            for t in range(1, 6)
        )
        fcf_yr5 = fcf_per_share * ((1.0 + growth_dec) ** 5)
        terminal_val = (fcf_yr5 * (1.0 + terminal_growth)) / (wacc - terminal_growth)
        pv_terminal = terminal_val / ((1.0 + wacc) ** 5)
        dcf_iv = pv_fcfs + pv_terminal

    # Combinar modelos matemáticos disponibles
    math_models = [v for v in (graham_iv, dcf_iv) if v > 0]
    math_intrinsic_usd = float(np.mean(math_models)) if math_models else None

    # Tope prudencial: no superar 2.2x del precio actual (o 1.5x de ws_target_high) para evitar distorsiones
    if math_intrinsic_usd is not None and current_usd > 0:
        cap_val = current_usd * 2.2
        if ws_target_high and float(ws_target_high) > 0:
            cap_val = max(cap_val, float(ws_target_high) * 1.5)
        math_intrinsic_usd = min(math_intrinsic_usd, cap_val)

    # --- C. Fair Value Compuesto (50% Wall Street + 50% Matemático) ---
    available_fvs = [v for v in (ws_target_mean, math_intrinsic_usd) if v is not None and v > 0]
    composite_fv_usd = float(np.mean(available_fvs)) if available_fvs else current_usd

    upside_pct = (((composite_fv_usd - current_usd) / current_usd) * 100.0) if current_usd > 0 else 0.0
    margin_of_safety_pct = (((composite_fv_usd - current_usd) / composite_fv_usd) * 100.0) if composite_fv_usd > 0 else 0.0

    if upside_pct >= 15.0:
        valuation_status = "SUBVALUADA (Barata)"
    elif upside_pct <= -10.0:
        valuation_status = "SOBREVALUADA (Cara)"
    else:
        valuation_status = "EN PRECIO JUSTO"

    # --- D. Descuento Técnico desde Máximo de 52 Semanas ---
    drawdown_52w_pct = (((current_usd - high_52w) / high_52w) * 100.0) if high_52w > 0 else 0.0

    # --- E. Arbitraje Local del CEDEAR (CCL Implícito vs. Mediana) ---
    implied_ccl = None
    ccl_spread_pct = 0.0
    cedear_arb_status = "PARIDAD NORMAL"

    if price_ars and price_ars > 0 and current_usd > 0 and conversion_ratio > 0:
        implied_ccl = (price_ars * conversion_ratio) / current_usd
        if median_market_ccl > 0:
            ccl_spread_pct = ((implied_ccl - median_market_ccl) / median_market_ccl) * 100.0
            if ccl_spread_pct <= -1.5:
                cedear_arb_status = "CEDEAR BARATO (Desarbitrado)"
            elif ccl_spread_pct >= 1.5:
                cedear_arb_status = "CEDEAR CARO (Sobreparidad)"

    return {
        "current_price_usd": round(current_usd, 2),
        "ws_target_mean_usd": round(float(ws_target_mean), 2) if ws_target_mean else None,
        "ws_target_range_usd": [round(float(ws_target_low), 2), round(float(ws_target_high), 2)] if (ws_target_low and ws_target_high) else None,
        "graham_intrinsic_usd": round(graham_iv, 2) if graham_iv > 0 else None,
        "dcf_intrinsic_usd": round(dcf_iv, 2) if dcf_iv > 0 else None,
        "math_intrinsic_usd": round(math_intrinsic_usd, 2) if math_intrinsic_usd else None,
        "composite_fair_value_usd": round(composite_fv_usd, 2),
        "upside_potential_pct": round(upside_pct, 2),
        "margin_of_safety_pct": round(margin_of_safety_pct, 2),
        "valuation_status": valuation_status,
        "drawdown_52w_pct": round(drawdown_52w_pct, 2),
        "implied_ccl_ars": round(implied_ccl, 2) if implied_ccl else None,
        "ccl_spread_vs_market_pct": round(ccl_spread_pct, 2),
        "cedear_arbitrage_status": cedear_arb_status
    }
