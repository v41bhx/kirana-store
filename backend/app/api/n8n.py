from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from decimal import Decimal

from ..database import get_db
from ..models import User, Customer, CreditTransaction, ActivityLog
from ..services.n8n_service import send_n8n_event
from ..services.ai_service import generate_reminder
from ..utils.auth import get_current_user

router = APIRouter(prefix="/n8n", tags=["n8n Integration"])


class N8nManualTriggerRequest(BaseModel):
    customer_id: str
    event: str = "manual_reminder"           # e.g. payment_reminder, credit_added
    message: Optional[str] = None            # if omitted, AI generates it
    credit_transaction_id: Optional[str] = None
    language: Optional[str] = "en"          # en, hi, mr


@router.post("/trigger")
async def trigger_n8n_event(
    req: N8nManualTriggerRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Manually trigger an n8n webhook event for a specific customer.
    You can provide a custom message or let AI generate one.
    """
    customer = db.query(Customer).filter(Customer.id == req.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    # Resolve credit details if provided
    outstanding_amount = None
    due_date = None
    if req.credit_transaction_id:
        credit = db.query(CreditTransaction).filter(
            CreditTransaction.id == req.credit_transaction_id
        ).first()
        if credit:
            outstanding_amount = credit.outstanding_amount
            due_date = credit.due_date

    # Generate message if not supplied
    message = req.message
    if not message:
        message = generate_reminder(
            store_name=current_user.store_name,
            customer_name=customer.name,
            outstanding_amount=outstanding_amount or Decimal("0"),
            due_date=due_date,
            language=req.language or "en",
        )

    result = await send_n8n_event(
        db=db,
        customer_id=req.customer_id,
        event=req.event,
        message=message,
        store_name=current_user.store_name,
        outstanding_amount=outstanding_amount,
        due_date=due_date,
        language=req.language or "en",
        credit_transaction_id=req.credit_transaction_id,
    )

    # Log activity
    activity = ActivityLog(
        user_id=current_user.id,
        action="n8n Webhook Triggered",
        details=f"Event '{req.event}' dispatched for customer '{customer.name}' → {result.get('status')}",
    )
    db.add(activity)
    db.commit()

    if result.get("status") == "success":
        return {
            "status": "success",
            "message": f"n8n event '{req.event}' dispatched for {customer.name}",
            "result": result,
        }
    else:
        raise HTTPException(
            status_code=502,
            detail=f"n8n webhook delivery failed: {result.get('error')}",
        )


@router.get("/status")
def n8n_status(current_user: User = Depends(get_current_user)):
    """Returns the current n8n integration configuration status."""
    import os
    webhook_url = os.getenv("N8N_WEBHOOK_URL", "")
    use_direct_telegram = os.getenv("USE_DIRECT_TELEGRAM", "true").lower() == "true"

    return {
        "n8n_enabled": bool(webhook_url),
        "n8n_webhook_url": webhook_url[:40] + "..." if len(webhook_url) > 40 else (webhook_url or "Not configured"),
        "direct_telegram_enabled": use_direct_telegram,
        "mode": (
            "n8n + Telegram" if webhook_url and use_direct_telegram
            else "n8n only" if webhook_url
            else "Direct Telegram only"
        ),
    }
