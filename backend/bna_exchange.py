# -*- coding: utf-8 -*-
"""
bna_exchange.py — Módulo de Cotización Dólar Oficial del Banco de la Nación Argentina (BNA)
Extrae la cotización oficial directamente desde la web del Banco Nación:
  URL: https://www.bna.com.ar/Personas
  Selector: tabla con id `#billetes`, fila "Dolar U.S.A" (columnas: Compra / Venta)

Provee:
  - get_bna_rates(): Dict con cotización compra, venta, fecha y fuente BNA.
  - get_bna_dolar_oficial(): float con el valor oficial (tipo vendedor) del BNA.
  - get_dolar_oficial_hoy(): alias de conveniencia.
  - get_dolar_oficial_history(start): serie diaria histórica (yfinance ARS=X con ffill/bfill).
  - get_oficial_rate_at_date(date_str, history): cotización a una fecha específica.
"""

import time
import re
from datetime import datetime
from typing import Dict, Any, Optional
import requests
import urllib3
import pandas as pd
import yfinance as yf

# Suprimir advertencias de SSL para peticiones a sitios gubernamentales/bancarios
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

BNA_URL = "https://www.bna.com.ar/Personas"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
}

# Caché en memoria para evitar saturar la web del BNA
_BNA_CACHE: Dict[str, Any] = {
    "data": None,
    "timestamp": 0.0,
    "ttl_seconds": 600  # 10 minutos
}


def _parse_arg_number(val_str: str) -> float:
    """Convierte cadenas con formato numérico argentino (ej. '1.485,00' o '1535,00') a float."""
    clean = val_str.strip().replace(".", "").replace(",", ".")
    return float(clean)


def fetch_bna_table_data() -> Dict[str, Any]:
    """
    Obtiene la cotización oficial minorista de Banco Nación en tiempo real
    desde https://dolarapi.com/v1/dolares/oficial (con fallback a web BNA y Yahoo Finance).
    """
    now = time.time()
    if _BNA_CACHE["data"] and (now - _BNA_CACHE["timestamp"] < _BNA_CACHE["ttl_seconds"]):
        return _BNA_CACHE["data"]

    # 1. API pública oficial en tiempo real: Dólar Oficial Minorista BNA
    try:
        api_resp = requests.get("https://dolarapi.com/v1/dolares/oficial", timeout=5)
        if api_resp.status_code == 200:
            d = api_resp.json()
            venta = float(d.get("venta") or 0.0)
            compra = float(d.get("compra") or 0.0)
            fecha_upd = d.get("fechaActualizacion") or datetime.now().strftime("%d/%m/%Y %H:%M")
            if venta > 0:
                result = {
                    "moneda": "Dólar Oficial",
                    "nombre": "Oficial BNA",
                    "fuente": "Banco de la Nación Argentina (BNA / DolarApi)",
                    "fecha": fecha_upd,
                    "compra": compra,
                    "venta": venta,
                    "tipo_cambio": venta,  # tipo vendedor minorista
                    "status": "success",
                    "updated_at": datetime.now().isoformat()
                }
                _BNA_CACHE["data"] = result
                _BNA_CACHE["timestamp"] = now
                return result
    except Exception as e:
        print(f"[WARN] bna_exchange: DolarApi error ({e}). Intentando scraping BNA...")

    # 2. Fallback: Scraping directo de tabla #billetes en https://www.bna.com.ar/Personas
    try:
        from bs4 import BeautifulSoup
        resp = requests.get(BNA_URL, headers=HEADERS, verify=False, timeout=8)
        if resp.status_code == 200:
            soup = BeautifulSoup(resp.text, "html.parser")
            table = soup.find(id="billetes")
            if not table:
                for t in soup.find_all("table"):
                    if "Dolar U.S.A" in t.get_text():
                        table = t
                        break

            if table:
                fecha_str = ""
                th_list = table.find_all("th")
                if th_list:
                    fecha_str = th_list[0].get_text(strip=True)

                for row in table.find_all("tr"):
                    cells = [td.get_text(strip=True) for td in row.find_all(["td", "th"])]
                    if not cells:
                        continue
                    row_name = cells[0].strip()
                    if "Dolar U.S.A" in row_name or "Dolar USA" in row_name or "Dólar U.S.A" in row_name:
                        compra = _parse_arg_number(cells[1])
                        venta = _parse_arg_number(cells[2])
                        result = {
                            "moneda": "Dólar Oficial",
                            "nombre": "Oficial BNA",
                            "fuente": "Banco de la Nación Argentina (BNA)",
                            "fecha": fecha_str or datetime.now().strftime("%d/%m/%Y"),
                            "compra": compra,
                            "venta": venta,
                            "tipo_cambio": venta,
                            "status": "success",
                            "updated_at": datetime.now().isoformat()
                        }
                        _BNA_CACHE["data"] = result
                        _BNA_CACHE["timestamp"] = now
                        return result
    except Exception as e:
        print(f"[WARN] bna_exchange: Error scraping BNA ({e})")

    # Fallback 2: yfinance ARS=X
    try:
        yf_ticker = yf.Ticker("ARS=X").fast_info
        last_p = float(getattr(yf_ticker, "last_price", 0.0) or 0.0)
        if last_p > 0:
            result = {
                "moneda": "Dólar Oficial",
                "fuente": "Yahoo Finance ARS=X (Fallback)",
                "fecha": datetime.now().strftime("%d/%m/%Y"),
                "compra": round(last_p, 2),
                "venta": round(last_p, 2),
                "tipo_cambio": round(last_p, 2),
                "status": "fallback_yf",
                "updated_at": datetime.now().isoformat()
            }
            _BNA_CACHE["data"] = result
            _BNA_CACHE["timestamp"] = now
            return result
    except Exception:
        pass

    # Fallback 3: Último valor prudencial conocido
    fallback_val = 1535.0
    return {
        "moneda": "Dólar Oficial",
        "fuente": "Referencia Estática BNA",
        "fecha": datetime.now().strftime("%d/%m/%Y"),
        "compra": 1485.0,
        "venta": fallback_val,
        "tipo_cambio": fallback_val,
        "status": "fallback_static",
        "updated_at": datetime.now().isoformat()
    }


def get_bna_rates() -> Dict[str, Any]:
    """Retorna los datos completos de cotización del BNA."""
    return fetch_bna_table_data()


def get_bna_dolar_oficial() -> float:
    """Retorna el tipo de cambio vendedor del Dólar Oficial del BNA."""
    data = fetch_bna_table_data()
    return float(data.get("venta") or data.get("tipo_cambio") or 1535.0)


def get_dolar_oficial_hoy() -> float:
    """Alias para compatibilidad con el resto del sistema."""
    return get_bna_dolar_oficial()


def get_dolar_oficial_history(start: str = "2024-09-25") -> pd.Series:
    """
    Retorna una Serie pandas con el precio de cierre diario del dólar oficial (ARS/USD),
    desde `start` hasta hoy, con ffill y bfill aplicados para fines de semana y feriados.
    """
    try:
        df = yf.download("ARS=X", start=start, progress=False, auto_adjust=True)
        if df.empty:
            raise ValueError("Serie vacía de ARS=X")

        close_col = "Close"
        if isinstance(df.columns, pd.MultiIndex):
            close_col = ("Close", "ARS=X")

        series = df[close_col].copy()
        if hasattr(series.index, "tz_localize"):
            try:
                series.index = series.index.tz_localize(None)
            except Exception:
                pass

        full_idx = pd.date_range(start=start, end=datetime.today().strftime("%Y-%m-%d"), freq="D")
        series = series.reindex(full_idx).ffill().bfill()
        series.name = "usd_oficial_ars"
        return series

    except Exception as e:
        print(f"[WARN] bna_exchange.get_dolar_oficial_history: {e}. Usando serie constante.")
        hoy = get_dolar_oficial_hoy()
        idx = pd.date_range(start=start, end=datetime.today().strftime("%Y-%m-%d"), freq="D")
        return pd.Series(hoy, index=idx, name="usd_oficial_ars")


def get_oficial_rate_at_date(date_str: str, history: Optional[pd.Series] = None) -> float:
    """
    Devuelve el tipo de cambio oficial ARS/USD para una fecha dada (YYYYMMDD o YYYY-MM-DD).
    """
    ds = str(date_str).replace("-", "").replace("/", "")[:8]
    try:
        dt = pd.Timestamp(f"{ds[:4]}-{ds[4:6]}-{ds[6:8]}")
    except Exception:
        return get_dolar_oficial_hoy()

    if history is None:
        history = get_dolar_oficial_history()

    try:
        idx_norm = history.index.normalize()
        dt_norm = dt.normalize()
        if dt_norm in idx_norm:
            val = history[history.index.normalize() == dt_norm].iloc[0]
        else:
            sorted_ser = history.sort_index()
            pos = sorted_ser.index.searchsorted(dt, side="right") - 1
            if pos < 0:
                val = sorted_ser.iloc[0]
            elif pos >= len(sorted_ser):
                val = sorted_ser.iloc[-1]
            else:
                val = sorted_ser.iloc[pos]
        return float(val) if float(val) > 0 else get_dolar_oficial_hoy()
    except Exception:
        return get_dolar_oficial_hoy()
