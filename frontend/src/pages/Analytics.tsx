import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import api from '../services/api';
import { AiInsightResponse } from '../types';
import { useToast } from '../hooks/useToast';
import { 
  Sparkles, 
  Clock, 
  HelpCircle,
  TrendingUp, 
  AlertTriangle,
  Loader2,
  Brain,
  ThumbsUp,
  Coins,
  Search
} from 'lucide-react';

export const Analytics: React.FC = () => {
  const [data, setData] = useState<AiInsightResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const fetchInsights = async () => {
    try {
      const res = await api.get<AiInsightResponse>('/ai/insights');
      setData(res.data);
    } catch (error) {
      showToast('Failed to compile business behavior insights.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInsights();
  }, []);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh]">
        <Loader2 className="w-10 h-10 text-brand-500 animate-spin mb-4" />
        <p className="text-sm text-slate-400">AI Agent is compiling ledger trends and behavioral statistics...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[50vh]">
        <AlertTriangle className="w-10 h-10 text-rose-500 mb-4" />
        <p className="text-sm text-slate-400 font-semibold">Failed to process analytics. Verify database seeding.</p>
      </div>
    );
  }

  const { average_recovery_period_days, total_expected_recovery_this_month, debtor_ranking, insights } = data;

  const cardVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: { delay: i * 0.05, duration: 0.3 }
    })
  };

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          AI Business Analytics 🧠
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Personalized debtor risk auditing and collection cycle optimization.
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        
        {/* Recovery cycle */}
        <motion.div
          custom={0}
          initial="hidden"
          animate="visible"
          variants={cardVariants}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex items-start gap-4"
        >
          <div className="p-3 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 rounded-xl shrink-0">
            <Clock size={24} />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Average Recovery Cycle</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {average_recovery_period_days} Days
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Average delay between giving credit and collecting payment.
            </p>
          </div>
        </motion.div>

        {/* Expected recovery */}
        <motion.div
          custom={1}
          initial="hidden"
          animate="visible"
          variants={cardVariants}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex items-start gap-4"
        >
          <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-xl shrink-0">
            <Coins size={24} />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Expected Collections (This Month)</p>
            <h3 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              ₹{total_expected_recovery_this_month.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total volume of pending credit installments due in this calendar month.
            </p>
          </div>
        </motion.div>

      </div>

      {/* Main Analysis Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left/Middle Column: AI generated insights */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* AI insights bubble list */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md">
            <div className="flex items-center gap-2 mb-4">
              <Brain className="text-brand-500" size={20} />
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">AI Consultation Insights</h3>
            </div>
            
            <div className="space-y-4">
              {insights.map((insight, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className="flex gap-3.5 p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800/80 rounded-2xl text-xs leading-relaxed"
                >
                  <div className="w-5 h-5 rounded-full bg-brand-500 text-white flex items-center justify-center font-bold text-[10px] shrink-0">
                    {idx + 1}
                  </div>
                  <div className="text-slate-700 dark:text-slate-300">
                    {insight}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Quick FAQ / Guidelines */}
          <div className="p-5 rounded-2xl bg-slate-100/50 dark:bg-slate-900/30 border border-slate-200/50 dark:border-slate-800/50">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-3">
              <HelpCircle size={14} />
              Udhari Recovery Strategy Guidelines
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5 p-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl">
                <span className="font-semibold text-slate-800 dark:text-slate-200">1. Interval Reminders</span>
                <p className="text-slate-500 dark:text-slate-400 leading-tight">
                  Auto-reminders trigger 3 days prior to due dates. This prompts prompt UPI clearing before grocery pickup.
                </p>
              </div>
              <div className="space-y-1.5 p-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl">
                <span className="font-semibold text-slate-800 dark:text-slate-200">2. Active Risk Mitigation</span>
                <p className="text-slate-500 dark:text-slate-400 leading-tight">
                  Avoid giving credit to customers flagged as "High Risk". Enforce a cash-only policy until balances clear.
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Right Column: Debtor Ranking with Risk Categories */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Customer Risk Profiles</h3>
            <p className="text-xs text-slate-400">Classifying customers by payment delays and outstanding balances</p>
          </div>
          
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {debtor_ranking.length > 0 ? (
              debtor_ranking.map((debtor) => (
                <div 
                  key={debtor.customer_id}
                  className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800/80 rounded-xl space-y-2"
                >
                  <div className="flex justify-between items-start gap-1">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{debtor.name}</p>
                      <p className="text-[10px] text-slate-400 truncate">{debtor.mobile}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider shrink-0 border ${
                      debtor.risk_level === 'High'
                        ? 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                        : debtor.risk_level === 'Medium'
                        ? 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                        : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                    }`}>
                      {debtor.risk_level.toUpperCase()}
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[10px] text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <div>
                      <span>Oustanding:</span>
                      <p className="font-bold text-slate-700 dark:text-slate-300">₹{debtor.outstanding.toLocaleString()}</p>
                    </div>
                    <div className="text-right">
                      <span>Overdue bills:</span>
                      <p className={`font-bold ${debtor.overdue > 0 ? 'text-rose-500' : 'text-slate-700 dark:text-slate-300'}`}>
                        ₹{debtor.overdue.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="h-full flex items-center justify-center text-center text-xs text-slate-400 py-10">
                No active outstanding balances!
              </div>
            )}
          </div>
        </div>

      </div>

    </div>
  );
};
export default Analytics;
