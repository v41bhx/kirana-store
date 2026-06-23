import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import api from '../services/api';
import { CreditTransaction, Customer } from '../types';
import { useToast } from '../hooks/useToast';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, 
  Trash2, 
  Check, 
  Loader2, 
  X,
  CreditCard,
  User,
  Calendar,
  AlertCircle
} from 'lucide-react';

const creditSchema = z.object({
  customer_id: z.string().min(1, 'Please select a customer'),
  amount: z.coerce.number().gt(0, 'Amount must be greater than 0'),
  description: z.string().optional(),
  date_given: z.string().optional(),
  due_date: z.string().min(1, 'Due date is required'),
});

export const Credits: React.FC = () => {
  const [credits, setCredits] = useState<CreditTransaction[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  
  const { showToast } = useToast();
  
  const { register, handleSubmit, formState: { errors, isSubmitting }, reset } = useForm({
    resolver: zodResolver(creditSchema),
    defaultValues: {
      customer_id: '',
      amount: 0,
      description: '',
      date_given: new Date().toISOString().split('T')[0],
      due_date: '',
    }
  });

  const fetchData = async () => {
    try {
      const [creditsRes, customersRes] = await Promise.all([
        api.get<CreditTransaction[]>('/credits'),
        api.get<Customer[]>('/customers')
      ]);
      setCredits(creditsRes.data);
      setCustomers(customersRes.data);
    } catch (error) {
      showToast('Failed to load transaction ledger.', 'error');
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
      description: '',
      date_given: new Date().toISOString().split('T')[0],
      due_date: '',
    });
    setIsFormOpen(true);
  };

  const onSubmit = async (data: any) => {
    try {
      await api.post('/credits', data);
      showToast('Credit purchase logged successfully.', 'success');
      setIsFormOpen(false);
      fetchData();
    } catch (error: any) {
      const err = error.response?.data?.detail || 'Failed to record credit entry.';
      showToast(err, 'error');
    }
  };

  const handleMarkPaid = async (id: string) => {
    if (!window.confirm('Mark this transaction as fully paid? Outstanding balance will be cleared.')) {
      return;
    }
    try {
      await api.post(`/credits/${id}/mark-paid`);
      showToast('Credit cleared. Status marked as Paid.', 'success');
      fetchData();
    } catch (error) {
      showToast('Failed to settle credit.', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this credit entry? (Outstanding balance totals will change).')) {
      return;
    }
    try {
      await api.delete(`/credits/${id}`);
      showToast('Transaction deleted.', 'success');
      fetchData();
    } catch (error) {
      showToast('Failed to delete transaction.', 'error');
    }
  };

  const getCustomerName = (customerId: string) => {
    const cust = customers.find(c => c.id === customerId);
    return cust ? cust.name : 'Unknown Customer';
  };

  const filteredCredits = credits.filter(c => {
    if (statusFilter === 'all') return true;
    return c.status === statusFilter;
  });

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Credit Book (Udhari) 💳
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Log raw credit transactions, view schedules, and mark settled.
          </p>
        </div>
        <button
          onClick={handleAddClick}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-sm font-semibold shadow-md shadow-brand-500/15 transition-all self-start sm:self-auto"
        >
          <Plus size={16} />
          Add Credit Entry
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex gap-2 p-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-xl self-start w-fit">
        {['all', 'pending', 'partially_paid', 'paid'].map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wide transition-all ${
              statusFilter === status 
                ? 'bg-brand-500 text-white shadow-md shadow-brand-500/10' 
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {status.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Credit Log Grid/Table */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="w-8 h-8 text-brand-500 animate-spin" />
        </div>
      ) : filteredCredits.length > 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-400 font-semibold border-b border-slate-200/80 dark:border-slate-800/80">
                <tr>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">Date Issued</th>
                  <th className="p-4">Due Date</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Outstanding (Total)</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCredits.map((cr) => {
                  const isOverdue = cr.status !== 'paid' && new Date(cr.due_date) < new Date();
                  return (
                    <tr key={cr.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20 transition-colors">
                      <td className="p-4 font-semibold text-slate-800 dark:text-slate-200">
                        {getCustomerName(cr.customer_id)}
                      </td>
                      <td className="p-4 text-slate-500 dark:text-slate-400 font-medium">
                        {cr.description}
                      </td>
                      <td className="p-4 text-slate-500 dark:text-slate-400">
                        {cr.date_given}
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1 font-medium ${isOverdue ? 'text-rose-500 font-bold' : 'text-slate-600 dark:text-slate-400'}`}>
                          {cr.due_date}
                          {isOverdue && <AlertCircle size={12} className="text-rose-500 animate-pulse" />}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          cr.status === 'paid'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/10'
                            : cr.status === 'partially_paid'
                            ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/10'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/10'
                        }`}>
                          {cr.status.replace('_', ' ').toUpperCase()}
                        </span>
                      </td>
                      <td className="p-4 text-right font-bold text-slate-800 dark:text-slate-200">
                        ₹{cr.outstanding_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        <span className="block text-[10px] text-slate-400 font-normal">
                          of ₹{cr.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-2">
                          {cr.status !== 'paid' && (
                            <button
                              onClick={() => handleMarkPaid(cr.id)}
                              className="p-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-lg transition-colors"
                              title="Mark as Settled"
                            >
                              <Check size={14} />
                            </button>
                          )}
                          <button
                            onClick={() => handleDelete(cr.id)}
                            className="p-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-lg transition-colors"
                            title="Delete Entry"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="text-center py-20 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <p className="text-slate-400 text-sm">No credit entries recorded in this category.</p>
        </div>
      )}

      {/* RECORD CREDIT ENTRY MODAL */}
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
                  <CreditCard size={18} className="text-brand-500" />
                  Record Customer Credit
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
                          {c.name} ({c.mobile})
                        </option>
                      ))}
                    </select>
                    {errors.customer_id && <p className="mt-1 text-xs text-rose-500">{errors.customer_id.message as string}</p>}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Credit Amount (₹)</label>
                  <input
                    {...register('amount')}
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  {errors.amount && <p className="mt-1 text-xs text-rose-500">{errors.amount.message as string}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Purchase Description (Optional)</label>
                  <input
                    {...register('description')}
                    type="text"
                    placeholder="e.g. Rice bags, cooking oil"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Calendar size={12} />
                      Date Given
                    </label>
                    <input
                      {...register('date_given')}
                      type="date"
                      className="mt-1 block w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <Calendar size={12} className="text-amber-500" />
                      Due Date
                    </label>
                    <input
                      {...register('due_date')}
                      type="date"
                      className="mt-1 block w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                    />
                    {errors.due_date && <p className="mt-1 text-xs text-rose-500">{errors.due_date.message as string}</p>}
                  </div>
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
                    className="flex items-center gap-1.5 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/10"
                  >
                    {isSubmitting ? <Loader2 size={12} className="animate-spin" /> : 'Log Purchase'}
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
export default Credits;
