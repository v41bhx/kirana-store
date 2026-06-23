from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from decimal import Decimal
from datetime import datetime

from ..database import get_db
from ..models import Customer, CreditTransaction, Payment, User
from ..schemas import AiReminderPreviewRequest, AiReminderPreviewResponse, AiInsightResponse
from ..services.ai_service import generate_reminder, analyze_payment_behavior
from ..utils.auth import get_current_user

router = APIRouter(prefix="/ai", tags=["AI Agent & Analytics"])

@router.post("/preview-reminder", response_model=AiReminderPreviewResponse)
def preview_reminder(
    req: AiReminderPreviewRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    customer = db.query(Customer).filter(Customer.id == req.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    # Get store name
    store_name = current_user.store_name if current_user.store_name else "Kirana Store"
    
    # Check if a specific credit entry was targetted, or if we use total outstanding
    outstanding_amount = Decimal("0.00")
    due_date = datetime.utcnow().date()
    
    if req.credit_id:
        credit = db.query(CreditTransaction).filter(
            CreditTransaction.id == req.credit_id,
            CreditTransaction.customer_id == req.customer_id
        ).first()
        if credit:
            outstanding_amount = credit.outstanding_amount
            due_date = credit.due_date
    else:
        # Sum all outstanding amounts
        outstanding_amount = func_sum_outstanding(db, req.customer_id)
        
        # Get oldest pending due date as visual due date
        oldest_due = db.query(CreditTransaction.due_date).filter(
            CreditTransaction.customer_id == req.customer_id,
            CreditTransaction.status.in_(["pending", "partially_paid"])
        ).order_by(CreditTransaction.due_date).first()
        if oldest_due:
            due_date = oldest_due[0]

    # Generate message
    message = generate_reminder(
        store_name=store_name,
        customer_name=customer.name,
        outstanding_amount=outstanding_amount,
        due_date=due_date,
        language=req.language
    )
    
    return {
        "customer_id": req.customer_id,
        "customer_name": customer.name,
        "message": message,
        "language": req.language
    }

def func_sum_outstanding(db: Session, customer_id: str) -> Decimal:
    from sqlalchemy import func
    val = db.query(func.sum(CreditTransaction.outstanding_amount)).filter(
        CreditTransaction.customer_id == customer_id,
        CreditTransaction.status.in_(["pending", "partially_paid"])
    ).scalar()
    return Decimal(str(val)) if val is not None else Decimal("0.00")

@router.get("/insights", response_model=AiInsightResponse)
def get_business_insights(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Fetch all records
    customers_db = db.query(Customer).all()
    credits_db = db.query(CreditTransaction).all()
    payments_db = db.query(Payment).all()
    
    # Map to lists of dictionaries for AI service processing
    customers = [
        {"id": c.id, "name": c.name, "mobile": c.mobile}
        for c in customers_db
    ]
    credits = [
        {
            "customer_id": cr.customer_id,
            "amount": float(cr.amount),
            "date_given": cr.date_given.strftime("%Y-%m-%d"),
            "due_date": cr.due_date.strftime("%Y-%m-%d"),
            "status": cr.status,
            "outstanding_amount": float(cr.outstanding_amount)
        }
        for cr in credits_db
    ]
    payments = [
        {
            "customer_id": p.customer_id,
            "amount": float(p.amount),
            "payment_date": p.payment_date.strftime("%Y-%m-%d")
        }
        for p in payments_db
    ]
    
    insights_data = analyze_payment_behavior(customers, credits, payments)
    
    return insights_data
