# -*- coding: utf-8 -*-
"""
test_portfolio_v2.py — TAREA 5: Validación Backend Portafolio v2
Prueba exhaustiva:
  1. Healthcheck (/api/health)
  2. Cotización Dólar Oficial BNA directa (bna_exchange: https://www.bna.com.ar/Personas, #billetes, 'Dolar U.S.A')
  3. Listado de 2 portafolios (GET /api/portfolios)
  4. Portafolio completo portfolio_1 con etiquetas canónicas ("ARS", "Dólar Oficial", "Dólar Contado con Liqui")
  5. Cache hit para portfolio_1 (< 1s)
  6. Portafolio portfolio_2 (vacío inicialmente)
  7. Inserción manual BUY META.BA y verificación
  8. SELL parcial META.BA en portfolio_2
  9. Eliminación de transacciones de prueba
  10. Performance TWR en períodos (1D, 6M, YTD, 1Y, ALL) con etiquetas canónicas y códigos legacy
"""

import sys
import json
import time
import requests

BASE = "http://127.0.0.1:8000"
PASS = "\033[92m[PASS]\033[0m"
FAIL = "\033[91m[FAIL]\033[0m"
errors = []

def check(label, condition, detail=""):
    if condition:
        print(f"  {PASS} {label}")
    else:
        print(f"  {FAIL} {label}" + (f" -> {detail}" if detail else ""))
        errors.append(label)

def get(path, params=None):
    r = requests.get(f"{BASE}{path}", params=params, timeout=60)
    r.raise_for_status()
    return r.json()

def post(path, json_body=None, params=None):
    r = requests.post(f"{BASE}{path}", json=json_body, params=params, timeout=60)
    r.raise_for_status()
    return r.json()

def delete(path, params=None):
    r = requests.delete(f"{BASE}{path}", params=params, timeout=60)
    r.raise_for_status()
    return r.json()


print("\n" + "="*70)
print("  AlphaCEDEAR Pro Terminal v2 — Suite de Validación Backend")
print("="*70)

# ── 1. Healthcheck ─────────────────────────────────────────────────────
print("\n[1] Healthcheck (/api/health)")
try:
    h = get("/api/health")
    check("Servidor online", h.get("status") == "online")
    check("Servicio identificado", "AlphaCEDEAR" in h.get("service", ""))
except Exception as e:
    check("Healthcheck OK", False, str(e))

# ── 2. Verificación Dólar Oficial BNA ──────────────────────────────────
print("\n[2] Verificación Dólar Oficial Banco Nación (BNA Web)")
try:
    from bna_exchange import get_bna_rates, get_bna_dolar_oficial
    bna = get_bna_rates()
    check("BNA responde estructura de cotización", bool(bna))
    check("Moneda es 'Dólar Oficial'", bna.get("moneda") == "Dólar Oficial")
    check("Compra BNA > 0", float(bna.get("compra", 0)) > 0, f"compra={bna.get('compra')}")
    check("Venta BNA > 0", float(bna.get("venta", 0)) > 0, f"venta={bna.get('venta')}")
    check("Fuente Banco Nación (#billetes)", "Banco de la Nación" in bna.get("fuente", "") or "BNA" in bna.get("fuente", ""))
    val_oficial = get_bna_dolar_oficial()
    check("Tipo de cambio oficial BNA float válido", val_oficial > 1000.0, f"val={val_oficial}")
    print(f"     BNA Web Scraper: Compra=${bna.get('compra')} | Venta=${bna.get('venta')} | Fecha={bna.get('fecha')} | Fuente={bna.get('fuente')}")
except Exception as e:
    check("BNA Web Scraper OK", False, str(e))

# ── 3. Listado de portafolios ──────────────────────────────────────────
print("\n[3] GET /api/portfolios (Dual Portfolio)")
try:
    data = get("/api/portfolios")
    portfolios = data.get("portfolios", [])
    check("Retorna 2 portafolios", len(portfolios) == 2, f"len={len(portfolios)}")
    ids = [p["portfolio_id"] for p in portfolios]
    check("portfolio_1 existe", "portfolio_1" in ids)
    check("portfolio_2 existe", "portfolio_2" in ids)
    p1 = next((p for p in portfolios if p["portfolio_id"] == "portfolio_1"), {})
    check("portfolio_1 contiene las 87 transacciones iniciales", p1.get("total_transactions", 0) == 87,
          f"total={p1.get('total_transactions')}")
    print(f"     portfolio_1: {p1.get('total_transactions')} transacciones, {len(p1.get('symbols',[]))} activos ({', '.join(p1.get('symbols',[])[:5])}...)")
except Exception as e:
    check("GET /api/portfolios OK", False, str(e))

# ── 4. Portafolio completo portfolio_1 ────────────────────────────────
print("\n[4] GET /api/portfolio (portfolio_1, refresh=true)")
try:
    t0  = time.time()
    p   = get("/api/portfolio", {"portfolio_id": "portfolio_1", "refresh": "true"})
    elapsed = time.time() - t0
    kpi = p.get("kpi", {})
    open_pos = p.get("open_positions", [])
    closed   = p.get("closed_positions", [])
    anomalies = p.get("anomalies", [])

    check("KPIs calculados", bool(kpi))
    check("Posiciones abiertas = 4 (META, NVDA, VST, NU)", len(open_pos) == 4, f"len={len(open_pos)}")
    check("Posiciones cerradas = 15", len(closed) == 15, f"len={len(closed)}")
    check("Anomalías conciliadas = 0 (AMZN y MELI resueltos)", len(anomalies) == 0, f"len={len(anomalies)}")

    # Verificación de Etiquetas Canónicas de Moneda
    check("Etiqueta 'ARS' en KPIs", "total_value_ars" in kpi)
    check("Etiqueta 'Dólar Contado con Liqui' en KPIs", "total_value_usd_ccl" in kpi)
    check("Etiqueta 'Dólar Oficial' en KPIs", "total_value_usd_oficial" in kpi)
    labels = kpi.get("currency_labels", {})
    check("Diccionario currency_labels con 'ARS', 'Dólar Oficial' y 'Dólar Contado con Liqui'",
          labels.get("ARS") == "ARS" and
          labels.get("USD_OFICIAL") == "Dólar Oficial" and
          labels.get("USD_CCL") == "Dólar Contado con Liqui")

    check("Total ARS > $10,000,000", kpi.get("total_value_ars", 0) > 10000000, f"ARS=${kpi.get('total_value_ars')}")
    check("Total USD CCL > $6,000", kpi.get("total_value_usd_ccl", 0) > 6000, f"USD=${kpi.get('total_value_usd_ccl')}")
    check("Dólar Oficial BNA > $1,000", kpi.get("dolar_oficial", 0) > 1000, f"BNA=${kpi.get('dolar_oficial')}")
    check("CCL Mediana ~ $1,615 ARS/USD", 1500 <= kpi.get("median_ccl", 0) <= 1700, f"CCL=${kpi.get('median_ccl')}")

    print(f"     Total Cartera ARS:      ${kpi.get('total_value_ars'):,.2f}")
    print(f"     Total Dólar CCL:        ${kpi.get('total_value_usd_ccl'):,.2f} USD")
    print(f"     Total Dólar Oficial:    ${kpi.get('total_value_usd_oficial'):,.2f} USD")
    print(f"     Dólar Oficial BNA:      ${kpi.get('dolar_oficial'):,.2f} ARS")
    print(f"     CCL Mediana Implícito:  ${kpi.get('median_ccl'):,.2f} ARS")
    print(f"     P&L No Realizado ARS:   +${kpi.get('unrealized_pnl_ars'):,.2f} ({kpi.get('unrealized_pct_ars')}%)")
    print(f"     P&L Realizado Histórico:+${kpi.get('realized_pnl_ars'):,.2f} ARS")

    # Verificar campos por posición abierta
    if open_pos:
        pos0 = open_pos[0]
        check("PPC por CEDEAR nominal presente", "ppc_cedear_usd" in pos0)
        check("Precio por CEDEAR nominal presente", "price_cedear_usd" in pos0)
        check("PPC por acción subyacente presente", "ppc_underlying_usd" in pos0)
        check("Precio por acción subyacente presente", "price_underlying_usd" in pos0)
        check("Valor en Dólar Contado con Liqui presente", "current_value_usd_ccl" in pos0)
        check("Valor en Dólar Oficial presente", "current_value_usd_oficial" in pos0)
        for p_item in open_pos:
            print(f"     -> {p_item['symbol_ba']:7s}: {p_item['open_qty']:6.1f} CEDEARs | PPC CEDEAR: ${p_item.get('ppc_cedear_usd',0):.2f} USD | Subyacente: ${p_item.get('ppc_underlying_usd',0):.2f} USD | CCL: ${p_item.get('implied_ccl',0):,.0f}")

except Exception as e:
    check("GET /api/portfolio OK", False, str(e))
    import traceback; traceback.print_exc()

# ── 5. Cache hit para portfolio_1 ─────────────────────────────────────
print("\n[5] Validación de Caché (< 1s)")
try:
    t0 = time.time()
    get("/api/portfolio", {"portfolio_id": "portfolio_1", "refresh": "false"})
    elapsed = time.time() - t0
    check("Respuesta cacheada < 500ms", elapsed < 0.5, f"tiempo={elapsed:.3f}s")
    print(f"     Tiempo de respuesta con caché SQLite: {elapsed*1000:.1f}ms")
except Exception as e:
    check("Cache hit OK", False, str(e))

# ── 6. Portfolio 2 vacío ───────────────────────────────────────────────
print("\n[6] GET /api/portfolio (portfolio_2 — Portafolio Secundario)")
try:
    p2 = get("/api/portfolio", {"portfolio_id": "portfolio_2", "refresh": "true"})
    check("portfolio_2 responde exitosamente", True)
    check("portfolio_2 sin posiciones abiertas iniciales", len(p2.get("open_positions", [])) == 0)
    print(f"     portfolio_2 inicial: 0 posiciones abiertas (listo para transacciones manuales)")
except Exception as e:
    check("portfolio_2 OK", False, str(e))

# ── 7. Transacción manual BUY META.BA ────────────────────────────────
print("\n[7] Transacción Manual: BUY 5 META.BA en portfolio_2")
new_tx_id = None
try:
    tx_payload = {
        "portfolio_id":     "portfolio_2",
        "symbol":           "META.BA",
        "trade_date":       "20261001",
        "transaction_type": "BUY",
        "quantity":         5.0,
        "purchase_price":   900000.0,
        "commission":       500.0,
        "comment":          "Test compra manual META"
    }
    result = post("/api/portfolio/transaction", tx_payload)
    check("Transacción manual BUY creada", result.get("ok") is True)
    new_tx_id = result.get("transaction", {}).get("id")
    check("ID de transacción asignado", new_tx_id is not None, f"id={new_tx_id}")

    # Verificar que aparece en portfolio_2
    p2_after = get("/api/portfolio", {"portfolio_id": "portfolio_2", "refresh": "true"})
    open2    = p2_after.get("open_positions", [])
    check("META.BA reflejada en posiciones abiertas de portfolio_2", any(p["symbol_ba"] == "META.BA" for p in open2))
    if open2:
        m = next((p for p in open2 if p["symbol_ba"] == "META.BA"), {})
        print(f"     META.BA abierta: {m.get('open_qty')} nominales | PPC ${m.get('ppc_ars'):,.0f} ARS | CCL impl ${m.get('implied_ccl'):,.0f}")
except Exception as e:
    check("Transacción manual BUY OK", False, str(e))

# ── 8. SELL parcial META.BA en portfolio_2 ───────────────────────────
print("\n[8] Transacción Manual: SELL 2 META.BA en portfolio_2 (Cierre parcial)")
sell_tx_id = None
try:
    sell_payload = {
        "portfolio_id":     "portfolio_2",
        "symbol":           "META.BA",
        "trade_date":       "20261005",
        "transaction_type": "SELL",
        "quantity":         2.0,
        "purchase_price":   950000.0,
        "comment":          "Test venta parcial"
    }
    res = post("/api/portfolio/transaction", sell_payload)
    check("Transacción manual SELL creada", res.get("ok") is True)
    sell_tx_id = res.get("transaction", {}).get("id")

    p2_sell = get("/api/portfolio", {"portfolio_id": "portfolio_2", "refresh": "true"})
    open2s  = p2_sell.get("open_positions", [])
    meta_s  = next((p for p in open2s if p["symbol_ba"] == "META.BA"), {})
    check("Posición abierta remanente = 3 nominales", abs(meta_s.get("open_qty", 0) - 3.0) < 0.01,
          f"qty={meta_s.get('open_qty')}")
    print(f"     Remanente tras SELL: {meta_s.get('open_qty')} CEDEARs")
except Exception as e:
    check("SELL parcial OK", False, str(e))

# ── 9. Limpieza de transacciones de prueba ────────────────────────────
print("\n[9] Limpieza: DELETE transacciones manuales en portfolio_2")
try:
    if sell_tx_id:
        r = delete(f"/api/portfolio/transaction/{sell_tx_id}", {"portfolio_id": "portfolio_2"})
        check(f"DELETE transacción SELL #{sell_tx_id}", r.get("ok") is True)
    if new_tx_id:
        r = delete(f"/api/portfolio/transaction/{new_tx_id}", {"portfolio_id": "portfolio_2"})
        check(f"DELETE transacción BUY #{new_tx_id}", r.get("ok") is True)

    p2_clean = get("/api/portfolio", {"portfolio_id": "portfolio_2", "refresh": "true"})
    check("portfolio_2 restaurado a 0 posiciones", len(p2_clean.get("open_positions", [])) == 0)
except Exception as e:
    check("DELETE transacciones OK", False, str(e))

# ── 10. Performance TWR con etiquetas canónicas ──────────────────────
print("\n[10] GET /api/portfolio/performance (TWR Diaria + SPY Benchmark)")
periods_to_test = [
    ("1D",  "ARS"),
    ("6M",  "ARS"),
    ("YTD", "Dólar Contado con Liqui"),
    ("1Y",  "Dólar Oficial"),
    ("ALL", "ARS"),
    ("YTD", "USD_CCL"),        # compatibilidad legacy
    ("6M",  "USD_OFICIAL")     # compatibilidad legacy
]

for period, cur in periods_to_test:
    try:
        t0 = time.time()
        perf = get("/api/portfolio/performance", {
            "portfolio_id": "portfolio_1",
            "period": period, "currency": cur, "refresh": "true"
        })
        elapsed = time.time() - t0
        has_series = len(perf.get("series", [])) > 0
        canonical_label = perf.get("currency_label", cur)
        check(f"TWR {period:4s} [{cur}] (-> {canonical_label})", has_series,
              f"puntos={len(perf.get('series',[]))}")
        ret = perf.get("period_return_pct", 0.0)
        bench = perf.get("benchmark_return_pct")
        alpha = perf.get("alpha_pct")
        bench_str = f"{bench:.2f}%" if bench is not None else "N/A"
        alpha_str = f"{alpha:.2f}%" if alpha is not None else "N/A"
        print(f"     -> Retorno Cartera: {ret:+.2f}% | SPY: {bench_str} | Alpha: {alpha_str} | {len(perf.get('series',[]))} ruedas ({elapsed:.1f}s)")
    except Exception as e:
        check(f"TWR {period} [{cur}] OK", False, str(e))

# ── Resultado final ───────────────────────────────────────────────────
print("\n" + "="*70)
if errors:
    print(f"  {FAIL} {len(errors)} ERROR(ES) ENCONTRADOS:")
    for e in errors:
        print(f"     - {e}")
    print("="*70 + "\n")
    sys.exit(1)
else:
    print(f"  {PASS} TODOS LOS TESTS PASARON EXITOSAMENTE (100% OK)")
    print("="*70 + "\n")
    sys.exit(0)
