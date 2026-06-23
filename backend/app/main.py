import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, date
from decimal import Decimal

from app.database import Base, engine, get_db
from app.models import User, Customer, CreditTransaction, Payment
from app.utils.auth import get_current_user
from app.api import auth, customers, credits, payments, telegram, ai, reports, n8n
from app.jobs.reminder_job import run_daily_reminder_scan
from apscheduler.schedulers.asyncio import AsyncIOScheduler

# Lifespan manager for FastAPI (replaces startup/shutdown events)
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: Ensure tables exist
    Base.metadata.create_all(bind=engine)
    
    # Initialize scheduler
    scheduler = AsyncIOScheduler()
    # Schedule automated reminder check daily at 9:00 AM
    scheduler.add_job(run_daily_reminder_scan, "cron", hour=9, minute=0)
    
    # For demonstration/testing purposes, run a check on startup after 5 seconds
    # scheduler.add_job(run_daily_reminder_scan, "date", run_date=datetime.now() + timedelta(seconds=5))
    
    scheduler.start()
    print("APScheduler Udhari automation engine started.")
    
    yield
    
    # Shutdown
    scheduler.shutdown()
    print("APScheduler Udhari automation engine stopped.")

app = FastAPI(
    title="Kirana Store Credit Management System (Udhari Ledger)",
    description="Production-ready credit ledger, automated payment reminder agent, and recovery analytics API.",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for React frontend (Vite defaults to port 5173 or 3000)
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API Routers
app.include_router(auth.router, prefix="/api")
app.include_router(customers.router, prefix="/api")
app.include_router(credits.router, prefix="/api")
app.include_router(payments.router, prefix="/api")
app.include_router(telegram.router, prefix="/api")
app.include_router(n8n.router, prefix="/api")
app.include_router(ai.router, prefix="/api")
app.include_router(reports.router, prefix="/api")

# --- DASHBOARD SUMMARY ENDPOINT ---
dashboard_router = APIRouter(prefix="/dashboard", tags=["Dashboard Summary"])

@dashboard_router.get("/summary")
def get_dashboard_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    today = datetime.utcnow().date()
    
    # 1. Total Customers
    total_customers = db.query(Customer).count()
    
    # 2. Total Outstanding Amount
    total_outstanding = db.query(func.sum(CreditTransaction.outstanding_amount)).filter(
        CreditTransaction.status.in_(["pending", "partially_paid"])
    ).scalar() or Decimal("0.00")
    
    # 3. Total Credit Given
    total_credit_given = db.query(func.sum(CreditTransaction.amount)).scalar() or Decimal("0.00")
    
    # 4. Total Amount Collected
    total_amount_collected = db.query(func.sum(Payment.amount)).scalar() or Decimal("0.00")
    
    # 5. Due Today
    due_today = db.query(func.sum(CreditTransaction.outstanding_amount)).filter(
        CreditTransaction.status.in_(["pending", "partially_paid"]),
        CreditTransaction.due_date == today
    ).scalar() or Decimal("0.00")
    
    # 6. Overdue Accounts Count (unique customers with overdue bills)
    overdue_accounts = db.query(CreditTransaction.customer_id).filter(
        CreditTransaction.status.in_(["pending", "partially_paid"]),
        CreditTransaction.due_date < today
    ).distinct().count()
    
    # 7. Top Debtors (Top 5)
    debtors_query = db.query(
        Customer.name,
        Customer.mobile,
        func.sum(CreditTransaction.outstanding_amount).label("outstanding")
    ).join(CreditTransaction).filter(
        CreditTransaction.status.in_(["pending", "partially_paid"])
    ).group_by(Customer.id).order_by(desc("outstanding")).limit(5).all()
    
    top_debtors = [
        {"name": d[0], "mobile": d[1], "outstanding": float(d[2])}
        for d in debtors_query
    ]
    
    # 8. Monthly recovery trend (credits vs payments by month)
    credits_db = db.query(CreditTransaction).all()
    payments_db = db.query(Payment).all()
    
    monthly_data = {}
    for cr in credits_db:
        m_key = cr.date_given.strftime("%Y-%m")
        if m_key not in monthly_data:
            monthly_data[m_key] = {"month": m_key, "credits": 0.0, "payments": 0.0, "outstanding": 0.0}
        monthly_data[m_key]["credits"] += float(cr.amount)
        monthly_data[m_key]["outstanding"] += float(cr.outstanding_amount)
        
    for py in payments_db:
        m_key = py.payment_date.strftime("%Y-%m")
        if m_key not in monthly_data:
            monthly_data[m_key] = {"month": m_key, "credits": 0.0, "payments": 0.0, "outstanding": 0.0}
        monthly_data[m_key]["payments"] += float(py.amount)
        
    # Sort monthly list
    recovery_trend = [monthly_data[k] for k in sorted(monthly_data.keys())]
    # Keep only the last 6 months for chart readability
    recovery_trend = recovery_trend[-6:]
    
    return {
        "store_name": current_user.store_name,
        "kpis": {
            "total_customers": total_customers,
            "total_outstanding": float(total_outstanding),
            "total_credit_given": float(total_credit_given),
            "total_amount_collected": float(total_amount_collected),
            "due_today": float(due_today),
            "overdue_accounts": overdue_accounts
        },
        "top_debtors": top_debtors,
        "recovery_trend": recovery_trend
    }

# Helper desc for ordering in SQLAlchemy
from sqlalchemy import desc

app.include_router(dashboard_router, prefix="/api")

@app.get("/")
def read_root():
    return {
        "message": "Kirana Store Udhari System API is active.",
        "swagger_docs": "/docs",
        "redoc": "/redoc"
    }
