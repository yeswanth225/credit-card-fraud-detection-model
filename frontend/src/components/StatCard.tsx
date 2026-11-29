import React from 'react';
import { motion } from 'motion/react';
import { CountUp } from './CountUp';
import { ArrowUpRight, ArrowDownRight, Minus, LucideIcon } from 'lucide-react';

export interface StatCardProps {
  index: number;
  title: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  subValue?: string;
  trend?: {
    direction: 'up' | 'down' | 'neutral';
    value: string;
    label: string;
    isGood: boolean;
  };
  icon?: LucideIcon;
  badge?: {
    text: string;
    color: 'green' | 'rose' | 'indigo' | 'neutral' | 'amber';
    pulse?: boolean;
  };
}

export const StatCard: React.FC<StatCardProps> = ({
  index,
  title,
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  subValue,
  trend,
  icon: Icon,
  badge,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.35,
        delay: index * 0.04,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="group relative flex flex-col justify-between rounded-xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] hover:border-zinc-300 dark:hover:border-white/[0.18] p-5 sm:p-6 transition-colors overflow-hidden shadow-xs dark:shadow-[0_6px_22px_-6px_rgba(0,0,0,0.8)]"
    >
      {/* Top row: Title and Icon/Badge */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="type-caption text-zinc-500 dark:text-[#909099]">
          {title}
        </span>
        <div className="flex items-center gap-2">
          {badge && (
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full type-micro-legal font-semibold ${
                badge.color === 'rose'
                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300 border border-rose-500/20'
                  : badge.color === 'green'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                  : badge.color === 'indigo'
                  ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20'
                  : 'bg-zinc-100 dark:bg-white/5 text-zinc-700 dark:text-white/90 border border-zinc-200 dark:border-white/10'
              }`}
            >
              {badge.pulse && (
                <span className="inline-flex rounded-full h-1.5 w-1.5 bg-current" />
              )}
              {badge.text}
            </span>
          )}

          {Icon && (
            <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.18] text-zinc-700 dark:text-white/80 flex items-center justify-center">
              <Icon className="w-4 h-4" />
            </div>
          )}
        </div>
      </div>

      {/* Metric value with count up */}
      <div className="flex items-baseline justify-between gap-2 mb-3">
        <CountUp
          end={value}
          prefix={prefix}
          suffix={suffix}
          decimals={decimals}
          className="text-[26px] sm:text-[32px] leading-[1.12] tracking-[-0.024em] font-semibold font-heading text-zinc-900 dark:text-white"
        />

        {trend && (
          <div className="flex items-center gap-1 type-fine-print">
            <span
              className={`inline-flex items-center font-semibold px-1.5 py-0.5 rounded-md ${
                trend.isGood
                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                  : 'text-rose-600 dark:text-rose-400 bg-rose-500/10'
              }`}
            >
              {trend.direction === 'up' && <ArrowUpRight className="w-3.5 h-3.5 stroke-[2.2]" />}
              {trend.direction === 'down' && <ArrowDownRight className="w-3.5 h-3.5 stroke-[2.2]" />}
              {trend.direction === 'neutral' && <Minus className="w-3.5 h-3.5 stroke-[2.2]" />}
              {trend.value}
            </span>
          </div>
        )}
      </div>

      {/* Bottom row: Subvalue and label */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-white/[0.18]">
        {subValue && (
          <span className="type-fine-print text-zinc-500 dark:text-[#909099] truncate">
            {subValue}
          </span>
        )}
        {trend && (
          <span className="text-zinc-400 dark:text-[#5E5E68] type-micro-legal font-mono ml-auto">{trend.label}</span>
        )}
      </div>
    </motion.div>
  );
};

