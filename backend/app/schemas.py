from pydantic import BaseModel, Field, EmailStr
from typing import Optional, List
from datetime import datetime, date
from decimal import Decimal

# --- AUTH SCHEMAS ---
class UserRegister(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6)
    store_name: str = Field(..., min_length=2, max_length=100)

class UserLogin(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str

class UserResponse(BaseModel):
    id: str
    username: str
    store_name: str
    created_at: datetime

    class Config:
        from_attributes = True


# --- CUSTOMER SCHEMAS ---
class CustomerBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    mobile: str = Field(..., pattern=r"^\+?[1-9]\d{1,14}$")  # Simple E.164 pattern or general numeric mobile
    telegram_id: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None

class CustomerCreate(CustomerBase):
    pass

class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    mobile: Optional[str] = None
    telegram_id: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None

class CustomerResponse(CustomerBase):
    id: str
    created_at: datetime
    updated_at: datetime
    total_outstanding: Decimal = Decimal("0.00")

    class Config:
        from_attributes = True


# --- CREDIT SCHEMAS ---
class CreditCreate(BaseModel):
    customer_id: str
    amount: Decimal = Field(..., gt=0)
    description: Optional[str] = None
    date_given: Optional[date] = None
    due_date: date

class CreditUpdate(BaseModel):
    amount: Optional[Decimal] = None
    description: Optional[str] = None
    due_date: Optional[date] = None
    status: Optional[str] = None
    outstanding_amount: Optional[Decimal] = None

class CreditResponse(BaseModel):
    id: str
    customer_id: str
    amount: Decimal
    description: Optional[str]
    date_given: date
    due_date: date
    status: str
    outstanding_amount: Decimal
    created_at: datetime

    class Config:
        from_attributes = True


# --- PAYMENT SCHEMAS ---
class PaymentCreate(BaseModel):
    customer_id: str
    amount: Decimal = Field(..., gt=0)
    payment_date: Optional[date] = None
    payment_method: str = Field(..., pattern="^(cash|upi|card|other)$")
    notes: Optional[str] = None

class PaymentResponse(BaseModel):
    id: str
    customer_id: str
    amount: Decimal
    payment_date: date
    payment_method: str
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# --- TELEGRAM LOGS ---
class TelegramLogResponse(BaseModel):
    id: str
    customer_id: str
    credit_transaction_id: Optional[str]
    message: str
    status: str
    error_message: Optional[str]
    sent_at: datetime

    class Config:
        from_attributes = True


# --- AI REMINDER & ANALYTICS ---
class AiReminderResponse(BaseModel):
    id: str
    customer_id: str
    generated_text: str
    language: str
    created_at: datetime

    class Config:
        from_attributes = True

class AiReminderPreviewRequest(BaseModel):
    customer_id: str
    language: str = "en"  # en, hi, mr
    credit_id: Optional[str] = None

class AiReminderPreviewResponse(BaseModel):
    customer_id: str
    customer_name: str
    message: str
    language: str

class AiInsightResponse(BaseModel):
    risk_analysis: str
    average_recovery_period_days: float
    total_expected_recovery_this_month: Decimal
    debtor_ranking: List[dict]  # List of dicts representing key debtors and their risk profile
    insights: List[str]


# --- AUDIT LOGS ---
class ActivityLogResponse(BaseModel):
    id: str
    user_id: str
    action: str
    details: Optional[str]
    timestamp: datetime

    class Config:
        from_attributes = True


# --- DETAILED CUSTOMER VIEW ---
class CustomerDetailResponse(CustomerResponse):
    credits: List[CreditResponse] = []
    payments: List[PaymentResponse] = []
    telegram_logs: List[TelegramLogResponse] = []

    class Config:
        from_attributes = True
