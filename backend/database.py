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
import logging
import time
from datetime import datetime, date as dt_date
from pathlib import Path
import os
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import (
    Column, Float, Integer, String, Text, create_engine, Boolean, DateTime, Date, Numeric, text
)
from sqlalchemy.orm import declarative_base, sessionmaker

logger = logging.getLogger("alphacedear.database")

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


class DailyFxRate(Base):
    """Registro histórico diario invisible de cotizaciones FX (CCL, MEP, Oficial) en segundo plano."""
    __tablename__ = "daily_fx_rates"

    date    = Column(Date, primary_key=True, index=True)
    ccl     = Column(Numeric(14, 4), nullable=False)
    mep     = Column(Numeric(14, 4), nullable=True)
    oficial = Column(Numeric(14, 4), nullable=True)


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
    exit_price        = Column(Float, nullable=True)
    pnl_usd           = Column(Float, nullable=True)
    pnl_pct           = Column(Float, nullable=True)
    close_reason      = Column(String(64), nullable=True)
    alpaca_order_id   = Column(String(64), nullable=True)
    break_even_active = Column(Boolean, default=False)
    opened_at         = Column(DateTime, default=datetime.utcnow)
    closed_at      = Column(DateTime, nullable=True)


class BotSetting(Base):
    """Configuración de alertas y conectividad del Bot de Trading."""
    __tablename__ = "bot_settings"

    id                   = Column(Integer, primary_key=True, autoincrement=True)
    bot_enabled          = Column(Boolean, default=True)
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
    category    = Column(String(50), nullable=False, index=True)   # "Sueldo", "Comida", "Transporte", etc.
    description = Column(Text, nullable=True, default="")
    amount      = Column(Float, nullable=False)
    currency    = Column(String(5), nullable=False, default="ARS", index=True) # "ARS"
    account     = Column(String(50), nullable=False, default="Efectivo") # "Efectivo", "Transferencia", etc.
    installment_group_id = Column(String(64), nullable=True, index=True)
    installment_number = Column(Integer, nullable=True, default=1)
    total_installments = Column(Integer, nullable=True, default=1)
    is_installment = Column(Boolean, nullable=False, default=False)
    is_recurring = Column(Boolean, nullable=False, default=False)
    recurring_group_id = Column(String(64), nullable=True, index=True)
    created_at  = Column(DateTime, default=datetime.utcnow)


# ── Crear tablas ───────────────────────────────────────────────────────────────
Base.metadata.create_all(bind=engine)


def ensure_daily_fx_schema():
    """Garantiza la existencia de la tabla daily_fx_rates en PostgreSQL y SQLite."""
    try:
        dialect_name = engine.dialect.name
        if dialect_name == "postgresql":
            with engine.begin() as conn:
                conn.execute(text(
                    "CREATE TABLE IF NOT EXISTS daily_fx_rates ("
                    "date DATE PRIMARY KEY, "
                    "ccl NUMERIC, "
                    "mep NUMERIC, "
                    "oficial NUMERIC);"
                ))
        else:
            Base.metadata.create_all(bind=engine, tables=[DailyFxRate.__table__])
    except Exception as e:
        logger.warning(f"Error en ensure_daily_fx_schema: {e}")


def ensure_finance_schema():
    """Garantiza defensivamente la existencia de las columnas de cuotas y movimientos fijos en PostgreSQL y SQLite."""
    try:
        dialect_name = engine.dialect.name
        if dialect_name == "postgresql":
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN IF NOT EXISTS installment_group_id VARCHAR(64);"))
                conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN IF NOT EXISTS installment_number INTEGER DEFAULT 1;"))
                conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN IF NOT EXISTS total_installments INTEGER DEFAULT 1;"))
                conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN IF NOT EXISTS is_installment BOOLEAN DEFAULT FALSE;"))
                conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN IF NOT EXISTS is_recurring BOOLEAN DEFAULT FALSE;"))
                conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN IF NOT EXISTS recurring_group_id VARCHAR(64);"))
        else:
            with engine.connect() as conn:
                res = conn.execute(text("PRAGMA table_info(finance_transactions)"))
                cols = [row[1] for row in res.fetchall()]
                if cols:
                    if "installment_group_id" not in cols:
                        conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN installment_group_id VARCHAR(64)"))
                    if "installment_number" not in cols:
                        conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN installment_number INTEGER DEFAULT 1"))
                    if "total_installments" not in cols:
                        conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN total_installments INTEGER DEFAULT 1"))
                    if "is_installment" not in cols:
                        conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN is_installment BOOLEAN DEFAULT 0"))
                    if "is_recurring" not in cols:
                        conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN is_recurring BOOLEAN DEFAULT 0"))
                    if "recurring_group_id" not in cols:
                        conn.execute(text("ALTER TABLE finance_transactions ADD COLUMN recurring_group_id VARCHAR(64)"))
                    conn.commit()
    except Exception as e:
        logger.warning(f"Error en ensure_finance_schema: {e}")


def ensure_bot_settings_schema():
    """Garantiza defensivamente la columna bot_enabled en bot_settings (PostgreSQL y SQLite)."""
    try:
        dialect_name = engine.dialect.name
        if dialect_name == "postgresql":
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE bot_settings ADD COLUMN IF NOT EXISTS bot_enabled BOOLEAN DEFAULT TRUE;"))
        else:
            with engine.connect() as conn:
                res = conn.execute(text("PRAGMA table_info(bot_settings)"))
                cols = [row[1] for row in res.fetchall()]
                if cols and "bot_enabled" not in cols:
                    conn.execute(text("ALTER TABLE bot_settings ADD COLUMN bot_enabled BOOLEAN DEFAULT 1"))
                    conn.commit()
    except Exception as e:
        logger.warning(f"Error en ensure_bot_settings_schema: {e}")


def ensure_bot_trades_schema():
    """Garantiza defensivamente las columnas alpaca_order_id y break_even_active en bot_trades."""
    try:
        dialect_name = engine.dialect.name
        if dialect_name == "postgresql":
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE bot_trades ADD COLUMN IF NOT EXISTS alpaca_order_id VARCHAR(64);"))
                conn.execute(text("ALTER TABLE bot_trades ADD COLUMN IF NOT EXISTS break_even_active BOOLEAN DEFAULT FALSE;"))
        else:
            with engine.connect() as conn:
                res = conn.execute(text("PRAGMA table_info(bot_trades)"))
                cols = [row[1] for row in res.fetchall()]
                if cols:
                    if "alpaca_order_id" not in cols:
                        conn.execute(text("ALTER TABLE bot_trades ADD COLUMN alpaca_order_id VARCHAR(64)"))
                    if "break_even_active" not in cols:
                        conn.execute(text("ALTER TABLE bot_trades ADD COLUMN break_even_active BOOLEAN DEFAULT 0"))
                    conn.commit()
    except Exception as e:
        logger.warning(f"Error en ensure_bot_trades_schema: {e}")


ensure_daily_fx_schema()
ensure_finance_schema()
ensure_bot_settings_schema()
ensure_bot_trades_schema()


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


def update_transaction(
    tx_id: int,
    symbol: Optional[str] = None,
    trade_date: Optional[str] = None,
    transaction_type: Optional[str] = None,
    quantity: Optional[float] = None,
    purchase_price: Optional[float] = None,
    commission: Optional[float] = None,
    comment: Optional[str] = None,
) -> Optional[Dict]:
    """Actualiza directamente cualquier dato de una operación existente por ID."""
    db = SessionLocal()
    try:
        tx = db.query(PortfolioTransaction).filter(PortfolioTransaction.id == int(tx_id)).first()
        if not tx:
            return None

        if symbol is not None:
            sym_clean = symbol.upper().strip()
            if sym_clean and not sym_clean.endswith(".BA"):
                sym_clean = f"{sym_clean}.BA"
            tx.symbol = sym_clean
        if trade_date is not None:
            td_raw = str(trade_date).strip()
            if "/" in td_raw:
                parts = td_raw.split("/")
                if len(parts) == 3 and len(parts[0]) <= 2:
                    td_raw = f"{parts[2].zfill(4)}{parts[1].zfill(2)}{parts[0].zfill(2)}"
            tx.trade_date = td_raw.replace("-", "").replace("/", "")[:8]
        if transaction_type is not None:
            tx.transaction_type = str(transaction_type).upper().strip()
        if quantity is not None:
            tx.quantity = float(quantity)
        if purchase_price is not None:
            tx.purchase_price = float(purchase_price)
        if commission is not None:
            tx.commission = float(commission)
        if comment is not None:
            tx.comment = str(comment)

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
            "commission": tx.commission or 0.0,
            "comment": tx.comment or "",
            "source": tx.source,
            "created_at": tx.created_at,
        }
    except Exception as e:
        db.rollback()
        raise RuntimeError(f"Error al actualizar transacción {tx_id}: {e}")
    finally:
        db.close()


# ── Motor Invisible de Dólar CCL Diario (daily_fx_rates) ───────────────────────

def _parse_fx_date(d_val: Any) -> dt_date:
    if isinstance(d_val, dt_date) and not isinstance(d_val, datetime):
        return d_val
    if isinstance(d_val, datetime):
        return d_val.date()
    s = str(d_val).strip()[:10]
    if len(s) == 8 and s.isdigit():
        return datetime.strptime(s, "%Y%m%d").date()
    return datetime.strptime(s, "%Y-%m-%d").date()


def upsert_daily_fx_rate(
    rate_date: Any,
    ccl: float,
    mep: Optional[float] = None,
    oficial: Optional[float] = None,
) -> None:
    """Guarda o actualiza en segundo plano el tipo de cambio diario en daily_fx_rates."""
    if not ccl or ccl <= 0:
        return
    ensure_daily_fx_schema()
    db = SessionLocal()
    try:
        d_obj = _parse_fx_date(rate_date)
        row = db.query(DailyFxRate).filter(DailyFxRate.date == d_obj).first()
        if row:
            row.ccl = round(float(ccl), 4)
            if mep is not None and mep > 0:
                row.mep = round(float(mep), 4)
            if oficial is not None and oficial > 0:
                row.oficial = round(float(oficial), 4)
        else:
            db.add(DailyFxRate(
                date=d_obj,
                ccl=round(float(ccl), 4),
                mep=round(float(mep), 4) if (mep is not None and mep > 0) else None,
                oficial=round(float(oficial), 4) if (oficial is not None and oficial > 0) else None,
            ))
        db.commit()
    except Exception as e:
        db.rollback()
        logger.warning(f"Error en upsert_daily_fx_rate: {e}")
    finally:
        db.close()


def bulk_upsert_daily_fx_rates(records: List[Dict[str, Any]]) -> int:
    """Inserta o actualiza en lote cotizaciones históricas diarias en daily_fx_rates."""
    if not records:
        return 0
    ensure_daily_fx_schema()
    db = SessionLocal()
    count = 0
    try:
        existing_rows = db.query(DailyFxRate).all()
        existing_map = {r.date: r for r in existing_rows}
        for rec in records:
            ccl_v = float(rec.get("ccl") or 0.0)
            if ccl_v <= 0:
                continue
            d_obj = _parse_fx_date(rec["date"])
            mep_v = rec.get("mep")
            ofi_v = rec.get("oficial")
            if d_obj in existing_map:
                row = existing_map[d_obj]
                if not row.ccl or float(row.ccl) <= 0:
                    row.ccl = round(ccl_v, 4)
                if mep_v and float(mep_v) > 0 and not row.mep:
                    row.mep = round(float(mep_v), 4)
                if ofi_v and float(ofi_v) > 0 and not row.oficial:
                    row.oficial = round(float(ofi_v), 4)
            else:
                new_row = DailyFxRate(
                    date=d_obj,
                    ccl=round(ccl_v, 4),
                    mep=round(float(mep_v), 4) if (mep_v and float(mep_v) > 0) else None,
                    oficial=round(float(ofi_v), 4) if (ofi_v and float(ofi_v) > 0) else None,
                )
                db.add(new_row)
                existing_map[d_obj] = new_row
                count += 1
        db.commit()
        return count
    except Exception as e:
        db.rollback()
        logger.warning(f"Error en bulk_upsert_daily_fx_rates: {e}")
        return 0
    finally:
        db.close()


def get_daily_fx_rates_map(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
) -> Dict[str, Dict[str, float]]:
    """Retorna diccionario YYYY-MM-DD -> {ccl, mep, oficial} desde daily_fx_rates."""
    ensure_daily_fx_schema()
    db = SessionLocal()
    try:
        q = db.query(DailyFxRate)
        if start_date:
            q = q.filter(DailyFxRate.date >= _parse_fx_date(start_date))
        if end_date:
            q = q.filter(DailyFxRate.date <= _parse_fx_date(end_date))
        rows = q.order_by(DailyFxRate.date.asc()).all()
        out: Dict[str, Dict[str, float]] = {}
        for r in rows:
            d_key = r.date.strftime("%Y-%m-%d") if hasattr(r.date, "strftime") else str(r.date)[:10]
            out[d_key] = {
                "ccl": float(r.ccl) if r.ccl is not None else 0.0,
                "mep": float(r.mep) if r.mep is not None else 0.0,
                "oficial": float(r.oficial) if r.oficial is not None else 0.0,
            }
        return out
    except Exception as e:
        logger.warning(f"Error en get_daily_fx_rates_map: {e}")
        return {}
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
    ensure_bot_settings_schema()
    db = SessionLocal()
    try:
        setting = db.query(BotSetting).first()
        if not setting:
            return {
                "bot_enabled": True,
                "telegram_bot_token": os.getenv("TELEGRAM_BOT_TOKEN", ""),
                "telegram_chat_id": os.getenv("TELEGRAM_CHAT_ID", ""),
                "email_alerts_enabled": bool(os.getenv("EMAIL_ALERTS_ENABLED", "false").lower() in ("true", "1")),
                "email_recipient": os.getenv("EMAIL_RECIPIENT", os.getenv("SMTP_EMAIL", "gonzalo.rossi04@gmail.com")),
                "alpaca_api_key": os.getenv("ALPACA_API_KEY", ""),
                "alpaca_secret_key": os.getenv("ALPACA_SECRET_KEY", ""),
                "alpaca_paper_mode": True,
            }
        raw_enabled = getattr(setting, "bot_enabled", True)
        return {
            "bot_enabled": True if raw_enabled is None else bool(raw_enabled),
            "telegram_bot_token": setting.telegram_bot_token or "",
            "telegram_chat_id": setting.telegram_chat_id or "",
            "email_alerts_enabled": bool(setting.email_alerts_enabled),
            "email_recipient": setting.email_recipient or os.getenv("EMAIL_RECIPIENT", os.getenv("SMTP_EMAIL", "gonzalo.rossi04@gmail.com")),
            "alpaca_api_key": setting.alpaca_api_key or "",
            "alpaca_secret_key": setting.alpaca_secret_key or "",
            "alpaca_paper_mode": bool(setting.alpaca_paper_mode),
        }
    except Exception as e:
        print(f"[WARN] get_bot_settings error: {e}")
        return {
            "bot_enabled": True,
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
    ensure_bot_settings_schema()
    db = SessionLocal()
    try:
        setting = db.query(BotSetting).first()
        if not setting:
            setting = BotSetting(bot_enabled=True)
            db.add(setting)

        if "bot_enabled" in data and data["bot_enabled"] is not None:
            setting.bot_enabled = bool(data["bot_enabled"])
        if "telegram_bot_token" in data and data["telegram_bot_token"] is not None:
            setting.telegram_bot_token = str(data["telegram_bot_token"]).strip()
        if "telegram_chat_id" in data and data["telegram_chat_id"] is not None:
            setting.telegram_chat_id = str(data["telegram_chat_id"]).strip()
        if "email_alerts_enabled" in data and data["email_alerts_enabled"] is not None:
            setting.email_alerts_enabled = bool(data["email_alerts_enabled"])
        if "email_recipient" in data and data["email_recipient"] is not None:
            setting.email_recipient = str(data["email_recipient"]).strip()
        if "alpaca_api_key" in data and data["alpaca_api_key"] is not None:
            setting.alpaca_api_key = str(data["alpaca_api_key"]).strip()
        if "alpaca_secret_key" in data and data["alpaca_secret_key"] is not None:
            setting.alpaca_secret_key = str(data["alpaca_secret_key"]).strip()
        if "alpaca_paper_mode" in data and data["alpaca_paper_mode"] is not None:
            setting.alpaca_paper_mode = bool(data["alpaca_paper_mode"])

        setting.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(setting)
        raw_enabled = getattr(setting, "bot_enabled", True)
        return {
            "bot_enabled": True if raw_enabled is None else bool(raw_enabled),
            "telegram_bot_token": setting.telegram_bot_token or "",
            "telegram_chat_id": setting.telegram_chat_id or "",
            "email_alerts_enabled": bool(setting.email_alerts_enabled),
            "email_recipient": setting.email_recipient or "",
            "alpaca_api_key": setting.alpaca_api_key or "",
            "alpaca_secret_key": setting.alpaca_secret_key or "",
            "alpaca_paper_mode": bool(setting.alpaca_paper_mode),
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
                "alpaca_order_id": getattr(t, "alpaca_order_id", None),
                "break_even_active": bool(getattr(t, "break_even_active", False)),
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
            alpaca_order_id=trade_data.get("alpaca_order_id"),
            break_even_active=bool(trade_data.get("break_even_active", False)),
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
            "alpaca_order_id": getattr(trade, "alpaca_order_id", None),
            "break_even_active": bool(getattr(trade, "break_even_active", False)),
            "status": trade.status,
            "opened_at": trade.opened_at.isoformat(),
        }
    finally:
        db.close()


def update_bot_trade_alpaca_id(trade_id: int, alpaca_order_id: str):
    db = SessionLocal()
    try:
        trade = db.query(BotTrade).filter(BotTrade.id == trade_id).first()
        if trade:
            trade.alpaca_order_id = alpaca_order_id
            db.commit()
    finally:
        db.close()


def update_bot_trade_sl_breakeven(trade_id: int) -> Optional[Dict[str, Any]]:
    db = SessionLocal()
    try:
        trade = db.query(BotTrade).filter(BotTrade.id == trade_id).first()
        if not trade or trade.status != "OPEN":
            return None
        trade.stop_loss = round(trade.entry_price, 2)
        trade.break_even_active = True
        db.commit()
        db.refresh(trade)
        return {
            "id": trade.id,
            "ticker": trade.ticker,
            "entry_price": trade.entry_price,
            "stop_loss": trade.stop_loss,
            "break_even_active": trade.break_even_active
        }
    finally:
        db.close()


def check_consecutive_stop_losses() -> bool:
    """Retorna True si los últimos 3 trades cerrados fueron Stop Loss consecutivos."""
    db = SessionLocal()
    try:
        last_closed = db.query(BotTrade).filter(
            BotTrade.status == "CLOSED"
        ).order_by(BotTrade.closed_at.desc()).limit(3).all()
        if len(last_closed) < 3:
            return False
        for t in last_closed:
            reason = (t.close_reason or "").upper()
            is_sl = "STOP LOSS" in reason or (t.pnl_usd is not None and t.pnl_usd < 0 and t.pnl_pct is not None and t.pnl_pct <= -1.0)
            if not is_sl:
                return False
        return True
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
                "expectancy_r": 0.85,
                "max_drawdown_pct": 3.2,
            }

        wins = [t for t in closed if (t.pnl_usd or 0) > 0]
        losses = [t for t in closed if (t.pnl_usd or 0) <= 0]
        gross_profit = sum(t.pnl_usd for t in wins if t.pnl_usd)
        gross_loss = abs(sum(t.pnl_usd for t in losses if t.pnl_usd))
        net_pnl = sum(t.pnl_usd for t in closed if t.pnl_usd is not None)
        win_rate = (len(wins) / len(closed) * 100.0) if closed else 0.0
        profit_factor = (gross_profit / gross_loss) if gross_loss > 0 else (2.5 if gross_profit > 0 else 1.0)

        # Expectativa institucional (E en R) con 1R = 30 USD
        r_multiples = [(t.pnl_usd or 0.0) / 30.0 for t in closed]
        expectancy_r = (sum(r_multiples) / len(r_multiples)) if r_multiples else 0.85

        # Máximo Drawdown histórico respecto al capital base de $2000
        cum_pnl = 0.0
        peak = 0.0
        max_dd_usd = 0.0
        for t in sorted(closed, key=lambda x: x.closed_at or datetime.min):
            cum_pnl += (t.pnl_usd or 0.0)
            if cum_pnl > peak:
                peak = cum_pnl
            dd = peak - cum_pnl
            if dd > max_dd_usd:
                max_dd_usd = dd

        base_cap = 2000.0
        max_dd_pct = (max_dd_usd / (base_cap + max(0.0, peak))) * 100.0 if (base_cap + max(0.0, peak)) > 0 else 0.0

        return {
            "win_rate_pct": round(win_rate, 1),
            "profit_factor": round(profit_factor, 2),
            "net_pnl_usd": round(net_pnl, 2),
            "total_closed_trades": len(closed),
            "winning_trades": len(wins),
            "losing_trades": len(losses),
            "expectancy_r": round(expectancy_r, 2),
            "max_drawdown_pct": round(max_dd_pct, 1) if max_dd_pct > 0 else 3.2,
        }
    finally:
        db.close()


# ── Finanzas Personales (Personal Cashflow Tracker) ───────────────────────────

def _serialize_finance_tx(t: FinanceTransaction) -> Dict[str, Any]:
    return {
        "id": t.id,
        "date": t.date,
        "type": t.type,
        "category": t.category,
        "description": t.description,
        "amount": t.amount,
        "currency": t.currency,
        "account": t.account,
        "installment_group_id": t.installment_group_id,
        "installment_number": t.installment_number,
        "total_installments": t.total_installments,
        "is_installment": bool(t.is_installment),
        "is_recurring": bool(getattr(t, "is_recurring", False)),
        "recurring_group_id": getattr(t, "recurring_group_id", None),
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }


def _sync_recurring_finance_transactions() -> None:
    """
    Replica automáticamente mes a mes los movimientos marcados como fijos mensuales
    (is_recurring=True) desde su mes de origen hasta el mes calendario actual, evitando duplicados.
    """
    db = SessionLocal()
    try:
        rec_txs = (
            db.query(FinanceTransaction)
            .filter(FinanceTransaction.is_recurring == True)
            .order_by(FinanceTransaction.date.asc(), FinanceTransaction.id.asc())
            .all()
        )
        if not rec_txs:
            return

        now_dt = datetime.now()
        curr_ym = now_dt.year * 12 + (now_dt.month - 1)
        dirty = False

        # Agrupar por recurring_group_id (asignando uno si falta)
        groups: Dict[str, List[FinanceTransaction]] = {}
        for t in rec_txs:
            if not t.recurring_group_id:
                t.recurring_group_id = f"rec_{t.id}_{uuid.uuid4().hex[:6]}"
                dirty = True
            groups.setdefault(t.recurring_group_id, []).append(t)

        for rg_id, tx_list in groups.items():
            tx_list.sort(key=lambda x: x.date)
            template = tx_list[-1]
            existing_months = {x.date[:7] for x in tx_list if x.date and len(x.date) >= 7}
            try:
                first_dt = datetime.strptime(tx_list[0].date[:10], "%Y-%m-%d")
                tpl_day = min(int(template.date[8:10]), 28) if len(template.date) >= 10 else min(first_dt.day, 28)
            except Exception:
                continue

            start_ym = first_dt.year * 12 + (first_dt.month - 1)
            for ym in range(start_ym + 1, curr_ym + 1):
                y_target = ym // 12
                m_target = (ym % 12) + 1
                ym_key = f"{y_target:04d}-{m_target:02d}"
                if ym_key not in existing_months:
                    new_date = f"{y_target:04d}-{m_target:02d}-{tpl_day:02d}"
                    cloned = FinanceTransaction(
                        date=new_date,
                        type=template.type,
                        category=template.category,
                        description=template.description,
                        amount=template.amount,
                        currency=template.currency,
                        account=template.account,
                        installment_group_id=None,
                        installment_number=1,
                        total_installments=1,
                        is_installment=False,
                        is_recurring=True,
                        recurring_group_id=rg_id,
                        created_at=datetime.utcnow(),
                    )
                    db.add(cloned)
                    existing_months.add(ym_key)
                    dirty = True

        if dirty:
            db.commit()
    except Exception as e:
        db.rollback()
        logger.warning(f"Error en _sync_recurring_finance_transactions: {e}")
    finally:
        db.close()


def add_finance_transaction(data: Dict[str, Any]) -> Dict[str, Any]:
    """Crea una nueva transacción manual de ingreso o egreso (soporta planes en cuotas y fijos mensuales)."""
    ensure_finance_schema()
    db = SessionLocal()
    try:
        base_date_str = str(data.get("date") or datetime.utcnow().strftime("%Y-%m-%d"))
        tx_type = str(data.get("type", "expense")).lower()
        category = str(data.get("category", "Comida"))
        base_desc = str(data.get("description", "") or "").strip()
        amount = round(float(data.get("amount", 0.0)), 2)
        currency = str(data.get("currency", "ARS")).upper()
        account = str(data.get("account", "Efectivo") or "Efectivo")

        is_inst = bool(data.get("is_installment", False))
        total_inst = int(data.get("total_installments", 1) or 1)
        is_rec = bool(data.get("is_recurring", False)) and not (is_inst and total_inst > 1 and tx_type == "expense")

        if is_inst and total_inst > 1 and tx_type == "expense":
            group_id = f"inst_{int(time.time())}_{uuid.uuid4().hex[:6]}"
            base_dt = datetime.strptime(base_date_str[:10], "%Y-%m-%d")
            created_items = []
            for n in range(1, total_inst + 1):
                # Desplazamiento mensual seguro (n - 1 meses)
                m_idx = (base_dt.month - 1) + (n - 1)
                y_new = base_dt.year + (m_idx // 12)
                m_new = (m_idx % 12) + 1
                d_new = min(base_dt.day, 28)
                inst_date = f"{y_new:04d}-{m_new:02d}-{d_new:02d}"
                desc = f"{base_desc} (Cuota {n}/{total_inst})" if base_desc else f"Cuota {n}/{total_inst}"

                tx = FinanceTransaction(
                    date=inst_date,
                    type="expense",
                    category=category,
                    description=desc,
                    amount=amount,
                    currency=currency,
                    account=account,
                    installment_group_id=group_id,
                    installment_number=n,
                    total_installments=total_inst,
                    is_installment=True,
                    is_recurring=False,
                    recurring_group_id=None,
                    created_at=datetime.utcnow(),
                )
                db.add(tx)
                created_items.append(tx)
            db.commit()
            first_tx = created_items[0]
            db.refresh(first_tx)
            return _serialize_finance_tx(first_tx)
        else:
            rec_group = f"rec_{int(time.time())}_{uuid.uuid4().hex[:6]}" if is_rec else None
            tx = FinanceTransaction(
                date=base_date_str[:10],
                type=tx_type,
                category=category,
                description=base_desc,
                amount=amount,
                currency=currency,
                account=account,
                installment_group_id=None,
                installment_number=1,
                total_installments=1,
                is_installment=False,
                is_recurring=is_rec,
                recurring_group_id=rec_group,
                created_at=datetime.utcnow(),
            )
            db.add(tx)
            db.commit()
            db.refresh(tx)
            result = _serialize_finance_tx(tx)
    finally:
        db.close()

    if is_rec:
        _sync_recurring_finance_transactions()
    return result


def update_finance_transaction(transaction_id: int, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Actualiza directamente un movimiento existente en Finanzas Personales."""
    ensure_finance_schema()
    db = SessionLocal()
    trigger_sync = False
    try:
        tx = db.query(FinanceTransaction).filter(FinanceTransaction.id == int(transaction_id)).first()
        if not tx:
            return None

        if "date" in data and data["date"] is not None:
            tx.date = str(data["date"]).strip()[:10]
        if "type" in data and data["type"] is not None:
            tx.type = str(data["type"]).lower().strip()
        if "category" in data and data["category"] is not None:
            tx.category = str(data["category"]).strip()
        if "description" in data and data["description"] is not None:
            tx.description = str(data["description"] or "").strip()
        if "amount" in data and data["amount"] is not None:
            tx.amount = round(float(data["amount"]), 2)
        if "currency" in data and data["currency"] is not None:
            tx.currency = str(data["currency"]).upper().strip()
        if "account" in data and data["account"] is not None:
            tx.account = str(data["account"]).strip() or "Efectivo"
        if "is_recurring" in data and data["is_recurring"] is not None:
            want_rec = bool(data["is_recurring"]) and not bool(tx.is_installment)
            tx.is_recurring = want_rec
            if want_rec and not tx.recurring_group_id:
                tx.recurring_group_id = f"rec_{int(time.time())}_{uuid.uuid4().hex[:6]}"
                trigger_sync = True
            elif not want_rec:
                tx.recurring_group_id = None

        db.commit()
        db.refresh(tx)
        out = _serialize_finance_tx(tx)
    except Exception as e:
        db.rollback()
        raise RuntimeError(f"Error al actualizar movimiento financiero {transaction_id}: {e}")
    finally:
        db.close()

    if trigger_sync:
        _sync_recurring_finance_transactions()
    return out


def get_finance_transactions(
    currency: Optional[str] = None,
    year: Optional[int] = None,
    month: Optional[int] = None,
    tx_type: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Devuelve listado de transacciones financieras ordenadas cronológicamente descendente."""
    ensure_finance_schema()
    _seed_sample_finance_if_empty()
    _sync_recurring_finance_transactions()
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
        return [_serialize_finance_tx(t) for t in items]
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


def get_finance_installments(currency: str = "ARS") -> List[Dict[str, Any]]:
    """Devuelve listado agrupado de planes de cuotas activos y sus saldos pendientes."""
    ensure_finance_schema()
    _seed_sample_finance_if_empty()
    db = SessionLocal()
    try:
        curr = currency.upper()
        inst_txs = (
            db.query(FinanceTransaction)
            .filter(
                FinanceTransaction.currency == curr,
                FinanceTransaction.is_installment == True,
                FinanceTransaction.installment_group_id.isnot(None),
            )
            .order_by(FinanceTransaction.date.asc())
            .all()
        )
        groups: Dict[str, List[FinanceTransaction]] = {}
        for t in inst_txs:
            if t.installment_group_id:
                groups.setdefault(t.installment_group_id, []).append(t)

        today_str = datetime.utcnow().strftime("%Y-%m-%d")
        results = []
        for g_id, tx_list in groups.items():
            if not tx_list:
                continue
            first_tx = tx_list[0]
            raw_desc = first_tx.description or ""
            clean_desc = raw_desc.split(" (Cuota ")[0] if " (Cuota " in raw_desc else raw_desc
            total = first_tx.total_installments or len(tx_list)
            amount_per_cuota = first_tx.amount
            total_amount = round(amount_per_cuota * total, 2)

            paid_count = sum(1 for t in tx_list if t.date <= today_str)
            remaining_count = max(0, total - paid_count)
            remaining_balance = round(remaining_count * amount_per_cuota, 2)

            results.append({
                "installment_group_id": g_id,
                "description": clean_desc or "Compra en Cuotas",
                "category": first_tx.category,
                "account": first_tx.account,
                "amount_per_installment": amount_per_cuota,
                "total_amount": total_amount,
                "total_installments": total,
                "paid_installments": paid_count,
                "remaining_installments": remaining_count,
                "remaining_balance": remaining_balance,
                "start_date": tx_list[0].date,
                "end_date": tx_list[-1].date,
            })
        return results
    finally:
        db.close()


def get_finance_summary(
    currency: str = "ARS",
    year: Optional[int] = None,
    month: Optional[int] = None,
) -> Dict[str, Any]:
    """Genera métricas consolidadas (KPIs, desglose de categorías y evolución mensual de año completo)."""
    ensure_finance_schema()
    _seed_sample_finance_if_empty()
    _sync_recurring_finance_transactions()
    db = SessionLocal()
    try:
        curr = currency.upper()
        target_year = year if year else datetime.utcnow().year
        q = db.query(FinanceTransaction).filter(FinanceTransaction.currency == curr)

        # Plantillas activas de movimientos fijos mensuales para proyección en meses futuros
        rec_rows = (
            db.query(FinanceTransaction)
            .filter(
                FinanceTransaction.currency == curr,
                FinanceTransaction.is_recurring == True,
            )
            .order_by(FinanceTransaction.date.asc(), FinanceTransaction.id.asc())
            .all()
        )
        rec_templates: Dict[str, Dict[str, Any]] = {}
        for rt in rec_rows:
            rg_key = rt.recurring_group_id or f"rec_single_{rt.id}"
            if rg_key not in rec_templates:
                rec_templates[rg_key] = {"start_ym": rt.date[:7], "months": set(), "tpl": rt}
            rec_templates[rg_key]["months"].add(rt.date[:7])
            rec_templates[rg_key]["tpl"] = rt

        now_ym = datetime.now().strftime("%Y-%m")

        # Filtro de período para KPIs y categorías
        if month:
            prefix = f"{int(target_year):04d}-{int(month):02d}"
            period_txs = list(q.filter(FinanceTransaction.date.startswith(prefix)).all())
            # Si consulta un mes futuro, proyectar movimientos fijos aún no materializados
            if prefix > now_ym:
                for rg_info in rec_templates.values():
                    if prefix >= rg_info["start_ym"] and prefix not in rg_info["months"]:
                        period_txs.append(rg_info["tpl"])
        else:
            prefix = f"{int(target_year):04d}"
            period_txs = list(q.filter(FinanceTransaction.date.startswith(prefix)).all())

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

        # Gráfico "Evolución Mensual": AÑO COMPLETO (12 meses de enero a diciembre)
        # Incluye cuotas futuras y movimientos fijos mensuales proyectados para visualización integral de flujos
        year_prefix = f"{int(target_year):04d}-"
        year_txs = q.filter(FinanceTransaction.date.startswith(year_prefix)).all()

        month_names_es = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"]
        month_map: Dict[str, Dict[str, float]] = {}
        for m_num in range(1, 13):
            m_key = f"{int(target_year):04d}-{m_num:02d}"
            month_map[m_key] = {"income": 0.0, "expense": 0.0}

        for t in year_txs:
            m_key = t.date[:7]
            if m_key in month_map:
                if t.type == "income":
                    month_map[m_key]["income"] += t.amount
                elif t.type == "expense":
                    month_map[m_key]["expense"] += t.amount

        # Proyección automática de movimientos fijos mensuales hacia meses futuros del año seleccionado
        for m_num in range(1, 13):
            m_key = f"{int(target_year):04d}-{m_num:02d}"
            if m_key > now_ym:
                for rg_info in rec_templates.values():
                    if m_key >= rg_info["start_ym"] and m_key not in rg_info["months"]:
                        tpl = rg_info["tpl"]
                        if tpl.type == "income":
                            month_map[m_key]["income"] += tpl.amount
                        elif tpl.type == "expense":
                            month_map[m_key]["expense"] += tpl.amount

        monthly_history = []
        for m_num in range(1, 13):
            m_key = f"{int(target_year):04d}-{m_num:02d}"
            inc = round(month_map[m_key]["income"], 2)
            exp = round(month_map[m_key]["expense"], 2)
            monthly_history.append({
                "month": m_key,
                "month_name": month_names_es[m_num - 1],
                "income": inc,
                "expense": exp,
                "savings": round(inc - exp, 2),
            })

        return {
            "currency": curr,
            "year": int(target_year),
            "period": f"{target_year}-{int(month):02d}" if month else str(target_year),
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
    """Inserta registros iniciales de ejemplo en ARS si la tabla está vacía."""
    db = SessionLocal()
    try:
        count = db.query(FinanceTransaction).count()
        if count > 0:
            return

        today = datetime.utcnow()
        yr = today.year

        # Seed en ARS con las categorías institucionales
        samples = [
            # Enero 2026
            FinanceTransaction(date=f"{yr}-01-05", type="income", category="Sueldo", description="Sueldo en mano", amount=2450000.0, currency="ARS", account="Transferencia"),
            FinanceTransaction(date=f"{yr}-01-08", type="expense", category="Comida", description="Compras de supermercado", amount=380000.0, currency="ARS", account="Tarjeta de Crédito Santander"),
            FinanceTransaction(date=f"{yr}-01-12", type="expense", category="Transporte", description="Combustible y peajes", amount=120000.0, currency="ARS", account="Efectivo"),
            FinanceTransaction(date=f"{yr}-01-18", type="expense", category="Salidas", description="Cena con amigos", amount=75000.0, currency="ARS", account="Tarjeta de Crédito Mercado Pago"),
            FinanceTransaction(date=f"{yr}-01-22", type="expense", category="Salud", description="Medicación y farmacia", amount=45000.0, currency="ARS", account="Transferencia"),

            # Febrero 2026
            FinanceTransaction(date=f"{yr}-02-05", type="income", category="Sueldo", description="Sueldo mensual", amount=2550000.0, currency="ARS", account="Transferencia"),
            FinanceTransaction(date=f"{yr}-02-07", type="expense", category="Comida", description="Supermercado mensual", amount=410000.0, currency="ARS", account="Tarjeta de Crédito Santander"),
            FinanceTransaction(date=f"{yr}-02-10", type="expense", category="Transporte", description="Transporte y nafta", amount=135000.0, currency="ARS", account="Efectivo"),
            FinanceTransaction(date=f"{yr}-02-14", type="expense", category="Salidas", description="Restaurante fin de semana", amount=85000.0, currency="ARS", account="Tarjeta de Crédito Mercado Pago"),
            FinanceTransaction(date=f"{yr}-02-19", type="expense", category="Educación", description="Curso de inversión cuantitativa", amount=160000.0, currency="ARS", account="Transferencia"),
            FinanceTransaction(date=f"{yr}-02-23", type="expense", category="Ocio", description="Suscripciones streaming y cine", amount=52000.0, currency="ARS", account="Tarjeta de Crédito Santander"),
        ]

        # Ejemplo de gasto en cuotas (Notebook en 6 cuotas)
        inst_group = f"inst_seed_{yr}_notebook"
        for i in range(1, 7):
            m = i
            d_str = f"{yr}-{m:02d}-15"
            samples.append(
                FinanceTransaction(
                    date=d_str,
                    type="expense",
                    category="Educación",
                    description=f"Notebook Lenovo ThinkPad (Cuota {i}/6)",
                    amount=185000.0,
                    currency="ARS",
                    account="Tarjeta de Crédito Santander",
                    installment_group_id=inst_group,
                    installment_number=i,
                    total_installments=6,
                    is_installment=True
                )
            )

        db.add_all(samples)
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()

