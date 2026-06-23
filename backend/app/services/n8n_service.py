"""
n8n Webhook Service
-------------------
Sends structured notification events to an n8n webhook endpoint.
n8n then handles routing to Telegram, WhatsApp, Email, Google Sheets, etc.

Setup:
  1. Run n8n locally: npx n8n  (or via Docker)
  2. Create a Webhook trigger node in n8n → copy the webhook URL
  3. Set N8N_WEBHOOK_URL in backend/.env
  4. Build your n8n workflow to handle the incoming payload

Payload schema sent to n8n:
{
  "event":              "payment_reminder" | "payment_received" | "credit_added" | "manual_reminder",
  "store_name":         "Shree Ganesh Kirana Store",
  "customer_name":      "Ramesh Kumar",
  "customer_mobile":    "+919800000001",
  "telegram_id":        "123456789",        # customer's Telegram chat_id (nullable)
  "outstanding_amount": 5000.00,
  "due_date":           "2026-06-25",       # ISO date string (nullable)
  "days_until_due":     3,                  # negative = overdue
  "message":            "AI-generated reminder text",
  "language":           "en" | "hi" | "mr",
  "credit_id":          "uuid",             # nullable
  "customer_id":        "uuid",
  "timestamp":          "2026-06-23T09:00:00Z"
}
"""

import os
import httpx
import logging
from datetime import datetime, date
from decimal import Decimal
from typing import Optional
from sqlalchemy.orm import Session
from ..models import TelegramLog, Customer

logger = logging.getLogger(__name__)

N8N_WEBHOOK_URL = os.getenv("N8N_WEBHOOK_URL", "")
N8N_WEBHOOK_SECRET = os.getenv("N8N_WEBHOOK_SECRET", "")  # optional header secret


def _serialize(value):
    """Convert non-JSON-serializable types for the payload."""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, date):
        return value.isoformat()
    return value


async def send_n8n_event(
    db: Session,
    customer_id: str,
    event: str,
    message: str,
    store_name: str = "Kirana Store",
    outstanding_amount: Optional[Decimal] = None,
    due_date=None,
    language: str = "en",
    credit_transaction_id: Optional[str] = None,
) -> dict:
    """
    Sends a notification event to n8n via webhook and logs the result.

    If N8N_WEBHOOK_URL is not set, logs a mock success for local dev.
    """
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        return {"status": "failed", "channel": "n8n", "error": "Customer not found"}

    # Calculate days_until_due
    days_until_due = None
    if due_date:
        today = datetime.utcnow().date()
        due = due_date if isinstance(due_date, date) else date.fromisoformat(str(due_date))
        days_until_due = (due - today).days

    # Build the structured payload
    payload = {
        "event": event,
        "store_name": store_name,
        "customer_id": str(customer_id),
        "customer_name": customer.name,
        "customer_mobile": customer.mobile,
        "telegram_id": customer.telegram_id,
        "outstanding_amount": _serialize(outstanding_amount) if outstanding_amount is not None else None,
        "due_date": _serialize(due_date) if due_date else None,
        "days_until_due": days_until_due,
        "message": message,
        "language": language,
        "credit_id": str(credit_transaction_id) if credit_transaction_id else None,
        "timestamp": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
    }

    # ── MOCK mode ─────────────────────────────────────────────────────────────
    if not N8N_WEBHOOK_URL:
        logger.info(f"[n8n MOCK] Would send event='{event}' for customer '{customer.name}': {payload}")
        _write_log(db, customer_id, credit_transaction_id, message, "success",
                   "MOCK: N8N_WEBHOOK_URL not set. Simulated delivery.")
        return {"status": "success", "channel": "n8n", "info": "Mock send (N8N_WEBHOOK_URL not configured)"}

    # ── LIVE mode ─────────────────────────────────────────────────────────────
    headers = {"Content-Type": "application/json"}
    if N8N_WEBHOOK_SECRET:
        headers["X-Webhook-Secret"] = N8N_WEBHOOK_SECRET

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(N8N_WEBHOOK_URL, json=payload, headers=headers)

        if response.status_code in (200, 201, 202):
            _write_log(db, customer_id, credit_transaction_id, message, "success")
            logger.info(f"[n8n] Event '{event}' delivered for '{customer.name}' → HTTP {response.status_code}")
            return {"status": "success", "channel": "n8n", "http_status": response.status_code}
        else:
            err = f"n8n returned HTTP {response.status_code}: {response.text[:200]}"
            _write_log(db, customer_id, credit_transaction_id, message, "failed", err)
            logger.warning(f"[n8n] {err}")
            return {"status": "failed", "channel": "n8n", "error": err}

    except httpx.TimeoutException:
        err = "n8n webhook timed out (>15s)"
        _write_log(db, customer_id, credit_transaction_id, message, "failed", err)
        logger.error(f"[n8n] {err}")
        return {"status": "failed", "channel": "n8n", "error": err}

    except Exception as e:
        err = f"n8n connection error: {str(e)}"
        _write_log(db, customer_id, credit_transaction_id, message, "failed", err)
        logger.error(f"[n8n] {err}")
        return {"status": "failed", "channel": "n8n", "error": err}


def _write_log(db: Session, customer_id, credit_transaction_id, message, status, error_message=None):
    """Reuse the existing TelegramLog table — channel is identified by error_message prefix."""
    log = TelegramLog(
        customer_id=customer_id,
        credit_transaction_id=credit_transaction_id,
        message=f"[n8n] {message}",
        status=status,
        error_message=error_message,
    )
    db.add(log)
    db.commit()
