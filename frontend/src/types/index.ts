export interface User {
  id: string;
  username: string;
  store_name: string;
  created_at: string;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  telegram_id: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  total_outstanding: number;
}

export interface CreditTransaction {
  id: string;
  customer_id: string;
  amount: number;
  description: string | null;
  date_given: string;
  due_date: string;
  status: 'pending' | 'partially_paid' | 'paid';
  outstanding_amount: number;
  created_at: string;
}

export interface Payment {
  id: string;
  customer_id: string;
  amount: number;
  payment_date: string;
  payment_method: 'cash' | 'upi' | 'card' | 'other';
  notes: string | null;
  created_at: string;
}

export interface TelegramLog {
  id: string;
  customer_id: string;
  credit_transaction_id: string | null;
  message: string;
  status: 'success' | 'failed';
  error_message: string | null;
  sent_at: string;
}

export interface CustomerDetail extends Customer {
  credits: CreditTransaction[];
  payments: Payment[];
  telegram_logs: TelegramLog[];
}

export interface DashboardSummary {
  store_name: string;
  kpis: {
    total_customers: number;
    total_outstanding: number;
    total_credit_given: number;
    total_amount_collected: number;
    due_today: number;
    overdue_accounts: number;
  };
  top_debtors: {
    name: string;
    mobile: string;
    outstanding: number;
  }[];
  recovery_trend: {
    month: string;
    credits: number;
    payments: number;
    outstanding: number;
  }[];
}

export interface AiInsightResponse {
  risk_analysis: string;
  average_recovery_period_days: number;
  total_expected_recovery_this_month: number;
  debtor_ranking: {
    customer_id: string;
    name: string;
    mobile: string;
    outstanding: number;
    overdue: number;
    risk_level: 'High' | 'Medium' | 'Low';
  }[];
  insights: string[];
}
