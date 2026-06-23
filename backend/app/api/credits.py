from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import List, Optional
from datetime import datetime
from decimal import Decimal

from ..database import get_db
from ..models import CreditTransaction, Customer, User, ActivityLog
from ..schemas import CreditCreate, CreditUpdate, CreditResponse
from ..utils.auth import get_current_user

router = APIRouter(prefix="/credits", tags=["Credits"])

@router.get("/", response_model=List[CreditResponse])
def list_credits(
    customer_id: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(CreditTransaction)
    if customer_id:
        query = query.filter(CreditTransaction.customer_id == customer_id)
    if status:
        query = query.filter(CreditTransaction.status == status)
        
    return query.order_by(desc(CreditTransaction.date_given), desc(CreditTransaction.created_at)).all()

@router.post("/", response_model=CreditResponse, status_code=status.HTTP_201_CREATED)
def create_credit(
    credit_in: CreditCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify customer exists
    customer = db.query(Customer).filter(Customer.id == credit_in.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    credit = CreditTransaction(
        customer_id=credit_in.customer_id,
        amount=credit_in.amount,
        description=credit_in.description or "Grocery Purchase",
        date_given=credit_in.date_given or datetime.utcnow().date(),
        due_date=credit_in.due_date,
        status="pending",
        outstanding_amount=credit_in.amount  # Initial outstanding is full amount
    )
    
    db.add(credit)
    db.flush()
    
    # Log activity
    activity = ActivityLog(
        user_id=current_user.id,
        action="Create Credit Entry",
        details=f"Credit of ₹{credit.amount} created for {customer.name} (Due: {credit.due_date})"
    )
    db.add(activity)
    db.commit()
    db.refresh(credit)
    
    return credit

@router.put("/{credit_id}", response_model=CreditResponse)
def update_credit(
    credit_id: str,
    credit_in: CreditUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    credit = db.query(CreditTransaction).filter(CreditTransaction.id == credit_id).first()
    if not credit:
        raise HTTPException(status_code=404, detail="Credit transaction not found")
        
    update_data = credit_in.model_dump(exclude_unset=True)
    
    for field, value in update_data.items():
        setattr(credit, field, value)
        
    db.commit()
    db.refresh(credit)
    return credit

@router.post("/{credit_id}/mark-paid", response_model=CreditResponse)
def mark_credit_paid(
    credit_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    credit = db.query(CreditTransaction).filter(CreditTransaction.id == credit_id).first()
    if not credit:
        raise HTTPException(status_code=404, detail="Credit transaction not found")
        
    old_outstanding = credit.outstanding_amount
    credit.outstanding_amount = Decimal("0.00")
    credit.status = "paid"
    
    # Log activity
    activity = ActivityLog(
        user_id=current_user.id,
        action="Mark Paid",
        details=f"Credit {credit.id[:8]} for Customer {credit.customer.name} marked as PAID (cleared ₹{old_outstanding})"
    )
    db.add(activity)
    db.commit()
    db.refresh(credit)
    return credit

@router.delete("/{credit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_credit(
    credit_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    credit = db.query(CreditTransaction).filter(CreditTransaction.id == credit_id).first()
    if not credit:
        raise HTTPException(status_code=404, detail="Credit transaction not found")
        
    db.delete(credit)
    
    # Log activity
    activity = ActivityLog(
        user_id=current_user.id,
        action="Delete Credit Entry",
        details=f"Credit entry {credit_id[:8]} of ₹{credit.amount} deleted"
    )
    db.add(activity)
    db.commit()
    return None
