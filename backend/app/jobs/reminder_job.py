import os
import asyncio
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from ..database import SessionLocal
from ..models import CreditTransaction, User, Customer
from ..services.ai_service import generate_reminder
from ..services.telegram_service import send_telegram_message
from ..services.n8n_service import send_n8n_event

# If N8N_WEBHOOK_URL is set, n8n is the primary channel.
# Direct Telegram is used as fallback (or always, if USE_DIRECT_TELEGRAM=true).
USE_DIRECT_TELEGRAM = os.getenv("USE_DIRECT_TELEGRAM", "true").lower() == "true"


async def run_daily_reminder_scan():
    """
    Scans all pending and partially paid credit transactions and sends
    reminders if they match the scheduled timelines:
    - 3 days before due date
    - On due date
    - 7 days overdue
    - 15 days overdue

    Notification routing:
      1. n8n webhook (if N8N_WEBHOOK_URL is set) — n8n handles Telegram/WhatsApp/Email
      2. Direct Telegram Bot API (if USE_DIRECT_TELEGRAM=true or n8n fails)
    """
    db: Session = SessionLocal()
    try:
        today = datetime.utcnow().date()

        # Calculate key trigger dates
        date_3_days_before = today + timedelta(days=3)
        date_due_today = today
        date_7_days_overdue = today - timedelta(days=7)
        date_15_days_overdue = today - timedelta(days=15)

        target_dates = [date_3_days_before, date_due_today, date_7_days_overdue, date_15_days_overdue]

        # Query open credits due on any of these target dates
        credits_to_remind = db.query(CreditTransaction).filter(
            CreditTransaction.status.in_(["pending", "partially_paid"]),
            CreditTransaction.due_date.in_(target_dates)
        ).all()

        if not credits_to_remind:
            print(f"[{datetime.utcnow()}] Daily reminder scan complete. No qualifying accounts found.")
            return

        # Fetch shopkeeper / store info
        shop = db.query(User).first()
        store_name = shop.store_name if shop else "Kirana Store"
        n8n_enabled = bool(os.getenv("N8N_WEBHOOK_URL", ""))

        print(f"[{datetime.utcnow()}] Dispatching {len(credits_to_remind)} reminders "
              f"[n8n={'ON' if n8n_enabled else 'OFF'}, direct-telegram={'ON' if USE_DIRECT_TELEGRAM else 'OFF'}]")

        for credit in credits_to_remind:
            customer = credit.customer
            if not customer:
                continue

            # ── Language detection ─────────────────────────────────────────
            language = "en"
            notes_lower = (customer.notes or "").lower()
            if "hindi" in notes_lower or "हिन्दी" in notes_lower:
                language = "hi"
            elif "marathi" in notes_lower or "मराठी" in notes_lower:
                language = "mr"

            # ── Schedule label ─────────────────────────────────────────────
            days_diff = (credit.due_date - today).days
            if days_diff == 3:
                sched_desc = "3 days before due"
            elif days_diff == 0:
                sched_desc = "due today"
            elif days_diff == -7:
                sched_desc = "7 days overdue"
            elif days_diff == -15:
                sched_desc = "15 days overdue"
            else:
                sched_desc = "scheduled"

            print(f"  → {customer.name} | {sched_desc} | lang={language}")

            # ── Generate AI reminder message ───────────────────────────────
            reminder_text = generate_reminder(
                store_name=store_name,
                customer_name=customer.name,
                outstanding_amount=credit.outstanding_amount,
                due_date=credit.due_date,
                language=language,
            )

            # ── Send via n8n (primary) ─────────────────────────────────────
            if n8n_enabled:
                n8n_result = await send_n8n_event(
                    db=db,
                    customer_id=customer.id,
                    event="payment_reminder",
                    message=reminder_text,
                    store_name=store_name,
                    outstanding_amount=credit.outstanding_amount,
                    due_date=credit.due_date,
                    language=language,
                    credit_transaction_id=credit.id,
                )
                print(f"     [n8n] {n8n_result.get('status')} — {n8n_result.get('error', 'OK')}")

            # ── Send via direct Telegram (secondary / always-on) ───────────
            if USE_DIRECT_TELEGRAM:
                if not customer.telegram_id:
                    print(f"     [telegram] Skipped — no Telegram Chat ID for {customer.name}")
                else:
                    tg_result = await send_telegram_message(
                        db=db,
                        customer_id=customer.id,
                        message=reminder_text,
                        credit_transaction_id=credit.id,
                    )
                    print(f"     [telegram] {tg_result.get('status')} — {tg_result.get('error', 'OK')}")

    except Exception as e:
        print(f"[ERROR] Reminder scan failed: {e}")
        import traceback; traceback.print_exc()
    finally:
        db.close()
