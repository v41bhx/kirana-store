import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import api from '../services/api';
import { Customer, CustomerDetail } from '../types';
import { useToast } from '../hooks/useToast';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, 
  Search, 
  Edit2, 
  Trash2, 
  FileText, 
  Loader2, 
  Send,
  MessageSquare,
  Sparkles,
  UserPlus,
  X,
  Phone,
  SendHorizontal,
  MapPin,
  FileBadge
} from 'lucide-react';

const customerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  mobile: z.string().regex(/^\+?[1-9]\d{1,14}$/, 'Invalid mobile format (must be numeric digits, e.g. 9812345678)'),
  telegram_id: z.string().optional().or(z.literal('')),
  address: z.string().optional(),
  notes: z.string().optional(),
});

export const Customers: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  
  // Modals state
  const [activeCustomer, setActiveCustomer] = useState<CustomerDetail | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  
  // AI Preview State
  const [aiLanguage, setAiLanguage] = useState<'en' | 'hi' | 'mr'>('en');
  const [aiPreview, setAiPreview] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  
  const { showToast } = useToast();

  const { register, handleSubmit, formState: { errors, isSubmitting }, reset, setValue } = useForm({
    resolver: zodResolver(customerSchema),
  });

  const fetchCustomers = async () => {
    try {
      const res = await api.get<Customer[]>('/customers', {
        params: { search: search || undefined }
      });
      setCustomers(res.data);
    } catch (error) {
      showToast('Failed to load customers.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers();
  }, [search]);

  // Open modal to add customer
  const handleAddClick = () => {
    setEditingCustomer(null);
    reset({
      name: '',
      mobile: '',
      telegram_id: '',
      address: '',
      notes: '',
    });
    setIsFormOpen(true);
  };

  // Open modal to edit customer
  const handleEditClick = (cust: Customer) => {
    setEditingCustomer(cust);
    setValue('name', cust.name);
    setValue('mobile', cust.mobile);
    setValue('telegram_id', cust.telegram_id || '');
    setValue('address', cust.address || '');
    setValue('notes', cust.notes || '');
    setIsFormOpen(true);
  };

  // Process Add/Edit form submission
  const onSubmit = async (data: any) => {
    try {
      // Map empty telegram string to null
      const payload = {
        ...data,
        telegram_id: data.telegram_id.trim() === '' ? null : data.telegram_id,
      };

      if (editingCustomer) {
        await api.put(`/customers/${editingCustomer.id}`, payload);
        showToast('Customer profile updated.', 'success');
      } else {
        await api.post('/customers', payload);
        showToast('Customer registered successfully.', 'success');
      }
      setIsFormOpen(false);
      reset();
      fetchCustomers();
    } catch (error: any) {
      const err = error.response?.data?.detail || 'Failed to save customer data.';
      showToast(err, 'error');
    }
  };

  // Delete customer profile
  const handleDeleteClick = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete customer '${name}'? This will delete all their transaction records.`)) {
      return;
    }
    try {
      await api.delete(`/customers/${id}`);
      showToast('Customer account deleted.', 'success');
      fetchCustomers();
    } catch (error) {
      showToast('Failed to delete customer.', 'error');
    }
  };

  // Open ledger panel and retrieve logs/credits/payments
  const handleLedgerClick = async (id: string) => {
    try {
      const res = await api.get<CustomerDetail>(`/customers/${id}`);
      setActiveCustomer(res.data);
      // Automatically generate English preview
      generateAiReminderPreview(id, 'en');
    } catch (error) {
      showToast('Failed to load customer ledger.', 'error');
    }
  };

  // AI Reminder generator preview
  const generateAiReminderPreview = async (cust_id: string, lang: 'en' | 'hi' | 'mr') => {
    setAiLanguage(lang);
    setGeneratingAi(true);
    setAiPreview('');
    try {
      const res = await api.post('/ai/preview-reminder', {
        customer_id: cust_id,
        language: lang
      });
      setAiPreview(res.data.message);
    } catch (error) {
      showToast('AI generator error. Using static offline fallback.', 'error');
    } finally {
      setGeneratingAi(false);
    }
  };

  // Dispatch manual Telegram notification
  const handleSendTelegram = async () => {
    if (!activeCustomer || !aiPreview) return;
    setSendingTelegram(true);
    try {
      await api.post('/telegram/send-manual', {
        customer_id: activeCustomer.id,
        message: aiPreview
      });
      showToast('Payment reminder dispatched via Telegram!', 'success');
      // Reload ledger to view new log item
      handleLedgerClick(activeCustomer.id);
    } catch (error: any) {
      const detail = error.response?.data?.detail || 'Failed to send Telegram message.';
      showToast(detail, 'error');
    } finally {
      setSendingTelegram(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            Customers Ledger Directory 👥
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Create profiles, look up ledgers, or dispatch reminders.
          </p>
        </div>
        <button
          onClick={handleAddClick}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-sm font-semibold shadow-md shadow-brand-500/15 transition-all self-start sm:self-auto"
        >
          <Plus size={16} />
          Add Customer
        </button>
      </div>

      {/* Search Filter Toolbar */}
      <div className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 rounded-2xl px-4 py-3 shadow-sm max-w-md">
        <Search className="text-slate-400 shrink-0" size={18} />
        <input
          type="text"
          placeholder="Search by name, mobile, or location..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-transparent text-sm focus:outline-none placeholder-slate-400 text-slate-700 dark:text-slate-200"
        />
      </div>

      {/* Customer Grid */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader2 className="w-8 h-8 text-brand-500 animate-spin" />
        </div>
      ) : customers.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {customers.map((cust) => (
            <motion.div
              key={cust.id}
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className="font-bold text-base text-slate-800 dark:text-slate-200">{cust.name}</h3>
                    <p className="text-xs text-slate-400 font-semibold">{cust.mobile}</p>
                  </div>
                  {cust.total_outstanding > 0 ? (
                    <span className="px-3 py-1 bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 rounded-full text-xs font-bold">
                      ₹{cust.total_outstanding.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  ) : (
                    <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-full text-xs font-bold">
                      Settled
                    </span>
                  )}
                </div>
                
                <div className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                  {cust.telegram_id ? (
                    <p className="flex items-center gap-1.5 font-medium text-brand-500 dark:text-brand-400">
                      <Send size={12} />
                      TG Chat ID: {cust.telegram_id}
                    </p>
                  ) : (
                    <p className="text-slate-400 italic">Telegram Bot not configured</p>
                  )}
                  {cust.address && (
                    <p className="flex items-start gap-1.5">
                      <span className="font-semibold shrink-0">Addr:</span>
                      <span className="truncate">{cust.address}</span>
                    </p>
                  )}
                  {cust.notes && (
                    <p className="flex items-start gap-1.5">
                      <span className="font-semibold shrink-0">Note:</span>
                      <span className="truncate">{cust.notes}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-2 border-t border-slate-100 dark:border-slate-800/80 mt-5 pt-4">
                <button
                  onClick={() => handleLedgerClick(cust.id)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700/80 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <FileText size={14} />
                  Ledger
                </button>
                <button
                  onClick={() => handleEditClick(cust)}
                  className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700/80 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                  title="Edit Profile"
                >
                  <Edit2 size={14} />
                </button>
                <button
                  onClick={() => handleDeleteClick(cust.id, cust.name)}
                  className="p-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-xl transition-colors"
                  title="Delete Customer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
          <p className="text-slate-400 text-sm">No customers matching query found.</p>
        </div>
      )}

      {/* ADD/EDIT FORM MODAL */}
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
                  <UserPlus size={18} className="text-brand-500" />
                  {editingCustomer ? 'Edit Customer Profile' : 'Add New Customer'}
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
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Customer Name</label>
                  <input
                    {...register('name')}
                    type="text"
                    placeholder="e.g. Ramesh Ji"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  {errors.name && <p className="mt-1 text-xs text-rose-500">{errors.name.message as string}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Mobile Number</label>
                  <input
                    {...register('mobile')}
                    type="text"
                    placeholder="e.g. 9876543210"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  {errors.mobile && <p className="mt-1 text-xs text-rose-500">{errors.mobile.message as string}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Telegram Chat ID (Optional)</label>
                  <input
                    {...register('telegram_id')}
                    type="text"
                    placeholder="e.g. 581932952"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  {errors.telegram_id && <p className="mt-1 text-xs text-rose-500">{errors.telegram_id.message as string}</p>}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Home/Store Address</label>
                  <input
                    {...register('address')}
                    type="text"
                    placeholder="e.g. Flat 302, Sector 15"
                    className="mt-1 block w-full px-3.5 py-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Notes / Reminders Hint</label>
                  <textarea
                    {...register('notes')}
                    rows={2}
                    placeholder="e.g. Prefers Marathi. Prefers UPI payment."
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
                    className="flex items-center gap-1.5 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/10"
                  >
                    {isSubmitting ? <Loader2 size={12} className="animate-spin" /> : 'Save Profile'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DETAIL LEDGER PANEL DRAWER */}
      <AnimatePresence>
        {activeCustomer && (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 w-full max-w-2xl h-full shadow-2xl flex flex-col justify-between overflow-hidden"
            >
              
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <FileBadge size={20} className="text-brand-500" />
                    Ledger: {activeCustomer.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">Summary sheet, logs, and manual reminder previews</p>
                </div>
                <button 
                  onClick={() => setActiveCustomer(null)}
                  className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Drawer Body - Scrollable */}
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                
                {/* Meta details */}
                <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-950 p-4 border border-slate-100 dark:border-slate-800 rounded-xl text-xs">
                  <div>
                    <span className="font-semibold text-slate-400">Mobile:</span>
                    <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 flex items-center gap-1">
                      <Phone size={12} />
                      {activeCustomer.mobile}
                    </p>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-400">Outstanding balance:</span>
                    <p className="font-bold text-sm text-amber-600 dark:text-amber-400 mt-0.5">
                      ₹{activeCustomer.total_outstanding.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>

                {/* AI Reminder panel */}
                {activeCustomer.total_outstanding > 0 && (
                  <div className="p-5 border border-brand-500/20 bg-brand-500/5 rounded-2xl space-y-4">
                    <div className="flex justify-between items-center gap-2">
                      <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Sparkles size={16} className="text-brand-500" />
                        AI Reminder Agent
                      </h4>
                      
                      {/* Language Selection */}
                      <div className="flex gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 rounded-lg text-xs">
                        {(['en', 'hi', 'mr'] as const).map((lang) => (
                          <button
                            key={lang}
                            onClick={() => generateAiReminderPreview(activeCustomer.id, lang)}
                            className={`px-2 py-1 rounded font-semibold transition-all ${
                              aiLanguage === lang 
                                ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-sm' 
                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            {lang === 'en' ? 'EN' : lang === 'hi' ? 'HI' : 'MR'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Preview box */}
                    <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs leading-relaxed text-slate-700 dark:text-slate-200 select-all min-h-[80px] flex items-center justify-center">
                      {generatingAi ? (
                        <div className="flex items-center gap-2 text-slate-400">
                          <Loader2 size={14} className="animate-spin text-brand-500" />
                          Generating friendly personalized reminder...
                        </div>
                      ) : (
                        <pre className="font-sans whitespace-pre-wrap">{aiPreview}</pre>
                      )}
                    </div>

                    {/* Send Telegram Button */}
                    <button
                      onClick={handleSendTelegram}
                      disabled={!activeCustomer.telegram_id || generatingAi || sendingTelegram || !aiPreview}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold shadow-md shadow-brand-500/10 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                    >
                      {sendingTelegram ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <SendHorizontal size={14} />
                      )}
                      {activeCustomer.telegram_id 
                        ? 'Dispatch reminder to Customer Telegram Chat' 
                        : 'Cannot Send (No Telegram chat ID set)'}
                    </button>
                  </div>
                )}

                {/* Open Credit Ledger */}
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Unsettled Credit Purchases</h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="min-w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="p-3">Date</th>
                          <th className="p-3">Description</th>
                          <th className="p-3">Due Date</th>
                          <th className="p-3 text-right">Outstanding (Original)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {activeCustomer.credits.length > 0 ? (
                          activeCustomer.credits.map((cr) => (
                            <tr key={cr.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20">
                              <td className="p-3 font-medium">{cr.date_given}</td>
                              <td className="p-3 text-slate-500 dark:text-slate-400">{cr.description}</td>
                              <td className="p-3">
                                <span className={
                                  cr.status !== 'paid' && new Date(cr.due_date) < new Date()
                                    ? 'text-rose-500 font-semibold'
                                    : ''
                                }>
                                  {cr.due_date}
                                </span>
                              </td>
                              <td className="p-3 text-right font-bold text-slate-700 dark:text-slate-300">
                                ₹{cr.outstanding_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                <span className="block text-[10px] text-slate-400 font-normal">
                                  of ₹{cr.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                </span>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} className="p-3 text-center text-slate-400 italic">No credit history.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Repayments History */}
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Repayment Payments Collected</h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="min-w-full text-xs text-left">
                      <thead className="bg-slate-50 dark:bg-slate-950 text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="p-3">Date</th>
                          <th className="p-3">Method</th>
                          <th className="p-3">Notes</th>
                          <th className="p-3 text-right">Amount Received</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {activeCustomer.payments.length > 0 ? (
                          activeCustomer.payments.map((p) => (
                            <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-950/20">
                              <td className="p-3 font-medium">{p.payment_date}</td>
                              <td className="p-3 uppercase font-semibold text-emerald-600 dark:text-emerald-400">{p.payment_method}</td>
                              <td className="p-3 text-slate-500 dark:text-slate-400">{p.notes || '-'}</td>
                              <td className="p-3 text-right font-bold text-emerald-600 dark:text-emerald-400">
                                ₹{p.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan={4} className="p-3 text-center text-slate-400 italic">No repayments recorded.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Message Logs */}
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Telegram Bot Reminder History</h4>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {activeCustomer.telegram_logs.length > 0 ? (
                      activeCustomer.telegram_logs.map((log) => (
                        <div 
                          key={log.id}
                          className={`p-3 rounded-xl border text-[11px] leading-relaxed space-y-1.5 ${
                            log.status === 'success'
                              ? 'bg-slate-50 dark:bg-slate-950/30 border-slate-200 dark:border-slate-800'
                              : 'bg-rose-500/5 border-rose-500/15'
                          }`}
                        >
                          <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                            <span>{new Date(log.sent_at).toLocaleString()}</span>
                            <span className={log.status === 'success' ? 'text-emerald-500' : 'text-rose-500'}>
                              {log.status.toUpperCase()}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 font-mono whitespace-pre-wrap">{log.message}</p>
                          {log.error_message && (
                            <p className="text-[10px] text-rose-500 font-semibold bg-rose-500/5 p-1.5 rounded-lg border border-rose-500/10">
                              Error: {log.error_message}
                            </p>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400 italic">No message logs found.</p>
                    )}
                  </div>
                </div>

              </div>

              {/* Drawer Footer */}
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex justify-end shrink-0">
                <button
                  onClick={() => setActiveCustomer(null)}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-colors"
                >
                  Close Ledger
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
export default Customers;
