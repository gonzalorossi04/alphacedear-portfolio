# -*- coding: utf-8 -*-
"""
cedear_catalog.py — Catálogo Universal Exhaustivo de CEDEARs en Argentina (BYMA / Comafi)
Contiene ~385+ CEDEARs y ADRs autorizados con sus ratios de conversión oficiales,
subyacentes en Wall Street (NYSE / Nasdaq / AMEX), sectores y clasificación por región/mercado:
  - Estados Unidos (NYSE / Nasdaq)
  - China y Asia
  - Europa y Reino Unido
  - Brasil, Argentina y Latinoamérica
  - Índices y Sector ETFs
"""

from typing import Dict, Any, List, Optional

CEDEAR_CATALOG: Dict[str, Dict[str, Any]] = {
    # ══════════════════════════════════════════════════════════════════════════
    # 1. ÍNDICES & SECTOR ETFS
    # ══════════════════════════════════════════════════════════════════════════
    "SPY.BA":   {"underlying": "SPY",   "ratio": 20.0, "type": "ETF", "region": "Índices / ETFs", "sector": "S&P 500 ETF", "name": "SPDR S&P 500 ETF Trust"},
    "QQQ.BA":   {"underlying": "QQQ",   "ratio": 20.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Nasdaq 100 ETF", "name": "Invesco QQQ Trust"},
    "DIA.BA":   {"underlying": "DIA",   "ratio": 20.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Dow Jones ETF", "name": "SPDR Dow Jones Industrial Average"},
    "IWM.BA":   {"underlying": "IWM",   "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Russell 2000 ETF", "name": "iShares Russell 2000 ETF"},
    "EEM.BA":   {"underlying": "EEM",   "ratio": 5.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Emerging Markets ETF", "name": "iShares MSCI Emerging Markets"},
    "EWZ.BA":   {"underlying": "EWZ",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Brazil ETF", "name": "iShares MSCI Brazil ETF"},
    "XLE.BA":   {"underlying": "XLE",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Energy ETF", "name": "Energy Select Sector SPDR"},
    "XLF.BA":   {"underlying": "XLF",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Financials ETF", "name": "Financial Select Sector SPDR"},
    "XLK.BA":   {"underlying": "XLK",   "ratio": 5.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Technology ETF", "name": "Technology Select Sector SPDR"},
    "XLV.BA":   {"underlying": "XLV",   "ratio": 29.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Healthcare ETF", "name": "Health Care Select Sector SPDR"},
    "XLI.BA":   {"underlying": "XLI",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Industrials ETF", "name": "Industrial Select Sector SPDR"},
    "XLP.BA":   {"underlying": "XLP",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Staples ETF", "name": "Consumer Staples Select Sector SPDR"},
    "XLU.BA":   {"underlying": "XLU",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Utilities ETF", "name": "Utilities Select Sector SPDR"},
    "XLY.BA":   {"underlying": "XLY",   "ratio": 4.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Discretionary ETF", "name": "Consumer Discretionary Select Sector SPDR"},
    "XLB.BA":   {"underlying": "XLB",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Materials ETF", "name": "Materials Select Sector SPDR"},
    "XLC.BA":   {"underlying": "XLC",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Communication ETF", "name": "Communication Services Select Sector SPDR"},
    "XLRE.BA":  {"underlying": "XLRE",  "ratio": 1.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Real Estate ETF", "name": "Real Estate Select Sector SPDR"},
    "GLD.BA":   {"underlying": "GLD",   "ratio": 24.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Commodities ETF", "name": "SPDR Gold Shares"},
    "SLV.BA":   {"underlying": "SLV",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Commodities ETF", "name": "iShares Silver Trust"},
    "GDX.BA":   {"underlying": "GDX",   "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Gold Miners ETF", "name": "VanEck Gold Miners ETF"},
    "ARKK.BA":  {"underlying": "ARKK",  "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Innovation ETF", "name": "ARK Innovation ETF"},
    "SMH.BA":   {"underlying": "SMH",   "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Semiconductors ETF", "name": "VanEck Semiconductor ETF"},
    "SOXX.BA":  {"underlying": "SOXX",  "ratio": 15.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Semiconductors ETF", "name": "iShares Semiconductor ETF"},
    "IBIT.BA":  {"underlying": "IBIT",  "ratio": 10.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Crypto Spot ETF", "name": "iShares Bitcoin Trust ETF"},
    "ETHA.BA":  {"underlying": "ETHA",  "ratio": 5.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Crypto Spot ETF", "name": "iShares Ethereum Trust ETF"},
    "TLT.BA":   {"underlying": "TLT",   "ratio": 4.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares 20+ Year Treasury Bond ETF"},
    "IEF.BA":   {"underlying": "IEF",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares 7-10 Year Treasury Bond ETF"},
    "SHY.BA":   {"underlying": "SHY",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares 1-3 Year Treasury Bond ETF"},
    "HYG.BA":   {"underlying": "HYG",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares iBoxx $ High Yield Corporate Bond"},
    "LQD.BA":   {"underlying": "LQD",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares iBoxx $ Investment Grade Corporate Bond"},
    "EMB.BA":   {"underlying": "EMB",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Bonds ETF", "name": "iShares J.P. Morgan USD Emerging Markets Bond"},
    "EFA.BA":   {"underlying": "EFA",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Developed Markets ETF", "name": "iShares MSCI EAFE ETF"},
    "VEA.BA":   {"underlying": "VEA",   "ratio": 5.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Developed Markets ETF", "name": "Vanguard FTSE Developed Markets ETF"},
    "VWO.BA":   {"underlying": "VWO",   "ratio": 1.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Emerging Markets ETF", "name": "Vanguard Emerging Markets ETF"},
    "VGK.BA":   {"underlying": "VGK",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Europe ETF", "name": "Vanguard FTSE Europe ETF"},
    "EWJ.BA":   {"underlying": "EWJ",   "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Japan ETF", "name": "iShares MSCI Japan ETF"},
    "INDA.BA":  {"underlying": "INDA",  "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "India ETF", "name": "iShares MSCI India ETF"},
    "FXI.BA":   {"underlying": "FXI",   "ratio": 1.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "China ETF", "name": "iShares China Large-Cap ETF"},
    "MCHI.BA":  {"underlying": "MCHI",  "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "China ETF", "name": "iShares MSCI China ETF"},
    "KWEB.BA":  {"underlying": "KWEB",  "ratio": 2.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "China Tech ETF", "name": "KraneShares CSI China Internet ETF"},
    "XBI.BA":   {"underlying": "XBI",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Biotech ETF", "name": "SPDR S&P Biotech ETF"},
    "IBB.BA":   {"underlying": "IBB",   "ratio": 4.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Biotech ETF", "name": "iShares Biotechnology ETF"},
    "VNQ.BA":   {"underlying": "VNQ",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Real Estate ETF", "name": "Vanguard Real Estate ETF"},
    "URA.BA":   {"underlying": "URA",   "ratio": 3.0,  "type": "ETF", "region": "Índices / ETFs", "sector": "Uranium ETF", "name": "Global X Uranium ETF"},
    "VIG.BA":   {"underlying": "VIG",   "ratio": 19.0, "type": "ETF", "region": "Índices / ETFs", "sector": "Dividend Appreciation ETF", "name": "Vanguard Dividend Appreciation ETF"},

    # ══════════════════════════════════════════════════════════════════════════
    # 2. ESTADOS UNIDOS (NYSE / NASDAQ) — SEMICONDUCTORES & HARDWARE
    # ══════════════════════════════════════════════════════════════════════════
    "NVDA.BA":  {"underlying": "NVDA",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "NVIDIA Corporation"},
    "MU.BA":    {"underlying": "MU",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Memory", "name": "Micron Technology Inc."},
    "AVGO.BA":  {"underlying": "AVGO",  "ratio": 39.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Broadcom Inc."},
    "AMD.BA":   {"underlying": "AMD",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Advanced Micro Devices"},
    "INTC.BA":  {"underlying": "INTC",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Intel Corporation"},
    "QCOM.BA":  {"underlying": "QCOM",  "ratio": 11.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Wireless", "name": "Qualcomm Inc."},
    "TXN.BA":   {"underlying": "TXN",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Texas Instruments Inc."},
    "AMAT.BA":  {"underlying": "AMAT",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Equipment", "name": "Applied Materials Inc."},
    "LRCX.BA":  {"underlying": "LRCX",  "ratio": 40.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Equipment", "name": "Lam Research Corp."},
    "KLAC.BA":  {"underlying": "KLAC",  "ratio": 27.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Equipment", "name": "KLA Corporation"},
    "MRVL.BA":  {"underlying": "MRVL",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI", "name": "Marvell Technology Inc."},
    "SMCI.BA":  {"underlying": "SMCI",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / AI Servers", "name": "Super Micro Computer Inc."},
    "ON.BA":    {"underlying": "ON",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "ON Semiconductor Corp."},
    "MPWR.BA":  {"underlying": "MPWR",  "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Monolithic Power Systems"},
    "MCHP.BA":  {"underlying": "MCHP",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Microchip Technology"},
    "ADI.BA":   {"underlying": "ADI",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis", "name": "Analog Devices Inc."},
    "SWKS.BA":  {"underlying": "SWKS",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / RF", "name": "Skyworks Solutions Inc."},
    "TER.BA":   {"underlying": "TER",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / Test", "name": "Teradyne Inc."},
    "DELL.BA":  {"underlying": "DELL",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / AI Servers", "name": "Dell Technologies Inc."},
    "VRT.BA":   {"underlying": "VRT",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Data Center Infrastructure", "name": "Vertiv Holdings Co."},
    "HPQ.BA":   {"underlying": "HPQ",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware", "name": "HP Inc."},
    "HPE.BA":   {"underlying": "HPE",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / Enterprise", "name": "Hewlett Packard Enterprise"},
    "WDC.BA":   {"underlying": "WDC",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / Storage", "name": "Western Digital Corp."},
    "STX.BA":   {"underlying": "STX",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Hardware / Storage", "name": "Seagate Technology Holdings"},
    "NTAP.BA":  {"underlying": "NTAP",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Storage / Cloud", "name": "NetApp Inc."},
    "PSTG.BA":  {"underlying": "PSTG",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Enterprise Storage", "name": "Pure Storage Inc."},
    "ANET.BA":  {"underlying": "ANET",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Networking / AI", "name": "Arista Networks Inc."},
    "CSCO.BA":  {"underlying": "CSCO",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Networking", "name": "Cisco Systems Inc."},
    "IBM.BA":   {"underlying": "IBM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "IT Services / AI", "name": "International Business Machines"},
    "KEYS.BA":  {"underlying": "KEYS",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Electronic Instruments", "name": "Keysight Technologies"},
    "GLW.BA":   {"underlying": "GLW",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Optical Fiber & Glass", "name": "Corning Incorporated"},

    # ══════════════════════════════════════════════════════════════════════════
    # 3. ESTADOS UNIDOS — BIG TECH, SOFTWARE, CLOUD & CIBERSEGURIDAD
    # ══════════════════════════════════════════════════════════════════════════
    "MSFT.BA":  {"underlying": "MSFT",  "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Microsoft Corporation"},
    "AAPL.BA":  {"underlying": "AAPL",  "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Apple Inc."},
    "META.BA":  {"underlying": "META",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Meta Platforms Inc."},
    "GOOGL.BA": {"underlying": "GOOGL", "ratio": 58.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Alphabet Inc."},
    "AMZN.BA":  {"underlying": "AMZN",  "ratio": 144.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Big Tech", "name": "Amazon.com Inc."},
    "TSLA.BA":  {"underlying": "TSLA",  "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Auto / EV & Robotics", "name": "Tesla Inc."},
    "ORCL.BA":  {"underlying": "ORCL",  "ratio": 7.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Software / AI", "name": "Oracle Corporation"},
    "CRM.BA":   {"underlying": "CRM",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Software", "name": "Salesforce Inc."},
    "ADBE.BA":  {"underlying": "ADBE",  "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Software", "name": "Adobe Inc."},
    "NOW.BA":   {"underlying": "NOW",   "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Software", "name": "ServiceNow Inc."},
    "INTU.BA":  {"underlying": "INTU",  "ratio": 30.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Fintech / Software", "name": "Intuit Inc."},
    "PLTR.BA":  {"underlying": "PLTR",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Software / AI", "name": "Palantir Technologies"},
    "CRWD.BA":  {"underlying": "CRWD",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cybersecurity", "name": "CrowdStrike Holdings"},
    "PANW.BA":  {"underlying": "PANW",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cybersecurity", "name": "Palo Alto Networks"},
    "FTNT.BA":  {"underlying": "FTNT",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cybersecurity", "name": "Fortinet Inc."},
    "SNOW.BA":  {"underlying": "SNOW",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Data", "name": "Snowflake Inc."},
    "DDOG.BA":  {"underlying": "DDOG",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Monitoring", "name": "Datadog Inc."},
    "MDB.BA":   {"underlying": "MDB",   "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Database / Cloud", "name": "MongoDB Inc."},
    "NET.BA":   {"underlying": "NET",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloudflare Network", "name": "Cloudflare Inc."},
    "OKTA.BA":  {"underlying": "OKTA",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Identity / Security", "name": "Okta Inc."},
    "ZS.BA":    {"underlying": "ZS",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Security", "name": "Zscaler Inc."},
    "PATH.BA":  {"underlying": "PATH",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "RPA / AI", "name": "UiPath Inc."},
    "AI.BA":    {"underlying": "AI",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Enterprise AI", "name": "C3.ai Inc."},
    "APP.BA":   {"underlying": "APP",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "AI AdTech", "name": "AppLovin Corporation"},
    "MSTR.BA":  {"underlying": "MSTR",  "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Bitcoin Treasury / Software", "name": "MicroStrategy Inc."},
    "SNPS.BA":  {"underlying": "SNPS",  "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "EDA / Software", "name": "Synopsys Inc."},
    "CDNS.BA":  {"underlying": "CDNS",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "EDA / Software", "name": "Cadence Design Systems"},
    "ADSK.BA":  {"underlying": "ADSK",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Design Software", "name": "Autodesk Inc."},
    "WDAY.BA":  {"underlying": "WDAY",  "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "HCM / Software", "name": "Workday Inc."},
    "TEAM.BA":  {"underlying": "TEAM",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Collaboration Software", "name": "Atlassian Corp."},
    "HUBS.BA":  {"underlying": "HUBS",  "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "CRM / Marketing Cloud", "name": "HubSpot Inc."},
    "TTD.BA":   {"underlying": "TTD",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Programmatic AdTech", "name": "The Trade Desk Inc."},
    "ZM.BA":    {"underlying": "ZM",    "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Communications", "name": "Zoom Video Communications"},
    "DOCU.BA":  {"underlying": "DOCU",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Digital Signatures", "name": "DocuSign Inc."},
    "TWLO.BA":  {"underlying": "TWLO",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cloud Communications", "name": "Twilio Inc."},
    "ACN.BA":   {"underlying": "ACN",   "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "IT Consulting", "name": "Accenture PLC"},
    "ADP.BA":   {"underlying": "ADP",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Payroll & HR Tech", "name": "Automatic Data Processing"},
    "PAYX.BA":  {"underlying": "PAYX",  "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "HR & Payroll", "name": "Paychex Inc."},
    "U.BA":     {"underlying": "U",     "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "3D Engine / Gaming", "name": "Unity Software Inc."},
    "RBLX.BA":  {"underlying": "RBLX",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Gaming Platform", "name": "Roblox Corporation"},
    "EA.BA":    {"underlying": "EA",    "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Video Games", "name": "Electronic Arts Inc."},
    "TTWO.BA":  {"underlying": "TTWO",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Video Games", "name": "Take-Two Interactive"},
    "RDDT.BA":  {"underlying": "RDDT",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Social Media / AI Data", "name": "Reddit Inc."},

    # ══════════════════════════════════════════════════════════════════════════
    # 4. ESTADOS UNIDOS — INTERNET, E-COMMERCE, MEDIA & VIAJES
    # ══════════════════════════════════════════════════════════════════════════
    "NFLX.BA":  {"underlying": "NFLX",  "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Media / Streaming", "name": "Netflix Inc."},
    "UBER.BA":  {"underlying": "UBER",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Mobility & Delivery", "name": "Uber Technologies Inc."},
    "DASH.BA":  {"underlying": "DASH",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Delivery Platform", "name": "DoorDash Inc."},
    "BKNG.BA":  {"underlying": "BKNG",  "ratio": 700.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Tech", "name": "Booking Holdings Inc."},
    "ABNB.BA":  {"underlying": "ABNB",  "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Tech", "name": "Airbnb Inc."},
    "EXPE.BA":  {"underlying": "EXPE",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Tech", "name": "Expedia Group Inc."},
    "TRIP.BA":  {"underlying": "TRIP",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Travel Reviews", "name": "TripAdvisor Inc."},
    "MAR.BA":   {"underlying": "MAR",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Hotels & Hospitality", "name": "Marriott International"},
    "HLT.BA":   {"underlying": "HLT",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Hotels & Hospitality", "name": "Hilton Worldwide Holdings"},
    "CCL.BA":   {"underlying": "CCL",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cruise Lines", "name": "Carnival Corporation"},
    "RCL.BA":   {"underlying": "RCL",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cruise Lines", "name": "Royal Caribbean Cruises"},
    "ROKU.BA":  {"underlying": "ROKU",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Streaming Hardware", "name": "Roku Inc."},
    "PINS.BA":  {"underlying": "PINS",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Social Media", "name": "Pinterest Inc."},
    "SNAP.BA":  {"underlying": "SNAP",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Social Media", "name": "Snap Inc."},
    "EBAY.BA":  {"underlying": "EBAY",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "E-Commerce", "name": "eBay Inc."},
    "ETSY.BA":  {"underlying": "ETSY",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "E-Commerce", "name": "Etsy Inc."},
    "SHOP.BA":  {"underlying": "SHOP",  "ratio": 10.0, "type": "CEDEAR", "region": "América del Norte", "sector": "E-Commerce Software", "name": "Shopify Inc."},
    "DKNG.BA":  {"underlying": "DKNG",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Online Gaming", "name": "DraftKings Inc."},
    "LVS.BA":   {"underlying": "LVS",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Resorts & Casinos", "name": "Las Vegas Sands Corp."},
    "WBD.BA":   {"underlying": "WBD",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Entertainment", "name": "Warner Bros. Discovery"},

    # ══════════════════════════════════════════════════════════════════════════
    # 5. ESTADOS UNIDOS — FINANZAS, BANCOS, PAGOS & CRIPTO
    # ══════════════════════════════════════════════════════════════════════════
    "BRKB.BA":  {"underlying": "BRK-B", "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Conglomerate", "name": "Berkshire Hathaway Inc."},
    "JPM.BA":   {"underlying": "JPM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "JPMorgan Chase & Co."},
    "BAC.BA":   {"underlying": "BAC",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Bank of America Corp."},
    "WFC.BA":   {"underlying": "WFC",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Wells Fargo & Co."},
    "C.BA":     {"underlying": "C",     "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Banking", "name": "Citigroup Inc."},
    "GS.BA":    {"underlying": "GS",    "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Investment Banking", "name": "Goldman Sachs Group"},
    "MS.BA":    {"underlying": "MS",    "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Investment Banking", "name": "Morgan Stanley"},
    "USB.BA":   {"underlying": "USB",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Regional Banking", "name": "U.S. Bancorp"},
    "BK.BA":    {"underlying": "BK",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Custody Banking", "name": "The Bank of New York Mellon"},
    "V.BA":     {"underlying": "V",     "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Payments", "name": "Visa Inc."},
    "MA.BA":    {"underlying": "MA",    "ratio": 33.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Payments", "name": "Mastercard Inc."},
    "AXP.BA":   {"underlying": "AXP",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Finance", "name": "American Express Co."},
    "COF.BA":   {"underlying": "COF",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Finance", "name": "Capital One Financial"},
    "PYPL.BA":  {"underlying": "PYPL",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Fintech / Payments", "name": "PayPal Holdings Inc."},
    "SQ.BA":    {"underlying": "SQ",    "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Fintech / Payments", "name": "Block Inc."},
    "SOFI.BA":  {"underlying": "SOFI",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Digital Banking", "name": "SoFi Technologies Inc."},
    "AFRM.BA":  {"underlying": "AFRM",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "BNPL Fintech", "name": "Affirm Holdings Inc."},
    "UPST.BA":  {"underlying": "UPST",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "AI Lending", "name": "Upstart Holdings Inc."},
    "COIN.BA":  {"underlying": "COIN",  "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Crypto Exchange", "name": "Coinbase Global Inc."},
    "MARA.BA":  {"underlying": "MARA",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Bitcoin Mining", "name": "MARA Holdings Inc."},
    "RIOT.BA":  {"underlying": "RIOT",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Bitcoin Mining", "name": "Riot Platforms Inc."},
    "HUT.BA":   {"underlying": "HUT",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Bitcoin Mining", "name": "Hut 8 Corp."},
    "BITF.BA":  {"underlying": "BITF",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Bitcoin Mining", "name": "Bitfarms Ltd."},
    "HOOD.BA":  {"underlying": "HOOD",  "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail Brokerage", "name": "Robinhood Markets Inc."},
    "BLK.BA":   {"underlying": "BLK",   "ratio": 32.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Asset Management", "name": "BlackRock Inc."},
    "BX.BA":    {"underlying": "BX",    "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Private Equity", "name": "Blackstone Inc."},
    "KKR.BA":   {"underlying": "KKR",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Private Equity", "name": "KKR & Co. Inc."},
    "SCHW.BA":  {"underlying": "SCHW",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Brokerage / Banking", "name": "Charles Schwab Corp."},
    "MCO.BA":   {"underlying": "MCO",   "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Credit Ratings", "name": "Moody's Corporation"},
    "SPGI.BA":  {"underlying": "SPGI",  "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Financial Data", "name": "S&P Global Inc."},
    "CME.BA":   {"underlying": "CME",   "ratio": 9.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Financial Exchanges", "name": "CME Group Inc."},
    "ICE.BA":   {"underlying": "ICE",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Financial Exchanges", "name": "Intercontinental Exchange"},
    "AIG.BA":   {"underlying": "AIG",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Insurance", "name": "American International Group"},
    "CB.BA":    {"underlying": "CB",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Insurance", "name": "Chubb Limited"},
    "TRV.BA":   {"underlying": "TRV",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Insurance", "name": "The Travelers Companies"},
    "PGR.BA":   {"underlying": "PGR",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Insurance", "name": "The Progressive Corporation"},

    # ══════════════════════════════════════════════════════════════════════════
    # 6. ESTADOS UNIDOS — SALUD, PHARMA & BIOTECNOLOGÍA
    # ══════════════════════════════════════════════════════════════════════════
    "LLY.BA":   {"underlying": "LLY",   "ratio": 56.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Eli Lilly and Co."},
    "UNH.BA":   {"underlying": "UNH",   "ratio": 33.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Managed Healthcare", "name": "UnitedHealth Group"},
    "JNJ.BA":   {"underlying": "JNJ",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare Conglomerate", "name": "Johnson & Johnson"},
    "PFE.BA":   {"underlying": "PFE",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Pfizer Inc."},
    "MRK.BA":   {"underlying": "MRK",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Merck & Co. Inc."},
    "ABBV.BA":  {"underlying": "ABBV",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "AbbVie Inc."},
    "BMY.BA":   {"underlying": "BMY",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Pharma", "name": "Bristol-Myers Squibb"},
    "GILD.BA":  {"underlying": "GILD",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Gilead Sciences Inc."},
    "AMGN.BA":  {"underlying": "AMGN",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Amgen Inc."},
    "VRTX.BA":  {"underlying": "VRTX",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Vertex Pharmaceuticals"},
    "REGN.BA":  {"underlying": "REGN",  "ratio": 40.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Regeneron Pharmaceuticals"},
    "MRNA.BA":  {"underlying": "MRNA",  "ratio": 19.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech / mRNA", "name": "Moderna Inc."},
    "BIIB.BA":  {"underlying": "BIIB",  "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Biotech", "name": "Biogen Inc."},
    "ISRG.BA":  {"underlying": "ISRG",  "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Robotics", "name": "Intuitive Surgical Inc."},
    "MDT.BA":   {"underlying": "MDT",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Devices", "name": "Medtronic PLC"},
    "ABT.BA":   {"underlying": "ABT",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Devices / Pharma", "name": "Abbott Laboratories"},
    "SYK.BA":   {"underlying": "SYK",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Devices", "name": "Stryker Corporation"},
    "BSX.BA":   {"underlying": "BSX",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Medical Devices", "name": "Boston Scientific Corp."},
    "TMO.BA":   {"underlying": "TMO",   "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Life Sciences", "name": "Thermo Fisher Scientific"},
    "DHR.BA":   {"underlying": "DHR",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Life Sciences", "name": "Danaher Corp."},
    "ZTS.BA":   {"underlying": "ZTS",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Animal Health", "name": "Zoetis Inc."},
    "CVS.BA":   {"underlying": "CVS",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare Services", "name": "CVS Health Corp."},
    "CI.BA":    {"underlying": "CI",    "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Managed Healthcare", "name": "The Cigna Group"},
    "ELV.BA":   {"underlying": "ELV",   "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Managed Healthcare", "name": "Elevance Health Inc."},
    "HCA.BA":   {"underlying": "HCA",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Hospitals", "name": "HCA Healthcare Inc."},

    # ══════════════════════════════════════════════════════════════════════════
    # 7. ESTADOS UNIDOS — CONSUMO MASIVO, RETAIL & ALIMENTOS
    # ══════════════════════════════════════════════════════════════════════════
    "KO.BA":    {"underlying": "KO",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Beverages", "name": "The Coca-Cola Company"},
    "PEP.BA":   {"underlying": "PEP",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Beverages / Snacks", "name": "PepsiCo Inc."},
    "MNST.BA":  {"underlying": "MNST",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Beverages", "name": "Monster Beverage Corp."},
    "WMT.BA":   {"underlying": "WMT",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Discount Retail", "name": "Walmart Inc."},
    "COST.BA":  {"underlying": "COST",  "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Warehouse Retail", "name": "Costco Wholesale Corp."},
    "TGT.BA":   {"underlying": "TGT",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail", "name": "Target Corporation"},
    "HD.BA":    {"underlying": "HD",    "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Home Improvement", "name": "The Home Depot Inc."},
    "LOW.BA":   {"underlying": "LOW",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Home Improvement", "name": "Lowe's Companies Inc."},
    "MCD.BA":   {"underlying": "MCD",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Fast Food", "name": "McDonald's Corp."},
    "SBUX.BA":  {"underlying": "SBUX",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Coffee / Restaurants", "name": "Starbucks Corp."},
    "CMG.BA":   {"underlying": "CMG",   "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Restaurants", "name": "Chipotle Mexican Grill"},
    "YUM.BA":   {"underlying": "YUM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Restaurants", "name": "Yum! Brands Inc."},
    "DPZ.BA":   {"underlying": "DPZ",   "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Restaurants", "name": "Domino's Pizza Inc."},
    "NKE.BA":   {"underlying": "NKE",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Footwear & Apparel", "name": "Nike Inc."},
    "LULU.BA":  {"underlying": "LULU",  "ratio": 14.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Apparel", "name": "Lululemon Athletica Inc."},
    "PG.BA":    {"underlying": "PG",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Household Products", "name": "Procter & Gamble Co."},
    "CL.BA":    {"underlying": "CL",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Goods", "name": "Colgate-Palmolive Co."},
    "KMB.BA":   {"underlying": "KMB",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Consumer Goods", "name": "Kimberly-Clark Corp."},
    "EL.BA":    {"underlying": "EL",    "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Beauty Products", "name": "The Estée Lauder Companies"},
    "GIS.BA":   {"underlying": "GIS",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Packaged Foods", "name": "General Mills Inc."},
    "MDLZ.BA":  {"underlying": "MDLZ",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Confectionery", "name": "Mondelez International"},
    "KHC.BA":   {"underlying": "KHC",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Food & Beverage", "name": "The Kraft Heinz Co."},
    "HSY.BA":   {"underlying": "HSY",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Confectionery", "name": "The Hershey Company"},
    "SYY.BA":   {"underlying": "SYY",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Food Distribution", "name": "Sysco Corporation"},
    "ADM.BA":   {"underlying": "ADM",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Agribusiness", "name": "Archer-Daniels-Midland"},
    "BG.BA":    {"underlying": "BG",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Agribusiness", "name": "Bunge Global SA"},
    "MO.BA":    {"underlying": "MO",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Tobacco", "name": "Altria Group Inc."},
    "PM.BA":    {"underlying": "PM",    "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Tobacco", "name": "Philip Morris International"},
    "DIS.BA":   {"underlying": "DIS",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Entertainment", "name": "The Walt Disney Company"},
    "AZO.BA":   {"underlying": "AZO",   "ratio": 100.0,"type": "CEDEAR", "region": "EE.UU.", "sector": "Auto Parts", "name": "AutoZone Inc."},
    "ORLY.BA":  {"underlying": "ORLY",  "ratio": 40.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Auto Parts", "name": "O'Reilly Automotive Inc."},
    "TJX.BA":   {"underlying": "TJX",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Apparel Retail", "name": "The TJX Companies Inc."},
    "ROST.BA":  {"underlying": "ROST",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Apparel Retail", "name": "Ross Stores Inc."},

    # ══════════════════════════════════════════════════════════════════════════
    # 8. ESTADOS UNIDOS — ENERGÍA, INDUSTRIA, DEFENSA, MINERÍA & REITS
    # ══════════════════════════════════════════════════════════════════════════
    "XOM.BA":   {"underlying": "XOM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "Exxon Mobil Corp."},
    "CVX.BA":   {"underlying": "CVX",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "Chevron Corp."},
    "COP.BA":   {"underlying": "COP",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil Exploration", "name": "ConocoPhillips"},
    "EOG.BA":   {"underlying": "EOG",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "EOG Resources Inc."},
    "OXY.BA":   {"underlying": "OXY",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oil & Gas", "name": "Occidental Petroleum Corp."},
    "SLB.BA":   {"underlying": "SLB",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oilfield Services", "name": "SLB (Schlumberger)"},
    "HAL.BA":   {"underlying": "HAL",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oilfield Services", "name": "Halliburton Co."},
    "BKR.BA":   {"underlying": "BKR",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Oilfield Services", "name": "Baker Hughes Company"},
    "VLO.BA":   {"underlying": "VLO",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Refining", "name": "Valero Energy Corp."},
    "MPC.BA":   {"underlying": "MPC",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Refining", "name": "Marathon Petroleum Corp."},
    "PSX.BA":   {"underlying": "PSX",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Refining", "name": "Phillips 66"},
    "KMI.BA":   {"underlying": "KMI",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Midstream Pipelines", "name": "Kinder Morgan Inc."},
    "OKE.BA":   {"underlying": "OKE",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Midstream Pipelines", "name": "ONEOK Inc."},
    "VST.BA":   {"underlying": "VST",   "ratio": 26.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities / Energy AI", "name": "Vistra Corp."},
    "CEG.BA":   {"underlying": "CEG",   "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Clean Energy / Nuclear", "name": "Constellation Energy Corp."},
    "NEE.BA":   {"underlying": "NEE",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Clean Energy / Utilities", "name": "NextEra Energy Inc."},
    "FSLR.BA":  {"underlying": "FSLR",  "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Solar Energy", "name": "First Solar Inc."},
    "ENPH.BA":  {"underlying": "ENPH",  "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Solar Energy", "name": "Enphase Energy Inc."},
    "SO.BA":    {"underlying": "SO",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities", "name": "The Southern Company"},
    "DUK.BA":   {"underlying": "DUK",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities", "name": "Duke Energy Corp."},
    "CAT.BA":   {"underlying": "CAT",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Heavy Machinery", "name": "Caterpillar Inc."},
    "DE.BA":    {"underlying": "DE",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Agricultural Machinery", "name": "Deere & Company"},
    "GE.BA":    {"underlying": "GE",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace", "name": "GE Aerospace"},
    "GEV.BA":   {"underlying": "GEV",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Energy Technology", "name": "GE Vernova Inc."},
    "BA.BA":    {"underlying": "BA",    "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "The Boeing Company"},
    "LMT.BA":   {"underlying": "LMT",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "Lockheed Martin Corp."},
    "RTX.BA":   {"underlying": "RTX",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "RTX Corporation"},
    "NOC.BA":   {"underlying": "NOC",   "ratio": 18.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "Northrop Grumman Corp."},
    "GD.BA":    {"underlying": "GD",    "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Defense", "name": "General Dynamics Corp."},
    "HON.BA":   {"underlying": "HON",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Conglomerate", "name": "Honeywell International"},
    "ETN.BA":   {"underlying": "ETN",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Electrical Power Systems", "name": "Eaton Corporation PLC"},
    "EMR.BA":   {"underlying": "EMR",   "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Automation", "name": "Emerson Electric Co."},
    "PH.BA":    {"underlying": "PH",    "ratio": 22.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Motion & Control", "name": "Parker-Hannifin Corp."},
    "ITW.BA":   {"underlying": "ITW",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Products", "name": "Illinois Tool Works Inc."},
    "MMM.BA":   {"underlying": "MMM",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Diversified Industrials", "name": "3M Company"},
    "UNP.BA":   {"underlying": "UNP",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Railroads", "name": "Union Pacific Corp."},
    "CSX.BA":   {"underlying": "CSX",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Railroads", "name": "CSX Corporation"},
    "NSC.BA":   {"underlying": "NSC",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Railroads", "name": "Norfolk Southern Corp."},
    "UPS.BA":   {"underlying": "UPS",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Logistics & Delivery", "name": "United Parcel Service"},
    "FDX.BA":   {"underlying": "FDX",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Air Freight & Logistics", "name": "FedEx Corporation"},
    "WM.BA":    {"underlying": "WM",    "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Waste Management", "name": "Waste Management Inc."},
    "RSG.BA":   {"underlying": "RSG",   "ratio": 7.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Environmental Services", "name": "Republic Services Inc."},
    "CTAS.BA":  {"underlying": "CTAS",  "ratio": 24.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Uniforms & Facilities", "name": "Cintas Corporation"},
    "FAST.BA":  {"underlying": "FAST",  "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Supply", "name": "Fastenal Company"},
    "PCAR.BA":  {"underlying": "PCAR",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Commercial Vehicles", "name": "PACCAR Inc."},
    "DAL.BA":   {"underlying": "DAL",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Airlines", "name": "Delta Air Lines Inc."},
    "UAL.BA":   {"underlying": "UAL",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Airlines", "name": "United Airlines Holdings"},
    "AAL.BA":   {"underlying": "AAL",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Airlines", "name": "American Airlines Group"},
    "FCX.BA":   {"underlying": "FCX",   "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Copper Mining", "name": "Freeport-McMoRan Inc."},
    "NEM.BA":   {"underlying": "NEM",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Gold Mining", "name": "Newmont Corporation"},
    "GOLD.BA":  {"underlying": "GOLD",  "ratio": 1.0,  "type": "CEDEAR", "region": "América del Norte", "sector": "Gold Mining", "name": "Barrick Gold Corp."},
    "PAAS.BA":  {"underlying": "PAAS",  "ratio": 1.0,  "type": "CEDEAR", "region": "América del Norte", "sector": "Silver Mining", "name": "Pan American Silver Corp."},
    "AA.BA":    {"underlying": "AA",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Aluminum", "name": "Alcoa Corporation"},
    "ALB.BA":   {"underlying": "ALB",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Lithium & Chemicals", "name": "Albemarle Corporation"},
    "LIN.BA":   {"underlying": "LIN",   "ratio": 16.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Gases", "name": "Linde PLC"},
    "APD.BA":   {"underlying": "APD",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial Gases", "name": "Air Products and Chemicals"},
    "ECL.BA":   {"underlying": "ECL",   "ratio": 9.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Water & Hygiene", "name": "Ecolab Inc."},
    "SHW.BA":   {"underlying": "SHW",   "ratio": 13.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Paints & Coatings", "name": "The Sherwin-Williams Company"},
    "DOW.BA":   {"underlying": "DOW",   "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Chemicals", "name": "Dow Inc."},
    "DD.BA":    {"underlying": "DD",    "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Specialty Chemicals", "name": "DuPont de Nemours Inc."},
    "NUE.BA":   {"underlying": "NUE",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Steel Production", "name": "Nucor Corporation"},
    "STLD.BA":  {"underlying": "STLD",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Steel Production", "name": "Steel Dynamics Inc."},
    "CLF.BA":   {"underlying": "CLF",   "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Steel & Iron Ore", "name": "Cleveland-Cliffs Inc."},
    "X.BA":     {"underlying": "X",     "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Steel Production", "name": "United States Steel Corp."},
    "VMC.BA":   {"underlying": "VMC",   "ratio": 10.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Construction Aggregates", "name": "Vulcan Materials Company"},
    "MLM.BA":   {"underlying": "MLM",   "ratio": 20.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Building Materials", "name": "Martin Marietta Materials"},
    "PLD.BA":   {"underlying": "PLD",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Industrial REIT", "name": "Prologis Inc."},
    "AMT.BA":   {"underlying": "AMT",   "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Telecom Towers REIT", "name": "American Tower Corp."},
    "CCI.BA":   {"underlying": "CCI",   "ratio": 5.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cell Towers REIT", "name": "Crown Castle Inc."},
    "EQIX.BA":  {"underlying": "EQIX",  "ratio": 32.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Data Centers REIT", "name": "Equinix Inc."},
    "DLR.BA":   {"underlying": "DLR",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Data Centers REIT", "name": "Digital Realty Trust Inc."},
    "PSA.BA":   {"underlying": "PSA",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Self-Storage REIT", "name": "Public Storage"},
    "O.BA":     {"underlying": "O",     "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Triple Net REIT", "name": "Realty Income Corp."},
    "SPG.BA":   {"underlying": "SPG",   "ratio": 6.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Retail REIT", "name": "Simon Property Group Inc."},
    "WY.BA":    {"underlying": "WY",    "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Timberland REIT", "name": "Weyerhaeuser Co."},
    "T.BA":     {"underlying": "T",     "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Telecom", "name": "AT&T Inc."},
    "VZ.BA":    {"underlying": "VZ",    "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Telecom", "name": "Verizon Communications Inc."},
    "TMUS.BA":  {"underlying": "TMUS",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Wireless Telecom", "name": "T-Mobile US Inc."},
    "CMCSA.BA": {"underlying": "CMCSA", "ratio": 2.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Cable & Media", "name": "Comcast Corporation"},
    "F.BA":     {"underlying": "F",     "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Automotive", "name": "Ford Motor Company"},
    "GM.BA":    {"underlying": "GM",    "ratio": 3.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Automotive", "name": "General Motors Company"},
    "RIVN.BA":  {"underlying": "RIVN",  "ratio": 1.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Electric Vehicles", "name": "Rivian Automotive Inc."},

    # ══════════════════════════════════════════════════════════════════════════
    # 9. CHINA Y ASIA
    # ══════════════════════════════════════════════════════════════════════════
    "TSM.BA":   {"underlying": "TSM",   "ratio": 9.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Semis / Foundry", "name": "Taiwan Semiconductor Manufacturing"},
    "BABA.BA":  {"underlying": "BABA",  "ratio": 9.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China E-Commerce & Cloud", "name": "Alibaba Group Holding"},
    "JD.BA":    {"underlying": "JD",    "ratio": 4.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China E-Commerce", "name": "JD.com Inc."},
    "BIDU.BA":  {"underlying": "BIDU",  "ratio": 11.0, "type": "CEDEAR", "region": "China y Asia", "sector": "China Search & AI", "name": "Baidu Inc."},
    "PDD.BA":   {"underlying": "PDD",   "ratio": 4.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China E-Commerce", "name": "PDD Holdings Inc."},
    "NIO.BA":   {"underlying": "NIO",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China EV", "name": "NIO Inc."},
    "XPEV.BA":  {"underlying": "XPEV",  "ratio": 2.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China EV", "name": "XPeng Inc."},
    "LI.BA":    {"underlying": "LI",    "ratio": 2.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China EV", "name": "Li Auto Inc."},
    "BILI.BA":  {"underlying": "BILI",  "ratio": 2.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China Digital Media", "name": "Bilibili Inc."},
    "TCOM.BA":  {"underlying": "TCOM",  "ratio": 2.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Online Travel Asia", "name": "Trip.com Group Ltd."},
    "NTES.BA":  {"underlying": "NTES",  "ratio": 14.0, "type": "CEDEAR", "region": "China y Asia", "sector": "China Gaming", "name": "NetEase Inc."},
    "TME.BA":   {"underlying": "TME",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Music Streaming China", "name": "Tencent Music Entertainment"},
    "WB.BA":    {"underlying": "WB",    "ratio": 2.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China Social Media", "name": "Weibo Corporation"},
    "VIPS.BA":  {"underlying": "VIPS",  "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "China Retail", "name": "Vipshop Holdings Ltd."},
    "IQ.BA":    {"underlying": "IQ",    "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Video Streaming China", "name": "iQIYI Inc."},
    "SE.BA":    {"underlying": "SE",    "ratio": 3.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Gaming & E-Commerce SEA", "name": "Sea Limited"},
    "SONY.BA":  {"underlying": "SONY",  "ratio": 4.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Consumer Electronics & Gaming", "name": "Sony Group Corp."},
    "TM.BA":    {"underlying": "TM",    "ratio": 15.0, "type": "CEDEAR", "region": "China y Asia", "sector": "Automotive Japan", "name": "Toyota Motor Corp."},
    "HMC.BA":   {"underlying": "HMC",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Automotive Japan", "name": "Honda Motor Co."},
    "MUFG.BA":  {"underlying": "MUFG",  "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Banking Japan", "name": "Mitsubishi UFJ Financial Group"},
    "MFG.BA":   {"underlying": "MFG",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Banking Japan", "name": "Mizuho Financial Group"},
    "NMR.BA":   {"underlying": "NMR",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Investment Banking Japan", "name": "Nomura Holdings Inc."},
    "INFY.BA":  {"underlying": "INFY",  "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "IT Services India", "name": "Infosys Ltd."},
    "WIT.BA":   {"underlying": "WIT",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "IT Services India", "name": "Wipro Limited"},
    "HDB.BA":   {"underlying": "HDB",   "ratio": 2.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Banking India", "name": "HDFC Bank Limited"},
    "IBN.BA":   {"underlying": "IBN",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Banking India", "name": "ICICI Bank Limited"},
    "KB.BA":    {"underlying": "KB",    "ratio": 2.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Banking Korea", "name": "KB Financial Group Inc."},
    "PKX.BA":   {"underlying": "PKX",   "ratio": 3.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Steel & Battery Materials Korea", "name": "POSCO Holdings Inc."},
    "UMC.BA":   {"underlying": "UMC",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Semis Foundry Taiwan", "name": "United Microelectronics Corp."},
    "ASX.BA":   {"underlying": "ASX",   "ratio": 1.0,  "type": "CEDEAR", "region": "China y Asia", "sector": "Semis Packaging Taiwan", "name": "ASE Technology Holding"},

    # ══════════════════════════════════════════════════════════════════════════
    # 10. EUROPA Y REINO UNIDO
    # ══════════════════════════════════════════════════════════════════════════
    "ASML.BA":  {"underlying": "ASML",  "ratio": 146.0,"type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Semis / Lithography", "name": "ASML Holding N.V."},
    "ARM.BA":   {"underlying": "ARM",   "ratio": 8.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Semis / Architecture", "name": "Arm Holdings PLC"},
    "SAP.BA":   {"underlying": "SAP",   "ratio": 6.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Enterprise Software", "name": "SAP SE"},
    "SPOT.BA":  {"underlying": "SPOT",  "ratio": 14.0, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Music Streaming", "name": "Spotify Technology S.A."},
    "NVO.BA":   {"underlying": "NVO",   "ratio": 16.0, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Pharma / GLP-1", "name": "Novo Nordisk A/S"},
    "AZN.BA":   {"underlying": "AZN",   "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Pharma", "name": "AstraZeneca PLC"},
    "NVS.BA":   {"underlying": "NVS",   "ratio": 4.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Pharma", "name": "Novartis AG"},
    "GSK.BA":   {"underlying": "GSK",   "ratio": 4.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Pharma & Vaccines", "name": "GSK PLC"},
    "SNY.BA":   {"underlying": "SNY",   "ratio": 4.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Pharma", "name": "Sanofi"},
    "BNTX.BA":  {"underlying": "BNTX",  "ratio": 10.0, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Biotech / Oncology", "name": "BioNTech SE"},
    "PHG.BA":   {"underlying": "PHG",   "ratio": 5.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "HealthTech", "name": "Koninklijke Philips N.V."},
    "SHEL.BA":  {"underlying": "SHEL",  "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Oil & Gas", "name": "Shell PLC"},
    "BP.BA":    {"underlying": "BP",    "ratio": 5.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Oil & Gas", "name": "BP PLC"},
    "TTE.BA":   {"underlying": "TTE",   "ratio": 3.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Oil, Gas & Renewables", "name": "TotalEnergies SE"},
    "EQNR.BA":  {"underlying": "EQNR",  "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Oil & Gas Norway", "name": "Equinor ASA"},
    "E.BA":     {"underlying": "E",     "ratio": 4.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Oil & Gas Italy", "name": "Eni S.p.A."},
    "RIO.BA":   {"underlying": "RIO",   "ratio": 8.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Diversified Mining", "name": "Rio Tinto PLC"},
    "BHP.BA":   {"underlying": "BHP",   "ratio": 2.0,  "type": "CEDEAR", "region": "Europa / Australia", "sector": "Diversified Mining", "name": "BHP Group Ltd."},
    "UL.BA":    {"underlying": "UL",    "ratio": 3.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Consumer Goods", "name": "Unilever PLC"},
    "DEO.BA":   {"underlying": "DEO",   "ratio": 6.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Premium Spirits", "name": "Diageo PLC"},
    "BTI.BA":   {"underlying": "BTI",   "ratio": 3.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Tobacco", "name": "British American Tobacco"},
    "VOD.BA":   {"underlying": "VOD",   "ratio": 1.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Telecom UK", "name": "Vodafone Group PLC"},
    "TEF.BA":   {"underlying": "TEF",   "ratio": 8.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Telecom Spain", "name": "Telefónica S.A."},
    "ORAN.BA":  {"underlying": "ORAN",  "ratio": 1.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Telecom France", "name": "Orange S.A."},
    "ERIC.BA":  {"underlying": "ERIC",  "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "5G Telecom Equipment", "name": "Telefonaktiebolaget LM Ericsson"},
    "NOK.BA":   {"underlying": "NOK",   "ratio": 1.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Telecom Infrastructure", "name": "Nokia Oyj"},
    "STM.BA":   {"underlying": "STM",   "ratio": 4.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Semiconductors Europe", "name": "STMicroelectronics N.V."},
    "NXPI.BA":  {"underlying": "NXPI",  "ratio": 10.0, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Automotive & IoT Semis", "name": "NXP Semiconductors N.V."},
    "ING.BA":   {"underlying": "ING",   "ratio": 3.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Banking Netherlands", "name": "ING Groep N.V."},
    "SAN.BA":   {"underlying": "SAN",   "ratio": 0.25, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Banking Spain", "name": "Banco Santander S.A."},
    "BBVA.BA":  {"underlying": "BBVA",  "ratio": 1.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Banking Spain", "name": "Banco Bilbao Vizcaya Argentaria"},
    "BCS.BA":   {"underlying": "BCS",   "ratio": 1.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Banking UK", "name": "Barclays PLC"},
    "HSBC.BA":  {"underlying": "HSBC",  "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Global Banking", "name": "HSBC Holdings PLC"},
    "LYG.BA":   {"underlying": "LYG",   "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Banking UK", "name": "Lloyds Banking Group PLC"},
    "DB.BA":    {"underlying": "DB",    "ratio": 1.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Banking Germany", "name": "Deutsche Bank AG"},
    "UBS.BA":   {"underlying": "UBS",   "ratio": 3.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Wealth Management", "name": "UBS Group AG"},
    "RACE.BA":  {"underlying": "RACE",  "ratio": 33.0, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Luxury Automotive", "name": "Ferrari N.V."},
    "STLA.BA":  {"underlying": "STLA",  "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Automotive", "name": "Stellantis N.V."},
    "NGG.BA":   {"underlying": "NGG",   "ratio": 2.0,  "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "Utilities UK", "name": "National Grid PLC"},
    "TS.BA":    {"underlying": "TS",    "ratio": 1.0,  "type": "CEDEAR", "region": "Europa / LatAm", "sector": "Steel Pipes Energy", "name": "Tenaris S.A."},

    # ══════════════════════════════════════════════════════════════════════════
    # 11. BRASIL, ARGENTINA Y LATINOAMÉRICA
    # ══════════════════════════════════════════════════════════════════════════
    "MELI.BA":  {"underlying": "MELI",  "ratio": 120.0,"type": "CEDEAR", "region": "Brasil y LatAm", "sector": "E-Commerce & Fintech", "name": "MercadoLibre Inc."},
    "NU.BA":    {"underlying": "NU",    "ratio": 2.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Fintech / Digital Bank", "name": "Nu Holdings Ltd. (Nubank)"},
    "PBR.BA":   {"underlying": "PBR",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Oil & Gas Brazil", "name": "Petróleo Brasileiro S.A. (Petrobras)"},
    "VALE.BA":  {"underlying": "VALE",  "ratio": 2.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Iron Ore Mining", "name": "Vale S.A."},
    "ITUB.BA":  {"underlying": "ITUB",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Banking Brazil", "name": "Itaú Unibanco Holding S.A."},
    "BBD.BA":   {"underlying": "BBD",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Banking Brazil", "name": "Banco Bradesco S.A."},
    "BSBR.BA":  {"underlying": "BSBR",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Banking Brazil", "name": "Banco Santander (Brasil) S.A."},
    "ABEV.BA":  {"underlying": "ABEV",  "ratio": 0.333,"type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Beverages Brazil", "name": "Ambev S.A."},
    "ERJ.BA":   {"underlying": "ERJ",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Aerospace Brazil", "name": "Embraer S.A."},
    "GGB.BA":   {"underlying": "GGB",   "ratio": 0.25, "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Steel Brazil", "name": "Gerdau S.A."},
    "SID.BA":   {"underlying": "SID",   "ratio": 0.125,"type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Steel & Mining Brazil", "name": "Companhia Siderúrgica Nacional"},
    "SUZ.BA":   {"underlying": "SUZ",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Pulp & Paper Brazil", "name": "Suzano S.A."},
    "UGP.BA":   {"underlying": "UGP",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Energy Distribution Brazil", "name": "Ultrapar Participações S.A."},
    "BRFS.BA":  {"underlying": "BRFS",  "ratio": 0.333,"type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Food Processing Brazil", "name": "BRF S.A."},
    "SBS.BA":   {"underlying": "SBS",   "ratio": 0.5,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Water Utilities Brazil", "name": "Companhia de Saneamento Básico (Sabesp)"},
    "CIG.BA":   {"underlying": "CIG",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Electric Utilities Brazil", "name": "Companhia Energética de Minas Gerais (CEMIG)"},
    "VIV.BA":   {"underlying": "VIV",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Telecom Brazil", "name": "Telefônica Brasil S.A."},
    "TIMB.BA":  {"underlying": "TIMB",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Telecom Brazil", "name": "TIM S.A."},
    "STNE.BA":  {"underlying": "STNE",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Fintech Brazil", "name": "StoneCo Ltd."},
    "PAGS.BA":  {"underlying": "PAGS",  "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Fintech Brazil", "name": "PagSeguro Digital Ltd."},
    "XP.BA":    {"underlying": "XP",    "ratio": 4.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Brokerage Brazil", "name": "XP Inc."},
    "GLOB.BA":  {"underlying": "GLOB",  "ratio": 18.0, "type": "CEDEAR", "region": "Argentina / LatAm", "sector": "IT & AI Services", "name": "Globant S.A."},
    "VIST.BA":  {"underlying": "VIST",  "ratio": 3.0,  "type": "CEDEAR", "region": "Argentina", "sector": "Argentina Oil & Gas (Vaca Muerta)", "name": "Vista Energy S.A.B. de C.V."},
    "YPFD.BA":  {"underlying": "YPF",   "ratio": 1.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Energy", "name": "YPF S.A."},
    "GGAL.BA":  {"underlying": "GGAL",  "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Banks", "name": "Grupo Financiero Galicia"},
    "BMA.BA":   {"underlying": "BMA",   "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Banks", "name": "Banco Macro S.A."},
    "BBAR.BA":  {"underlying": "BBAR",  "ratio": 3.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Banks", "name": "BBVA Argentina S.A."},
    "SUPV.BA":  {"underlying": "SUPV",  "ratio": 5.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Banks", "name": "Grupo Supervielle S.A."},
    "PAMP.BA":  {"underlying": "PAM",   "ratio": 25.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Energy", "name": "Pampa Energía S.A."},
    "PAMPB.BA": {"underlying": "PAM",   "ratio": 25.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Energy", "name": "Pampa Energía S.A."},
    "TGSU2.BA": {"underlying": "TGS",   "ratio": 5.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Gas Midstream", "name": "Transportadora de Gas del Sur"},
    "CEPU.BA":  {"underlying": "CEPU",  "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Power Generation", "name": "Central Puerto S.A."},
    "EDN.BA":   {"underlying": "EDN",   "ratio": 20.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Utilities", "name": "Empresa Distribuidora y Comercializadora Norte (Edenor)"},
    "CRES.BA":  {"underlying": "CRESY", "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Agribusiness & Real Estate", "name": "Cresud S.A.C.I.F. y A."},
    "IRSA.BA":  {"underlying": "IRS",   "ratio": 10.0, "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Real Estate", "name": "IRSA Inversiones y Representaciones"},
    "TECO2.BA": {"underlying": "TEO",   "ratio": 5.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Telecom", "name": "Telecom Argentina S.A."},
    "LOMA.BA":  {"underlying": "LOMA",  "ratio": 5.0,  "type": "ARG_ADR", "region": "Argentina", "sector": "Argentina Cement & Materials", "name": "Loma Negra C.I.A.S.A."},
    "BIOX.BA":  {"underlying": "BIOX",  "ratio": 1.0,  "type": "CEDEAR", "region": "Argentina / LatAm", "sector": "Agtech & Biotech", "name": "Bioceres Crop Solutions"},
    "DESP.BA":  {"underlying": "DESP",  "ratio": 1.0,  "type": "CEDEAR", "region": "Argentina / LatAm", "sector": "Travel Tech LatAm", "name": "Despegar.com Corp."},
    "CAAP.BA":  {"underlying": "CAAP",  "ratio": 1.0,  "type": "CEDEAR", "region": "Argentina / LatAm", "sector": "Airport Concessions", "name": "Corporación América Airports"},
    "TXAR.BA":  {"underlying": "TX",    "ratio": 4.0,  "type": "CEDEAR", "region": "Argentina / LatAm", "sector": "Steel LatAm", "name": "Ternium S.A."},
    "CPA.BA":   {"underlying": "CPA",   "ratio": 5.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Airlines LatAm", "name": "Copa Holdings S.A."},
    "FMX.BA":   {"underlying": "FMX",   "ratio": 6.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Beverages & Retail Mexico", "name": "Fomento Económico Mexicano (FEMSA)"},
    "KOF.BA":   {"underlying": "KOF",   "ratio": 4.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Beverages LatAm", "name": "Coca-Cola FEMSA S.A.B."},
    "AMX.BA":   {"underlying": "AMX",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Telecom LatAm", "name": "América Móvil S.A.B."},
    "CX.BA":    {"underlying": "CX",    "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Cement Mexico", "name": "CEMEX S.A.B. de C.V."},
    "TV.BA":    {"underlying": "TV",    "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Media Mexico", "name": "Grupo Televisa S.A.B."},
    "PAC.BA":   {"underlying": "PAC",   "ratio": 8.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Airports Mexico", "name": "Grupo Aeroportuario del Pacífico"},
    "ASR.BA":   {"underlying": "ASR",   "ratio": 10.0, "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Airports Mexico", "name": "Grupo Aeroportuario del Sureste"},
    "SCCO.BA":  {"underlying": "SCCO",  "ratio": 2.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Copper Mining Peru/Mexico", "name": "Southern Copper Corp."},
    "BAP.BA":   {"underlying": "BAP",   "ratio": 10.0, "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Banking Peru", "name": "Credicorp Ltd."},
    "SQM.BA":   {"underlying": "SQM",   "ratio": 5.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Lithium & Fertilizers Chile", "name": "Sociedad Química y Minera de Chile"},
    "BCH.BA":   {"underlying": "BCH",   "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Banking Chile", "name": "Banco de Chile"},
    "EC.BA":    {"underlying": "EC",    "ratio": 1.0,  "type": "CEDEAR", "region": "Brasil y LatAm", "sector": "Oil & Gas Colombia", "name": "Ecopetrol S.A."},

    # ══════════════════════════════════════════════════════════════════════════
    # 12. AMPLIACIONES RECIENTES AUTORIZADAS POR COMAFI / BYMA (IA, ESPACIO & TECH)
    # ══════════════════════════════════════════════════════════════════════════
    "IREN.BA":  {"underlying": "IREN",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Data Centers IA & Mining", "name": "IREN Ltd. (Iris Energy)"},
    "NBIS.BA":  {"underlying": "NBIS",  "ratio": 27.0, "type": "CEDEAR", "region": "Europa y Reino Unido", "sector": "AI Cloud Infrastructure", "name": "Nebius Group N.V."},
    "CRWV.BA":  {"underlying": "CRWV",  "ratio": 27.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "AI Cloud & GPU Data Centers", "name": "CoreWeave Inc."},
    "ALAB.BA":  {"underlying": "ALAB",  "ratio": 44.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Semis / AI Connectivity", "name": "Astera Labs Inc."},
    "ASTS.BA":  {"underlying": "ASTS",  "ratio": 15.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Satellite Broadband", "name": "AST SpaceMobile Inc."},
    "RKLB.BA":  {"underlying": "RKLB",  "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Aerospace & Space Launch", "name": "Rocket Lab USA Inc."},
    "OKLO.BA":  {"underlying": "OKLO",  "ratio": 28.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Clean Energy / Nuclear", "name": "Oklo Inc."},
    "TEM.BA":   {"underlying": "TEM",   "ratio": 12.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "AI Healthcare & Diagnostics", "name": "Tempus AI Inc."},
    "HIMS.BA":  {"underlying": "HIMS",  "ratio": 4.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Digital Health", "name": "Hims & Hers Health Inc."},
    "TLN.BA":   {"underlying": "TLN",   "ratio": 63.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Utilities / Energy AI", "name": "Talen Energy Corp."},
    "IBKR.BA":  {"underlying": "IBKR",  "ratio": 17.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Brokerage", "name": "Interactive Brokers Group"},
    "NTRA.BA":  {"underlying": "NTRA",  "ratio": 51.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Diagnostics & Biotech", "name": "Natera Inc."},
    "WELL.BA":  {"underlying": "WELL",  "ratio": 48.0, "type": "CEDEAR", "region": "EE.UU.", "sector": "Healthcare REIT", "name": "Welltower Inc."},
    "BMNR.BA":  {"underlying": "BMNR",  "ratio": 8.0,  "type": "CEDEAR", "region": "EE.UU.", "sector": "Crypto Infrastructure", "name": "Bitmine Immersion Technologies"},

    # ── Instrumentos Locales Históricos (para compatibilidad de carteras locales)
    "BYMA.BA":  {"underlying": None,    "ratio": 1.0,  "type": "LOCAL",   "region": "Argentina", "sector": "Argentina Mkt", "name": "Bolsas y Mercados Argentinos"},
    "GD35X.BA": {"underlying": None,    "ratio": 1.0,  "type": "BOND",    "region": "Argentina", "sector": "Sovereign Bond", "name": "Bono Global 2035"},
    "AL30.BA":  {"underlying": None,    "ratio": 1.0,  "type": "BOND",    "region": "Argentina", "sector": "Sovereign Bond", "name": "Bono Bonar 2030"},
    "GD30.BA":  {"underlying": None,    "ratio": 1.0,  "type": "BOND",    "region": "Argentina", "sector": "Sovereign Bond", "name": "Bono Global 2030"},
}

# Mapa canónico por ticker subyacente de Wall Street -> metadatos CEDEAR
CEDEAR_TICKERS_MAP: Dict[str, Dict[str, Any]] = {}
for _t_ba, _meta in CEDEAR_CATALOG.items():
    _und = _meta.get("underlying")
    if _und and _und not in CEDEAR_TICKERS_MAP:
        CEDEAR_TICKERS_MAP[_und] = {
            "ticker_ba": _t_ba,
            "ticker_usd": _und,
            "ratio": _meta.get("ratio", 1.0),
            "type": _meta.get("type", "CEDEAR"),
            "region": _meta.get("region", "Global"),
            "sector": _meta.get("sector", "General"),
            "name": _meta.get("name", _und),
        }

# Alias comunes (ej. BRK.B / BRKB / GOOG / YPFD / PAMP / CRES / IRSA / TECO2 / TGSU2)
_TICKER_ALIASES: Dict[str, str] = {
    "BRK.B": "BRKB.BA",
    "BRK-B": "BRKB.BA",
    "BRKB":  "BRKB.BA",
    "GOOG":  "GOOGL.BA",
    "YPF":   "YPFD.BA",
    "YPFD":  "YPFD.BA",
    "PAM":   "PAMP.BA",
    "PAMP":  "PAMP.BA",
    "PAMPB": "PAMPB.BA",
    "TGS":   "TGSU2.BA",
    "TGSU2": "TGSU2.BA",
    "CRESY": "CRES.BA",
    "CRES":  "CRES.BA",
    "IRS":   "IRSA.BA",
    "IRSA":  "IRSA.BA",
    "TEO":   "TECO2.BA",
    "TECO2": "TECO2.BA",
    "TX":    "TXAR.BA",
    "TXAR":  "TXAR.BA",
}

VALID_UNDERLYING_SET = {
    v["underlying"].upper() for v in CEDEAR_CATALOG.values() if v.get("underlying")
} | set(_TICKER_ALIASES.keys())

VALID_BA_TICKERS_SET = {
    k.upper() for k, v in CEDEAR_CATALOG.items() if v.get("underlying")
}


def lookup_cedear(query: str) -> Optional[Dict[str, Any]]:
    """
    Busca un activo por ticker (.BA, alias o subyacente en Wall Street) o por nombre en el catálogo.
    """
    q = query.upper().strip()
    if not q:
        return None

    clean_no_ba = q.replace(".BA", "")
    if clean_no_ba in _TICKER_ALIASES:
        mapped_ba = _TICKER_ALIASES[clean_no_ba]
        if mapped_ba in CEDEAR_CATALOG:
            return {"ticker_ba": mapped_ba, **CEDEAR_CATALOG[mapped_ba]}

    # Coincidencia exacta
    if q in CEDEAR_CATALOG:
        return {"ticker_ba": q, **CEDEAR_CATALOG[q]}
    if f"{clean_no_ba}.BA" in CEDEAR_CATALOG:
        return {"ticker_ba": f"{clean_no_ba}.BA", **CEDEAR_CATALOG[f"{clean_no_ba}.BA"]}

    # Búsqueda por subyacente exacto
    for t_ba, data in CEDEAR_CATALOG.items():
        if data.get("underlying") and data["underlying"].upper() == clean_no_ba:
            return {"ticker_ba": t_ba, **data}

    # Búsqueda parcial por nombre o código
    for t_ba, data in CEDEAR_CATALOG.items():
        name = data.get("name", "").upper()
        if q in name or q in t_ba:
            return {"ticker_ba": t_ba, **data}

    return None


def is_valid_cedear(query: str) -> bool:
    """
    Verifica con O(1) si un ticker o subyacente pertenece al universo autorizado de CEDEARs.
    """
    q = query.upper().strip()
    clean = q.replace(".BA", "")
    if clean in VALID_UNDERLYING_SET:
        return True
    if f"{clean}.BA" in VALID_BA_TICKERS_SET or q in VALID_BA_TICKERS_SET:
        return True
    return False


def get_catalog_list() -> List[Dict[str, Any]]:
    """
    Retorna la lista plana de todos los CEDEARs con subyacente cotizante en Wall Street,
    ideal para buscadores predictivos de frontend (360° y Modal Nueva Posición).
    """
    items: List[Dict[str, Any]] = []
    seen_und = set()
    for t_ba, data in CEDEAR_CATALOG.items():
        und = data.get("underlying")
        if not und or und in seen_und:
            continue
        seen_und.add(und)
        items.append({
            "ticker_ba": t_ba,
            "ticker_usd": und,
            "name": data.get("name", und),
            "ratio": data.get("ratio", 1.0),
            "sector": data.get("sector", "General"),
            "region": data.get("region", "Global"),
            "type": data.get("type", "CEDEAR"),
        })
    return items
