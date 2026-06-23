import os
import httpx
from sqlalchemy.orm import Session
from ..models import TelegramLog, Customer

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")

async def send_telegram_message(
    db: Session, 
    customer_id: str, 
    message: str, 
    credit_transaction_id: str = None
) -> dict:
    """
    Sends a message to the customer's Telegram account and logs the outcome in the telegram_logs table.
    """
    # 1. Fetch customer details
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        return {"status": "failed", "error": "Customer not found"}
        
    chat_id = customer.telegram_id
    if not chat_id:
        # Create log as failed
        log = TelegramLog(
            customer_id=customer_id,
            credit_transaction_id=credit_transaction_id,
            message=message,
            status="failed",
            error_message="Customer does not have a Telegram Chat ID configured."
        )
        db.add(log)
        db.commit()
        return {"status": "failed", "error": log.error_message}
        
    # 2. Check if bot token is configured
    if not TELEGRAM_BOT_TOKEN or TELEGRAM_BOT_TOKEN == "MOCK":
        # Mock success logging for local development
        log = TelegramLog(
            customer_id=customer_id,
            credit_transaction_id=credit_transaction_id,
            message=message,
            status="success",
            error_message="MOCK: Bot token not set. Simulated successful delivery."
        )
        db.add(log)
        db.commit()
        return {"status": "success", "info": "Mock send complete"}

    # 3. Dispatched message call
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    payload = {
        "chat_id": chat_id,
        "text": message,
        "parse_mode": "HTML"  # Supports basic HTML formatting (b, i, code, etc.)
    }
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(url, json=payload)
            response_json = response.json()
            
            if response.status_code == 200 and response_json.get("ok"):
                log = TelegramLog(
                    customer_id=customer_id,
                    credit_transaction_id=credit_transaction_id,
                    message=message,
                    status="success"
                )
                db.add(log)
                db.commit()
                return {"status": "success"}
            else:
                desc = response_json.get("description", "Unknown Telegram API Error")
                log = TelegramLog(
                    customer_id=customer_id,
                    credit_transaction_id=credit_transaction_id,
                    message=message,
                    status="failed",
                    error_message=f"Telegram API Error ({response.status_code}): {desc}"
                )
                db.add(log)
                db.commit()
                return {"status": "failed", "error": log.error_message}
                
    except Exception as e:
        log = TelegramLog(
            customer_id=customer_id,
            credit_transaction_id=credit_transaction_id,
            message=message,
            status="failed",
            error_message=f"Connection failure: {str(e)}"
        )
        db.add(log)
        db.commit()
        return {"status": "failed", "error": log.error_message}
