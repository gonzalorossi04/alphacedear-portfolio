# -*- coding: utf-8 -*-
"""
cedear_catalog.py — Catálogo Universal de CEDEARs en Argentina
Contiene ratios de conversión oficiales de BYMA/Comafi, subyacentes en EE.UU.,
sectores y clasificación por región/mercado:
  - "EE.UU."
  - "Argentina"
  - "Brasil"
  - "Índices / ETFs"
  - "Emergentes / Global"
"""

from typing import Dict, Any, List, Optional

CEDEAR_CATALOG: Dict[str, Dict[str, Any]] = {
    # ── ÍNDICES / ETFs ──────────────────────────────────────────────────────────
    "SPY.BA":  {"underlying": "SPY",   "ratio": 20.0, "type": "ETF", "region": "Índices / ETFs", "sector": "S&P 500 ETF", "name": "SPDR S&P 500 ETF Trust"},
    "QQQ.BA":  {"underlying": "QQQ",   "ratio": 20.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Nasdaq 100 ETF", "name": "Invesco QQQ Trust"},
    "DIA.BA":  {"underlying": "DIA",   "ratio": 20.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Dow Jones ETF", "name": "SPDR Dow Jones Industrial Average"},
    "IWM.BA":  {"underlying": "IWM",   "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Russell 2000 ETF", "name": "iShares Russell 2000 ETF"},
    "EEM.BA":  {"underlying": "EEM",   "ratio": 5.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Emerging Markets ETF", "name": "iShares MSCI Emerging Markets"},
    "EWZ.BA":  {"underlying": "EWZ",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Brazil ETF", "name": "iShares MSCI Brazil ETF"},
    "XLE.BA":  {"underlying": "XLE",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Energy ETF", "name": "Energy Select Sector SPDR"},
    "XLF.BA":  {"underlying": "XLF",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Financials ETF", "name": "Financial Select Sector SPDR"},
    "XLK.BA":  {"underlying": "XLK",   "ratio": 5.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Technology ETF", "name": "Technology Select Sector SPDR"},
    "XLV.BA":  {"underlying": "XLV",   "ratio": 29.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Healthcare ETF", "name": "Health Care Select Sector SPDR"},
    "GLD.BA":  {"underlying": "GLD",   "ratio": 24.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Commodities ETF", "name": "SPDR Gold Shares"},
    "SLV.BA":  {"underlying": "SLV",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Commodities ETF", "name": "iShares Silver Trust"},
    "ARKK.BA": {"underlying": "ARKK",  "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Innovation ETF", "name": "ARK Innovation ETF"},

    # ── EE.UU. BIG TECH & MEGA CAPS ──────────────────────────────────────────
    "NVDA.BA": {"underlying": "NVDA",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "NVIDIA Corporation"},
    "META.BA": {"underlying": "META",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Meta Platforms Inc."},
    "MSFT.BA": {"underlying": "MSFT",  "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Microsoft Corporation"},
    "AAPL.BA": {"underlying": "AAPL",  "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Apple Inc."},
    "AMZN.BA": {"underlying": "AMZN",  "ratio": 144.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Amazon.com Inc."},
    "GOOGL.BA":{"underlying": "GOOGL", "ratio": 58.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Alphabet Inc."},
    "TSLA.BA": {"underlying": "TSLA",  "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Auto / EV", "name": "Tesla Inc."},
    "AVGO.BA": {"underlying": "AVGO",  "ratio": 39.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Broadcom Inc."},
    "AMD.BA":  {"underlying": "AMD",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Advanced Micro Devices"},
    "INTC.BA": {"underlying": "INTC",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Intel Corporation"},
    "QCOM.BA": {"underlying": "QCOM",  "ratio": 11.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Qualcomm Inc."},
    "ORCL.BA": {"underlying": "ORCL",  "ratio": 7.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Software / AI", "name": "Oracle Corporation"},
    "CRM.BA":  {"underlying": "CRM",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Software", "name": "Salesforce Inc."},
    "ADBE.BA": {"underlying": "ADBE",  "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Software", "name": "Adobe Inc."},
    "NFLX.BA": {"underlying": "NFLX",  "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Media / Tech", "name": "Netflix Inc."},
    "UBER.BA": {"underlying": "UBER",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Mobility", "name": "Uber Technologies"},
    "BKNG.BA": {"underlying": "BKNG",  "ratio": 700.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Tech", "name": "Booking Holdings"},
    "VST.BA":  {"underlying": "VST",   "ratio": 26.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities / AI", "name": "Vistra Corp."},
    "CEG.BA":  {"underlying": "CEG",   "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities / Nuclear", "name": "Constellation Energy"},
    "PLTR.BA": {"underlying": "PLTR",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Software / AI", "name": "Palantir Technologies"},
    "CRWD.BA": {"underlying": "CRWD",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cybersecurity", "name": "CrowdStrike Holdings"},
    "PANW.BA": {"underlying": "PANW",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cybersecurity", "name": "Palo Alto Networks"},
    "ISRG.BA": {"underlying": "ISRG",  "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare / Robotics", "name": "Intuitive Surgical"},

    # ── EE.UU. FINANZAS & CONSUMO ─────────────────────────────────────────────
    "BRKB.BA": {"underlying": "BRK-B", "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Conglomerate", "name": "Berkshire Hathaway"},
    "JPM.BA":  {"underlying": "JPM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "JPMorgan Chase & Co."},
    "BAC.BA":  {"underlying": "BAC",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Bank of America"},
    "WFC.BA":  {"underlying": "WFC",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Wells Fargo & Co."},
    "C.BA":    {"underlying": "C",     "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Citigroup Inc."},
    "GS.BA":   {"underlying": "GS",    "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Investment Banking", "name": "Goldman Sachs Group"},
    "MS.BA":   {"underlying": "MS",    "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Investment Banking", "name": "Morgan Stanley"},
    "V.BA":    {"underlying": "V",     "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Payments", "name": "Visa Inc."},
    "MA.BA":   {"underlying": "MA",    "ratio": 33.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Payments", "name": "Mastercard Inc."},
    "KO.BA":   {"underlying": "KO",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Staples", "name": "Coca-Cola Co."},
    "PEP.BA":  {"underlying": "PEP",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Staples", "name": "PepsiCo Inc."},
    "WMT.BA":  {"underlying": "WMT",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail", "name": "Walmart Inc."},
    "COST.BA": {"underlying": "COST",  "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail", "name": "Costco Wholesale Corp."},
    "MCD.BA":  {"underlying": "MCD",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Restaurants", "name": "McDonald's Corp."},
    "NKE.BA":  {"underlying": "NKE",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Apparel", "name": "Nike Inc."},
    "PG.BA":   {"underlying": "PG",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Goods", "name": "Procter & Gamble"},
    "DIS.BA":  {"underlying": "DIS",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Entertainment", "name": "Walt Disney Co."},

    # ── EE.UU. SALUD & ENERGÍA & INDUSTRIA ────────────────────────────────────
    "LLY.BA":  {"underlying": "LLY",   "ratio": 56.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare", "name": "Eli Lilly and Co."},
    "UNH.BA":  {"underlying": "UNH",   "ratio": 33.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare", "name": "UnitedHealth Group"},
    "JNJ.BA":  {"underlying": "JNJ",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare", "name": "Johnson & Johnson"},
    "PFE.BA":  {"underlying": "PFE",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare", "name": "Pfizer Inc."},
    "MRK.BA":  {"underlying": "MRK",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare", "name": "Merck & Co."},
    "ABBV.BA": {"underlying": "ABBV",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare", "name": "AbbVie Inc."},
    "XOM.BA":  {"underlying": "XOM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Energy", "name": "Exxon Mobil Corp."},
    "CVX.BA":  {"underlying": "CVX",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Energy", "name": "Chevron Corp."},
    "CAT.BA":  {"underlying": "CAT",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Machinery", "name": "Caterpillar Inc."},
    "DE.BA":   {"underlying": "DE",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Machinery", "name": "Deere & Co."},
    "GE.BA":   {"underlying": "GE",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace", "name": "General Electric"},
    "BA.BA":   {"underlying": "BA",    "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace", "name": "Boeing Co."},
    "LMT.BA":  {"underlying": "LMT",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Defense", "name": "Lockheed Martin"},

    # ── ARGENTINA ADRs & LOCALES ─────────────────────────────────────────────
    "YPFD.BA": {"underlying": "YPF",   "ratio": 1.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Energy", "name": "YPF S.A."},
    "VIST.BA": {"underlying": "VIST",  "ratio": 3.0,  "type": "CEDEAR",  "region": "Argentina", "sector": "Argentina Energy", "name": "Vista Energy S.A.B."},
    "PAMP.BA": {"underlying": "PAM",   "ratio": 25.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Energy", "name": "Pampa Energía S.A."},
    "PAMPB.BA":{"underlying": "PAM",   "ratio": 25.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Energy", "name": "Pampa Energía S.A."},
    "GGAL.BA": {"underlying": "GGAL",  "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Banks", "name": "Grupo Financiero Galicia"},
    "BMA.BA":  {"underlying": "BMA",   "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Banks", "name": "Banco Macro S.A."},
    "BBAR.BA": {"underlying": "BBAR",  "ratio": 3.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Banks", "name": "Banco Francés BBVA"},
    "CEPU.BA": {"underlying": "CEPU",  "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Util.", "name": "Central Puerto S.A."},
    "TGSU2.BA":{"underlying": "TGS",   "ratio": 5.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Energy", "name": "Transportadora Gas del Sur"},
    "EDN.BA":  {"underlying": "EDN",   "ratio": 20.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Util.", "name": "Edenor S.A."},
    "LOMA.BA": {"underlying": "LOMA",  "ratio": 5.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Materials", "name": "Loma Negra C.I.A.S.A."},
    "CRES.BA": {"underlying": "CRESY", "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Real Estate", "name": "Cresud S.A."},
    "TECO2.BA":{"underlying": "TEO",   "ratio": 5.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Telecom", "name": "Telecom Argentina"},
    "TXAR.BA": {"underlying": "TX",    "ratio": 4.0,  "type": "CEDEAR",  "region": "Argentina", "sector": "Argentina Materials", "name": "Ternium Argentina"},
    "BYMA.BA": {"underlying": None,    "ratio": 1.0,  "type": "LOCAL",   "region": "Argentina", "sector": "Argentina Mkt", "name": "Bolsas y Mercados Argentinos"},
    "GD35X.BA":{"underlying": None,    "ratio": 1.0,  "type": "BOND",    "region": "Argentina", "sector": "Sovereign Bond", "name": "Bono Global 2035"},

    # ── BRASIL ───────────────────────────────────────────────────────────────
    "VALE.BA": {"underlying": "VALE",  "ratio": 2.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Mining", "name": "Vale S.A."},
    "PBR.BA":  {"underlying": "PBR",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Energy", "name": "Petroleo Brasileiro S.A."},
    "ITUB.BA": {"underlying": "ITUB",  "ratio": 4.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Banking", "name": "Itaú Unibanco"},
    "BBD.BA":  {"underlying": "BBD",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Banking", "name": "Banco Bradesco"},
    "NU.BA":   {"underlying": "NU",    "ratio": 2.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Fintech", "name": "Nubank Ltd."},
    "MELI.BA": {"underlying": "MELI",  "ratio": 120.0,"type": "CEDEAR", "region": "Brasil", "sector": "E-Commerce", "name": "MercadoLibre Inc."},
    "STNE.BA": {"underlying": "STNE",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Fintech", "name": "StoneCo Ltd."},
    "PAGS.BA": {"underlying": "PAGS",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Fintech", "name": "PagSeguro Digital"},
    "ERJ.BA":  {"underlying": "ERJ",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Aerospace", "name": "Embraer S.A."},

    # ── EMERGENTES / GLOBAL / EUROPA / ASIA ──────────────────────────────────
    "TSM.BA":  {"underlying": "TSM",   "ratio": 9.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Semis / AI", "name": "Taiwan Semiconductor"},
    "ASML.BA": {"underlying": "ASML",  "ratio": 146.0,"type": "CEDEAR", "region": "Emergentes / Global", "sector": "Semis", "name": "ASML Holding N.V."},
    "BABA.BA": {"underlying": "BABA",  "ratio": 9.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China Tech", "name": "Alibaba Group"},
    "JD.BA":   {"underlying": "JD",    "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China Tech", "name": "JD.com Inc."},
    "BIDU.BA": {"underlying": "BIDU",  "ratio": 11.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China Tech", "name": "Baidu Inc."},
    "PDD.BA":  {"underlying": "PDD",   "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China Tech", "name": "PDD Holdings Inc."},
    "NIO.BA":  {"underlying": "NIO",   "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China EV", "name": "NIO Inc."},
    "NVO.BA":  {"underlying": "NVO",   "ratio": 16.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Healthcare", "name": "Novo Nordisk A/S"},
    "AZN.BA":  {"underlying": "AZN",   "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Healthcare", "name": "AstraZeneca PLC"},
    "SAP.BA":  {"underlying": "SAP",   "ratio": 6.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Software", "name": "SAP SE"},
    "SHEL.BA": {"underlying": "SHEL",  "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Energy", "name": "Shell PLC"},
    "TM.BA":   {"underlying": "TM",    "ratio": 5.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Auto", "name": "Toyota Motor Corp."},
    "SONY.BA": {"underlying": "SONY",  "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Electronics", "name": "Sony Group Corp."},
    "RIO.BA":  {"underlying": "RIO",   "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Mining", "name": "Rio Tinto PLC"},
    "BHP.BA":  {"underlying": "BHP",   "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Mining", "name": "BHP Group"},
    "GLOB.BA": {"underlying": "GLOB",  "ratio": 6.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Tech Services", "name": "Globant S.A."},
    "SHOP.BA": {"underlying": "SHOP",  "ratio": 10.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "E-Commerce", "name": "Shopify Inc."},
    "SPOT.BA": {"underlying": "SPOT",  "ratio": 14.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Media", "name": "Spotify Technology"},
    "SE.BA":   {"underlying": "SE",    "ratio": 3.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Tech / Gaming", "name": "Sea Limited"},
    "ARM.BA":  {"underlying": "ARM",   "ratio": 8.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Semis / AI", "name": "Arm Holdings PLC"},
}


def lookup_cedear(query: str) -> Optional[Dict[str, Any]]:
    """
    Busca un activo por ticker (.BA o subyacente) o por nombre en el catálogo.
    """
    q = query.upper().strip()
    if not q:
        return None

    # Coincidencia exacta
    if q in CEDEAR_CATALOG:
        return {"ticker_ba": q, **CEDEAR_CATALOG[q]}
    if f"{q}.BA" in CEDEAR_CATALOG:
        return {"ticker_ba": f"{q}.BA", **CEDEAR_CATALOG[f"{q}.BA"]}

    # Búsqueda por subyacente
    for t_ba, data in CEDEAR_CATALOG.items():
        if data.get("underlying") == q:
            return {"ticker_ba": t_ba, **data}

    # Búsqueda parcial por nombre
    for t_ba, data in CEDEAR_CATALOG.items():
        name = data.get("name", "").upper()
        if q in name or q in t_ba:
            return {"ticker_ba": t_ba, **data}

    return None
