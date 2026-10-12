# -*- coding: utf-8 -*-
"""
test_phase2.py -- AlphaCEDEAR Pro Terminal
Fase 2: Valida scoring_engine, swing_engine y asset_360.
Prueba: META.BA, NVDA.BA, VST.BA, NU.BA
"""

import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from pathlib import Path
BACKEND_DIR = Path(__file__).parent
sys.path.insert(0, str(BACKEND_DIR))

import yfinance as yf
import numpy as np

from core_backend_init import (
    ASSET_UNIVERSE,
    parse_yahoo_portfolio_csv,
    calculate_fair_value_and_arbitrage,
)
from engines.scoring_engine import compute_hybrid_score
from engines.swing_engine   import scan_swing_setups
from engines.asset_360      import get_asset_360

SEP  = "=" * 72
SEP2 = "-" * 72
TICKERS_BA = ["META.BA", "NVDA.BA", "VST.BA", "NU.BA"]


def fmt_ars(v):  return f"$ {v:>14,.2f} ARS"
def fmt_usd(v):  return f"$ {v:>10,.2f} USD"
def fmt_pct(v):  return f"{v:>+7.2f}%"


def main():
    CSV_PATH = BACKEND_DIR / "data" / "portfolio.csv"

    print(f"\n{SEP}")
    print("  AlphaCEDEAR Pro Terminal -- FASE 2 -- Engines Validation")
    print(SEP)

    # ── Pre-cargar datos del portfolio y yfinance ─────────────────────────────
    result   = parse_yahoo_portfolio_csv(str(CSV_PATH))
    open_pos = {p["symbol_ba"]: p for p in result["open_positions"]}

    # Fetch yfinance info para los 4 activos
    yf_data = {}
    implied_ccls = []
    print("\n  [NET] Descargando info de yfinance...")
    for ba in TICKERS_BA:
        uinfo = ASSET_UNIVERSE.get(ba, {})
        usd   = uinfo.get("underlying")
        if not usd:
            continue
        try:
            info = yf.Ticker(usd).info
            yf_data[ba] = info
            pos = open_pos.get(ba, {})
            price_ars = pos.get("current_price_ars", 0)
            ratio     = uinfo.get("ratio", 1.0)
            usd_price = float(info.get("currentPrice") or info.get("regularMarketPrice") or 0)
            if usd_price > 0 and price_ars > 0 and ratio > 0:
                implied_ccls.append((price_ars * ratio) / usd_price)
            print(f"    {ba:<12} ({usd}) -- OK")
        except Exception as e:
            print(f"    {ba:<12} -- ERROR: {e}")
            yf_data[ba] = {}

    median_ccl = float(np.median(implied_ccls)) if implied_ccls else 1615.0
    print(f"\n  [CCL] CCL Implicito Mediana: {fmt_ars(median_ccl)}")

    # ─────────────────────────────────────────────────────────────────────────
    # MODULO 1: SCORE HIBRIDO 50/50
    # ─────────────────────────────────────────────────────────────────────────
    print(f"\n{SEP}")
    print("  MODULO 1: SCORE HIBRIDO 50/50 (Fundamental + Tecnico)")
    print(SEP)

    scores = {}
    for ba in TICKERS_BA:
        uinfo = ASSET_UNIVERSE.get(ba, {})
        usd   = uinfo.get("underlying", ba.replace(".BA", ""))
        ratio = uinfo.get("ratio", 1.0)
        info  = yf_data.get(ba, {})
        pos   = open_pos.get(ba, {})

        val = calculate_fair_value_and_arbitrage(
            yf_info=info,
            price_ars=pos.get("current_price_ars", None),
            conversion_ratio=ratio,
            median_market_ccl=median_ccl,
        )

        print(f"\n  Calculando score para {ba} ({usd})...")
        result_score = compute_hybrid_score(
            ticker_ba=ba, ticker_usd=usd,
            yf_info=info, valuation=val,
            median_ccl=median_ccl,
            price_ars=pos.get("current_price_ars"),
            ratio=ratio,
        )
        scores[ba] = result_score

        fd = result_score["fundamental_detail"]
        td = result_score["technical_detail"]

        print(f"\n  +-- {ba:<12}  [{uinfo.get('sector','N/D')}]")
        print(f"  |  Score Hibrido (0-100)  : {result_score['hybrid_score']:>5.1f}  --> {result_score['signal']}")
        print(f"  |  Pata Fundamental (50)  : {result_score['fundamental_pts']:>5.1f} pts")
        print(f"  |    Valuacion sub-total  : {fd.get('fundamental_valuation_subtotal', 0):>5.1f} pts")
        print(f"  |      Upside vs FV       : {fd.get('upside_vs_fv_pts', 0):>4.1f}  Forward P/E: {fd.get('forward_pe_pts', 0):.1f}  PEG: {fd.get('peg_ratio_pts', 0):.1f}  EV/EBITDA: {fd.get('ev_ebitda_pts', 0):.1f}  FCF Yield: {fd.get('fcf_yield_pts', 0):.1f}")
        print(f"  |    Calidad sub-total    : {fd.get('fundamental_quality_subtotal', 0):>5.1f} pts")
        print(f"  |      ROE: {fd.get('roe_pts', 0):.1f}  ROIC: {fd.get('roic_proxy_pts', 0):.1f}  OpMgn: {fd.get('op_margin_pts', 0):.1f}  RevGr: {fd.get('revenue_growth_pts', 0):.1f}  EPS Gr: {fd.get('eps_growth_pts', 0):.1f}")
        print(f"  |  Pata Tecnica (50)      : {result_score['technical_pts']:>5.1f} pts")
        print(f"  |    Tendencia            : {td.get('technical_trend_subtotal', 0):>5.1f} pts  (EMA9/21: {td.get('vs_ema9_21_pts',0):.1f}  EMA50: {td.get('vs_ema50_pts',0):.1f}  SMA200: {td.get('vs_sma200_pts',0):.1f}  VWAP: {td.get('vs_vwap20_pts',0):.1f})")
        print(f"  |    Estructura/Descuento : {td.get('technical_structure_subtotal', 0):>5.1f} pts  (DD52W: {td.get('drawdown_52w_pct',0):+.1f}%  Pos52W: {td.get('pos_52w_range_pct',0):.0f}%)")
        print(f"  |    Momentum/Flujo       : {td.get('technical_momentum_subtotal', 0):>5.1f} pts  (RSI: {td.get('rsi14_value',0):.1f}  RVOL: {td.get('rvol_value',0):.2f})")
        print(f"  +-- Upside vs FV Compuesto: {fmt_pct(val['upside_potential_pct'])}  |  {val['valuation_status']}")

    # ─────────────────────────────────────────────────────────────────────────
    # TABLA RANKING
    # ─────────────────────────────────────────────────────────────────────────
    print(f"\n{SEP2}")
    print(f"  {'TICKER':<12} {'SCORE':>6} {'FUND':>6} {'TECH':>6}  SEÑAL")
    print(SEP2)
    sorted_scores = sorted(scores.items(), key=lambda x: x[1]["hybrid_score"], reverse=True)
    for ba, s in sorted_scores:
        print(f"  {ba:<12} {s['hybrid_score']:>6.1f} {s['fundamental_pts']:>6.1f} {s['technical_pts']:>6.1f}  {s['signal']}")

    # ─────────────────────────────────────────────────────────────────────────
    # MODULO 2: SWING TRADING SCANNER
    # ─────────────────────────────────────────────────────────────────────────
    print(f"\n{SEP}")
    print("  MODULO 2: SWING TRADING SCANNER (LONG / SHORT)")
    print(SEP)

    for ba in TICKERS_BA:
        usd = ASSET_UNIVERSE.get(ba, {}).get("underlying", ba.replace(".BA", ""))
        print(f"\n  Escaneando {ba} ({usd})...")
        sw = scan_swing_setups(usd)

        if "error" in sw:
            print(f"    [WARN] {sw['error']}")
            continue

        print(f"  +-- {usd:<8}  Close: {fmt_usd(sw['last_close'])}  ATR: {sw['atr14']:.2f}  RSI: {sw['rsi14']:.1f}  RVOL: {sw['rvol']:.2f}")
        print(f"  |   EMAs -- 9: {sw['ema9']:.2f}  21: {sw['ema21']:.2f}  50: {sw['ema50']:.2f}  200: {sw['sma200'] or 'N/D'}  VWAP20: {sw['vwap20']:.2f}")

        smc = sw["smc"]
        sweep = smc["liquidity_sweep"]
        obs   = smc["order_blocks"]
        fvgs  = smc["fvg"]
        print(f"  |   SMC -- Bullish Sweep: {sweep['bullish_sweep']}  Bearish Sweep: {sweep['bearish_sweep']}")
        if obs.get("demand_ob"):
            d = obs["demand_ob"]
            print(f"  |         Demand OB: {d['zone_low']:.2f} - {d['zone_high']:.2f}  (hace {d['bars_ago']} ruedas)")
        if obs.get("supply_ob"):
            s = obs["supply_ob"]
            print(f"  |         Supply OB: {s['zone_low']:.2f} - {s['zone_high']:.2f}  (hace {s['bars_ago']} ruedas)")
        if fvgs.get("bullish_fvg"):
            f = fvgs["bullish_fvg"]
            print(f"  |         Bullish FVG: {f['fvg_low']:.2f} - {f['fvg_high']:.2f}  Precio dentro: {f['price_inside']}")
        if fvgs.get("bearish_fvg"):
            f = fvgs["bearish_fvg"]
            print(f"  |         Bearish FVG: {f['fvg_low']:.2f} - {f['fvg_high']:.2f}  Precio dentro: {f['price_inside']}")

        if sw["longs"]:
            print(f"  |   >>> OPORTUNIDADES LONG ({len(sw['longs'])})")
            for setup in sw["longs"]:
                print(f"  |     [{setup['conviction']:>4.0f}%] {setup['setup_name']}")
                print(f"  |       Entrada: {fmt_usd(setup['entry_price'])}  SL: {fmt_usd(setup['stop_loss'])}  TP1: {fmt_usd(setup['take_profit1'])}  TP2: {fmt_usd(setup['take_profit2'])}  R:R={setup['risk_reward']}")
                print(f"  |       Notas: {' | '.join(setup['notes'][:3])}")
        else:
            print(f"  |   >>> No hay setups LONG con R:R >= 1.8")

        if sw["shorts"]:
            print(f"  |   >>> OPORTUNIDADES SHORT ({len(sw['shorts'])})")
            for setup in sw["shorts"]:
                print(f"  |     [{setup['conviction']:>4.0f}%] {setup['setup_name']}")
                print(f"  |       Entrada: {fmt_usd(setup['entry_price'])}  SL: {fmt_usd(setup['stop_loss'])}  TP1: {fmt_usd(setup['take_profit1'])}  TP2: {fmt_usd(setup['take_profit2'])}  R:R={setup['risk_reward']}")
                print(f"  |       Notas: {' | '.join(setup['notes'][:3])}")
        else:
            print(f"  |   >>> No hay setups SHORT con R:R >= 1.8")
        print(f"  +{'─'*68}")

    # ─────────────────────────────────────────────────────────────────────────
    # MODULO 3: ASSET 360 (Balances, Smart Money, Noticias)
    # ─────────────────────────────────────────────────────────────────────────
    print(f"\n{SEP}")
    print("  MODULO 3: ANALISIS 360 GRADOS (Balances / Smart Money / Noticias)")
    print(SEP)

    for ba in TICKERS_BA:
        print(f"\n  Analizando 360 grados: {ba}...")
        a360 = get_asset_360(ba)

        if "error" in a360:
            print(f"    [ERR] {a360['error']}")
            continue

        print(f"\n  +-- {a360['ba_symbol']:<12}  {a360['company_name']}  [{a360['sector']}]")

        # Balances
        earn = a360["earnings"]
        print(f"  |   --- BALANCES Y GUIDANCE ---")
        hist = earn.get("last_4_quarters", [])
        if hist:
            for q in hist:
                beat = q.get("beat_miss", "N/D")
                flag = "[+]" if beat == "BEAT" else "[-]" if beat == "MISS" else "[ ]"
                surp = f"{q.get('surprise_pct', 0):+.1f}%" if q.get("surprise_pct") is not None else "N/D"
                print(f"  |     {flag} {q.get('quarter','?'):<12}  EPS Est: {q.get('eps_estimate','N/D')}  Real: {q.get('eps_actual','N/D')}  Surprise: {surp}")
        else:
            print(f"  |     Sin historial de balances disponible")

        fe = earn.get("forward_estimates", {})
        print(f"  |   Forward EPS: {fe.get('forward_eps','N/D')}  Forward P/E: {fe.get('forward_pe','N/D')}")
        print(f"  |   Rev Growth: {(fe.get('revenue_growth_yoy') or 0)*100:.1f}%  EPS Growth: {(fe.get('earnings_growth_yoy') or 0)*100:.1f}%")
        ned = earn.get("next_earnings_date", "N/D")
        dte = earn.get("days_to_earnings")
        print(f"  |   Proximo Balance: {ned}  ({dte} dias restantes)" if dte is not None else f"  |   Proximo Balance: {ned}")
        print(f"  |   Target WS: {fe.get('analyst_target_low','N/D')} - {fe.get('analyst_target_mean','N/D')} - {fe.get('analyst_target_high','N/D')} USD")

        # Smart Money
        sm = a360["smart_money"]
        print(f"  |   --- SMART MONEY ---")
        inst_str    = f"{sm.get('institutional_pct'):.2f}%" if sm.get('institutional_pct') is not None else "N/D"
        insider_str = f"{sm.get('insider_pct'):.2f}%"       if sm.get('insider_pct')       is not None else "N/D"
        print(f"  |   Institucionales: {inst_str}  Insiders: {insider_str}")
        print(f"  |   Superinversores (13F): {', '.join(sm.get('superinvestors_13f',[])[:3])}")
        top10 = sm.get("top10_funds", [])
        if top10:
            print(f"  |   Top Fondos Institucionales:")
            for f in top10[:5]:
                print(f"  |     {f.get('holder','N/D'):<40} {f.get('pct_out',0):.2f}%")
        cons = sm.get("analyst_consensus", {})
        if cons:
            total_recs = sum(cons.values())
            print(f"  |   Consenso Analistas: StrongBuy={cons.get('strong_buy',0)} Buy={cons.get('buy',0)} Hold={cons.get('hold',0)} Sell={cons.get('sell',0)} ({total_recs} total)")
        upg = sm.get("upgrades_downgrades", [])
        if upg:
            print(f"  |   Ultimos Upgrades/Downgrades:")
            for u in upg[:3]:
                print(f"  |     {u.get('date','?'):<12} {u.get('firm','?'):<25} --> {u.get('to_grade','?')} ({u.get('action','?')})")

        # Noticias
        news_data = a360["news"]
        summ      = news_data.get("sentiment_summary", {})
        print(f"  |   --- NOTICIAS ({len(news_data.get('articles',[]))} headlines) ---")
        print(f"  |   Flujo Sentimiento: {summ.get('flow','N/D')}  (Alcista={summ.get('alcista',0)} Neutral={summ.get('neutral',0)} Bajista={summ.get('bajista',0)})")
        for art in news_data.get("articles", [])[:4]:
            if "error" in art:
                continue
            sent_icon = "[^]" if art.get("sentiment") == "ALCISTA" else \
                        "[v]" if art.get("sentiment") == "BAJISTA" else "[-]"
            title = art.get("title", "N/D")[:60]
            print(f"  |   {sent_icon} {art.get('published','')[:10]}  {title}")

        print(f"  +{'─'*68}")

    print(f"\n{SEP}")
    print("  FASE 2 COMPLETADA CON EXITO. Lista para Fase 3 (FastAPI + SQLite).")
    print(f"{SEP}\n")


if __name__ == "__main__":
    main()
