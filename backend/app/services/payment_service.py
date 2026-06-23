from decimal import Decimal
from sqlalchemy.orm import Session
from sqlalchemy import asc
from ..models import Payment, CreditTransaction, Customer, ActivityLog

def record_payment(db: Session, customer_id: str, amount: Decimal, payment_method: str, notes: str, user_id: str) -> Payment:
    # 1. Create the payment record
    payment = Payment(
        customer_id=customer_id,
        amount=amount,
        payment_method=payment_method,
        notes=notes
    )
    db.add(payment)
    db.flush()  # to get the payment ID and verify constraints

    # 2. FIFO Auto Balance Adjustment
    # Fetch all open credit transactions for this customer (pending or partially paid) ordered by date given
    open_credits = db.query(CreditTransaction).filter(
        CreditTransaction.customer_id == customer_id,
        CreditTransaction.status.in_(["pending", "partially_paid"])
    ).order_by(asc(CreditTransaction.date_given), asc(CreditTransaction.created_at)).all()

    remaining_payment = Decimal(str(amount))
    adjustments = []

    for credit in open_credits:
        if remaining_payment <= 0:
            break

        outstanding = Decimal(str(credit.outstanding_amount))
        
        if remaining_payment >= outstanding:
            # Fully pay off this credit transaction
            remaining_payment -= outstanding
            credit.outstanding_amount = Decimal("0.00")
            credit.status = "paid"
            adjustments.append(f"Fully paid Credit {credit.id[:8]} (₹{outstanding})")
        else:
            # Partially pay off this transaction
            credit.outstanding_amount = outstanding - remaining_payment
            credit.status = "partially_paid"
            adjustments.append(f"Partially paid Credit {credit.id[:8]} (₹{remaining_payment}, remaining: ₹{credit.outstanding_amount})")
            remaining_payment = Decimal("0.00")

    # Log the activity
    adjustment_summary = ", ".join(adjustments) if adjustments else "No pending credits found to adjust"
    activity = ActivityLog(
        user_id=user_id,
        action="Record Payment",
        details=f"Payment of ₹{amount} recorded for Customer {customer_id[:8]} ({payment_method}). Adjustment: {adjustment_summary}"
    )
    db.add(activity)
    
    db.commit()
    db.refresh(payment)
    return payment
