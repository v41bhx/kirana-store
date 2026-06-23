from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from ..database import get_db
from ..models import User, Customer, ActivityLog
from ..services.telegram_service import send_telegram_message
from ..utils.auth import get_current_user

router = APIRouter(prefix="/telegram", tags=["Telegram Integration"])

class ManualReminderRequest(BaseModel):
    customer_id: str
    credit_transaction_id: Optional[str] = None
    message: str

@router.post("/send-manual")
async def send_manual_reminder(
    req: ManualReminderRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    customer = db.query(Customer).filter(Customer.id == req.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    if not customer.telegram_id:
        raise HTTPException(
            status_code=400, 
            detail="Customer does not have a Telegram Chat ID configured. Cannot send message."
        )
        
    # Dispatch reminder
    result = await send_telegram_message(
        db=db,
        customer_id=req.customer_id,
        message=req.message,
        credit_transaction_id=req.credit_transaction_id
    )
    
    if result.get("status") == "success":
        # Log activity
        activity = ActivityLog(
            user_id=current_user.id,
            action="Send Telegram Reminder",
            details=f"Manual reminder sent to customer '{customer.name}'"
        )
        db.add(activity)
        db.commit()
        return {"status": "success", "message": "Reminder sent successfully"}
    else:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to send Telegram message: {result.get('error')}"
        )
