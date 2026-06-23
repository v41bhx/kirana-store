import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import api from '../services/api';
import { DashboardSummary } from '../types';
import { useToast } from '../hooks/useToast';
import { 
  Users, 
  Wallet, 
  ArrowUpRight, 
  ArrowDownLeft, 
  CalendarDays, 
  AlertTriangle,
  Loader2,
  TrendingUp
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend 
} from 'recharts';

export const Dashboard: React.FC = () => {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const fetchDashboardData = async () => {
    try {
      const response = await api.get<DashboardSummary>('/dashboard/summary');
      setData(response.data);
    } catch (error) {
      showToast('Failed to fetch dashboard metrics.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh]">
        <Loader2 className="w-10 h-10 text-brand-500 animate-spin mb-4" />
        <p className="text-sm text-slate-400">Loading shop intelligence summary...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh]">
        <AlertTriangle className="w-10 h-10 text-rose-500 mb-4" />
        <p className="text-sm text-slate-400">Failed to compile dashboard. Check connection.</p>
      </div>
    );
  }

  const { kpis, top_debtors, recovery_trend } = data;

  const cardVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: { delay: i * 0.05, duration: 0.3 }
    })
  };

  const kpiCards = [
    { 
      title: 'Total Customers', 
      value: kpis.total_customers, 
      desc: 'Active buyers in ledger',
      icon: Users,
      color: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20'
    },
    { 
      title: 'Total Outstanding Amount', 
      value: `₹${kpis.total_outstanding.toLocaleString()}`, 
      desc: 'Outstanding customer balance',
      icon: Wallet,
      color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
    },
    { 
      title: 'Total Credit Given', 
      value: `₹${kpis.total_credit_given.toLocaleString()}`, 
      desc: 'Total credit issued in history',
      icon: ArrowUpRight,
      color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
    },
    { 
      title: 'Total Amount Collected', 
      value: `₹${kpis.total_amount_collected.toLocaleString()}`, 
      desc: 'Total collections processed',
      icon: ArrowDownLeft,
      color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
    },
    { 
      title: 'Due Today', 
      value: `₹${kpis.due_today.toLocaleString()}`, 
      desc: 'Credits scheduled for repayment',
      icon: CalendarDays,
      color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
    },
    { 
      title: 'Overdue Accounts', 
      value: kpis.overdue_accounts, 
      desc: 'Customers past payment deadline',
      icon: AlertTriangle,
      color: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
    }
  ];

  // Helper formatting for charts
  const formatMonth = (monthStr: string) => {
    try {
      const [year, month] = monthStr.split('-');
      const d = new Date(parseInt(year), parseInt(month) - 1);
      return d.toLocaleString('default', { month: 'short' });
    } catch {
      return monthStr;
    }
  };

  const chartData = recovery_trend.map(item => ({
    ...item,
    displayMonth: formatMonth(item.month)
  }));

  return (
    <div className="space-y-6">
      
      {/* Welcome Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Store Summary 🏪
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Realtime audit log and collection tracking parameters.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-3.5 py-2 border border-emerald-500/20 rounded-xl text-xs font-semibold self-start md:self-auto">
          <TrendingUp size={16} />
          Cash Recovery: {kpis.total_credit_given > 0 
            ? ((kpis.total_amount_collected / kpis.total_credit_given) * 100).toFixed(1) 
            : '0.0'}%
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.title}
              custom={idx}
              initial="hidden"
              animate="visible"
              variants={cardVariants}
              className={`p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex items-start gap-4`}
            >
              <div className={`p-3 rounded-xl border ${card.color} shrink-0`}>
                <Icon size={22} />
              </div>
              <div className="space-y-1 truncate">
                <p className="text-xs font-semibold text-slate-400 tracking-wider uppercase">{card.title}</p>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 truncate">{card.value}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{card.desc}</p>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Charts & Debtors Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Recovery Trend Chart */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex flex-col justify-between">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Recovery & Collection History</h3>
            <p className="text-xs text-slate-400">Comparing credits issued vs repayment collections in the last 6 months</p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" className="dark:hidden" />
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" className="hidden dark:block" />
                <XAxis dataKey="displayMonth" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgba(30, 41, 59, 0.9)', 
                    borderColor: '#475569', 
                    borderRadius: '12px',
                    color: '#fff',
                    fontSize: '12px'
                  }} 
                />
                <Legend verticalAlign="top" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                <Bar name="Credits Given (₹)" dataKey="credits" fill="#5c7aff" radius={[4, 4, 0, 0]} />
                <Bar name="Collected (₹)" dataKey="payments" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Debtors List */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex flex-col">
          <div className="mb-4 shrink-0">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Top Debtors</h3>
            <p className="text-xs text-slate-400">Highest unpaid balances in active accounts</p>
          </div>
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
            {top_debtors.length > 0 ? (
              top_debtors.map((debtor, idx) => (
                <div 
                  key={debtor.mobile}
                  className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800/80 rounded-xl transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{debtor.name}</p>
                      <p className="text-xs text-slate-400 truncate">{debtor.mobile}</p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-amber-600 dark:text-amber-400 shrink-0">
                    ₹{debtor.outstanding.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              ))
            ) : (
              <div className="h-full flex items-center justify-center text-center text-xs text-slate-400 py-10">
                All customer balances are clear! 🎉
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Credit Given Trend Chart */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Accumulated Outstanding Debt</h3>
          <p className="text-xs text-slate-400">Growth trend of outstanding customer credit over recent months</p>
        </div>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorOutstanding" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2}/>
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" className="dark:hidden" />
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" className="hidden dark:block" />
              <XAxis dataKey="displayMonth" stroke="#94a3b8" fontSize={11} tickLine={false} />
              <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: 'rgba(30, 41, 59, 0.9)', 
                  borderColor: '#475569', 
                  borderRadius: '12px',
                  color: '#fff',
                  fontSize: '12px'
                }} 
              />
              <Area type="monotone" name="Outstanding Balance (₹)" dataKey="outstanding" stroke="#f59e0b" strokeWidth={2.5} fillOpacity={1} fill="url(#colorOutstanding)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

    </div>
  );
};
export default Dashboard;
