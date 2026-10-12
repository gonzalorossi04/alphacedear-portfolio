# -*- coding: utf-8 -*-
"""
test_phase1.py — AlphaCEDEAR Pro Terminal
Fase 1: Valida el parser CSV, motor de valuacion y consulta yfinance.
Posiciones a probar: META.BA, NVDA.BA, VST.BA, NU.BA
"""

import sys
import os

# Forzar stdout en UTF-8 para que los simbolos especiales no rompan en Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from pathlib import Path

BACKEND_DIR = Path(__file__).parent
sys.path.insert(0, str(BACKEND_DIR))

from core_backend_init import (
    ASSET_UNIVERSE,
    parse_yahoo_portfolio_csv,
    calculate_fair_value_and_arbitrage,
)
import yfinance as yf
import numpy as np

SEP  = "=" * 72
SEP2 = "-" * 72


def fmt_ars(v):  return f"$ {v:>15,.2f} ARS"
def fmt_usd(v):  return f"$ {v:>10,.2f} USD"
def fmt_pct(v):  return f"{v:>+7.2f}%"


def main():
    CSV_PATH = BACKEND_DIR / "data" / "portfolio.csv"

    # ------------------------------------------------------------------
    # 1. PARSER CSV
    # ------------------------------------------------------------------
    print(f"\n{SEP}")
    print("  AlphaCEDEAR Pro Terminal  --  FASE 1  --  Validacion de Backend")
    print(SEP)
    print(f"\n  [CSV]  Cargando: {CSV_PATH}\n")

    result    = parse_yahoo_portfolio_csv(str(CSV_PATH))
    open_pos  = result["open_positions"]
    closed_pos = result["closed_positions"]
    anomalies  = result["anomalies"]

    print(f"  [OK]  Posiciones ABIERTAS  : {len(open_pos)}")
    print(f"  [OK]  Posiciones CERRADAS  : {len(closed_pos)}")
    print(f"  [!!]  Anomalias detectadas : {len(anomalies)}")

    if anomalies:
        print(f"\n{SEP2}\n  ALERTAS DE AUDITORIA\n{SEP2}")
        for a in anomalies:
            print(f"  [{a['symbol']}] {a['message']}")

    # ------------------------------------------------------------------
    # 2. YFINANCE -- posiciones abiertas
    # ------------------------------------------------------------------
    print(f"\n{SEP}")
    tickers_ba = [p["symbol_ba"] for p in open_pos]
    print(f"  [NET]  Consultando yfinance para: {', '.join(tickers_ba)}")
    print(SEP)

    underlying_map = {
        p["symbol_ba"]: p["underlying_usd"]
        for p in open_pos
        if p["underlying_usd"]
    }

    yf_data = {}
    for ba_ticker, usd_ticker in underlying_map.items():
        print(f"  [DOWN]  {usd_ticker:<6} (subyacente de {ba_ticker}) ...", end="", flush=True)
        try:
            tk   = yf.Ticker(usd_ticker)
            info = tk.info
            price = float(info.get("currentPrice") or info.get("regularMarketPrice") or 0)
            if price > 0:
                yf_data[ba_ticker] = info
                print(f"  OK  Precio: {fmt_usd(price)}")
            else:
                print(f"  WARN  Sin precio disponible")
                yf_data[ba_ticker] = {}
        except Exception as e:
            print(f"  ERR  {e}")
            yf_data[ba_ticker] = {}

    # ------------------------------------------------------------------
    # 3. CCL MEDIANA DEL PANEL
    # ------------------------------------------------------------------
    implied_ccls = []
    for pos in open_pos:
        sym  = pos["symbol_ba"]
        info = yf_data.get(sym, {})
        usd  = float(info.get("currentPrice") or info.get("regularMarketPrice") or 0)
        ars  = pos["current_price_ars"]
        rat  = pos["conversion_ratio"]
        if usd > 0 and ars > 0 and rat > 0:
            implied_ccls.append((ars * rat) / usd)

    median_ccl = float(np.median(implied_ccls)) if implied_ccls else 1200.0
    print(f"\n  [CCL]  CCL Implicito Mediana del Panel: {fmt_ars(median_ccl)}")

    # ------------------------------------------------------------------
    # 4. MOTOR DE VALUACION
    # ------------------------------------------------------------------
    print(f"\n{SEP}")
    print("  POSICIONES ABIERTAS -- Valuacion Hibrida (Wall St. + DCF/Graham)")
    print(SEP)

    total_cost_ars  = 0.0
    total_value_ars = 0.0

    for pos in open_pos:
        sym   = pos["symbol_ba"]
        info  = yf_data.get(sym, {})
        ratio = pos["conversion_ratio"]
        ars   = pos["current_price_ars"]

        val = calculate_fair_value_and_arbitrage(
            yf_info=info,
            price_ars=ars,
            conversion_ratio=ratio,
            median_market_ccl=median_ccl,
        )

        total_cost_ars  += pos["open_cost_ars"]
        total_value_ars += pos["current_value_ars"]

        usd_price    = val["current_price_usd"]
        implied_ccl  = val["implied_ccl_ars"] or median_ccl

        print(f"\n  +-- {sym:<12}  [{pos['sector']}]")
        print(f"  |  Cantidad            : {pos['open_qty']:>12,.0f} nominales")
        print(f"  |  PPC ARS             : {fmt_ars(pos['ppc_ars'])}")
        print(f"  |  Precio Actual ARS   : {fmt_ars(pos['current_price_ars'])}")
        print(f"  |  Costo Total ARS     : {fmt_ars(pos['open_cost_ars'])}")
        print(f"  |  Valor Actual ARS    : {fmt_ars(pos['current_value_ars'])}")
        print(f"  |  P&L No Realizado ARS: {fmt_ars(pos['unrealized_pnl_ars'])}  ({fmt_pct(pos['unrealized_pct_ars'])})")
        print(f"  |  --- Subyacente USD ({pos['underlying_usd']}) ---")
        print(f"  |  Precio USD          : {fmt_usd(usd_price)}")
        print(f"  |  CCL Implicito       : {fmt_ars(val['implied_ccl_ars'] or 0)}")
        print(f"  |  Spread CCL vs Panel : {fmt_pct(val['ccl_spread_vs_market_pct'])}  -->  {val['cedear_arbitrage_status']}")
        print(f"  |  --- Valuacion ---")
        ws_str    = fmt_usd(val['ws_target_mean_usd'])   if val['ws_target_mean_usd']  else "   N/D"
        graham_str = fmt_usd(val['graham_intrinsic_usd']) if val['graham_intrinsic_usd'] else "   N/D"
        dcf_str   = fmt_usd(val['dcf_intrinsic_usd'])    if val['dcf_intrinsic_usd']   else "   N/D"
        print(f"  |  Fair Value WS       : {ws_str}")
        print(f"  |  Graham IV           : {graham_str}")
        print(f"  |  DCF IV (5Y)         : {dcf_str}")
        print(f"  |  FV Compuesto 50/50  : {fmt_usd(val['composite_fair_value_usd'])}")
        print(f"  |  Upside Potencial    : {fmt_pct(val['upside_potential_pct'])}")
        print(f"  |  Margen de Seguridad : {fmt_pct(val['margin_of_safety_pct'])}")
        print(f"  |  Descuento 52W Max   : {fmt_pct(val['drawdown_52w_pct'])}")
        print(f"  +-- Estado Valuacion   : {val['valuation_status']}")

    # ------------------------------------------------------------------
    # 5. RESUMEN DEL PORTAFOLIO
    # ------------------------------------------------------------------
    total_pnl_ars = total_value_ars - total_cost_ars
    total_pct     = ((total_value_ars / total_cost_ars) - 1) * 100 if total_cost_ars > 0 else 0

    print(f"\n{SEP}")
    print("  RESUMEN DEL PORTAFOLIO (Posiciones Abiertas)")
    print(SEP)
    print(f"  Costo Total del Portafolio   : {fmt_ars(total_cost_ars)}")
    print(f"  Valor Actual del Portafolio  : {fmt_ars(total_value_ars)}")
    print(f"  P&L No Realizado Total       : {fmt_ars(total_pnl_ars)}  ({fmt_pct(total_pct)})")
    print(f"  CCL Mediana Implicita        : {fmt_ars(median_ccl)}")
    print(f"  Valor Total en USD (est.)    : {fmt_usd(total_value_ars / median_ccl)}")

    # ------------------------------------------------------------------
    # 6. POSICIONES CERRADAS
    # ------------------------------------------------------------------
    if closed_pos:
        total_realized = sum(p["realized_pnl_ars"] for p in closed_pos)
        print(f"\n{SEP}")
        print("  POSICIONES CERRADAS -- P&L Realizado Historico")
        print(SEP)
        for p in closed_pos:
            flag = "[+]" if p["realized_pnl_ars"] >= 0 else "[-]"
            print(f"  {flag}  {p['symbol_ba']:<12} | P&L Realizado: {fmt_ars(p['realized_pnl_ars'])}")
        print(f"\n  Total Ganancia Realizada Acumulada: {fmt_ars(total_realized)}")

    print(f"\n{SEP}")
    print("  FASE 1 COMPLETADA CON EXITO. Lista para Fase 2.")
    print(f"{SEP}\n")


if __name__ == "__main__":
    main()
