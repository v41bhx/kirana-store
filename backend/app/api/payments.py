from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import List, Optional
from datetime import datetime

from ..database import get_db
from ..models import Payment, Customer, User
from ..schemas import PaymentCreate, PaymentResponse
from ..services.payment_service import record_payment
from ..utils.auth import get_current_user

router = APIRouter(prefix="/payments", tags=["Payments"])

@router.get("/", response_model=List[PaymentResponse])
def list_payments(
    customer_id: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Payment)
    if customer_id:
        query = query.filter(Payment.customer_id == customer_id)
        
    return query.order_by(desc(Payment.payment_date), desc(Payment.created_at)).all()

@router.post("/", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED)
def create_payment(
    payment_in: PaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify customer exists
    customer = db.query(Customer).filter(Customer.id == payment_in.customer_id).first()
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
        
    # Process payment with balance adjustments
    payment = record_payment(
        db=db,
        customer_id=payment_in.customer_id,
        amount=payment_in.amount,
        payment_method=payment_in.payment_method,
        notes=payment_in.notes or "",
        user_id=current_user.id
    )
    
    return payment
