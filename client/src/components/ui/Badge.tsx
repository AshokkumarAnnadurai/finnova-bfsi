import React from 'react';

const TONE_MAP: Record<string, string> = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-sky-50 text-sky-700 border-sky-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function statusToTone(status: string): keyof typeof TONE_MAP {
  const s = status.toLowerCase();
  if (['active', 'verified', 'successful', 'approved', 'disbursed', 'completed', 'settled', 'resolved', 'low', 'eligible'].includes(s)) {
    return 'success';
  }
  if (['pending', 'under review', 'document verification', 'pending renewal', 'scheduled', 'assessment', 'under verification', 'under investigation', 'medium', 'conditional', 'documents pending'].includes(s)) {
    return 'warning';
  }
  if (['rejected', 'failed', 'expired', 'frozen', 'critical', 'high', 'escalated', 'ineligible', 'overdue', 'inactive', 'cancelled'].includes(s)) {
    return 'danger';
  }
  if (['submitted', 'registered', 'open', 'dormant'].includes(s)) {
    return 'info';
  }
  return 'neutral';
}

export function Badge({
  label,
  tone,
  className = '',
}: {
  label: string;
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'teal' | 'neutral';
  className?: string;
}) {
  const resolved = tone || statusToTone(label);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_MAP[resolved]} ${className}`}
    >
      {label}
    </span>
  );
}
