from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session
from typing import Optional

from ..database import get_db
from ..models import User, Customer
from ..services.report_service import (
    get_customer_ledger_data,
    get_outstanding_report_data,
    get_recovery_report_data,
    get_monthly_collection_data,
    write_csv,
    write_excel,
    write_pdf
)
from ..utils.auth import get_current_user

router = APIRouter(prefix="/reports", tags=["Reports & Export"])

def generate_report_response(title: str, headers: list, rows: list, file_format: str, filename_prefix: str, subtitle: str = "") -> Response:
    file_format = file_format.lower()
    
    if file_format == "csv":
        csv_data = write_csv(headers, rows)
        return Response(
            content=csv_data,
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename={filename_prefix}_{datetime_str()}.csv"}
        )
        
    elif file_format == "excel":
        excel_data = write_excel(title, headers, rows)
        return Response(
            content=excel_data,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={filename_prefix}_{datetime_str()}.xlsx"}
        )
        
    elif file_format == "pdf":
        pdf_data = write_pdf(title, headers, rows, subtitle)
        return Response(
            content=pdf_data,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename={filename_prefix}_{datetime_str()}.pdf"}
        )
        
    else:
        raise HTTPException(status_code=400, detail="Invalid format. Choose 'csv', 'excel', or 'pdf'")

def datetime_str() -> str:
    from datetime import datetime
    return datetime.utcnow().strftime("%Y%m%d_%H%M%S")


@router.get("/ledger/{customer_id}")
def download_customer_ledger(
    customer_id: str,
    format: str = Query("pdf", pattern="^(pdf|excel|csv)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    ledger_info = get_customer_ledger_data(db, customer_id)
    customer = ledger_info["customer"]
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
        
    title = f"Customer Ledger Statement - {customer.name}"
    subtitle = f"Store: {current_user.store_name} | Contact: {customer.mobile} | Total Outstanding: Rs. {ledger_info['current_outstanding']:.2f}"
    
    headers = ["Date", "Type", "Description", "Amount (Rs.)", "Running Balance (Rs.)"]
    rows = []
    for item in ledger_info["ledger"]:
        rows.append([
            item["date"].strftime("%Y-%m-%d"),
            item["type"],
            item["description"],
            f"{item['amount']:.2f}",
            f"{item['running_balance']:.2f}"
        ])
        
    return generate_report_response(title, headers, rows, format, f"ledger_{customer.name.replace(' ', '_')}", subtitle)


@router.get("/outstanding")
def download_outstanding_report(
    format: str = Query("pdf", pattern="^(pdf|excel|csv)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    outstanding_data = get_outstanding_report_data(db)
    
    title = "Outstanding Balances Report"
    subtitle = f"Store: {current_user.store_name} | Date: {datetime_str()[:8]}"
    
    headers = ["Customer Name", "Mobile Number", "Telegram Chat ID", "Outstanding Amount (Rs.)", "Oldest Due Date"]
    rows = []
    for item in outstanding_data:
        rows.append([
            item["customer_name"],
            item["mobile"],
            item["telegram_id"],
            f"{item['outstanding_amount']:.2f}",
            item["oldest_due_date"].strftime("%Y-%m-%d") if item["oldest_due_date"] else "-"
        ])
        
    return generate_report_response(title, headers, rows, format, "outstanding_balances", subtitle)


@router.get("/recovery")
def download_recovery_report(
    format: str = Query("pdf", pattern="^(pdf|excel|csv)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    recovery_data = get_recovery_report_data(db)
    
    title = "Credit Recovery History Report"
    subtitle = f"Store: {current_user.store_name} | Date: {datetime_str()[:8]}"
    
    headers = ["Customer Name", "Mobile Number", "Payment Date", "Amount Received (Rs.)", "Method", "Notes"]
    rows = []
    for item in recovery_data:
        rows.append([
            item["customer_name"],
            item["mobile"],
            item["payment_date"].strftime("%Y-%m-%d"),
            f"{item['amount']:.2f}",
            item["payment_method"],
            item["notes"]
        ])
        
    return generate_report_response(title, headers, rows, format, "credit_recovery", subtitle)


@router.get("/monthly-collection")
def download_monthly_collection(
    format: str = Query("pdf", pattern="^(pdf|excel|csv)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    monthly_data = get_monthly_collection_data(db)
    
    title = "Monthly Collections & Recovery Rates"
    subtitle = f"Store: {current_user.store_name}"
    
    headers = ["Month", "Total Credit Given (Rs.)", "Total Collections (Rs.)", "Recovery Rate (%)"]
    rows = []
    for item in monthly_data:
        rows.append([
            item["month_display"],
            f"{item['total_credit_given']:.2f}",
            f"{item['total_collected']:.2f}",
            f"{item['recovery_rate']}%"
        ])
        
    return generate_report_response(title, headers, rows, format, "monthly_collections", subtitle)
