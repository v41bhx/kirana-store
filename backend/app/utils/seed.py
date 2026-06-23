import sys
import os
import random
from datetime import datetime, timedelta
from decimal import Decimal
from sqlalchemy.orm import Session

# Add the parent directory to the path so we can run this directly
sys.path.append(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.database import Base, engine, SessionLocal
from app.models import User, Customer, CreditTransaction, Payment, ActivityLog
from app.utils.auth import get_password_hash
from app.services.payment_service import record_payment

INDIAN_NAMES = [
    "Ramesh Kumar", "Suresh Sharma", "Amit Patel", "Priya Singh", "Sneha Rao",
    "Vijay Gupta", "Rajesh Verma", "Deepak Joshi", "Sunita Mishra", "Vikram Malhotra",
    "Anil Kapoor", "Sanjay Dutt", "Meena Kumari", "Karan Johar", "Rahul Dravid",
    "Sachin Tendulkar", "Manoj Tiwari", "Jyoti Basu", "Alok Nath", "Harish Iyer",
    "Gita Gopinath", "Pranab Mukherjee", "Abhijit Banerjee", "Nisha Sharma", "Rohit Shetty"
]

LOCATIONS = [
    "Sector 15, Vashi, Navi Mumbai",
    "Kothrud, Pune",
    "Andheri East, Mumbai",
    "Indiranagar, Bengaluru",
    "Connaught Place, New Delhi",
    "Salt Lake Sector 5, Kolkata",
    "Gachibowli, Hyderabad"
]

DESCRIPTIONS = [
    "Monthly Groceries", "Rice, Wheat & Oil bundle", "Dairy & Milk products", 
    "Shampoo & Soaps", "Snacks & Soft Drinks", "Masalas & Spices pack", 
    "Fresh Tea & Sugar pack", "Pulses & Dals", "Dry Fruits", "Stationery items"
]

PAYMENT_METHODS = ["cash", "upi", "card", "other"]

def seed_database():
    print("Initializing database seeding...")
    
    # 1. Re-create tables
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    
    db: Session = SessionLocal()
    
    try:
        # 2. Create Shopkeeper User
        print("Creating seed User/Shopkeeper...")
        shopkeeper = User(
            username="shopkeeper",
            password_hash=get_password_hash("password123"),
            store_name="Shree Ganesh Kirana Store"
        )
        db.add(shopkeeper)
        db.flush() # Retrieve ID
        
        # 3. Create 25 Customers
        print("Generating 25 customers...")
        customers = []
        for i, name in enumerate(INDIAN_NAMES):
            mobile = f"+91{9800000000 + i + 1}"
            # Give about 70% of customers a Telegram chat ID for reminder simulation
            tg_id = str(random.randint(100000000, 999999999)) if random.random() < 0.70 else None
            
            # Note with language preference hint
            lang_hint = random.choice(["English", "Hindi", "Marathi"])
            notes = f"Prefers {lang_hint} reminders. General buyer."
            
            cust = Customer(
                name=name,
                mobile=mobile,
                telegram_id=tg_id,
                address=random.choice(LOCATIONS),
                notes=notes
            )
            db.add(cust)
            customers.append(cust)
            
        db.flush()
        
        # 4. Generate 100 Credit Transactions
        print("Generating 100 credit transactions...")
        credits_created = []
        today = datetime.utcnow().date()
        
        for _ in range(100):
            customer = random.choice(customers)
            amount = Decimal(str(random.randint(10, 150) * 50)) # 500 to 7500
            
            # Generate date_given over the last 90 days
            days_ago = random.randint(1, 90)
            date_given = today - timedelta(days=days_ago)
            
            # Credit due in 15 days
            due_date = date_given + timedelta(days=15)
            
            credit = CreditTransaction(
                customer_id=customer.id,
                amount=amount,
                description=random.choice(DESCRIPTIONS),
                date_given=date_given,
                due_date=due_date,
                status="pending",
                outstanding_amount=amount
            )
            db.add(credit)
            credits_created.append(credit)
            
        db.flush()
        
        # 5. Record 50 Payments using the payment service (which executes FIFO adjustments!)
        print("Recording 50 repayments via payment service (FIFO auto-adjustment)...")
        for _ in range(50):
            # Pick a customer who has pending/partially paid credits
            eligible_customers = db.query(Customer).join(CreditTransaction).filter(
                CreditTransaction.status.in_(["pending", "partially_paid"])
            ).all()
            
            if not eligible_customers:
                break
                
            customer = random.choice(eligible_customers)
            
            # Sum outstanding amount
            out_sum = db.query(CreditTransaction.outstanding_amount).filter(
                CreditTransaction.customer_id == customer.id,
                CreditTransaction.status.in_(["pending", "partially_paid"])
            ).all()
            total_out = sum([float(c[0]) for c in out_sum])
            
            if total_out <= 0:
                continue
                
            # Payment amount is either a portion of outstanding or the full outstanding
            is_full_payment = random.random() < 0.40
            if is_full_payment:
                payment_amt = Decimal(f"{total_out:.2f}")
            else:
                # Pay a partial amount, round to nearest 100
                payment_amt = Decimal(str(max(100, random.randint(1, int(total_out / 100 or 2)) * 100)))
            
            # Date paid must be after the customer's oldest credit
            oldest_credit_date = db.query(CreditTransaction.date_given).filter(
                CreditTransaction.customer_id == customer.id
            ).order_by(CreditTransaction.date_given).first()[0]
            
            # Date paid is some days after oldest credit, up to today
            delta_days = (today - oldest_credit_date).days
            days_after = random.randint(0, max(0, delta_days))
            payment_date = oldest_credit_date + timedelta(days=days_after)
            
            # Record via service (handles committing and updating db session)
            record_payment(
                db=db,
                customer_id=customer.id,
                amount=payment_amt,
                payment_method=random.choice(PAYMENT_METHODS),
                notes="Seeded automatic repayment",
                user_id=shopkeeper.id
            )
            
        # Commit all actions
        db.commit()
        
        # Log final stats
        all_creds = db.query(CreditTransaction).all()
        status_counts = {}
        for c in all_creds:
            status_counts[c.status] = status_counts.get(c.status, 0) + 1
            
        print("\nSeeding completed successfully!")
        print(f"Created Shopkeeper: {shopkeeper.username} (password: password123)")
        print(f"Created Customers: {len(customers)}")
        print(f"Created Credits: {len(all_creds)} (Paid: {status_counts.get('paid', 0)}, Partial: {status_counts.get('partially_paid', 0)}, Pending: {status_counts.get('pending', 0)})")
        print(f"Recorded Payments: {db.query(Payment).count()}")
        
    except Exception as e:
        print(f"Error seeding database: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    seed_database()
