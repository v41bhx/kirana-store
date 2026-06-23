import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { Customer } from '../types';
import { useToast } from '../hooks/useToast';
import { 
  FileText, 
  ArrowDownToLine, 
  Loader2,
  Users,
  AlertCircle,
  Coins,
  CalendarDays,
  FileSpreadsheet
} from 'lucide-react';

export const Reports: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState<string | null>(null);
  
  const { showToast } = useToast();

  useEffect(() => {
    const fetchCustomers = async () => {
      try {
        const res = await api.get<Customer[]>('/customers');
        setCustomers(res.data);
      } catch (error) {
        showToast('Failed to load customer list for reports selector.', 'error');
      } finally {
        setLoading(false);
      }
    };
    fetchCustomers();
  }, []);

  const handleDownload = async (endpoint: string, format: 'pdf' | 'excel' | 'csv', reportKey: string) => {
    // Generate unique lock key e.g., "ledger_pdf"
    const lockKey = `${reportKey}_${format}`;
    setDownloading(lockKey);
    showToast(`Compiling and downloading ${format.toUpperCase()} report...`, 'info');

    try {
      const token = localStorage.getItem('token');
      const url = `${api.defaults.baseURL}${endpoint}?format=${format}`;
      
      // We can trigger browser file download directly via link with credentials
      const response = await api.get(endpoint, {
        params: { format },
        responseType: 'blob'
      });
      
      // Determine file extension
      const ext = format === 'excel' ? 'xlsx' : format;
      const contentType = 
        format === 'pdf' 
          ? 'application/pdf' 
          : format === 'excel' 
          ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' 
          : 'text/csv';

      const blob = new Blob([response.data], { type: contentType });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      
      // Get filename from response header or default
      const filename = `${reportKey}_${new Date().toISOString().split('T')[0]}.${ext}`;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
      showToast('Download complete.', 'success');
    } catch (error) {
      showToast('Failed to compile report. Verify server response.', 'error');
    } finally {
      setDownloading(null);
    }
  };

  const reportCards = [
    {
      id: 'outstanding',
      title: 'Outstanding Balances Report',
      desc: 'Lists all customers with positive outstanding credit balances, contact info, and oldest unpaid due dates.',
      icon: AlertCircle,
      color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
      endpoint: '/reports/outstanding',
      fileName: 'outstanding_balances'
    },
    {
      id: 'recovery',
      title: 'Credit Recovery History',
      desc: 'Chronological summary of customer repayment collections. Lists amounts, methods (UPI/Cash), and notes.',
      icon: Coins,
      color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
      endpoint: '/reports/recovery',
      fileName: 'credit_recovery'
    },
    {
      id: 'monthly-collection',
      title: 'Monthly Collection Rate',
      desc: 'Aggregates totals of credit given, payments collected, and percentage recovery rate grouped by month.',
      icon: CalendarDays,
      color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20',
      endpoint: '/reports/monthly-collection',
      fileName: 'monthly_collections'
    }
  ];

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          Reports & Data Center 📊
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Generate audit spreadsheets, ledger sheets, and PDF printouts.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Customer Ledger download Card */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/20 shrink-0">
                <Users size={18} />
              </div>
              <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">Customer Ledger Account</h3>
            </div>
            <p className="text-xs text-slate-400">
              Generates a full statement showing chronological credits (bills) and payments (repayments) for a single customer. Includes running outstanding balance totals.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Select Customer</label>
              <select
                disabled={loading}
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="mt-1.5 block w-full px-3.5 py-2.5 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">-- Choose Customer --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.mobile})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              {(['pdf', 'excel', 'csv'] as const).map((fmt) => {
                const cardKey = `ledger_${fmt}`;
                const isDownloading = downloading === cardKey;
                return (
                  <button
                    key={fmt}
                    disabled={!selectedCustomerId || downloading !== null}
                    onClick={() => handleDownload(`/reports/ledger/${selectedCustomerId}`, fmt, `ledger_${selectedCustomerId}`)}
                    className="flex-1 flex items-center justify-center gap-1 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-[10px] font-semibold uppercase tracking-wider transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {isDownloading ? (
                      <Loader2 size={12} className="animate-spin text-brand-500" />
                    ) : (
                      <ArrowDownToLine size={12} />
                    )}
                    {fmt}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Dynamic General Report Cards */}
        {reportCards.map((card) => {
          const Icon = card.icon;
          return (
            <div 
              key={card.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-md flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className={`p-2.5 rounded-xl border ${card.color} shrink-0`}>
                    <Icon size={18} />
                  </div>
                  <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">{card.title}</h3>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {card.desc}
                </p>
              </div>

              <div className="flex gap-2">
                {(['pdf', 'excel', 'csv'] as const).map((fmt) => {
                  const cardKey = `${card.id}_${fmt}`;
                  const isDownloading = downloading === cardKey;
                  return (
                    <button
                      key={fmt}
                      disabled={downloading !== null}
                      onClick={() => handleDownload(card.endpoint, fmt, card.fileName)}
                      className="flex-1 flex items-center justify-center gap-1 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-[10px] font-semibold uppercase tracking-wider transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {isDownloading ? (
                        <Loader2 size={12} className="animate-spin text-brand-500" />
                      ) : (
                        <ArrowDownToLine size={12} />
                      )}
                      {fmt}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

      </div>

    </div>
  );
};
export default Reports;
