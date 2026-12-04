import React from 'react';
import { LucideIcon } from 'lucide-react';

export function KpiCard({
  label,
  value,
  sublabel,
  delta,
  deltaTone = 'neutral',
  icon: Icon,
  accent = 'navy',
  onClick,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  icon: LucideIcon;
  accent?: 'navy' | 'teal' | 'amber' | 'rose' | 'emerald';
  onClick?: () => void;
}) {
  const accentBg: Record<string, string> = {
    navy: 'bg-[#10243A]/8 text-[#10243A]',
    teal: 'bg-[#13B8A6]/12 text-[#0F9D8D]',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    emerald: 'bg-emerald-50 text-emerald-600',
  };

  const deltaStyle =
    deltaTone === 'positive'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : deltaTone === 'negative'
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : 'bg-slate-100 text-slate-600 border-slate-200';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      className={`rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs transition-all ${
        onClick ? 'cursor-pointer hover:shadow-md hover:border-[#13B8A6]/50' : 'hover:shadow-sm'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-500 truncate">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#10243A]">{value}</p>
          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
            {delta && (
              <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${deltaStyle}`}>
                {delta}
              </span>
            )}
            {sublabel && <p className="text-[11px] text-slate-500 truncate">{sublabel}</p>}
          </div>
        </div>
        <div className={`rounded-xl p-2.5 shrink-0 ${accentBg[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
