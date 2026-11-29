import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { AnalystFeedbackRecord } from '../../types';
import { Cpu, TrendingUp, Activity, ShieldCheck, ShieldAlert, ArrowRight } from 'lucide-react';

interface FeedbackImpactWidgetProps {
  records: AnalystFeedbackRecord[];
  lastUpdatedTimestamp?: number;
}

export const FeedbackImpactWidget: React.FC<FeedbackImpactWidgetProps> = ({
  records,
  lastUpdatedTimestamp,
}) => {
  const [isFlashing, setIsFlashing] = useState<boolean>(false);

  // Trigger brief highlight flash whenever a new decision is submitted
  useEffect(() => {
    if (!lastUpdatedTimestamp) return;
    setIsFlashing(true);
    const timer = setTimeout(() => setIsFlashing(false), 2400);
    return () => clearTimeout(timer);
  }, [lastUpdatedTimestamp]);

  const latestRecord = records[0];

  return (
    <motion.div
      animate={
        isFlashing
          ? {
              borderColor: ['#23232C', '#6366F1', '#23232C'],
            }
          : { borderColor: '#23232C' }
      }
      transition={{ duration: 1.5, ease: 'easeOut' }}
      className="rounded-xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-[#23232C] p-4 text-xs transition-colors shadow-xs"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Active Feedback Calibration Status */}
        <div className="space-y-1.5 flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-[#6366F1]">
              <Activity className="w-3.5 h-3.5 text-indigo-600 dark:text-[#6366F1]" />
              Active model calibration loop
            </span>
            {isFlashing && (
              <span className="px-1.5 py-0.5 rounded text-[11px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Weights updated
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-white font-heading truncate">
              {latestRecord
                ? latestRecord.appliedRuleImpact
                : 'Analyst decisions continuously calibrate precision thresholds'}
            </h4>
          </div>

          <p className="text-[11px] text-zinc-500 dark:text-[#868698] line-clamp-1">
            {latestRecord ? (
              <>
                Last review:{' '}
                <span className="text-zinc-700 dark:text-[#C0C0D4] font-medium">{latestRecord.merchantName}</span> (
                {latestRecord.decision === 'fraud' ? 'Confirmed Fraud' : 'Confirmed Legitimate'}) —
                decision feedback ingested into real-time inference graph.
              </>
            ) : (
              'Every confirmed verdict trains the Bayesian weight matrix and reduces false positives.'
            )}
          </p>
        </div>

        {/* Right: Quick Telemetry Pills */}
        <div className="flex items-center gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-zinc-200 dark:border-[#1C1C24]">
          <div className="bg-zinc-50 dark:bg-[#181820] border border-zinc-200 dark:border-[#262632] px-3 py-1.5 rounded-lg text-right shadow-xs">
            <span className="text-[11px] text-zinc-500 dark:text-[#78788C] block font-medium">Feedback loops</span>
            <span className="font-mono text-sm font-bold text-zinc-900 dark:text-white">
              {records.length + 18} today
            </span>
          </div>

          <div className="bg-zinc-50 dark:bg-[#181820] border border-zinc-200 dark:border-[#262632] px-3 py-1.5 rounded-lg text-right shadow-xs">
            <span className="text-[11px] text-zinc-500 dark:text-[#78788C] block font-medium">Model accuracy</span>
            <span className="font-mono text-sm font-bold text-[#22C55E]">
              98.4% (+0.6%)
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
