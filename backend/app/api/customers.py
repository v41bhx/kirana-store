from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func, or_, desc
from typing import List, Optional
from decimal import Decimal

from ..database import get_db
from ..models import Customer, CreditTransaction, Payment, User, ActivityLog
from ..schemas import CustomerCreate, CustomerUpdate, CustomerResponse, CustomerDetailResponse
from ..utils.auth import get_current_user

router = APIRouter(prefix="/customers", tags=["Customers"])

def get_customer_outstanding(db: Session, customer_id: str) -> Decimal:
    val = db.query(func.sum(CreditTransaction.outstanding_amount)).filter(
        CreditTransaction.customer_id == customer_id,
        CreditTransaction.status.in_(["pending", "partially_paid"])
    ).scalar()
    return Decimal(str(val)) if val is not None else Decimal("0.00")

@router.get("/", response_model=List[CustomerResponse])
def list_customers(
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Customer)
    if search:
        query = query.filter(
            or_(
                Customer.name.ilike(f"%{search}%"),
                Customer.mobile.ilike(f"%{search}%"),
                Customer.address.ilike(f"%{search}%")
            )
        )
    
    customers = query.order_by(Customer.name).all()
    
    # Enrich with outstanding balances
    res = []
    for c in customers:
        outstanding = get_customer_outstanding(db, c.id)
        # Convert model attributes to dict to override dynamic field
        c_dict = {
            "id": c.id,
            "name": c.name,
            "mobile": c.mobile,
            "telegram_id": c.telegram_id,
            "address": c.address,
            "notes": c.notes,
            "created_at": c.created_at,
            "updated_at": c.updated_at,
            "total_outstanding": outstanding
        }
        res.append(c_dict)
    return res

@router.post("/", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
def create_customer(
    customer_in: CustomerCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Check duplicate mobile
    dup = db.query(Customer).filter(Customer.mobile == customer_in.mobile).first()
    if dup:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mobile number already registered"
        )
        
    if customer_in.telegram_id:
        dup_tg = db.query(Customer).filter(Customer.telegram_id == customer_in.telegram_id).first()
        if dup_tg:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Telegram Chat ID already registered to another customer"
            )
            
    customer = Customer(**customer_in.model_dump())
    db.add(customer)
    db.commit()
    db.refresh(customer)
    
    # Log activity
    activity = ActivityLog(
        user_id=current_user.id,
        action="Create Customer",
        details=f"Customer '{customer.name}' ({customer.mobile}) created"
    )
    db.add(activity)
    db.commit()
    
    return {
        "id": customer.id,
        "name": customer.name,
        "mobile": customer.mobile,
        "telegram_id": customer.telegram_id,
        "address": customer.address,
        "notes": customer.notes,
        "created_at": customer.created_at,
        "updated_at": customer.updated_at,
        "total_outstanding": Decimal("0.00")
    }

@router.get("/{customer_id}", response_model=CustomerDetailResponse)
def get_customer(
    customer_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
        
    # Get outstanding balance
    outstanding = get_customer_outstanding(db, customer_id)
    
    # Pre-sort sub-objects
    credits = db.query(CreditTransaction).filter(CreditTransaction.customer_id == customer_id).order_by(desc(CreditTransaction.date_given)).all()
    payments = db.query(Payment).filter(Payment.customer_id == customer_id).order_by(desc(Payment.payment_date)).all()
    telegram_logs = customer.telegram_logs
    
    # Prepare detailed response dict
    return {
        "id": customer.id,
        "name": customer.name,
        "mobile": customer.mobile,
        "telegram_id": customer.telegram_id,
        "address": customer.address,
        "notes": customer.notes,
        "created_at": customer.created_at,
        "updated_at": customer.updated_at,
        "total_outstanding": outstanding,
        "credits": credits,
        "payments": payments,
        "telegram_logs": telegram_logs
    }

@router.put("/{customer_id}", response_model=CustomerResponse)
def update_customer(
    customer_id: str,
    customer_in: CustomerUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
        
    update_data = customer_in.model_dump(exclude_unset=True)
    
    # Check mobile duplication if changed
    if "mobile" in update_data and update_data["mobile"] != customer.mobile:
        dup = db.query(Customer).filter(Customer.mobile == update_data["mobile"]).first()
        if dup:
            raise HTTPException(status_code=400, detail="Mobile number already registered")
            
    # Check Telegram Chat ID duplication if changed
    if "telegram_id" in update_data and update_data["telegram_id"] != customer.telegram_id and update_data["telegram_id"] is not None:
        dup_tg = db.query(Customer).filter(Customer.telegram_id == update_data["telegram_id"]).first()
        if dup_tg:
            raise HTTPException(status_code=400, detail="Telegram ID already registered")

    for field, value in update_data.items():
        setattr(customer, field, value)
        
    db.commit()
    db.refresh(customer)
    
    outstanding = get_customer_outstanding(db, customer_id)
    return {
        "id": customer.id,
        "name": customer.name,
        "mobile": customer.mobile,
        "telegram_id": customer.telegram_id,
        "address": customer.address,
        "notes": customer.notes,
        "created_at": customer.created_at,
        "updated_at": customer.updated_at,
        "total_outstanding": outstanding
    }

@router.delete("/{customer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_customer(
    customer_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
        
    db.delete(customer)
    
    # Log activity
    activity = ActivityLog(
        user_id=current_user.id,
        action="Delete Customer",
        details=f"Customer '{customer.name}' was deleted"
    )
    db.add(activity)
    db.commit()
    return None
