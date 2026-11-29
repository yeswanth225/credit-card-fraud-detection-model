import React from 'react';
import { Layers, Laptop, MapPin, Clock, MousePointerClick } from 'lucide-react';
import { CorroborationSignal } from '../types';

interface CorroborationBreakdownProps {
  signals: CorroborationSignal[];
}

export const CorroborationBreakdown: React.FC<CorroborationBreakdownProps> = ({ signals }) => {
  const getSignalIcon = (name: string) => {
    if (name.includes('Device')) return <Laptop className="w-3.5 h-3.5 text-zinc-700 dark:text-white" />;
    if (name.includes('Location')) return <MapPin className="w-3.5 h-3.5 text-zinc-700 dark:text-white" />;
    if (name.includes('Time')) return <Clock className="w-3.5 h-3.5 text-zinc-700 dark:text-white" />;
    return <MousePointerClick className="w-3.5 h-3.5 text-zinc-700 dark:text-white" />;
  };

  const getScoreBadge = (score: number) => {
    if (score >= 70) return 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
    if (score >= 35) return 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20';
    return 'text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/20';
  };

  return (
    <div className="rounded-2xl bg-zinc-50 dark:bg-[#0E0E12] border border-zinc-200 dark:border-white/[0.13] p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-200 dark:border-white/[0.13] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-zinc-200/70 dark:bg-white/5 border border-zinc-300/60 dark:border-white/[0.12] flex items-center justify-center text-zinc-900 dark:text-white">
            <Layers className="w-4 h-4 text-zinc-900 dark:text-white" />
          </div>
          <div>
            <h3 className="type-body-strong font-heading text-zinc-900 dark:text-white">
              Corroboration Signal Breakdown
            </h3>
            <p className="type-fine-print text-zinc-500 dark:text-[#909099] mt-0.5">
              Confidence weights for identity and session corroboration
            </p>
          </div>
        </div>

        <span className="type-fine-print font-mono text-zinc-500 dark:text-[#909099] bg-zinc-200/70 dark:bg-white/5 px-2 py-0.5 rounded-lg border border-zinc-300/60 dark:border-white/[0.12]">
          4 Sub-Gauges
        </span>
      </div>

      {/* Signals List with Concise Numeric Indications */}
      <div className="space-y-2.5">
        {signals.map((signal) => {
          const badgeStyle = getScoreBadge(signal.score);
          const icon = getSignalIcon(signal.name);

          return (
            <div
              key={signal.id}
              className="p-3 rounded-xl bg-white dark:bg-white/[0.02] border border-zinc-200 dark:border-white/[0.13] flex items-center justify-between gap-3 hover:bg-zinc-100/70 dark:hover:bg-white/[0.04] transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.12] flex items-center justify-center shrink-0">
                  {icon}
                </div>
                <div className="min-w-0">
                  <span className="type-caption-strong text-zinc-900 dark:text-white font-heading truncate block">
                    {signal.name}
                  </span>
                  <p className="type-fine-print text-zinc-500 dark:text-[#909099] truncate">
                    {signal.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="type-micro-legal font-mono px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-white/5 text-zinc-600 dark:text-[#909099] border border-zinc-200 dark:border-white/[0.12]">
                  Weight {signal.weight}
                </span>
                <span className={`type-fine-print font-mono font-semibold px-2 py-0.5 rounded-lg border ${badgeStyle}`}>
                  {signal.score} / 100
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
