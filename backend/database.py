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
    Column, Float, Integer, String, Text, create_engine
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

