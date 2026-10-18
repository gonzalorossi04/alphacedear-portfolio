# -*- coding: utf-8 -*-
"""
cedear_catalog.py — Catálogo Universal Exhaustivo de CEDEARs en Argentina (BYMA / Comafi)
Contiene más de 300 CEDEARs autorizados con sus ratios de conversión oficiales,
subyacentes en EE.UU., sectores y clasificación por región/mercado.
"""

from typing import Dict, Any, List, Optional

CEDEAR_CATALOG: Dict[str, Dict[str, Any]] = {
    # ── ÍNDICES & SECTOR ETFS ──────────────────────────────────────────────────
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
    "XLI.BA":  {"underlying": "XLI",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Industrials ETF", "name": "Industrial Select Sector SPDR"},
    "XLP.BA":  {"underlying": "XLP",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Staples ETF", "name": "Consumer Staples Select Sector SPDR"},
    "XLU.BA":  {"underlying": "XLU",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Utilities ETF", "name": "Utilities Select Sector SPDR"},
    "XLRE.BA": {"underlying": "XLRE",  "ratio": 1.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Real Estate ETF", "name": "Real Estate Select Sector SPDR"},
    "GLD.BA":  {"underlying": "GLD",   "ratio": 24.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Commodities ETF", "name": "SPDR Gold Shares"},
    "SLV.BA":  {"underlying": "SLV",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Commodities ETF", "name": "iShares Silver Trust"},
    "ARKK.BA": {"underlying": "ARKK",  "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Innovation ETF", "name": "ARK Innovation ETF"},
    "SMH.BA":  {"underlying": "SMH",   "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Semiconductors ETF", "name": "VanEck Semiconductor ETF"},
    "SOXX.BA": {"underlying": "SOXX",  "ratio": 15.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Semiconductors ETF", "name": "iShares Semiconductor ETF"},
    "TLT.BA":  {"underlying": "TLT",   "ratio": 4.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares 20+ Year Treasury Bond ETF"},
    "IEF.BA":  {"underlying": "IEF",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares 7-10 Year Treasury Bond ETF"},
    "SHY.BA":  {"underlying": "SHY",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares 1-3 Year Treasury Bond ETF"},
    "HYG.BA":  {"underlying": "HYG",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares iBoxx $ High Yield Corporate Bond"},
    "LQD.BA":  {"underlying": "LQD",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares iBoxx $ Investment Grade Corporate Bond"},
    "EMB.BA":  {"underlying": "EMB",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares J.P. Morgan USD Emerging Markets Bond"},
    "EFA.BA":  {"underlying": "EFA",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Developed Markets ETF", "name": "iShares MSCI EAFE ETF"},
    "VWO.BA":  {"underlying": "VWO",   "ratio": 1.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Emerging Markets ETF", "name": "Vanguard Emerging Markets ETF"},
    "VGK.BA":  {"underlying": "VGK",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Europe ETF", "name": "Vanguard FTSE Europe ETF"},
    "EWJ.BA":  {"underlying": "EWJ",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Japan ETF", "name": "iShares MSCI Japan ETF"},
    "INDA.BA": {"underlying": "INDA",  "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "India ETF", "name": "iShares MSCI India ETF"},
    "FXI.BA":  {"underlying": "FXI",   "ratio": 1.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "China ETF", "name": "iShares China Large-Cap ETF"},
    "XBI.BA":  {"underlying": "XBI",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Biotech ETF", "name": "SPDR S&P Biotech ETF"},
    "IBB.BA":  {"underlying": "IBB",   "ratio": 4.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Biotech ETF", "name": "iShares Biotechnology ETF"},
    "VNQ.BA":  {"underlying": "VNQ",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Real Estate ETF", "name": "Vanguard Real Estate ETF"},

    # ── SEMICONDUCTORES & HARDWARE (CON MICRON TECHNOLOGY 'MU') ────────────────
    "MU.BA":   {"underlying": "MU",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Memory", "name": "Micron Technology Inc."},
    "NVDA.BA": {"underlying": "NVDA",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "NVIDIA Corporation"},
    "TSM.BA":  {"underlying": "TSM",   "ratio": 9.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Semis / Foundry", "name": "Taiwan Semiconductor"},
    "ASML.BA": {"underlying": "ASML",  "ratio": 146.0,"type": "CEDEAR", "region": "Emergentes / Global", "sector": "Semis / Equipment", "name": "ASML Holding N.V."},
    "AVGO.BA": {"underlying": "AVGO",  "ratio": 39.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Broadcom Inc."},
    "AMD.BA":  {"underlying": "AMD",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Advanced Micro Devices"},
    "INTC.BA": {"underlying": "INTC",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Intel Corporation"},
    "QCOM.BA": {"underlying": "QCOM",  "ratio": 11.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Wireless", "name": "Qualcomm Inc."},
    "ARM.BA":  {"underlying": "ARM",   "ratio": 8.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Semis / AI", "name": "Arm Holdings PLC"},
    "TXN.BA":  {"underlying": "TXN",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Texas Instruments Inc."},
    "AMAT.BA": {"underlying": "AMAT",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Equipment", "name": "Applied Materials Inc."},
    "LRCX.BA": {"underlying": "LRCX",  "ratio": 40.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Equipment", "name": "Lam Research Corp."},
    "KLAC.BA": {"underlying": "KLAC",  "ratio": 27.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Equipment", "name": "KLA Corporation"},
    "MRVL.BA": {"underlying": "MRVL",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Marvell Technology Inc."},
    "SMCI.BA": {"underlying": "SMCI",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / AI Servers", "name": "Super Micro Computer Inc."},
    "ON.BA":   {"underlying": "ON",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "ON Semiconductor Corp."},
    "MPWR.BA": {"underlying": "MPWR",  "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Monolithic Power Systems"},
    "MCHP.BA": {"underlying": "MCHP",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Microchip Technology"},
    "ADI.BA":  {"underlying": "ADI",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Analog Devices Inc."},
    "DELL.BA": {"underlying": "DELL",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / AI Servers", "name": "Dell Technologies Inc."},
    "HPQ.BA":  {"underlying": "HPQ",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware", "name": "HP Inc."},
    "HPE.BA":  {"underlying": "HPE",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / Enterprise", "name": "Hewlett Packard Enterprise"},
    "WDC.BA":  {"underlying": "WDC",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / Storage", "name": "Western Digital Corp."},
    "STX.BA":  {"underlying": "STX",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / Storage", "name": "Seagate Technology Holdings"},
    "ANET.BA": {"underlying": "ANET",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Networking / AI", "name": "Arista Networks Inc."},
    "CSCO.BA": {"underlying": "CSCO",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Networking", "name": "Cisco Systems Inc."},
    "IBM.BA":  {"underlying": "IBM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "IT Services / AI", "name": "International Business Machines"},
    "KEYS.BA": {"underlying": "KEYS",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Electronic Instruments", "name": "Keysight Technologies"},

    # ── BIG TECH & SOFTWARE / CLOUD / CIBERSEGURIDAD ──────────────────────────
    "MSFT.BA": {"underlying": "MSFT",  "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Microsoft Corporation"},
    "AAPL.BA": {"underlying": "AAPL",  "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Apple Inc."},
    "META.BA": {"underlying": "META",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Meta Platforms Inc."},
    "GOOGL.BA":{"underlying": "GOOGL", "ratio": 58.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Alphabet Inc."},
    "AMZN.BA": {"underlying": "AMZN",  "ratio": 144.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Amazon.com Inc."},
    "TSLA.BA": {"underlying": "TSLA",  "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Auto / EV", "name": "Tesla Inc."},
    "ORCL.BA": {"underlying": "ORCL",  "ratio": 7.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Software / AI", "name": "Oracle Corporation"},
    "CRM.BA":  {"underlying": "CRM",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Software", "name": "Salesforce Inc."},
    "ADBE.BA": {"underlying": "ADBE",  "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Software", "name": "Adobe Inc."},
    "NOW.BA":  {"underlying": "NOW",   "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Software", "name": "ServiceNow Inc."},
    "INTU.BA": {"underlying": "INTU",  "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Fintech / Software", "name": "Intuit Inc."},
    "PLTR.BA": {"underlying": "PLTR",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Software / AI", "name": "Palantir Technologies"},
    "CRWD.BA": {"underlying": "CRWD",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cybersecurity", "name": "CrowdStrike Holdings"},
    "PANW.BA": {"underlying": "PANW",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cybersecurity", "name": "Palo Alto Networks"},
    "SNOW.BA": {"underlying": "SNOW",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Data", "name": "Snowflake Inc."},
    "DDOG.BA": {"underlying": "DDOG",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Monitoring", "name": "Datadog Inc."},
    "MDB.BA":  {"underlying": "MDB",   "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Database / Cloud", "name": "MongoDB Inc."},
    "NET.BA":  {"underlying": "NET",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloudflare Network", "name": "Cloudflare Inc."},
    "OKTA.BA": {"underlying": "OKTA",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Identity / Security", "name": "Okta Inc."},
    "ZS.BA":   {"underlying": "ZS",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Security", "name": "Zscaler Inc."},
    "PATH.BA": {"underlying": "PATH",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "RPA / AI", "name": "UiPath Inc."},
    "AI.BA":   {"underlying": "AI",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Enterprise AI", "name": "C3.ai Inc."},
    "SNPS.BA": {"underlying": "SNPS",  "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "EDA / Software", "name": "Synopsys Inc."},
    "CDNS.BA": {"underlying": "CDNS",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "EDA / Software", "name": "Cadence Design Systems"},
    "ADSK.BA": {"underlying": "ADSK",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Design Software", "name": "Autodesk Inc."},
    "WDAY.BA": {"underlying": "WDAY",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "HCM / Software", "name": "Workday Inc."},
    "TEAM.BA": {"underlying": "TEAM",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Collaboration Software", "name": "Atlassian Corp."},
    "SHOP.BA": {"underlying": "SHOP",  "ratio": 10.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "E-Commerce Software", "name": "Shopify Inc."},
    "ZM.BA":   {"underlying": "ZM",    "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Communications", "name": "Zoom Video Communications"},
    "DOCU.BA": {"underlying": "DOCU",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Digital Signatures", "name": "DocuSign Inc."},
    "TWLO.BA": {"underlying": "TWLO",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Communications", "name": "Twilio Inc."},
    "SAP.BA":  {"underlying": "SAP",   "ratio": 6.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Enterprise Software", "name": "SAP SE"},
    "GLOB.BA": {"underlying": "GLOB",  "ratio": 6.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "IT / AI Services", "name": "Globant S.A."},
    "ACN.BA":  {"underlying": "ACN",   "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "IT Consulting", "name": "Accenture PLC"},
    "INFY.BA": {"underlying": "INFY",  "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "IT Services", "name": "Infosys Ltd."},

    # ── INTERNET & CONSUMO DIGITAL ────────────────────────────────────────────
    "NFLX.BA": {"underlying": "NFLX",  "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Media / Streaming", "name": "Netflix Inc."},
    "UBER.BA": {"underlying": "UBER",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Mobility", "name": "Uber Technologies Inc."},
    "BKNG.BA": {"underlying": "BKNG",  "ratio": 700.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Tech", "name": "Booking Holdings Inc."},
    "ABNB.BA": {"underlying": "ABNB",  "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Tech", "name": "Airbnb Inc."},
    "EXPE.BA": {"underlying": "EXPE",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Tech", "name": "Expedia Group Inc."},
    "DESP.BA": {"underlying": "DESP",  "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Travel Tech", "name": "Despegar.com Corp."},
    "SPOT.BA": {"underlying": "SPOT",  "ratio": 14.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Music / Streaming", "name": "Spotify Technology"},
    "ROKU.BA": {"underlying": "ROKU",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Streaming Hardware", "name": "Roku Inc."},
    "PINS.BA": {"underlying": "PINS",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Social Media", "name": "Pinterest Inc."},
    "SNAP.BA": {"underlying": "SNAP",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Social Media", "name": "Snap Inc."},
    "EBAY.BA": {"underlying": "EBAY",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "E-Commerce", "name": "eBay Inc."},
    "ETSY.BA": {"underlying": "ETSY",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "E-Commerce", "name": "Etsy Inc."},
    "SE.BA":   {"underlying": "SE",    "ratio": 3.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Gaming / E-Commerce", "name": "Sea Limited"},
    "BABA.BA": {"underlying": "BABA",  "ratio": 9.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China Tech", "name": "Alibaba Group"},
    "JD.BA":   {"underlying": "JD",    "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China Tech", "name": "JD.com Inc."},
    "BIDU.BA": {"underlying": "BIDU",  "ratio": 11.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China Tech", "name": "Baidu Inc."},
    "PDD.BA":  {"underlying": "PDD",   "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China E-Commerce", "name": "PDD Holdings Inc."},
    "NIO.BA":  {"underlying": "NIO",   "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "China EV", "name": "NIO Inc."},

    # ── FINANZAS, PAGOS & CONGLOMERADOS ───────────────────────────────────────
    "BRKB.BA": {"underlying": "BRK-B", "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Conglomerate", "name": "Berkshire Hathaway Inc."},
    "JPM.BA":  {"underlying": "JPM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "JPMorgan Chase & Co."},
    "BAC.BA":  {"underlying": "BAC",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Bank of America Corp."},
    "WFC.BA":  {"underlying": "WFC",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Wells Fargo & Co."},
    "C.BA":    {"underlying": "C",     "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Citigroup Inc."},
    "GS.BA":   {"underlying": "GS",    "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Investment Banking", "name": "Goldman Sachs Group"},
    "MS.BA":   {"underlying": "MS",    "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Investment Banking", "name": "Morgan Stanley"},
    "V.BA":    {"underlying": "V",     "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Payments", "name": "Visa Inc."},
    "MA.BA":   {"underlying": "MA",    "ratio": 33.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Payments", "name": "Mastercard Inc."},
    "PYPL.BA": {"underlying": "PYPL",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Fintech / Payments", "name": "PayPal Holdings Inc."},
    "SQ.BA":   {"underlying": "SQ",    "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Fintech / Payments", "name": "Block Inc."},
    "COIN.BA": {"underlying": "COIN",  "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Crypto Exchange", "name": "Coinbase Global Inc."},
    "HOOD.BA": {"underlying": "HOOD",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail Brokerage", "name": "Robinhood Markets Inc."},
    "AXP.BA":  {"underlying": "AXP",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Finance", "name": "American Express Co."},
    "BLK.BA":  {"underlying": "BLK",   "ratio": 32.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Asset Management", "name": "BlackRock Inc."},
    "SCHW.BA": {"underlying": "SCHW",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Brokerage / Banking", "name": "Charles Schwab Corp."},
    "MCO.BA":  {"underlying": "MCO",   "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Credit Ratings", "name": "Moody's Corporation"},
    "SPGI.BA": {"underlying": "SPGI",  "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Financial Data", "name": "S&P Global Inc."},
    "NU.BA":   {"underlying": "NU",    "ratio": 2.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Fintech / Digital Bank", "name": "Nubank Ltd."},
    "MELI.BA": {"underlying": "MELI",  "ratio": 120.0,"type": "CEDEAR", "region": "Brasil", "sector": "E-Commerce / Fintech", "name": "MercadoLibre Inc."},
    "STNE.BA": {"underlying": "STNE",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Fintech", "name": "StoneCo Ltd."},
    "PAGS.BA": {"underlying": "PAGS",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Fintech", "name": "PagSeguro Digital Ltd."},
    "ITUB.BA": {"underlying": "ITUB",  "ratio": 4.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Banking", "name": "Itaú Unibanco"},
    "BBD.BA":  {"underlying": "BBD",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Banking", "name": "Banco Bradesco"},

    # ── SALUD, BIOTECNOLOGÍA & DISPOSITIVOS MÉDICOS ───────────────────────────
    "LLY.BA":  {"underlying": "LLY",   "ratio": 56.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Eli Lilly and Co."},
    "UNH.BA":  {"underlying": "UNH",   "ratio": 33.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Managed Healthcare", "name": "UnitedHealth Group"},
    "JNJ.BA":  {"underlying": "JNJ",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare Conglomerate", "name": "Johnson & Johnson"},
    "PFE.BA":  {"underlying": "PFE",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Pfizer Inc."},
    "MRK.BA":  {"underlying": "MRK",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Merck & Co. Inc."},
    "ABBV.BA": {"underlying": "ABBV",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "AbbVie Inc."},
    "BMY.BA":  {"underlying": "BMY",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Bristol-Myers Squibb"},
    "GILD.BA": {"underlying": "GILD",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Gilead Sciences Inc."},
    "AMGN.BA": {"underlying": "AMGN",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Amgen Inc."},
    "VRTX.BA": {"underlying": "VRTX",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Vertex Pharmaceuticals"},
    "REGN.BA": {"underlying": "REGN",  "ratio": 40.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Regeneron Pharmaceuticals"},
    "ISRG.BA": {"underlying": "ISRG",  "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Robotics", "name": "Intuitive Surgical Inc."},
    "MDT.BA":  {"underlying": "MDT",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Devices", "name": "Medtronic PLC"},
    "ABT.BA":  {"underlying": "ABT",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Devices / Pharma", "name": "Abbott Laboratories"},
    "TMO.BA":  {"underlying": "TMO",   "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Life Sciences", "name": "Thermo Fisher Scientific"},
    "DHR.BA":  {"underlying": "DHR",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Life Sciences", "name": "Danaher Corp."},
    "CVS.BA":  {"underlying": "CVS",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare Services", "name": "CVS Health Corp."},
    "CI.BA":   {"underlying": "CI",    "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Managed Healthcare", "name": "The Cigna Group"},
    "NVO.BA":  {"underlying": "NVO",   "ratio": 16.0, "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Pharma", "name": "Novo Nordisk A/S"},
    "AZN.BA":  {"underlying": "AZN",   "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Pharma", "name": "AstraZeneca PLC"},
    "BIOX.BA": {"underlying": "BIOX",  "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Agtech / Biotech", "name": "Bioceres Crop Solutions"},

    # ── CONSUMO MASIVO, RETAIL & ALIMENTOS ────────────────────────────────────
    "KO.BA":   {"underlying": "KO",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Beverages", "name": "The Coca-Cola Company"},
    "PEP.BA":  {"underlying": "PEP",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Beverages / Snacks", "name": "PepsiCo Inc."},
    "WMT.BA":  {"underlying": "WMT",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Discount Retail", "name": "Walmart Inc."},
    "COST.BA": {"underlying": "COST",  "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Warehouse Retail", "name": "Costco Wholesale Corp."},
    "TGT.BA":  {"underlying": "TGT",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail", "name": "Target Corporation"},
    "HD.BA":   {"underlying": "HD",    "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Home Improvement", "name": "The Home Depot Inc."},
    "LOW.BA":  {"underlying": "LOW",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Home Improvement", "name": "Lowe's Companies Inc."},
    "MCD.BA":  {"underlying": "MCD",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Fast Food", "name": "McDonald's Corp."},
    "SBUX.BA": {"underlying": "SBUX",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Coffee / Restaurants", "name": "Starbucks Corp."},
    "CMG.BA":  {"underlying": "CMG",   "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Restaurants", "name": "Chipotle Mexican Grill"},
    "YUM.BA":  {"underlying": "YUM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Restaurants", "name": "Yum! Brands Inc."},
    "DPZ.BA":  {"underlying": "DPZ",   "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Restaurants", "name": "Domino's Pizza Inc."},
    "NKE.BA":  {"underlying": "NKE",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Footwear & Apparel", "name": "Nike Inc."},
    "LULU.BA": {"underlying": "LULU",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Apparel", "name": "Lululemon Athletica Inc."},
    "PG.BA":   {"underlying": "PG",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Household Products", "name": "Procter & Gamble Co."},
    "CL.BA":   {"underlying": "CL",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Goods", "name": "Colgate-Palmolive Co."},
    "KMB.BA":  {"underlying": "KMB",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Goods", "name": "Kimberly-Clark Corp."},
    "EL.BA":   {"underlying": "EL",    "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Beauty Products", "name": "The Estée Lauder Companies"},
    "GIS.BA":  {"underlying": "GIS",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Packaged Foods", "name": "General Mills Inc."},
    "MDLZ.BA": {"underlying": "MDLZ",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Confectionery", "name": "Mondelez International"},
    "KHC.BA":  {"underlying": "KHC",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Food & Beverage", "name": "The Kraft Heinz Co."},
    "MO.BA":   {"underlying": "MO",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Tobacco", "name": "Altria Group Inc."},
    "PM.BA":   {"underlying": "PM",    "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Tobacco", "name": "Philip Morris International"},
    "BTI.BA":  {"underlying": "BTI",   "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Tobacco", "name": "British American Tobacco"},
    "DEO.BA":  {"underlying": "DEO",   "ratio": 6.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Spirits", "name": "Diageo PLC"},
    "UL.BA":   {"underlying": "UL",    "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Consumer Goods", "name": "Unilever PLC"},
    "DIS.BA":  {"underlying": "DIS",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Entertainment", "name": "The Walt Disney Company"},
    "AZO.BA":  {"underlying": "AZO",   "ratio": 100.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Auto Parts", "name": "AutoZone Inc."},
    "ORLY.BA": {"underlying": "ORLY",  "ratio": 40.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Auto Parts", "name": "O'Reilly Automotive Inc."},
    "TJX.BA":  {"underlying": "TJX",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Apparel Retail", "name": "The TJX Companies Inc."},
    "ROST.BA": {"underlying": "ROST",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Apparel Retail", "name": "Ross Stores Inc."},

    # ── ENERGÍA, PETRÓLEO, GAS & UTILITIES ────────────────────────────────────
    "XOM.BA":  {"underlying": "XOM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "Exxon Mobil Corp."},
    "CVX.BA":  {"underlying": "CVX",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "Chevron Corp."},
    "COP.BA":  {"underlying": "COP",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil Exploration", "name": "ConocoPhillips"},
    "EOG.BA":  {"underlying": "EOG",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "EOG Resources Inc."},
    "OXY.BA":  {"underlying": "OXY",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "Occidental Petroleum Corp."},
    "SLB.BA":  {"underlying": "SLB",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oilfield Services", "name": "Schlumberger Limited"},
    "HAL.BA":  {"underlying": "HAL",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oilfield Services", "name": "Halliburton Co."},
    "VLO.BA":  {"underlying": "VLO",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Refining", "name": "Valero Energy Corp."},
    "MPC.BA":  {"underlying": "MPC",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Refining", "name": "Marathon Petroleum Corp."},
    "PSX.BA":  {"underlying": "PSX",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Refining", "name": "Phillips 66"},
    "BP.BA":   {"underlying": "BP",    "ratio": 5.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Oil & Gas", "name": "BP PLC"},
    "SHEL.BA": {"underlying": "SHEL",  "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Oil & Gas", "name": "Shell PLC"},
    "PBR.BA":  {"underlying": "PBR",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Oil & Gas", "name": "Petroleo Brasileiro S.A."},
    "VST.BA":  {"underlying": "VST",   "ratio": 26.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities / Energy AI", "name": "Vistra Corp."},
    "CEG.BA":  {"underlying": "CEG",   "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Clean Energy / Nuclear", "name": "Constellation Energy Corp."},
    "NEE.BA":  {"underlying": "NEE",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Clean Energy / Utilities", "name": "NextEra Energy Inc."},
    "SO.BA":   {"underlying": "SO",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities", "name": "The Southern Company"},
    "DUK.BA":  {"underlying": "DUK",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities", "name": "Duke Energy Corp."},

    # ── INDUSTRIA, DEFENSA, MAQUINARIA & TRANSPORTE ───────────────────────────
    "CAT.BA":  {"underlying": "CAT",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Heavy Machinery", "name": "Caterpillar Inc."},
    "DE.BA":   {"underlying": "DE",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Agricultural Machinery", "name": "Deere & Company"},
    "GE.BA":   {"underlying": "GE",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace", "name": "GE Aerospace"},
    "GEV.BA":  {"underlying": "GEV",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Energy Technology", "name": "GE Vernova Inc."},
    "BA.BA":   {"underlying": "BA",    "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "The Boeing Company"},
    "LMT.BA":  {"underlying": "LMT",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "Lockheed Martin Corp."},
    "RTX.BA":  {"underlying": "RTX",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "RTX Corporation"},
    "NOC.BA":  {"underlying": "NOC",   "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "Northrop Grumman Corp."},
    "GD.BA":   {"underlying": "GD",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "General Dynamics Corp."},
    "HON.BA":  {"underlying": "HON",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Conglomerate", "name": "Honeywell International"},
    "ETN.BA":  {"underlying": "ETN",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Electrical Power Systems", "name": "Eaton Corporation PLC"},
    "EMR.BA":  {"underlying": "EMR",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Automation", "name": "Emerson Electric Co."},
    "PH.BA":   {"underlying": "PH",    "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Motion & Control", "name": "Parker-Hannifin Corp."},
    "ITW.BA":  {"underlying": "ITW",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Products", "name": "Illinois Tool Works Inc."},
    "MMM.BA":  {"underlying": "MMM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Diversified Industrials", "name": "3M Company"},
    "UNP.BA":  {"underlying": "UNP",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Railroads", "name": "Union Pacific Corp."},
    "CSX.BA":  {"underlying": "CSX",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Railroads", "name": "CSX Corporation"},
    "NSC.BA":  {"underlying": "NSC",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Railroads", "name": "Norfolk Southern Corp."},
    "UPS.BA":  {"underlying": "UPS",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Logistics & Delivery", "name": "United Parcel Service"},
    "FDX.BA":  {"underlying": "FDX",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Air Freight & Logistics", "name": "FedEx Corporation"},
    "WM.BA":   {"underlying": "WM",    "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Waste Management", "name": "Waste Management Inc."},
    "RSG.BA":  {"underlying": "RSG",   "ratio": 7.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Environmental Services", "name": "Republic Services Inc."},
    "CTAS.BA": {"underlying": "CTAS",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Uniforms & Facilities", "name": "Cintas Corporation"},
    "FAST.BA": {"underlying": "FAST",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Supply", "name": "Fastenal Company"},
    "PCAR.BA": {"underlying": "PCAR",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Commercial Vehicles", "name": "PACCAR Inc."},
    "DAL.BA":  {"underlying": "DAL",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Airlines", "name": "Delta Air Lines Inc."},
    "UAL.BA":  {"underlying": "UAL",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Airlines", "name": "United Airlines Holdings"},
    "AAL.BA":  {"underlying": "AAL",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Airlines", "name": "American Airlines Group"},
    "ERJ.BA":  {"underlying": "ERJ",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Commercial Aviation", "name": "Embraer S.A."},

    # ── MINERÍA, METALES, QUÍMICOS & MATERIALES BÁSICOS ───────────────────────
    "VALE.BA": {"underlying": "VALE",  "ratio": 2.0,  "type": "CEDEAR", "region": "Brasil", "sector": "Iron Ore Mining", "name": "Vale S.A."},
    "RIO.BA":  {"underlying": "RIO",   "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Diversified Mining", "name": "Rio Tinto PLC"},
    "BHP.BA":  {"underlying": "BHP",   "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Diversified Mining", "name": "BHP Group Ltd."},
    "FCX.BA":  {"underlying": "FCX",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Copper Mining", "name": "Freeport-McMoRan Inc."},
    "SCCO.BA": {"underlying": "SCCO",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Copper Mining", "name": "Southern Copper Corp."},
    "NEM.BA":  {"underlying": "NEM",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Gold Mining", "name": "Newmont Corporation"},
    "GOLD.BA": {"underlying": "GOLD",  "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Gold Mining", "name": "Barrick Gold Corp."},
    "AUY.BA":  {"underlying": "AUY",   "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Gold Mining", "name": "Yamana Gold Inc."},
    "HMY.BA":  {"underlying": "HMY",   "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Gold Mining", "name": "Harmony Gold Mining Co."},
    "PAAS.BA": {"underlying": "PAAS",  "ratio": 1.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Silver Mining", "name": "Pan American Silver Corp."},
    "LIN.BA":  {"underlying": "LIN",   "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Gases", "name": "Linde PLC"},
    "APD.BA":  {"underlying": "APD",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Gases", "name": "Air Products and Chemicals"},
    "ECL.BA":  {"underlying": "ECL",   "ratio": 9.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Water & Hygiene", "name": "Ecolab Inc."},
    "SHW.BA":  {"underlying": "SHW",   "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Paints & Coatings", "name": "The Sherwin-Williams Company"},
    "DOW.BA":  {"underlying": "DOW",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Chemicals", "name": "Dow Inc."},
    "NUE.BA":  {"underlying": "NUE",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Steel Production", "name": "Nucor Corporation"},
    "STLD.BA": {"underlying": "STLD",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Steel Production", "name": "Steel Dynamics Inc."},
    "VMC.BA":  {"underlying": "VMC",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Construction Aggregates", "name": "Vulcan Materials Company"},
    "MLM.BA":  {"underlying": "MLM",   "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Building Materials", "name": "Martin Marietta Materials"},

    # ── REAL ESTATE & INFRAESTRUCTURA ─────────────────────────────────────────
    "PLD.BA":  {"underlying": "PLD",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial REIT", "name": "Prologis Inc."},
    "AMT.BA":  {"underlying": "AMT",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Telecom Towers REIT", "name": "American Tower Corp."},
    "CCI.BA":  {"underlying": "CCI",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cell Towers REIT", "name": "Crown Castle Inc."},
    "EQIX.BA": {"underlying": "EQIX",  "ratio": 32.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Data Centers REIT", "name": "Equinix Inc."},
    "DLR.BA":  {"underlying": "DLR",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Data Centers REIT", "name": "Digital Realty Trust Inc."},
    "PSA.BA":  {"underlying": "PSA",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Self-Storage REIT", "name": "Public Storage"},
    "O.BA":    {"underlying": "O",     "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Triple Net REIT", "name": "Realty Income Corp."},
    "SPG.BA":  {"underlying": "SPG",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail REIT", "name": "Simon Property Group Inc."},
    "WY.BA":   {"underlying": "WY",    "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Timberland REIT", "name": "Weyerhaeuser Co."},

    # ── TELECOMUNICACIONES & AUTOMOTRIZ ───────────────────────────────────────
    "T.BA":    {"underlying": "T",     "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Telecom", "name": "AT&T Inc."},
    "VZ.BA":   {"underlying": "VZ",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Telecom", "name": "Verizon Communications Inc."},
    "CMCSA.BA":{"underlying": "CMCSA", "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cable & Media", "name": "Comcast Corporation"},
    "F.BA":    {"underlying": "F",     "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Automotive", "name": "Ford Motor Company"},
    "GM.BA":   {"underlying": "GM",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Automotive", "name": "General Motors Company"},
    "TM.BA":   {"underlying": "TM",    "ratio": 5.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Automotive", "name": "Toyota Motor Corp."},
    "HMC.BA":  {"underlying": "HMC",   "ratio": 2.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Automotive", "name": "Honda Motor Co."},
    "SONY.BA": {"underlying": "SONY",  "ratio": 4.0,  "type": "CEDEAR", "region": "Emergentes / Global", "sector": "Consumer Electronics", "name": "Sony Group Corp."},

    # ── ACCIONES ARGENTINAS (ADRs & LOCALES) ──────────────────────────────────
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
    "AL30.BA": {"underlying": None,    "ratio": 1.0,  "type": "BOND",    "region": "Argentina", "sector": "Sovereign Bond", "name": "Bono Bonar 2030"},
    "GD30.BA": {"underlying": None,    "ratio": 1.0,  "type": "BOND",    "region": "Argentina", "sector": "Sovereign Bond", "name": "Bono Global 2030"},
}

# Conjunto de tickers subyacentes autorizados en mayúsculas
VALID_UNDERLYING_SET = {
    v["underlying"].upper() for v in CEDEAR_CATALOG.values() if v.get("underlying")
}
# Conjunto de tickers locales (.BA) autorizados en mayúsculas
VALID_BA_TICKERS_SET = {
    k.upper() for k in CEDEAR_CATALOG.keys()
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


def is_valid_cedear(query: str) -> bool:
    """
    Verifica con O(1) si un ticker o subyacente pertenece al universo autorizado de CEDEARs.
    """
    q = query.upper().strip().replace(".BA", "")
    if q in VALID_UNDERLYING_SET:
        return True
    if f"{q}.BA" in VALID_BA_TICKERS_SET or q in VALID_BA_TICKERS_SET:
        return True
    return False
