import os
import json
from decimal import Decimal
from datetime import datetime, date
from typing import List, Dict, Any
from openai import OpenAI

# Initialize OpenAI client only if API key is provided
api_key = os.getenv("OPENAI_API_KEY")
client = OpenAI(api_key=api_key) if api_key else None

def generate_reminder(
    store_name: str,
    customer_name: str,
    outstanding_amount: Decimal,
    due_date: date,
    language: str = "en"
) -> str:
    due_str = due_date.strftime("%d %B %Y")
    
    # Fallback templates
    fallbacks = {
        "en": (
            f"Hello {customer_name} 👋\n\n"
            f"This is a friendly reminder from {store_name}.\n\n"
            f"Your outstanding balance of ₹{outstanding_amount} is due on {due_str}.\n\n"
            f"Please settle the amount at your convenience.\n\n"
            f"Thank you for your continued support!"
        ),
        "hi": (
            f"नमस्ते {customer_name} 👋\n\n"
            f"यह {store_name} की तरफ से एक विनम्र अनुस्मारक है।\n\n"
            f"आपका ₹{outstanding_amount} का बकाया बिल {due_str} को देय है।\n\n"
            f"कृपया अपनी सुविधानुसार राशि का भुगतान करें।\n\n"
            f"आपके निरंतर सहयोग के लिए धन्यवाद!"
        ),
        "mr": (
            f"नमस्कार {customer_name} 👋\n\n"
            f"ही {store_name} कडून एक नम्र आठवण आहे.\n\n"
            f"तुमचे ₹{outstanding_amount} चे थकीत देणे {due_str} रोजी भरणे आवश्यक आहे.\n\n"
            f"कृपया आपल्या सोयीनुसार रक्कम जमा करावी.\n\n"
            f"तुमच्या सहकार्याबद्दल धन्यवाद!"
        )
    }
    
    selected_lang = language.lower()
    if selected_lang not in fallbacks:
        selected_lang = "en"
        
    if not client:
        return fallbacks[selected_lang]
        
    try:
        prompt = (
            f"Generate a polite, friendly, and professional payment reminder message for a local grocery (kirana) shop customer.\n"
            f"Shop Name: {store_name}\n"
            f"Customer Name: {customer_name}\n"
            f"Outstanding Balance: ₹{outstanding_amount}\n"
            f"Due Date: {due_str}\n"
            f"Language: {language.upper()} (Make sure it is written in natural, fluent {language.upper()} script/text)\n\n"
            f"Requirements:\n"
            f"1. Use emoji(s) naturally (e.g. 👋, 🙏, 🏪).\n"
            f"2. Keep the length short and clean, similar to a WhatsApp message.\n"
            f"3. Do not include placeholders, quotes, or markdown code blocks in the output; output only the final message."
        )
        
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": "You are a helpful assistant for local kirana store owners. You generate polite payment reminders in English, Hindi, and Marathi."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.7,
            max_tokens=250
        )
        return response.choices[0].message.content.strip()
    except Exception as e:
        print(f"Error generating AI reminder with OpenAI: {e}. Using fallback template.")
        return fallbacks[selected_lang]


def analyze_payment_behavior(
    customers: List[Dict[str, Any]],
    credits: List[Dict[str, Any]],
    payments: List[Dict[str, Any]]
) -> Dict[str, Any]:
    """
    Performs behavioral analytics on shop customer credit transactions and payments.
    - customers: list of customer dicts containing basic info.
    - credits: list of credit transaction dicts (customer_id, amount, date_given, due_date, status, outstanding_amount).
    - payments: list of payment dicts (customer_id, amount, payment_date).
    """
    # 1. Direct Rule-Based Calculations
    today = datetime.utcnow().date()
    
    # Map customers by ID
    cust_map = {c["id"]: c for c in customers}
    
    # Calculate recovery periods
    # To find average recovery period, match payments to credits chronologically per customer
    recovery_times = []
    
    # Let's do a simple calculation: aggregate credits and payments by customer
    cust_credits: Dict[str, List[Dict[str, Any]]] = {}
    cust_payments: Dict[str, List[Dict[str, Any]]] = {}
    
    for cr in credits:
        cust_id = cr["customer_id"]
        if cust_id not in cust_credits:
            cust_credits[cust_id] = []
        cust_credits[cust_id].append(cr)
        
    for py in payments:
        cust_id = py["customer_id"]
        if cust_id not in cust_payments:
            cust_payments[cust_id] = []
        cust_payments[cust_id].append(py)
        
    for cust_id, creds in cust_credits.items():
        # Sort credits and payments by date given/paid
        creds.sort(key=lambda x: x["date_given"])
        pys = cust_payments.get(cust_id, [])
        pys.sort(key=lambda x: x["payment_date"])
        
        # Simple heuristic: compare the first credits with the first payments
        for i in range(min(len(creds), len(pys))):
            c_date = creds[i]["date_given"]
            p_date = pys[i]["payment_date"]
            if isinstance(c_date, str):
                c_date = datetime.strptime(c_date, "%Y-%m-%d").date()
            if isinstance(p_date, str):
                p_date = datetime.strptime(p_date, "%Y-%m-%d").date()
                
            delta = (p_date - c_date).days
            if delta >= 0:
                recovery_times.append(delta)
                
    avg_recovery = float(sum(recovery_times) / len(recovery_times)) if recovery_times else 15.0
    
    # Total outstanding balances per customer
    outstanding_balances: Dict[str, Decimal] = {}
    overdue_balances: Dict[str, Decimal] = {}
    
    for cr in credits:
        cust_id = cr["customer_id"]
        out_amt = Decimal(str(cr["outstanding_amount"]))
        outstanding_balances[cust_id] = outstanding_balances.get(cust_id, Decimal("0")) + out_amt
        
        # Overdue check
        due_dt = cr["due_date"]
        if isinstance(due_dt, str):
            due_dt = datetime.strptime(due_dt, "%Y-%m-%d").date()
        if cr["status"] != "paid" and due_dt < today:
            overdue_balances[cust_id] = overdue_balances.get(cust_id, Decimal("0")) + out_amt

    # Expected recovery this month (credits due in current calendar month and not fully paid)
    current_month_start = date(today.year, today.month, 1)
    if today.month == 12:
        current_month_end = date(today.year + 1, 1, 1)
    else:
        current_month_end = date(today.year, today.month + 1, 1)
        
    expected_recovery = Decimal("0")
    for cr in credits:
        if cr["status"] != "paid":
            due_dt = cr["due_date"]
            if isinstance(due_dt, str):
                due_dt = datetime.strptime(due_dt, "%Y-%m-%d").date()
            if current_month_start <= due_dt < current_month_end:
                expected_recovery += Decimal(str(cr["outstanding_amount"]))

    # Customer Risk Ranking
    debtor_ranking = []
    for cust_id, out_val in outstanding_balances.items():
        if out_val <= 0:
            continue
        c_info = cust_map.get(cust_id, {"name": "Unknown Customer", "mobile": ""})
        overdue_val = overdue_balances.get(cust_id, Decimal("0"))
        
        # Calculate risk based on overdue amount ratio and outstanding amount
        risk_score = 0
        if overdue_val > 0:
            risk_score += 50
            if overdue_val > 5000:
                risk_score += 30
            elif overdue_val > 2000:
                risk_score += 20
        else:
            if out_val > 5000:
                risk_score += 20
                
        if risk_score >= 70:
            risk_level = "High"
        elif risk_score >= 30:
            risk_level = "Medium"
        else:
            risk_level = "Low"
            
        debtor_ranking.append({
            "customer_id": cust_id,
            "name": c_info["name"],
            "mobile": c_info["mobile"],
            "outstanding": float(out_val),
            "overdue": float(overdue_val),
            "risk_level": risk_level
        })
        
    debtor_ranking.sort(key=lambda x: x["outstanding"], reverse=True)
    
    # Generate Rule-Based Insights
    insights = []
    
    # Check top debtor
    if debtor_ranking:
        top_d = debtor_ranking[0]
        insights.append(f"Top debtor is {top_d['name']} with outstanding balance of ₹{top_d['outstanding']:.2f} (Risk: {top_d['risk_level']}).")
        
        # Check high risk customers
        high_risk_custs = [d["name"] for d in debtor_ranking if d["risk_level"] == "High"]
        if high_risk_custs:
            insights.append(f"High risk warning: {', '.join(high_risk_custs[:3])} have overdue accounts. Prioritize reminders for them.")
            
    insights.append(f"Average recovery cycle is {avg_recovery:.1f} days. Settle credits within 15 days to maintain stable cash reserves.")
    insights.append(f"Expected recovery for this month is ₹{expected_recovery:.2f} across all active credits.")
    
    # If OpenAI API is enabled, refine the insights using LLM
    if client:
        try:
            # Create a compact summary for the model to refine
            summary_data = {
                "avg_recovery_period_days": avg_recovery,
                "total_expected_recovery_this_month": float(expected_recovery),
                "top_debtors": debtor_ranking[:5],
                "total_outstanding_credits": float(sum(outstanding_balances.values()))
            }
            
            prompt = (
                f"Analyze the following aggregated payment data for a local grocery store and provide 4 key strategic business insights for the shopkeeper.\n"
                f"Data Summary:\n{json.dumps(summary_data, indent=2)}\n\n"
                f"Generate exactly 4 concise, actionable insights as bullet points. "
                f"Address who should be contacted first, cash flow improvements, risk warning, and collection efficiency. "
                f"Do not include code block syntax. Return only the plain list."
            )
            
            response = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": "You are a professional retail cashflow consultant specializing in credit recovery for small businesses (kirana stores)."},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.7,
                max_tokens=400
            )
            openai_insights = [line.strip().lstrip("•-* ").strip() for line in response.choices[0].message.content.strip().split("\n") if line.strip()]
            if len(openai_insights) >= 3:
                insights = openai_insights
        except Exception as e:
            print(f"Error calling OpenAI API for business insights: {e}. Defaulting to rule-based insights.")
            
    return {
        "risk_analysis": "Based on outstanding ratios and due dates",
        "average_recovery_period_days": round(avg_recovery, 1),
        "total_expected_recovery_this_month": expected_recovery,
        "debtor_ranking": debtor_ranking,
        "insights": insights
    }
