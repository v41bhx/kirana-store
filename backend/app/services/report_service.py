import io
import csv
from datetime import datetime, date
from decimal import Decimal
from typing import List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, or_

# Openpyxl for Excel
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill
from openpyxl.utils import get_column_letter

# ReportLab for PDF
from reportlab.lib.pagesizes import letter
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors

from ..models import Customer, CreditTransaction, Payment

# --- HELPER FUNCTIONS ---
def get_customer_ledger_data(db: Session, customer_id: str) -> Dict[str, Any]:
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        return {"customer": None, "ledger": []}
        
    # Combine credits and payments
    credits = db.query(CreditTransaction).filter(CreditTransaction.customer_id == customer_id).all()
    payments = db.query(Payment).filter(Payment.customer_id == customer_id).all()
    
    ledger = []
    
    for c in credits:
        ledger.append({
            "date": c.date_given,
            "type": "Credit",
            "description": c.description or "Grocery Purchase",
            "amount": c.amount,
            "balance_effect": c.amount,
            "status": c.status
        })
        
    for p in payments:
        ledger.append({
            "date": p.payment_date,
            "type": "Payment",
            "description": f"Repayment ({p.payment_method.upper()}) - {p.notes or ''}",
            "amount": p.amount,
            "balance_effect": -p.amount,
            "status": "paid"
        })
        
    # Sort ledger chronologically
    ledger.sort(key=lambda x: (x["date"], x["type"] == "Payment"))
    
    # Calculate running balance
    running_balance = Decimal("0.00")
    for item in ledger:
        running_balance += Decimal(str(item["balance_effect"]))
        item["running_balance"] = running_balance
        
    return {
        "customer": customer,
        "ledger": ledger,
        "current_outstanding": running_balance
    }

def get_outstanding_report_data(db: Session) -> List[Dict[str, Any]]:
    # Get all customers with pending or partially paid credits
    customers = db.query(Customer).all()
    report_data = []
    
    for c in customers:
        # Sum pending credits
        outstanding = db.query(func.sum(CreditTransaction.outstanding_amount)).filter(
            CreditTransaction.customer_id == c.id,
            CreditTransaction.status.in_(["pending", "partially_paid"])
        ).scalar() or Decimal("0.00")
        
        if outstanding > 0:
            # Find oldest credit due date
            oldest_due = db.query(func.min(CreditTransaction.due_date)).filter(
                CreditTransaction.customer_id == c.id,
                CreditTransaction.status.in_(["pending", "partially_paid"])
            ).scalar()
            
            report_data.append({
                "customer_name": c.name,
                "mobile": c.mobile,
                "telegram_id": c.telegram_id or "Not Configured",
                "outstanding_amount": outstanding,
                "oldest_due_date": oldest_due
            })
            
    report_data.sort(key=lambda x: x["outstanding_amount"], reverse=True)
    return report_data

def get_recovery_report_data(db: Session) -> List[Dict[str, Any]]:
    payments = db.query(Payment).join(Customer).order_by(Payment.payment_date.desc()).all()
    return [
        {
            "customer_name": p.customer.name,
            "mobile": p.customer.mobile,
            "payment_date": p.payment_date,
            "amount": p.amount,
            "payment_method": p.payment_method.upper(),
            "notes": p.notes or "-"
        }
        for p in payments
    ]

def get_monthly_collection_data(db: Session) -> List[Dict[str, Any]]:
    # Group payments by month-year
    # For compatibility between SQLite and PostgreSQL, we can retrieve transactions/payments and group in Python.
    credits = db.query(CreditTransaction).all()
    payments = db.query(Payment).all()
    
    monthly_stats = {}
    
    # Process credits
    for cr in credits:
        # Month Key "YYYY-MM"
        month_key = cr.date_given.strftime("%Y-%m")
        if month_key not in monthly_stats:
            monthly_stats[month_key] = {"credits": Decimal("0.00"), "payments": Decimal("0.00")}
        monthly_stats[month_key]["credits"] += cr.amount
        
    # Process payments
    for p in payments:
        month_key = p.payment_date.strftime("%Y-%m")
        if month_key not in monthly_stats:
            monthly_stats[month_key] = {"credits": Decimal("0.00"), "payments": Decimal("0.00")}
        monthly_stats[month_key]["payments"] += p.amount
        
    report = []
    for month, data in sorted(monthly_stats.items(), reverse=True):
        cr_amt = data["credits"]
        py_amt = data["payments"]
        recovery_rate = (py_amt / cr_amt * 100) if cr_amt > 0 else Decimal("0.00")
        
        # Convert month key to visual string e.g., "June 2026"
        dt = datetime.strptime(month, "%Y-%m")
        month_name = dt.strftime("%B %Y")
        
        report.append({
            "month_raw": month,
            "month_display": month_name,
            "total_credit_given": cr_amt,
            "total_collected": py_amt,
            "recovery_rate": round(float(recovery_rate), 2)
        })
        
    return report

# --- FORMAT WRITERS ---

def write_csv(headers: List[str], rows: List[List[Any]]) -> str:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(headers)
    for row in rows:
        # Convert decimals/dates to string safely
        writer.writerow([str(cell) if cell is not None else "" for cell in row])
    return output.getvalue()

def write_excel(title: str, headers: List[str], rows: List[List[Any]]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = title[:30] # Excel limit is 31 chars
    
    # Colors and Styles
    header_fill = PatternFill(start_color="1F2937", end_color="1F2937", fill_type="solid") # Dark Slate Gray
    header_font = Font(name="Arial", size=11, bold=True, color="FFFFFF")
    cell_font = Font(name="Arial", size=10)
    title_font = Font(name="Arial", size=14, bold=True, color="1F2937")
    
    # Title Row
    ws.append([title])
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max(len(headers), 2))
    ws.cell(row=1, column=1).font = title_font
    ws.cell(row=1, column=1).alignment = Alignment(horizontal="center")
    ws.append([]) # Empty row for spacer
    
    # Headers
    ws.append(headers)
    header_row_idx = 3
    for col_idx in range(1, len(headers) + 1):
        cell = ws.cell(row=header_row_idx, column=col_idx)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")
        
    # Rows
    for row in rows:
        ws.append(row)
        
    # Auto-adjust column widths & align formatting
    for col in ws.columns:
        max_len = 0
        col_letter = get_column_letter(col[0].column)
        
        # Don't auto-fit based on merged title row
        for cell in col:
            if cell.row > 1:
                val_str = str(cell.value) if cell.value is not None else ""
                max_len = max(max_len, len(val_str))
                
                # Apply cell borders/fonts for data rows
                if cell.row > header_row_idx:
                    cell.font = cell_font
                    # Right align numeric cells, left align text, center dates
                    if isinstance(cell.value, (int, float, Decimal)):
                        cell.alignment = Alignment(horizontal="right")
                    elif isinstance(cell.value, (date, datetime)):
                        cell.alignment = Alignment(horizontal="center")
                    else:
                        cell.alignment = Alignment(horizontal="left")
                        
        ws.column_dimensions[col_letter].width = max(max_len + 3, 12)
        
    # Save to BytesIO
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()

def write_pdf(title: str, headers: List[str], rows: List[List[Any]], subtitle: str = "") -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=40,
        leftMargin=40,
        topMargin=40,
        bottomMargin=40
    )
    
    styles = getSampleStyleSheet()
    
    # Custom Styles
    title_style = ParagraphStyle(
        name="PDFTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#1F2937"), # Dark Slate Gray
        alignment=0, # Left
        spaceAfter=6
    )
    
    subtitle_style = ParagraphStyle(
        name="PDFSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=10,
        leading=14,
        textColor=colors.HexColor("#4B5563"),
        spaceAfter=15
    )
    
    table_cell_style = ParagraphStyle(
        name="TableCell",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=11,
        textColor=colors.HexColor("#111827")
    )
    
    table_header_style = ParagraphStyle(
        name="TableHeader",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=11,
        textColor=colors.white
    )

    story = []
    
    # Add title and subtitle
    story.append(Paragraph(title, title_style))
    if subtitle:
        story.append(Paragraph(subtitle, subtitle_style))
    story.append(Spacer(1, 10))
    
    # Format table data
    table_data = []
    
    # Append headers
    table_data.append([Paragraph(h, table_header_style) for h in headers])
    
    # Append rows
    for row in rows:
        formatted_row = []
        for cell in row:
            cell_val = str(cell) if cell is not None else ""
            formatted_row.append(Paragraph(cell_val, table_cell_style))
        table_data.append(formatted_row)
        
    # Table styling
    col_widths = [ (letter[0] - 80) / len(headers) ] * len(headers)
    t = Table(table_data, colWidths=col_widths, repeatRows=1)
    
    t_style = TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#1F2937")),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 8),
        ('TOPPADDING', (0, 0), (-1, 0), 8),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor("#F9FAFB")]),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 6),
        ('TOPPADDING', (0, 1), (-1, -1), 6),
    ])
    t.setStyle(t_style)
    
    story.append(t)
    
    # Build document
    doc.build(story)
    return buffer.getvalue()
