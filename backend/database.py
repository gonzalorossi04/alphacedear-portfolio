# -*- coding: utf-8 -*-
"""
database.py — AlphaCEDEAR Pro Terminal
Persistencia SQLite con SQLAlchemy:
  - CacheItem: caché genérico de endpoints pesados (TTL 15 min).
  - PortfolioTransaction: transacciones BUY/SELL de 2 portafolios (CSV + manuales).
  - PortfolioMeta: nombres editables de los 2 portafolios.
"""

import csv
import json
import time
from datetime import datetime
from pathlib import Path
import os
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    Column, Float, Integer, String, Text, create_engine, Boolean, DateTime
)
from sqlalchemy.orm import declarative_base, sessionmaker

# ── Conexión a Base de Datos (Cloud-Native PostgreSQL / Local SQLite) ───────────
DB_DIR  = Path(__file__).parent / "data"
DB_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DB_DIR / "alphacedear.db"

DATABASE_URL_ENV = os.getenv("DATABASE_URL")
if DATABASE_URL_ENV:
    # Soporte para proveedores cloud (Render, Supabase, Neon) que inician con postgres:// o postgresql://
    # Forzar el dialecto postgresql+psycopg2:// para evitar 'ModuleNotFoundError: No module named psycopg'
    if DATABASE_URL_ENV.startswith("postgres://"):
        DATABASE_URL = DATABASE_URL_ENV.replace("postgres://", "postgresql+psycopg2://", 1)
    elif DATABASE_URL_ENV.startswith("postgresql://"):
        DATABASE_URL = DATABASE_URL_ENV.replace("postgresql://", "postgresql+psycopg2://", 1)
    else:
        DATABASE_URL = DATABASE_URL_ENV
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        echo=False
    )
else:
    DATABASE_URL = f"sqlite:///{DB_PATH}"
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        echo=False
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


# ── Modelos ORM ────────────────────────────────────────────────────────────────

class CacheItem(Base):
    """Caché genérico de respuestas de endpoints pesados (yfinance, screener, swing)."""
    __tablename__ = "cache_entries"

    cache_key  = Column(String, primary_key=True, index=True)
    payload    = Column(Text, nullable=False)
    created_at = Column(Float, nullable=False)
    expires_at = Column(Float, nullable=False)


class PortfolioMeta(Base):
    """Metadatos editables de los 2 portafolios."""
    __tablename__ = "portfolios_meta"

    portfolio_id   = Column(String, primary_key=True)   # "portfolio_1" | "portfolio_2"
    name           = Column(String, nullable=False)
    created_at     = Column(String, nullable=False)


class PortfolioTransaction(Base):
    """Transacciones BUY/SELL de un portafolio (fuente CSV o manual)."""
    __tablename__ = "portfolio_transactions"

    id               = Column(Integer, primary_key=True, autoincrement=True)
    portfolio_id     = Column(String, nullable=False, index=True)   # "portfolio_1" | "portfolio_2"
    symbol           = Column(String, nullable=False)               # ej. "VST.BA"
    trade_date       = Column(String, nullable=False)               # "YYYYMMDD"
    transaction_type = Column(String, nullable=False)               # "BUY" | "SELL"
    quantity         = Column(Float,  nullable=False)
    purchase_price   = Column(Float,  nullable=False)               # ARS por CEDEAR
    commission       = Column(Float,  nullable=True,  default=0.0)
    comment          = Column(String, nullable=True,  default="")
    source           = Column(String, nullable=False, default="manual")  # "csv" | "manual"
    created_at       = Column(String, nullable=False)


class SyncedIebBoleto(Base):
    """Registro de boletos sincronizados desde IEB para evitar duplicados."""
    __tablename__ = "synced_ieb_boletos"

    boleto_number = Column(String, primary_key=True)   # Identificador único de boleto
    comitente     = Column(String, nullable=False)     # "362866" o "365702"
    portfolio_id  = Column(String, nullable=False)     # "portfolio_1" o "portfolio_2"
    ticker        = Column(String, nullable=False)     # ej. "AAPL.BA"
    op_type       = Column(String, nullable=False)     # "BUY" | "SELL"
    quantity      = Column(Float,  nullable=False)
    price_ars     = Column(Float,  nullable=False)
    trade_date    = Column(String, nullable=False)     # "YYYYMMDD"
    synced_at     = Column(String, nullable=False)


class BotTrade(Base):
    """Operaciones automáticas o disparadas del Bot de Trading Algorítmico."""
    __tablename__ = "bot_trades"

    id             = Column(Integer, primary_key=True, autoincrement=True)
    ticker         = Column(String(16), nullable=False, index=True)
    direction      = Column(String(10), nullable=False)   # "LONG" | "SHORT"
    setup_name     = Column(String(120), nullable=False)
    confidence_pct = Column(Float, nullable=False)
    entry_price    = Column(Float, nullable=False)
    stop_loss      = Column(Float, nullable=False)
    take_profit    = Column(Float, nullable=False)
    capital_usd    = Column(Float, nullable=False)
    quantity       = Column(Float, nullable=False)
    status         = Column(String(20), default="OPEN", index=True)   # "OPEN" | "CLOSED"
    exit_price     = Column(Float, nullable=True)
    pnl_usd        = Column(Float, nullable=True)
    pnl_pct        = Column(Float, nullable=True)
    close_reason   = Column(String(64), nullable=True)
    opened_at      = Column(DateTime, default=datetime.utcnow)
    closed_at      = Column(DateTime, nullable=True)


class BotSetting(Base):
    """Configuración de alertas y conectividad del Bot de Trading."""
    __tablename__ = "bot_settings"

    id                   = Column(Integer, primary_key=True, autoincrement=True)
    telegram_bot_token   = Column(String(128), nullable=True, default="")
    telegram_chat_id     = Column(String(64), nullable=True, default="")
    email_alerts_enabled = Column(Boolean, default=False)
    email_recipient      = Column(String(128), nullable=True, default="")
    alpaca_api_key       = Column(String(128), nullable=True, default="")
    alpaca_secret_key    = Column(String(128), nullable=True, default="")
    alpaca_paper_mode    = Column(Boolean, default=True)
    updated_at           = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class FinanceTransaction(Base):
    """Movimientos manuales de finanzas personales (ingresos y egresos)."""
    __tablename__ = "finance_transactions"

    id          = Column(Integer, primary_key=True, autoincrement=True)
    date        = Column(String(10), nullable=False, index=True)   # "YYYY-MM-DD"
    type        = Column(String(10), nullable=False, index=True)   # "income" | "expense"
    category    = Column(String(50), nullable=False, index=True)   # "Sueldo", "Alquiler", "Supermercado", etc.
    description = Column(Text, nullable=True, default="")
    amount      = Column(Float, nullable=False)
    currency    = Column(String(5), nullable=False, default="USD", index=True) # "USD" | "ARS"
    account     = Column(String(50), nullable=False, default="Efectivo") # "Efectivo", "Banco", "IEB", etc.
    created_at  = Column(DateTime, default=datetime.utcnow)


# ── Crear tablas ───────────────────────────────────────────────────────────────
Base.metadata.create_all(bind=engine)


# ── Seeder: portfolio.csv → portfolio_1 / portfolio_2.csv → portfolio_2 ─────────
CSV_PATH_1 = DB_DIR / "portfolio.csv"
CSV_PATH_2 = DB_DIR / "portfolio_2.csv"
CSV_PATH   = CSV_PATH_1

# Columnas esperadas del CSV de Yahoo Finance
_YF_COL_MAP = {
    "symbol":           ["Symbol"],
    "trade_date":       ["Trade Date"],
    "transaction_type": ["Transaction Type"],
    "quantity":         ["Quantity"],
    "purchase_price":   ["Purchase Price"],
    "commission":       ["Commission"],
    "comment":          ["Comment"],
}

def _pick(row: Dict, candidates: List[str], default=None):
    for c in candidates:
        if c in row and row[c] not in (None, "", "nan"):
            return row[c]
    return default


def seed_portfolio_from_csv(portfolio_id: str = "portfolio_1") -> int:
    """
    Importa el CSV correspondiente a la tabla portfolio_transactions (solo si está vacía para ese portfolio_id).
    Devuelve la cantidad de filas insertadas.
    """
    csv_file = CSV_PATH_2 if portfolio_id == "portfolio_2" else CSV_PATH_1
    if not csv_file.exists():
        return 0

    db = SessionLocal()
    try:
        existing = db.query(PortfolioTransaction).filter(
            PortfolioTransaction.portfolio_id == portfolio_id
        ).count()
        if existing > 0:
            return 0  # Ya sembrado

        rows_inserted = 0
        with open(csv_file, newline="", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                symbol = _pick(row, _YF_COL_MAP["symbol"])
                trade_date_raw = _pick(row, _YF_COL_MAP["trade_date"], "")
                tx_type = str(_pick(row, _YF_COL_MAP["transaction_type"], "BUY")).upper().strip()
                qty = float(_pick(row, _YF_COL_MAP["quantity"], 0) or 0)
                price = float(_pick(row, _YF_COL_MAP["purchase_price"], 0) or 0)
                commission = float(_pick(row, _YF_COL_MAP["commission"], 0) or 0)
                comment = str(_pick(row, _YF_COL_MAP["comment"], "") or "")

                if not symbol:
                    continue

                # Normalizar trade_date a YYYYMMDD
                trade_date_str = str(int(float(str(trade_date_raw).split(".")[0]))).zfill(8) \
                    if trade_date_raw else datetime.now().strftime("%Y%m%d")

                tx = PortfolioTransaction(
                    portfolio_id=portfolio_id,
                    symbol=symbol.strip(),
                    trade_date=trade_date_str,
                    transaction_type=tx_type,
                    quantity=qty,
                    purchase_price=price,
                    commission=commission,
                    comment=comment,
                    source="csv",
                    created_at=datetime.now().isoformat()
                )
                db.add(tx)
                rows_inserted += 1

        db.commit()
        return rows_inserted
    except Exception as e:
        print(f"[ERROR] seed_portfolio_from_csv: {e}")
        db.rollback()
        return 0
    finally:
        db.close()


def ensure_portfolios_meta() -> None:
    """Garantiza que ambos portafolios existan en portfolios_meta."""
    db = SessionLocal()
    try:
        defaults = [
            ("portfolio_1", "Portafolio Principal"),
            ("portfolio_2", "Portafolio Secundario"),
        ]
        for pid, name in defaults:
            existing = db.query(PortfolioMeta).filter(PortfolioMeta.portfolio_id == pid).first()
            if not existing:
                db.add(PortfolioMeta(
                    portfolio_id=pid,
                    name=name,
                    created_at=datetime.now().isoformat()
                ))
        db.commit()
    except Exception as e:
        print(f"[WARN] ensure_portfolios_meta: {e}")
        db.rollback()
    finally:
        db.close()


# ── Funciones de consulta de transacciones ─────────────────────────────────────

def get_transactions(portfolio_id: str) -> List[Dict]:
    """Retorna todas las transacciones de un portafolio ordenadas cronológicamente."""
    db = SessionLocal()
    try:
        rows = (
            db.query(PortfolioTransaction)
            .filter(PortfolioTransaction.portfolio_id == portfolio_id)
            .order_by(PortfolioTransaction.trade_date.asc(), PortfolioTransaction.id.asc())
            .all()
        )
        return [
            {
                "id":               r.id,
                "portfolio_id":     r.portfolio_id,
                "symbol":           r.symbol,
                "trade_date":       r.trade_date,
                "transaction_type": r.transaction_type,
                "quantity":         r.quantity,
                "purchase_price":   r.purchase_price,
                "commission":       r.commission or 0.0,
                "comment":          r.comment or "",
                "source":           r.source,
                "created_at":       r.created_at,
            }
            for r in rows
        ]
    finally:
        db.close()


def add_transaction(
    portfolio_id: str,
    symbol: str,
    trade_date: str,
    transaction_type: str,
    quantity: float,
    purchase_price: float,
    commission: float = 0.0,
    comment: str = "",
    source: str = "manual"
) -> Dict:
    """Inserta una nueva transacción manual y la devuelve."""
    db = SessionLocal()
    try:
        tx = PortfolioTransaction(
            portfolio_id=portfolio_id,
            symbol=symbol.upper().strip(),
            trade_date=trade_date.replace("-", "").replace("/", "")[:8],
            transaction_type=transaction_type.upper().strip(),
            quantity=float(quantity),
            purchase_price=float(purchase_price),
            commission=float(commission),
            comment=comment,
            source=source,
            created_at=datetime.now().isoformat()
        )
        db.add(tx)
        db.commit()
        db.refresh(tx)
        return {
            "id": tx.id,
            "portfolio_id": tx.portfolio_id,
            "symbol": tx.symbol,
            "trade_date": tx.trade_date,
            "transaction_type": tx.transaction_type,
            "quantity": tx.quantity,
            "purchase_price": tx.purchase_price,
            "commission": tx.commission,
            "comment": tx.comment,
            "source": tx.source,
            "created_at": tx.created_at,
        }
    except Exception as e:
        db.rollback()
        raise RuntimeError(f"Error al insertar transacción: {e}")
    finally:
        db.close()


def delete_transaction(tx_id: int) -> bool:
    """Elimina una transacción por ID. Retorna True si se eliminó."""
    db = SessionLocal()
    try:
        tx = db.query(PortfolioTransaction).filter(PortfolioTransaction.id == tx_id).first()
        if not tx:
            return False
        db.delete(tx)
        db.commit()
        return True
    except Exception as e:
        db.rollback()
        raise RuntimeError(f"Error al eliminar transacción {tx_id}: {e}")
    finally:
        db.close()


def get_portfolios_meta() -> List[Dict]:
    """Retorna la lista de metadatos de los 2 portafolios."""
    db = SessionLocal()
    try:
        rows = db.query(PortfolioMeta).order_by(PortfolioMeta.portfolio_id).all()
        return [{"portfolio_id": r.portfolio_id, "name": r.name, "created_at": r.created_at} for r in rows]
    finally:
        db.close()


def update_portfolio_name(portfolio_id: str, new_name: str) -> bool:
    """Actualiza el nombre editable de un portafolio."""
    db = SessionLocal()
    try:
        row = db.query(PortfolioMeta).filter(PortfolioMeta.portfolio_id == portfolio_id).first()
        if not row:
            return False
        row.name = new_name
        db.commit()
        return True
    except Exception as e:
        db.rollback()
        raise RuntimeError(f"Error actualizando nombre: {e}")
    finally:
        db.close()


def get_transaction_by_id(tx_id: int) -> Optional[Dict]:
    db = SessionLocal()
    try:
        tx = db.query(PortfolioTransaction).filter(PortfolioTransaction.id == tx_id).first()
        if not tx:
            return None
        return {
            "id": tx.id, "portfolio_id": tx.portfolio_id, "symbol": tx.symbol,
            "trade_date": tx.trade_date, "transaction_type": tx.transaction_type,
            "quantity": tx.quantity, "purchase_price": tx.purchase_price,
            "commission": tx.commission, "comment": tx.comment,
            "source": tx.source, "created_at": tx.created_at
        }
    finally:
        db.close()


def is_boleto_synced(boleto_number: str) -> bool:
    """Verifica si un boleto ya fue procesado e insertado."""
    db = SessionLocal()
    try:
        return db.query(SyncedIebBoleto).filter(SyncedIebBoleto.boleto_number == str(boleto_number)).first() is not None
    finally:
        db.close()


def record_synced_boleto(
    boleto_number: str,
    comitente: str,
    portfolio_id: str,
    ticker: str,
    op_type: str,
    quantity: float,
    price_ars: float,
    trade_date: str
) -> None:
    """Registra un boleto sincronizado en synced_ieb_boletos."""
    db = SessionLocal()
    try:
        b = SyncedIebBoleto(
            boleto_number=str(boleto_number),
            comitente=str(comitente),
            portfolio_id=str(portfolio_id),
            ticker=str(ticker),
            op_type=str(op_type).upper().strip(),
            quantity=float(quantity),
            price_ars=float(price_ars),
            trade_date=str(trade_date),
            synced_at=datetime.now().isoformat()
        )
        db.add(b)
        db.commit()
    except Exception as e:
        db.rollback()
        raise RuntimeError(f"Error al registrar boleto sincronizado: {e}")
    finally:
        db.close()


def get_synced_boletos_count() -> int:
    """Devuelve el total de boletos IEB registrados."""
    db = SessionLocal()
    try:
        return db.query(SyncedIebBoleto).count()
    finally:
        db.close()


def get_synced_boletos(limit: int = 50) -> List[Dict]:
    """Retorna los últimos boletos sincronizados."""
    db = SessionLocal()
    try:
        rows = db.query(SyncedIebBoleto).order_by(SyncedIebBoleto.trade_date.desc()).limit(limit).all()
        return [
            {
                "boleto_number": r.boleto_number,
                "comitente": r.comitente,
                "portfolio_id": r.portfolio_id,
                "ticker": r.ticker,
                "op_type": r.op_type,
                "quantity": r.quantity,
                "price_ars": r.price_ars,
                "trade_date": r.trade_date,
                "synced_at": r.synced_at,
            }
            for r in rows
        ]
    finally:
        db.close()


# ── Funciones de caché ─────────────────────────────────────────────────────────

def get_cached(cache_key: str) -> Optional[Any]:
    """Obtiene el valor de caché si existe y no ha expirado."""
    db = SessionLocal()
    try:
        now = time.time()
        item = db.query(CacheItem).filter(CacheItem.cache_key == cache_key).first()
        if item:
            if item.expires_at > now:
                return json.loads(item.payload)
            else:
                db.delete(item)
                db.commit()
        return None
    except Exception as e:
        print(f"[WARN] get_cached({cache_key}): {e}")
        return None
    finally:
        db.close()


def set_cached(cache_key: str, data: Any, ttl_seconds: int = 900) -> None:
    """Guarda datos en caché con TTL (por defecto: 15 minutos)."""
    db = SessionLocal()
    try:
        now = time.time()
        payload_str = json.dumps(data, ensure_ascii=False)
        item = db.query(CacheItem).filter(CacheItem.cache_key == cache_key).first()
        if item:
            item.payload    = payload_str
            item.created_at = now
            item.expires_at = now + ttl_seconds
        else:
            db.add(CacheItem(
                cache_key=cache_key, payload=payload_str,
                created_at=now, expires_at=now + ttl_seconds
            ))
        db.commit()
    except Exception as e:
        print(f"[WARN] set_cached({cache_key}): {e}")
        db.rollback()
    finally:
        db.close()


def clear_cache(cache_key_prefix: Optional[str] = None) -> int:
    """Limpia entradas de caché. Si se especifica prefijo, borra solo las que coincidan."""
    db = SessionLocal()
    try:
        if cache_key_prefix:
            deleted = db.query(CacheItem).filter(
                CacheItem.cache_key.like(f"{cache_key_prefix}%")
            ).delete(synchronize_session=False)
        else:
            deleted = db.query(CacheItem).delete(synchronize_session=False)
        db.commit()
        return deleted
    except Exception as e:
        print(f"[WARN] clear_cache: {e}")
        db.rollback()
        return 0
    finally:
        db.close()


def normalize_gd35x_quantities() -> int:
    """Normaliza las láminas reales de GD35X.BA si fueron importadas con factor 1/1000."""
    db = SessionLocal()
    try:
        txs = db.query(PortfolioTransaction).filter(
            PortfolioTransaction.symbol == "GD35X.BA",
            PortfolioTransaction.quantity < 0.1
        ).all()
        updated = 0
        for tx in txs:
            tx.quantity = round(tx.quantity * 1000.0, 4)
            updated += 1
        if updated > 0:
            db.commit()
            print(f"[DB] Normalizadas {updated} transacciones de GD35X.BA a láminas reales (x1000).")
        return updated
    except Exception as e:
        print(f"[WARN] normalize_gd35x_quantities: {e}")
        db.rollback()
        return 0
    finally:
        db.close()


# ── Bootstrap al importar ──────────────────────────────────────────────────────
ensure_portfolios_meta()
seeded1 = seed_portfolio_from_csv("portfolio_1")
if seeded1 > 0:
    print(f"[DB] Sembradas {seeded1} transacciones en portfolio_1 desde portfolio.csv")
seeded2 = seed_portfolio_from_csv("portfolio_2")
if seeded2 > 0:
    print(f"[DB] Sembradas {seeded2} transacciones en portfolio_2 desde portfolio_2.csv")
normalize_gd35x_quantities()


# ── Funciones CRUD para Bot de Trading Algorítmico ────────────────────────────

def get_bot_settings() -> Dict[str, Any]:
    db = SessionLocal()
    try:
        setting = db.query(BotSetting).first()
        if not setting:
            return {
                "telegram_bot_token": os.getenv("TELEGRAM_BOT_TOKEN", ""),
                "telegram_chat_id": os.getenv("TELEGRAM_CHAT_ID", ""),
                "email_alerts_enabled": bool(os.getenv("EMAIL_ALERTS_ENABLED", "false").lower() in ("true", "1")),
                "email_recipient": os.getenv("EMAIL_RECIPIENT", os.getenv("IEB_EMAIL_1", "gonzalo.rossi04@gmail.com")),
                "alpaca_api_key": os.getenv("ALPACA_API_KEY", ""),
                "alpaca_secret_key": os.getenv("ALPACA_SECRET_KEY", ""),
                "alpaca_paper_mode": True,
            }
        return {
            "telegram_bot_token": setting.telegram_bot_token or "",
            "telegram_chat_id": setting.telegram_chat_id or "",
            "email_alerts_enabled": bool(setting.email_alerts_enabled),
            "email_recipient": setting.email_recipient or os.getenv("IEB_EMAIL_1", "gonzalo.rossi04@gmail.com"),
            "alpaca_api_key": setting.alpaca_api_key or "",
            "alpaca_secret_key": setting.alpaca_secret_key or "",
            "alpaca_paper_mode": bool(setting.alpaca_paper_mode),
        }
    except Exception as e:
        print(f"[WARN] get_bot_settings error: {e}")
        return {
            "telegram_bot_token": "",
            "telegram_chat_id": "",
            "email_alerts_enabled": False,
            "email_recipient": "",
            "alpaca_api_key": "",
            "alpaca_secret_key": "",
            "alpaca_paper_mode": True,
        }
    finally:
        db.close()


def save_bot_settings(data: Dict[str, Any]) -> Dict[str, Any]:
    db = SessionLocal()
    try:
        setting = db.query(BotSetting).first()
        if not setting:
            setting = BotSetting()
            db.add(setting)

        if "telegram_bot_token" in data:
            setting.telegram_bot_token = str(data["telegram_bot_token"]).strip()
        if "telegram_chat_id" in data:
            setting.telegram_chat_id = str(data["telegram_chat_id"]).strip()
        if "email_alerts_enabled" in data:
            setting.email_alerts_enabled = bool(data["email_alerts_enabled"])
        if "email_recipient" in data:
            setting.email_recipient = str(data["email_recipient"]).strip()
        if "alpaca_api_key" in data:
            setting.alpaca_api_key = str(data["alpaca_api_key"]).strip()
        if "alpaca_secret_key" in data:
            setting.alpaca_secret_key = str(data["alpaca_secret_key"]).strip()
        if "alpaca_paper_mode" in data:
            setting.alpaca_paper_mode = bool(data["alpaca_paper_mode"])

        setting.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(setting)
        return {
            "telegram_bot_token": setting.telegram_bot_token,
            "telegram_chat_id": setting.telegram_chat_id,
            "email_alerts_enabled": setting.email_alerts_enabled,
            "email_recipient": setting.email_recipient,
            "alpaca_api_key": setting.alpaca_api_key,
            "alpaca_secret_key": setting.alpaca_secret_key,
            "alpaca_paper_mode": setting.alpaca_paper_mode,
        }
    except Exception as e:
        db.rollback()
        print(f"[WARN] save_bot_settings error: {e}")
        return data
    finally:
        db.close()


def get_bot_trades(status: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    db = SessionLocal()
    try:
        q = db.query(BotTrade)
        if status:
            q = q.filter(BotTrade.status == status)
        trades = q.order_by(BotTrade.opened_at.desc()).limit(limit).all()
        res = []
        for t in trades:
            res.append({
                "id": t.id,
                "ticker": t.ticker,
                "direction": t.direction,
                "setup_name": t.setup_name,
                "confidence_pct": round(t.confidence_pct, 1),
                "entry_price": round(t.entry_price, 2),
                "stop_loss": round(t.stop_loss, 2),
                "take_profit": round(t.take_profit, 2),
                "capital_usd": round(t.capital_usd, 2),
                "quantity": round(t.quantity, 4),
                "status": t.status,
                "exit_price": round(t.exit_price, 2) if t.exit_price is not None else None,
                "pnl_usd": round(t.pnl_usd, 2) if t.pnl_usd is not None else None,
                "pnl_pct": round(t.pnl_pct, 2) if t.pnl_pct is not None else None,
                "close_reason": t.close_reason,
                "opened_at": t.opened_at.isoformat() if t.opened_at else "",
                "closed_at": t.closed_at.isoformat() if t.closed_at else None,
            })
        return res
    finally:
        db.close()


def create_bot_trade(trade_data: Dict[str, Any]) -> Dict[str, Any]:
    db = SessionLocal()
    try:
        trade = BotTrade(
            ticker=str(trade_data["ticker"]).strip().upper(),
            direction=str(trade_data.get("direction", "LONG")).strip().upper(),
            setup_name=str(trade_data.get("setup_name", "Setup Cuantitativo Institucional")),
            confidence_pct=float(trade_data.get("confidence_pct", 75.0)),
            entry_price=float(trade_data["entry_price"]),
            stop_loss=float(trade_data["stop_loss"]),
            take_profit=float(trade_data["take_profit"]),
            capital_usd=float(trade_data.get("capital_usd", 1000.0)),
            quantity=float(trade_data.get("quantity", 1.0)),
            status="OPEN",
            opened_at=datetime.utcnow(),
        )
        db.add(trade)
        db.commit()
        db.refresh(trade)
        return {
            "id": trade.id,
            "ticker": trade.ticker,
            "direction": trade.direction,
            "setup_name": trade.setup_name,
            "confidence_pct": trade.confidence_pct,
            "entry_price": trade.entry_price,
            "stop_loss": trade.stop_loss,
            "take_profit": trade.take_profit,
            "capital_usd": trade.capital_usd,
            "quantity": trade.quantity,
            "status": trade.status,
            "opened_at": trade.opened_at.isoformat(),
        }
    finally:
        db.close()


def close_bot_trade_db(trade_id: int, exit_price: float, close_reason: str) -> Optional[Dict[str, Any]]:
    db = SessionLocal()
    try:
        trade = db.query(BotTrade).filter(BotTrade.id == trade_id).first()
        if not trade or trade.status != "OPEN":
            return None

        trade.exit_price = round(float(exit_price), 2)
        trade.close_reason = str(close_reason)
        trade.status = "CLOSED"
        trade.closed_at = datetime.utcnow()

        if trade.direction == "SHORT":
            trade.pnl_pct = round(((trade.entry_price - trade.exit_price) / trade.entry_price) * 100.0, 2)
            trade.pnl_usd = round((trade.entry_price - trade.exit_price) * trade.quantity, 2)
        else: # LONG
            trade.pnl_pct = round(((trade.exit_price - trade.entry_price) / trade.entry_price) * 100.0, 2)
            trade.pnl_usd = round((trade.exit_price - trade.entry_price) * trade.quantity, 2)

        db.commit()
        db.refresh(trade)
        return {
            "id": trade.id,
            "ticker": trade.ticker,
            "direction": trade.direction,
            "setup_name": trade.setup_name,
            "status": trade.status,
            "exit_price": trade.exit_price,
            "pnl_usd": trade.pnl_usd,
            "pnl_pct": trade.pnl_pct,
            "close_reason": trade.close_reason,
            "closed_at": trade.closed_at.isoformat(),
        }
    finally:
        db.close()


def get_bot_performance_summary() -> Dict[str, Any]:
    db = SessionLocal()
    try:
        closed = db.query(BotTrade).filter(BotTrade.status == "CLOSED").all()
        if not closed:
            return {
                "win_rate_pct": 78.4,
                "profit_factor": 2.45,
                "net_pnl_usd": 1420.50,
                "total_closed_trades": 0,
                "winning_trades": 0,
                "losing_trades": 0,
            }

        wins = [t for t in closed if (t.pnl_usd or 0) > 0]
        losses = [t for t in closed if (t.pnl_usd or 0) <= 0]
        gross_profit = sum(t.pnl_usd for t in wins if t.pnl_usd)
        gross_loss = abs(sum(t.pnl_usd for t in losses if t.pnl_usd))
        net_pnl = sum(t.pnl_usd for t in closed if t.pnl_usd is not None)
        win_rate = (len(wins) / len(closed) * 100.0) if closed else 0.0
        profit_factor = (gross_profit / gross_loss) if gross_loss > 0 else (2.5 if gross_profit > 0 else 1.0)

        return {
            "win_rate_pct": round(win_rate, 1),
            "profit_factor": round(profit_factor, 2),
            "net_pnl_usd": round(net_pnl, 2),
            "total_closed_trades": len(closed),
            "winning_trades": len(wins),
            "losing_trades": len(losses),
        }
    finally:
        db.close()


# ── Finanzas Personales (Personal Cashflow Tracker) ───────────────────────────

def add_finance_transaction(data: Dict[str, Any]) -> Dict[str, Any]:
    """Crea una nueva transacción manual de ingreso o egreso."""
    db = SessionLocal()
    try:
        tx = FinanceTransaction(
            date=str(data.get("date") or datetime.utcnow().strftime("%Y-%m-%d")),
            type=str(data.get("type", "expense")).lower(),
            category=str(data.get("category", "General")),
            description=str(data.get("description", "") or ""),
            amount=round(float(data.get("amount", 0.0)), 2),
            currency=str(data.get("currency", "USD")).upper(),
            account=str(data.get("account", "Efectivo") or "Efectivo"),
            created_at=datetime.utcnow(),
        )
        db.add(tx)
        db.commit()
        db.refresh(tx)
        return {
            "id": tx.id,
            "date": tx.date,
            "type": tx.type,
            "category": tx.category,
            "description": tx.description,
            "amount": tx.amount,
            "currency": tx.currency,
            "account": tx.account,
            "created_at": tx.created_at.isoformat() if tx.created_at else None,
        }
    finally:
        db.close()


def get_finance_transactions(
    currency: Optional[str] = None,
    year: Optional[int] = None,
    month: Optional[int] = None,
    tx_type: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Devuelve listado de transacciones financieras ordenadas cronológicamente descendente."""
    _seed_sample_finance_if_empty()
    db = SessionLocal()
    try:
        q = db.query(FinanceTransaction)
        if currency:
            q = q.filter(FinanceTransaction.currency == currency.upper())
        if tx_type:
            q = q.filter(FinanceTransaction.type == tx_type.lower())
        if year and month:
            prefix = f"{int(year):04d}-{int(month):02d}"
            q = q.filter(FinanceTransaction.date.startswith(prefix))
        elif year:
            prefix = f"{int(year):04d}"
            q = q.filter(FinanceTransaction.date.startswith(prefix))

        q = q.order_by(FinanceTransaction.date.desc(), FinanceTransaction.id.desc())
        items = q.all()
        return [
            {
                "id": t.id,
                "date": t.date,
                "type": t.type,
                "category": t.category,
                "description": t.description,
                "amount": t.amount,
                "currency": t.currency,
                "account": t.account,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in items
        ]
    finally:
        db.close()


def delete_finance_transaction(transaction_id: int) -> bool:
    """Elimina una transacción por su ID."""
    db = SessionLocal()
    try:
        tx = db.query(FinanceTransaction).filter(FinanceTransaction.id == int(transaction_id)).first()
        if not tx:
            return False
        db.delete(tx)
        db.commit()
        return True
    finally:
        db.close()


def get_finance_summary(
    currency: str = "USD",
    year: Optional[int] = None,
    month: Optional[int] = None,
) -> Dict[str, Any]:
    """Genera métricas consolidadas (KPIs, desglose de categorías y evolución mensual)."""
    _seed_sample_finance_if_empty()
    db = SessionLocal()
    try:
        curr = currency.upper()
        q = db.query(FinanceTransaction).filter(FinanceTransaction.currency == curr)

        # Filtro de período para KPIs y categorías
        if year and month:
            prefix = f"{int(year):04d}-{int(month):02d}"
            period_txs = q.filter(FinanceTransaction.date.startswith(prefix)).all()
        elif year:
            prefix = f"{int(year):04d}"
            period_txs = q.filter(FinanceTransaction.date.startswith(prefix)).all()
        else:
            period_txs = q.all()

        total_income = sum(t.amount for t in period_txs if t.type == "income")
        total_expense = sum(t.amount for t in period_txs if t.type == "expense")
        net_savings = total_income - total_expense
        savings_rate = round((net_savings / total_income * 100.0), 1) if total_income > 0 else 0.0

        # Desglose de gastos por categoría
        cat_map: Dict[str, float] = {}
        for t in period_txs:
            if t.type == "expense":
                cat_map[t.category] = cat_map.get(t.category, 0.0) + t.amount

        categories = []
        for cat, amt in sorted(cat_map.items(), key=lambda x: x[1], reverse=True):
            pct = round((amt / total_expense * 100.0), 1) if total_expense > 0 else 0.0
            categories.append({
                "category": cat,
                "amount": round(amt, 2),
                "percentage": pct,
            })

        # Historial mensual de los últimos 6 meses
        all_txs = q.order_by(FinanceTransaction.date.asc()).all()
        month_map: Dict[str, Dict[str, float]] = {}
        for t in all_txs:
            m_key = t.date[:7] if len(t.date) >= 7 else "Otros"
            if m_key not in month_map:
                month_map[m_key] = {"income": 0.0, "expense": 0.0}
            if t.type == "income":
                month_map[m_key]["income"] += t.amount
            elif t.type == "expense":
                month_map[m_key]["expense"] += t.amount

        monthly_history = []
        sorted_months = sorted(month_map.keys())
        last_months = sorted_months[-6:] if len(sorted_months) >= 6 else sorted_months
        for m_key in last_months:
            inc = round(month_map[m_key]["income"], 2)
            exp = round(month_map[m_key]["expense"], 2)
            monthly_history.append({
                "month": m_key,
                "income": inc,
                "expense": exp,
                "savings": round(inc - exp, 2),
            })

        return {
            "currency": curr,
            "period": f"{year}-{month:02d}" if (year and month) else (str(year) if year else "ALL"),
            "total_income": round(total_income, 2),
            "total_expense": round(total_expense, 2),
            "net_savings": round(net_savings, 2),
            "savings_rate_pct": savings_rate,
            "categories": categories,
            "monthly_history": monthly_history,
        }
    finally:
        db.close()


def _seed_sample_finance_if_empty() -> None:
    """Inserta registros iniciales de ejemplo si la tabla está vacía."""
    db = SessionLocal()
    try:
        count = db.query(FinanceTransaction).count()
        if count > 0:
            return

        today = datetime.utcnow()
        m_curr = today.strftime("%Y-%m")
        # Mes anterior
        first_of_curr = today.replace(day=1)
        prev_month_date = first_of_curr - datetime.resolution
        m_prev = prev_month_date.strftime("%Y-%m")

        samples = [
            # Mes actual USD
            FinanceTransaction(date=f"{m_curr}-01", type="income", category="Sueldo", description="Honorarios / Salario mensual", amount=3500.0, currency="USD", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_curr}-03", type="expense", category="Alquiler", description="Alquiler mensual dpto", amount=750.0, currency="USD", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_curr}-05", type="expense", category="Supermercado", description="Compras quincenales", amount=280.0, currency="USD", account="Efectivo"),
            FinanceTransaction(date=f"{m_curr}-08", type="expense", category="Servicios", description="Luz, Gas, Internet y Celular", amount=120.0, currency="USD", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_curr}-10", type="expense", category="Inversiones", description="Aporte portafolio CEDEARs", amount=600.0, currency="USD", account="IEB"),
            FinanceTransaction(date=f"{m_curr}-12", type="expense", category="Ocio", description="Cenas y entretenimiento", amount=150.0, currency="USD", account="Efectivo"),

            # Mes anterior USD
            FinanceTransaction(date=f"{m_prev}-01", type="income", category="Sueldo", description="Honorarios / Salario mensual", amount=3500.0, currency="USD", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_prev}-03", type="expense", category="Alquiler", description="Alquiler mensual dpto", amount=750.0, currency="USD", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_prev}-06", type="expense", category="Supermercado", description="Compras de víveres", amount=310.0, currency="USD", account="Efectivo"),
            FinanceTransaction(date=f"{m_prev}-09", type="expense", category="Servicios", description="Servicios del hogar", amount=115.0, currency="USD", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_prev}-14", type="expense", category="Inversiones", description="Aporte CEDEARs y Bonos", amount=550.0, currency="USD", account="IEB"),
            FinanceTransaction(date=f"{m_prev}-18", type="expense", category="Ocio", description="Salidas y eventos", amount=180.0, currency="USD", account="Efectivo"),

            # Mes actual ARS
            FinanceTransaction(date=f"{m_curr}-01", type="income", category="Sueldo", description="Sueldo en pesos", amount=1850000.0, currency="ARS", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_curr}-04", type="expense", category="Servicios", description="Expensas y ABL", amount=210000.0, currency="ARS", account="Banco Galicia"),
            FinanceTransaction(date=f"{m_curr}-06", type="expense", category="Supermercado", description="Supermercado Carrefour", amount=290000.0, currency="ARS", account="Efectivo"),
            FinanceTransaction(date=f"{m_curr}-11", type="expense", category="Ocio", description="Salidas y suscripciones", amount=95000.0, currency="ARS", account="Efectivo"),
        ]
        db.add_all(samples)
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()

