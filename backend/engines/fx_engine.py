# -*- coding: utf-8 -*-
"""
fx_engine.py — Re-exportador y puente hacia bna_exchange.py
Garantiza compatibilidad con módulos existentes.
"""

from bna_exchange import (
    get_bna_rates,
    get_bna_dolar_oficial,
    get_dolar_oficial_hoy,
    get_dolar_oficial_history,
    get_oficial_rate_at_date,
)

__all__ = [
    "get_bna_rates",
    "get_bna_dolar_oficial",
    "get_dolar_oficial_hoy",
    "get_dolar_oficial_history",
    "get_oficial_rate_at_date",
]
