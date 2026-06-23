import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import api from '../services/api';
import { Payment, Customer } from '../types';
import { useToast } from '../hooks/useToast';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, 
  Loader2, 
  X,
  Coins,
  Calendar,
  Sparkles,
  Info,
  DollarSign
} from 'lucide-react';

const paymentSchema = z.object({
  customer_id: z.string().min(1, 'Please select a customer'),
  amount: z.coerce.number().gt(0, 'Amount must be greater than 0'),
  payment_date: z.string().optional(),
  payment_method: z.string().regex(/^(cash|upi|card|other)$/, 'Select a valid method'),
  notes: z.string().optional(),
});

export const Payments: React.FC = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  
  const { showToast } = useToast();
  
  const { register, handleSubmit, formState: { errors, isSubmitting }, reset, watch } = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      customer_id: '',
      amount: 0,
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: 'upi',
      notes: '',
    }
  });

  const selectedCustomerId = watch('customer_id');
  const enteredAmount = watch('amount') || 0;

  const fetchData = async () => {
    try {
      const [paymentsRes, customersRes] = await Promise.all([
        api.get<Payment[]>('/payments'),
        api.get<Customer[]>('/customers')
      ]);
      setPayments(paymentsRes.data);
      setCustomers(customersRes.data);
    } catch (error) {
      showToast('Failed to load payments history.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAddClick = () => {
    reset({
      customer_id: '',
      amount: 0,
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: 'upi',
      notes: '',
    });
    setIsFormOpen(true);
  };

  const onSubmit = async (data: any) => {
    try {
      await api.post('/payments', data);
      showToast('Payment recorded. Balances automatically adjusted!', 'success');
      setIsFormOpen(false);
      fetchData();
    } catch (error: any) {
      const err = error.response?.data?.detail || 'Failed to record payment.';
      showToast(err, 'error');
    }
  };

  const getCustomerName = (customerId: string) => {
    const cust = customers.find(c => c.id === customerId);
    return cust ? cust.name : 'Unknown Customer';
  };

  const getSelectedCustomerOutstanding = () => {
    if (!selectedCustomerId) return 0;
    const cust = customers.find(c => c.id === selectedCustomerId);
    return cust ? cust.total_outstanding : 0;
  };

  const outstanding = getSelectedCustomerOutstanding();

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Payment Recoveries 🪙
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Process payments and review collection history logs.
          </p>
        </div>
        <button
          onClick={handleAddClick}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-sm font-semibold shadow-md shadow-emerald-500/15 transition-all self-start sm:self-auto"
        >
          <Plus size={16} />
          Record Repayment
        </button>
      </div>

      {/* FIFO Auto-balance Adjustment Banner */}
      <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl flex items-start gap-3">
        <Info size={20} className="text-blue-500 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <h4 className="font-bold text-blue-800 dark:text-blue-400">FIFO (First-In, First-Out) Balance Allocation</h4>
          <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
            When you register a payment, the system automatically applies the amount to settle the customer's oldest pending credit purchases first. This ensures credit ledger books remain clean and audit-ready.
          </p>
        </div>
      </div>

      {/* Historical Payments Table */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="w-8 h-8 text-brand-500 animate-spin" />
        </div>
      ) : payments.length > 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-400 font-semibold border-b border-slate-200/80 dark:border-slate-800/80">
                <tr>
                  <th className="p-4">Customer Name</th>
                  <th className="p-4">Payment Date</th>
                  <th className="p-4">Payment Method</th>
                  <th className="p-4">Notes</th>
                  <th className="p-4 text-right">Amount Settled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20 transition-colors">
                    <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">
                      {getCustomerName(p.customer_id)}
                    </td>
                    <td className="p-4 text-slate-500 dark:text-slate-400">
                      {p.payment_date}
                    </td>
                    <td className="p-4 font-semibold">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase ${
                        p.payment_method === 'upi'
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/10'
                          : p.payment_method === 'cash'
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/10'
                          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/10'
                      }`}>
                        {p.payment_method}
                      </span>
                    </td>
                    <td className="p-4 text-slate-500 dark:text-slate-400 font-medium">
                      {p.notes || '-'}
                    </td>
                    <td className="p-4 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      +₹{p.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="text-center py-20 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <p className="text-slate-400 text-sm">No payment records found.</p>
        </div>
      )}

      {/* RECORD PAYMENT MODAL */}
      <AnimatePresence>
        {isFormOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-bold text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Coins size={18} className="text-emerald-500" />
                  Record Customer Repayment
                </h3>
                <button 
                  onClick={() => setIsFormOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Select Customer</label>
                  <div className="mt-1 relative">
                    <select
                      {...register('customer_id')}
                      className="block w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    >
                      <option value="">-- Choose Customer --</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Outstanding: ₹{c.total_outstanding.toLocaleString()})
                        </option>
                      ))}
                    </select>
                    {errors.customer_id && <p className="mt-1 text-xs text-rose-500">{errors.customer_id.message as string}</p>}
                  </div>
                </div>

                {/* Show outstanding if customer selected */}
                {selectedCustomerId && (
                  <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800 flex justify-between text-xs items-center">
                    <span className="font-medium text-slate-400">Current Outstanding:</span>
                    <span className="font-bold text-amber-600 dark:text-amber-400">
                      ₹{outstanding.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Repayment Amount (₹)</label>
                  <input
                    {...register('amount')}
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  {errors.amount && <p className="mt-1 text-xs text-rose-500">{errors.amount.message as string}</p>}
                </div>

                {/* Real-time FIFO allocation preview */}
                {selectedCustomerId && enteredAmount > 0 && (
                  <div className="p-3.5 bg-emerald-500/5 border border-emerald-500/15 rounded-xl text-xs space-y-1">
                    <h5 className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Sparkles size={12} />
                      Repayment Allocation Preview
                    </h5>
                    <p className="text-slate-500 dark:text-slate-400 leading-tight">
                      This ₹{enteredAmount} payment will reduce the customer's total outstanding balance to <span className="font-bold text-slate-700 dark:text-slate-200">₹{Math.max(0, outstanding - enteredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span> starting with their oldest bills.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Payment Method</label>
                  <div className="mt-1 flex gap-2">
                    {['upi', 'cash', 'card', 'other'].map((method) => (
                      <label 
                        key={method}
                        className={`flex-1 text-center py-2.5 rounded-xl border text-xs font-semibold uppercase cursor-pointer select-none transition-all ${
                          watch('payment_method') === method
                            ? 'bg-emerald-500 border-transparent text-white shadow-md shadow-emerald-500/15'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100'
                        }`}
                      >
                        <input
                          {...register('payment_method')}
                          type="radio"
                          value={method}
                          className="sr-only"
                        />
                        {method}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Calendar size={12} />
                    Payment Date
                  </label>
                  <input
                    {...register('payment_date')}
                    type="date"
                    className="mt-1 block w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Transaction Note (Optional)</label>
                  <input
                    {...register('notes')}
                    type="text"
                    placeholder="e.g. GPay ref: 9482759, cash in till"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div className="flex gap-3 justify-end pt-3">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex items-center gap-1.5 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-500/10"
                  >
                    {isSubmitting ? <Loader2 size={12} className="animate-spin" /> : 'Log Payment'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
export default Payments;
