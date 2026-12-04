import React, { useEffect, useState } from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { PageHeader } from '../components/ui/PageHeader';
import { LoadingState } from '../components/ui/States';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { formatCurrency, formatNumber } from '../lib/format';

const REPORT_TYPES = [
  'Customer Growth Report',
  'Deposit Report',
  'Transaction Report',
  'Loan Portfolio Report',
  'Loan Approval Report',
  'Insurance Portfolio Report',
  'Claims Report',
  'Risk and Compliance Report',
];

const CATEGORY_OPTIONS: Record<string, string[]> = {
  'Customer Growth Report': ['Retail', 'HNI', 'SME', 'Corporate'],
  'Deposit Report': ['Savings Account', 'Current Account', 'Fixed Deposit', 'Recurring Deposit'],
  'Transaction Report': ['Deposit', 'Withdrawal', 'NEFT', 'RTGS', 'IMPS', 'UPI', 'Card Payment'],
  'Loan Portfolio Report': ['Personal Loan', 'Home Loan', 'Vehicle Loan', 'Business Loan', 'Education Loan'],
  'Loan Approval Report': ['Personal Loan', 'Home Loan', 'Vehicle Loan', 'Business Loan', 'Education Loan'],
  'Insurance Portfolio Report': ['Life Insurance', 'Health Insurance', 'Vehicle Insurance', 'Property Insurance', 'Business Insurance'],
  'Claims Report': ['Life Insurance', 'Health Insurance', 'Vehicle Insurance', 'Property Insurance', 'Business Insurance'],
  'Risk and Compliance Report': ['Low', 'Medium', 'High', 'Critical'],
};

interface ReportResponse {
  reportType: string;
  summary: Record<string, number>;
  chartData: { name: string; value: number }[];
  columns: string[];
  rows: (string | number)[][];
}

export function ReportsPage() {
  const { toast } = useToast();

  const [reportType, setReportType] = useState(REPORT_TYPES[0]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [category, setCategory] = useState('');
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type: reportType });
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      if (category) params.set('category', category);
      const res = await apiRequest<ReportResponse>(`/api/reports?${params.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setCategory('');
  }, [reportType]);

  useEffect(() => {
    loadReport();
  }, [reportType, dateFrom, dateTo, category]);

  const handleDownloadCsv = () => {
    if (!data) return;
    const csvLines = [
      data.columns.join(','),
      ...data.rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType.toLowerCase().replace(/\s+/g, '-')}-demo.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('Report Downloaded', `${reportType} exported as CSV.`, 'success');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Executive MIS reports across customer growth, deposits, transactions, loans, insurance, claims, and compliance."
        breadcrumbs={[{ label: 'FinNova', to: '/' }, { label: 'Reports & Analytics' }]}
        actions={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-[#10243A]"
            >
              <Printer className="h-4 w-4" />
              Printable View
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-2 rounded-lg bg-[#10243A] hover:bg-[#163250] px-4 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Download CSV
            </button>
          </>
        }
      />

      {/* Report Selector & Filters */}
      <div className="no-print rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#10243A]"
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt} value={rt}>{rt}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">Category Filter</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
          >
            <option value="">All Categories</option>
            {(CATEGORY_OPTIONS[reportType] || []).map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">From Date</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold uppercase text-slate-500 mb-1">To Date</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      {loading || !data ? (
        <LoadingState label="Generating analytical report..." />
      ) : (
        <>
          {/* Summary Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {Object.entries(data.summary).map(([key, val]) => (
              <div key={key} className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 capitalize">
                    {key.replace(/([A-Z])/g, ' $1')}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#10243A]">
                    {key.toLowerCase().includes('amount') ||
                    key.toLowerCase().includes('balance') ||
                    key.toLowerCase().includes('volume') ||
                    key.toLowerCase().includes('requested') ||
                    key.toLowerCase().includes('premium') ||
                    key.toLowerCase().includes('claimed')
                      ? formatCurrency(val)
                      : formatNumber(val)}
                  </p>
                </div>
                <BarChart3 className="h-5 w-5 text-[#13B8A6]" />
              </div>
            ))}
          </div>

          {/* Interactive Chart */}
          <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#10243A] mb-4">{data.reportType} — Visual Breakdown</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#13B8A6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Report Table */}
          <div className="rounded-xl border border-slate-200/80 bg-white shadow-xs overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase text-slate-500">
                  {data.columns.map((col) => (
                    <th key={col} className="px-4 py-3">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rows.slice(0, 50).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2.5 text-slate-700">
                        {typeof cell === 'number' && cell > 500 && !String(data.columns[cIdx]).toLowerCase().includes('score')
                          ? formatCurrency(cell)
                          : String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
