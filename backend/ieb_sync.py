# -*- coding: utf-8 -*-
"""
ieb_sync.py — AlphaCEDEAR Pro Terminal
Sincronizador Automático Dual con Broker IEB (Invertir en Bolsa):
  - Cuenta 1: Gmail (IMAP imap.gmail.com:993) -> Portfolio Principal (portfolio_1)
  - Cuenta 2: Yahoo Mail (IMAP imap.mail.yahoo.com:993) -> Portfolio Secundario (portfolio_2)
  - Parser robusto de boletos HTML/HTM (boletos@invertirenbolsa.com.ar).
  - Idempotencia total respaldada por la tabla synced_ieb_boletos.
  - Ejecución en background cada 3 minutos o manual via POST /api/ieb/sync.
"""

import os
import re
import email
from email import policy
import imaplib
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional
from bs4 import BeautifulSoup

from database import (
    is_boleto_synced,
    record_synced_boleto,
    add_transaction,
    clear_cache,
    get_synced_boletos_count,
    get_synced_boletos,
)

logger = logging.getLogger("ieb_sync")
logger.setLevel(logging.INFO)

# ── Estado en memoria de la sincronización ─────────────────────────────────────
IEB_SYNC_STATUS = {
    "last_sync": None,
    "last_status": "initialized",
    "last_error": None,
    "last_new_boletos": 0,
    "total_synced": 0,
    "accounts_configured": {
        "portfolio_1": False,
        "portfolio_2": False,
    }
}


def _load_local_env():
    """Carga variables desde .env si no están presentes en os.environ."""
    env_file = Path(__file__).parent / ".env"
    if env_file.exists():
        try:
            with open(env_file, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        k, v = k.strip(), v.strip().strip('"').strip("'")
                        if k not in os.environ:
                            os.environ[k] = v
        except Exception:
            pass

_load_local_env()


def _get_accounts_config() -> List[Dict[str, Any]]:
    """Lee y retorna la configuración de las 2 cuentas desde variables de entorno."""
    _load_local_env()
    today_str = datetime.now().strftime("%Y-%m-%d")
    start_date = os.getenv("IEB_SYNC_START_DATE", today_str).strip() or today_str

    pwd_1 = os.getenv("IEB_APP_PASSWORD_1", "").strip()
    pwd_2 = (os.getenv("IEB_YAHOO_APP_PASS") or os.getenv("IEB_APP_PASSWORD_2") or "").strip()

    IEB_SYNC_STATUS["accounts_configured"]["portfolio_1"] = bool(pwd_1)
    IEB_SYNC_STATUS["accounts_configured"]["portfolio_2"] = bool(pwd_2)

    accounts = [
        {
            "id": "portfolio_1",
            "name": "Principal",
            "comitente": os.getenv("IEB_COMITENTE_1", "362866").strip(),
            "email": os.getenv("IEB_EMAIL_1", "gonzalo.rossi04@gmail.com").strip(),
            "password": pwd_1,
            "host": os.getenv("IEB_IMAP_SERVER_1", "imap.gmail.com").strip(),
            "port": int(os.getenv("IEB_IMAP_PORT_1", "993")),
            "start_date": start_date,
        },
        {
            "id": "portfolio_2",
            "name": "Secundario",
            "comitente": os.getenv("IEB_COMITENTE_2", "365702").strip(),
            "email": (os.getenv("IEB_YAHOO_EMAIL") or os.getenv("IEB_EMAIL_2") or "soleabu@yahoo.com").strip(),
            "password": pwd_2,
            "host": os.getenv("IEB_IMAP_SERVER_2", "imap.mail.yahoo.com").strip(),
            "port": int(os.getenv("IEB_IMAP_PORT_2", "993")),
            "start_date": start_date,
        }
    ]
    return accounts


def _clean_number(val: Any) -> float:
    """Convierte cadenas con formato numérico argentino/internacional a float."""
    if not val:
        return 0.0
    s = str(val).strip().replace("$", "").replace("USD", "").replace("ARS", "").strip()
    # Si contiene punto y coma: ej "1.234,56" -> "1234.56"
    if "." in s and "," in s:
        s = s.replace(".", "").replace(",", ".")
    elif "," in s:
        # Podría ser "1234,56"
        s = s.replace(",", ".")
    try:
        return float(s)
    except Exception:
        return 0.0


def _normalize_ticker(raw_ticker: str) -> str:
    """Limpia y estandariza el símbolo del activo al formato con sufijo .BA."""
    if not raw_ticker:
        return ""
    t = str(raw_ticker).upper().strip()
    # Remover prefijos y sufijos comunes en boletos
    t = re.sub(r'^(CEDEAR|ACCIONES|ACCION|BONO|TITULO|ON|LECAP)\s+', '', t, flags=re.I).strip()
    t = re.sub(r'\s+(CEDEAR|ACCIONES|ACCION|BONO|TITULO|ON)$', '', t, flags=re.I).strip()
    t = re.sub(r'[\(\)\[\]]', '', t).strip()

    # Si trae espacios y nombre de empresa, tomar la primera palabra si parece ticker
    tokens = t.split()
    if tokens:
        first = tokens[0].replace(".", "").strip()
        if 1 <= len(first) <= 6 and first.isalpha():
            t = first

    if not t.endswith(".BA") and not t.endswith(".BCBA"):
        t = f"{t}.BA"
    elif t.endswith(".BCBA"):
        t = t.replace(".BCBA", ".BA")

    return t


def parse_ieb_html(html_content: str, default_comitente: str = "") -> List[Dict[str, Any]]:
    """
    Parsea el contenido HTML/HTM de un boleto emitido por Invertir en Bolsa (IEB).
    Extrae transacciones individuales con boleto, fecha, especie, tipo, cantidad y precio.
    """
    operations = []
    if not html_content:
        return operations

    soup = BeautifulSoup(html_content, "html.parser")
    text = soup.get_text(" ", strip=True)

    # 1. Intentar extraer número de boleto general
    boleto_match = re.search(r'(?:Boleto|Liquidaci[oó]n|Comprobante|Operaci[oó]n)[\sN°#:]*([0-9]{4,12})', text, re.I)
    base_boleto = boleto_match.group(1) if boleto_match else ""

    # 2. Intentar extraer comitente
    comitente_match = re.search(r'(?:Comitente|Cuenta)[\sN°#:]*([0-9]{5,8})', text, re.I)
    comitente = comitente_match.group(1) if comitente_match else default_comitente

    # 3. Intentar extraer fecha general
    date_match = re.search(r'(?:Fecha\s+de\s+Operaci[oó]n|Fecha\s+Operaci[oó]n|Concertaci[oó]n|Fecha)[\s:]*([0-9]{1,2}[\/\-][0-9]{1,2}[\/\-][0-9]{2,4})', text, re.I)
    default_date = ""
    if date_match:
        raw_d = date_match.group(1).replace("-", "/")
        parts = raw_d.split("/")
        if len(parts) == 3:
            day, month, year = parts[0].zfill(2), parts[1].zfill(2), parts[2]
            if len(year) == 2:
                year = f"20{year}"
            default_date = f"{year}{month}{day}"

    # 4. Parsear filas de tablas HTML
    tables = soup.find_all("table")
    for table in tables:
        rows = table.find_all("tr")
        for row in rows:
            cells = [c.get_text(" ", strip=True) for c in row.find_all(["td", "th"])]
            if len(cells) < 4:
                continue

            row_str = " ".join(cells).upper()
            is_compra = "COMPRA" in row_str
            is_venta = "VENTA" in row_str

            if not (is_compra or is_venta):
                continue

            op_type = "BUY" if is_compra else "SELL"

            # Buscar ticker, cantidad, precio en las celdas
            found_ticker = ""
            found_qty = 0.0
            found_price = 0.0
            found_date = default_date
            row_boleto = base_boleto

            for cell in cells:
                # Chequear si es boleto
                b_m = re.match(r'^[0-9]{5,10}$', cell)
                if b_m and not row_boleto:
                    row_boleto = b_m.group(0)

                # Chequear si es fecha
                d_m = re.match(r'^([0-9]{1,2})[\/\-]([0-9]{1,2})[\/\-]([0-9]{2,4})$', cell)
                if d_m:
                    day, month, yr = d_m.group(1).zfill(2), d_m.group(2).zfill(2), d_m.group(3)
                    if len(yr) == 2:
                        yr = f"20{yr}"
                    found_date = f"{yr}{month}{day}"

                # Chequear si es ticker de CEDEAR o bono conocido
                t_candidate = re.sub(r'^(CEDEAR|ACCIONES|BONO|TITULO)\s+', '', cell, flags=re.I).strip()
                if re.match(r'^[A-Z0-9]{2,6}(\.BA)?$', t_candidate):
                    if t_candidate not in ["COMPRA", "VENTA", "CI", "48HS", "24HS", "ARS", "USD", "PESOS"]:
                        found_ticker = _normalize_ticker(t_candidate)

            # Extraer números de la fila
            numbers = []
            for cell in cells:
                cleaned = _clean_number(cell)
                if cleaned > 0:
                    numbers.append(cleaned)

            if len(numbers) >= 2:
                # Usualmente: Cantidad es entero o decimal menor, Precio es monto unitario
                # o el mayor es monto total
                # Ordenar o identificar por magnitud
                if numbers[0] < numbers[1]:
                    found_qty = numbers[0]
                    found_price = numbers[1]
                else:
                    found_qty = numbers[1]
                    found_price = numbers[0]

            if found_ticker and found_qty > 0 and found_price > 0:
                final_boleto = row_boleto or f"{comitente}_{found_date}_{found_ticker}_{int(found_qty)}"
                operations.append({
                    "boleto_number": final_boleto,
                    "comitente": comitente,
                    "ticker": found_ticker,
                    "op_type": op_type,
                    "quantity": found_qty,
                    "price_ars": found_price,
                    "trade_date": found_date or datetime.now().strftime("%Y%m%d"),
                })

    # Si no encontró en tablas, probar regex de texto plano
    if not operations and ("COMPRA" in text.upper() or "VENTA" in text.upper()):
        op_type = "BUY" if "COMPRA" in text.upper() else "SELL"
        t_m = re.search(r'(?:Especie|Instrumento|Valor)[\s:]*([A-Za-z0-9]+(?:\.BA)?)', text, re.I)
        q_m = re.search(r'(?:Cantidad|Nominales)[\s:]*([0-9.,]+)', text, re.I)
        p_m = re.search(r'(?:Precio|Cotizaci[oó]n)[\s:]*([0-9.,]+)', text, re.I)

        if t_m and q_m and p_m:
            ticker = _normalize_ticker(t_m.group(1))
            qty = _clean_number(q_m.group(1))
            price = _clean_number(p_m.group(1))
            if ticker and qty > 0 and price > 0:
                final_b = base_boleto or f"{comitente}_{default_date or 'today'}_{ticker}_{int(qty)}"
                operations.append({
                    "boleto_number": final_b,
                    "comitente": comitente,
                    "ticker": ticker,
                    "op_type": op_type,
                    "quantity": qty,
                    "price_ars": price,
                    "trade_date": default_date or datetime.now().strftime("%Y%m%d"),
                })

    return operations


def _sync_single_account(account: Dict[str, Any]) -> Dict[str, Any]:
    """Sincroniza los boletos de una cuenta IMAP individual."""
    account_id = account["id"]
    email_addr = account["email"]
    password = account["password"]
    host = account["host"]
    port = account["port"]
    comitente = account["comitente"]
    start_date = account["start_date"]

    if not password:
        logger.info(f"[IEB] Cuenta {account['name']} ({email_addr}) sin password configurado. Saltando silenciosamente.")
        return {"account": account_id, "status": "skipped", "reason": "No password configured", "synced": 0}

    logger.info(f"[IEB] Conectando a {host}:{port} para {email_addr} (Comitente {comitente})...")
    synced_ops = []

    try:
        mail = imaplib.IMAP4_SSL(host, port, timeout=15.0)
        mail.login(email_addr, password)
        mail.select("INBOX", readonly=True)

        # Construir filtro de fecha IMAP
        try:
            dt = datetime.strptime(start_date, "%Y-%m-%d")
            imap_date = dt.strftime("%d-%b-%Y")
        except Exception:
            imap_date = datetime.now().strftime("%d-%b-%Y")

        # Buscar correos desde start_date con remitente IEB o palabra Boleto
        search_query = f'(SINCE "{imap_date}")'
        status, data = mail.search(None, search_query)

        if status != "OK" or not data or not data[0]:
            mail.logout()
            return {"account": account_id, "status": "ok", "synced": 0, "messages_checked": 0}

        msg_ids = data[0].split()
        # Limitar a los 50 mensajes más recientes para agilidad
        msg_ids = msg_ids[-50:]

        for m_id in reversed(msg_ids):
            try:
                res, msg_data = mail.fetch(m_id, "(RFC822)")
                if res != "OK" or not msg_data:
                    continue

                raw_email = msg_data[0][1]
                msg = email.message_from_bytes(raw_email, policy=policy.default)

                from_header = str(msg.get("From", "")).lower()
                subject_header = str(msg.get("Subject", "")).lower()

                # Filtrar correos relevantes de IEB
                is_ieb = (
                    "invertirenbolsa" in from_header or
                    "ieb" in from_header or
                    "boleto" in subject_header or
                    "liquidacion" in subject_header or
                    "liquidación" in subject_header or
                    comitente in subject_header
                )
                if not is_ieb:
                    continue

                # Extraer contenido de adjuntos y cuerpo
                html_candidates = []
                if msg.is_multipart():
                    for part in msg.walk():
                        fn = part.get_filename() or ""
                        ct = part.get_content_type()
                        if fn.lower().endswith((".htm", ".html")) or ct == "text/html":
                            payload = part.get_payload(decode=True)
                            if payload:
                                html_candidates.append(payload.decode("utf-8", errors="ignore"))
                else:
                    if msg.get_content_type() == "text/html":
                        payload = msg.get_payload(decode=True)
                        if payload:
                            html_candidates.append(payload.decode("utf-8", errors="ignore"))

                # Parsear boletos
                for html_text in html_candidates:
                    ops = parse_ieb_html(html_text, default_comitente=comitente)
                    for op in ops:
                        b_num = str(op["boleto_number"])
                        # Verificar idempotencia
                        if not is_boleto_synced(b_num):
                            record_synced_boleto(
                                boleto_number=b_num,
                                comitente=op.get("comitente", comitente),
                                portfolio_id=account_id,
                                ticker=op["ticker"],
                                op_type=op["op_type"],
                                quantity=op["quantity"],
                                price_ars=op["price_ars"],
                                trade_date=op["trade_date"]
                            )
                            # Agregar la transacción al portafolio de la BD
                            add_transaction(
                                portfolio_id=account_id,
                                symbol=op["ticker"],
                                trade_date=op["trade_date"],
                                transaction_type=op["op_type"],
                                quantity=op["quantity"],
                                purchase_price=op["price_ars"],
                                commission=0.0,
                                comment=f"IEB Boleto #{b_num}",
                                source="ieb_sync"
                            )
                            synced_ops.append(op)
                            logger.info(f"[IEB] Nuevo boleto #{b_num} insertado: {op['op_type']} {op['quantity']} {op['ticker']} @ ${op['price_ars']}")
            except Exception as e:
                logger.warning(f"[IEB] Error procesando correo id {m_id}: {e}")

        mail.logout()
        return {
            "account": account_id,
            "status": "ok",
            "synced": len(synced_ops),
            "boletos": [op["boleto_number"] for op in synced_ops]
        }
    except Exception as e:
        logger.error(f"[IEB] Error conectando a {email_addr}: {e}")
        return {
            "account": account_id,
            "status": "error",
            "error": str(e),
            "synced": 0
        }


def sync_ieb_emails() -> Dict[str, Any]:
    """
    Función principal de sincronización:
    Revisa ambas cuentas de correo, procesa nuevos boletos, actualiza BD y vacía caché si hubo cambios.
    """
    accounts = _get_accounts_config()
    results = []
    total_new = 0

    for acc in accounts:
        res = _sync_single_account(acc)
        results.append(res)
        total_new += res.get("synced", 0)

    if total_new > 0:
        clear_cache()
        logger.info(f"[IEB] Se sincronizaron {total_new} boletos nuevos. Caché invalidada.")

    IEB_SYNC_STATUS["last_sync"] = datetime.now().isoformat()
    IEB_SYNC_STATUS["last_status"] = "ok"
    IEB_SYNC_STATUS["last_new_boletos"] = total_new
    IEB_SYNC_STATUS["total_synced"] = get_synced_boletos_count()

    return {
        "status": "ok",
        "timestamp": datetime.now().isoformat(),
        "total_new_boletos": total_new,
        "total_synced_in_db": IEB_SYNC_STATUS["total_synced"],
        "accounts": results,
    }
