import React from 'react';
import { LucideIcon } from 'lucide-react';

export function KpiCard({
  label,
  value,
  sublabel,
  icon: Icon,
  accent = 'navy',
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  accent?: 'navy' | 'teal' | 'amber' | 'rose' | 'emerald';
}) {
  const accentBg: Record<string, string> = {
    navy: 'bg-[#10243A]/8 text-[#10243A]',
    teal: 'bg-[#13B8A6]/12 text-[#0F9D8D]',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    emerald: 'bg-emerald-50 text-emerald-600',
  };

  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs hover:shadow-sm transition-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#10243A]">{value}</p>
          {sublabel && <p className="mt-1 text-xs text-slate-500 truncate">{sublabel}</p>}
        </div>
        <div className={`rounded-xl p-2.5 shrink-0 ${accentBg[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
