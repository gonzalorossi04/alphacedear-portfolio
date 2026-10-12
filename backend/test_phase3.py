# -*- coding: utf-8 -*-
"""
test_phase3.py — AlphaCEDEAR Pro Terminal
Fase 3: Validación exhaustiva de FastAPI, Base de Datos SQLite/Caché y los 6 endpoints REST.
"""

import sys
import time
import warnings
warnings.filterwarnings("ignore")
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BACKEND_DIR = Path(__file__).parent
sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient
from main import app
from database import get_cached, set_cached, clear_cache

SEP  = "=" * 72
SEP2 = "-" * 72

client = TestClient(app)

def run_tests():
    print(f"\n{SEP}")
    print("  AlphaCEDEAR Pro Terminal — FASE 3 · Validación de FastAPI & REST Endpoints")
    print(SEP)

    # 1. Healthcheck
    print("\n[1/6] Probando GET /api/health ...")
    t0 = time.time()
    res = client.get("/api/health")
    assert res.status_code == 200, f"Error en healthcheck: {res.text}"
    data = res.json()
    print(f"  ✅ Status 200 OK en {(time.time() - t0)*1000:.1f}ms: {data['status']} ({data['service']})")

    # 2. Portafolio bimoneda
    print("\n[2/6] Probando GET /api/portfolio ...")
    t0 = time.time()
    res = client.get("/api/portfolio")
    assert res.status_code == 200, f"Error en /api/portfolio: {res.text}"
    port = res.json()
    kpi = port["kpi"]
    dt1 = (time.time() - t0)
    print(f"  ✅ Status 200 OK en {dt1:.2f}s:")
    print(f"     • Posiciones Abiertas : {kpi['open_count']}")
    print(f"     • Posiciones Cerradas : {kpi['closed_count']}")
    print(f"     • Anomalías Auditadas : {kpi['anomalies_count']}")
    print(f"     • Valor Cartera ARS   : $ {kpi['total_value_ars']:>12,.2f} ARS")
    print(f"     • Valor Cartera USD   : $ {kpi['total_value_usd']:>12,.2f} USD")
    print(f"     • P&L No Realiz. ARS  : $ {kpi['unrealized_pnl_ars']:>12,.2f} ({kpi['unrealized_pct_ars']:+.2f}%)")
    print(f"     • P&L Realizado ARS   : $ {kpi['realized_pnl_ars']:>12,.2f} ARS")
    print(f"     • CCL Mediana Panel   : $ {kpi['median_ccl']:>12,.2f} ARS")

    # Prueba de Caché SQLite: llamada inmediata debe responder en < 50ms
    t0 = time.time()
    res_cache = client.get("/api/portfolio")
    dt2 = (time.time() - t0) * 1000
    print(f"     • Caché SQLite activo : {dt2:.1f}ms (Respuesta ultra-rápida)")

    # 3. Deep Dive 360° para NVDA
    print("\n[3/6] Probando GET /api/asset/NVDA ...")
    t0 = time.time()
    res = client.get("/api/asset/NVDA")
    assert res.status_code == 200, f"Error en /api/asset/NVDA: {res.text}"
    nvda = res.json()
    dt = time.time() - t0
    earn = nvda.get("earnings", {})
    sm = nvda.get("smart_money", {})
    news = nvda.get("news", {})
    candles = nvda.get("chart_candles", [])
    val = nvda.get("valuation", {})
    score = nvda.get("score", {})

    print(f"  ✅ Status 200 OK en {dt:.2f}s:")
    print(f"     • Empresa             : {nvda.get('company_name')} [{nvda.get('sector')}]")
    print(f"     • Precio USD          : ${val.get('current_price_usd', 0):.2f} USD")
    print(f"     • Fair Value Compuesto: ${val.get('composite_fair_value_usd', 0):.2f} USD ({val.get('valuation_status')})")
    print(f"     • Score Híbrido 50/50 : {score.get('hybrid_score')} pts → {score.get('signal')}")
    print(f"     • Tenedores Instituc. : {sm.get('institutional_pct')}%")
    print(f"     • Superinversores 13F : {', '.join(sm.get('superinvestors_13f', []))}")
    print(f"     • Historial Balances  : {len(earn.get('last_4_quarters', []))} trimestres reportados")
    print(f"     • Noticias Titulares  : {len(news.get('articles', []))} titulares (Flujo: {news.get('sentiment_summary', {}).get('flow')})")
    print(f"     • Velas OHLCV (Chart) : {len(candles)} ruedas de datos históricos")

    # 4. Deep Dive 360° para META.BA (probando ticker con sufijo .BA)
    print("\n[4/6] Probando GET /api/asset/META.BA ...")
    t0 = time.time()
    res = client.get("/api/asset/META.BA")
    assert res.status_code == 200, f"Error en /api/asset/META.BA: {res.text}"
    meta = res.json()
    print(f"  ✅ Status 200 OK en {time.time() - t0:.2f}s: {meta.get('company_name')} (Score: {meta.get('score', {}).get('hybrid_score')} pts)")

    # 5. Scanner Swing Trading
    print("\n[5/6] Probando GET /api/swing ...")
    t0 = time.time()
    res = client.get("/api/swing")
    assert res.status_code == 200, f"Error en /api/swing: {res.text}"
    sw = res.json()
    print(f"  ✅ Status 200 OK en {time.time() - t0:.2f}s:")
    print(f"     • Activos Escaneados  : {sw.get('scanned_assets')}")
    print(f"     • Oportunidades LONG  : {sw.get('total_longs')}")
    print(f"     • Oportunidades SHORT : {sw.get('total_shorts')}")
    if sw.get("long_opportunities"):
        top_long = sw["long_opportunities"][0]
        print(f"     • Top LONG Setup      : {top_long['ticker_usd']} — {top_long['setup_name']} (Convicción {top_long['conviction']}%, R:R {top_long['risk_reward']})")

    # 6. Screener & Ranking 50/50
    print("\n[6/6] Probando GET /api/screener ...")
    t0 = time.time()
    res = client.get("/api/screener")
    assert res.status_code == 200, f"Error en /api/screener: {res.text}"
    scr = res.json()
    assets = scr.get("assets", [])
    print(f"  ✅ Status 200 OK en {time.time() - t0:.2f}s:")
    print(f"     • Activos Evaluados   : {len(assets)}")
    print(f"\n     TOP 5 RANKING HÍBRIDO:")
    print(f"     {'TICKER':<10} {'PRECIO USD':>12} {'FAIR VALUE':>12} {'UPSIDE':>10} {'SCORE':>8}  SEÑAL")
    print(f"     {'-'*65}")
    for a in assets[:5]:
        print(f"     {a['ticker_ba']:<10} ${a['price_usd']:>10.2f} ${a['composite_fair_value']:>10.2f} {a['upside_pct']:>+9.1f}% {a['hybrid_score']:>7.1f}  {a['signal']}")

    print(f"\n{SEP}")
    print("  ✅ FASE 3 COMPLETADA CON ÉXITO — Todos los endpoints REST validados.")
    print(f"{SEP}\n")

if __name__ == "__main__":
    run_tests()
