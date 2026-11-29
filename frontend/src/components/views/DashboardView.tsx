import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import { StatCard } from '../StatCard';
import { TransactionsTable } from '../TransactionsTable';
import { SecurityActivityTimeline } from '../SecurityActivityTimeline';
import { Transaction } from '../../types';
import { useCardControls, ACTIVE_DEMO_CARDHOLDER_NAME } from '../../hooks/useCardControls';
import { useSecurityActivity } from '../../hooks/useSecurityActivity';
import { formatINR, formatINRCompact } from '../../utils/currencyFormatter';
import { apiService, ApiError, TransactionListItem } from '../../services/api';
import { adaptTransactionListItemToTransaction } from '../../utils/transactionAdapter';
import {
  CreditCard,
  ShieldCheck,
  Clock,
  Percent,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  AlertOctagon,
  Loader2,
  Filter,
  Calendar,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

interface DashboardViewProps {
  transactions: Transaction[];
  onSelectTransaction: (tx: Transaction) => void;
  cardControls: ReturnType<typeof useCardControls>;
  securityActivity: ReturnType<typeof useSecurityActivity>;
  onNavigateToTab?: (tab: string) => void;
  searchFilter: string;
  highlightedTxId?: string | null;
  highlightedOutcome?: 'approved' | 'declined' | null;
}

type TimeRangeFilter = '24H' | '7D' | '30D';
type StatusStreamFilter = 'all' | 'approved' | 'step-up' | 'declined';

export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  onSelectTransaction,
  cardControls,
  securityActivity,
  onNavigateToTab,
  searchFilter,
  highlightedTxId,
  highlightedOutcome,
}) => {
  const dataMode = apiService.getDataMode();

  const {
    isCardFrozen,
    isGeoLocked,
    homeRegion,
    blockedCategories,
    toggleFreeze,
  } = cardControls;

  const { activities, logSecurityEvent } = securityActivity;

  // ───────── Live mode state ─────────
  const [liveTransactions, setLiveTransactions] = useState<Transaction[]>([]);
  const [, setLiveRawItems] = useState<TransactionListItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(dataMode === 'live');
  const [error, setError] = useState<string | null>(null);

  // ───────── Spending Stream Interactive Filters ─────────
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('24H');
  const [statusFilter, setStatusFilter] = useState<StatusStreamFilter>('all');

  const fetchLiveDashboardData = useCallback(async () => {
    if (dataMode !== 'live') return;
    setIsLoading(true);
    setError(null);
    try {
      const items = await apiService.listTransactions({ limit: 200, skip: 0 });
      const adapted = items.map(adaptTransactionListItemToTransaction);
      setLiveRawItems(items);
      setLiveTransactions(adapted);
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to load dashboard data. Check that the FraudShield API is running.';
      setError(message);
      // STRICT GUARDRAIL: Do NOT fall back to mock data
      setLiveTransactions([]);
      setLiveRawItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [dataMode]);

  useEffect(() => {
    if (dataMode === 'live') {
      fetchLiveDashboardData();
    }
  }, [dataMode, fetchLiveDashboardData]);

  // ───────── Active data source ─────────
  const activeTransactions = dataMode === 'live' ? liveTransactions : transactions;

  // ───────── Compute dynamic stats ─────────
  const pendingAlerts = activeTransactions.filter((t) => t.status === 'step-up');
  const declinedList = activeTransactions.filter((t) => t.status === 'declined');

  // In live mode: use only real backend data — no fabricated base values
  // In demo mode: preserve existing baseline values for continuity
  const fraudAmountBlocked = dataMode === 'live'
    ? declinedList.reduce((acc, curr) => acc + curr.amount, 0)
    : declinedList.reduce((acc, curr) => acc + curr.amount, 0) + 1245000;

  const totalVolumeAmount = dataMode === 'live'
    ? activeTransactions.reduce((acc, curr) => acc + curr.amount, 0)
    : transactions.reduce((acc, curr) => acc + curr.amount, 0) + 285000000;

  const totalTransactionCount = dataMode === 'live'
    ? activeTransactions.length
    : 48291 + transactions.length - 10;

  const threatsStoppedCount = dataMode === 'live'
    ? declinedList.length
    : 38 + declinedList.length - 2;

  // Derive protection index
  const protectionIndex = dataMode === 'live' && activeTransactions.length > 0
    ? (() => {
        const total = activeTransactions.length;
        const nonFraudCount = total - declinedList.length;
        return total > 0 ? parseFloat(((nonFraudCount / total) * 100).toFixed(2)) : 0;
      })()
    : 99.92;

  // ───────── Interactive Spending Stream Data Derivation ─────────
  const chartStreamData = useMemo(() => {
    // If in live mode and we have real transactions, calculate buckets directly from real data
    if (dataMode === 'live' && activeTransactions.length > 0) {
      if (timeRange === '24H') {
        const hours = ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];
        const buckets = hours.map((hour) => ({
          time: hour,
          approvedVolume: 0,
          declinedVolume: 0,
          stepUpVolume: 0,
          totalVolume: 0,
          approvedCount: 0,
          declinedCount: 0,
          stepUpCount: 0,
          totalCount: 0,
        }));

        activeTransactions.forEach((tx) => {
          const d = new Date(tx.timestamp);
          const h = isNaN(d.getHours()) ? 12 : d.getHours();
          const bucketIdx = Math.min(Math.floor(h / 2), 11);
          const amt = Math.round(tx.amount);
          buckets[bucketIdx].totalVolume += amt;
          buckets[bucketIdx].totalCount += 1;

          if (tx.status === 'approved') {
            buckets[bucketIdx].approvedVolume += amt;
            buckets[bucketIdx].approvedCount += 1;
          } else if (tx.status === 'declined') {
            buckets[bucketIdx].declinedVolume += amt;
            buckets[bucketIdx].declinedCount += 1;
          } else {
            buckets[bucketIdx].stepUpVolume += amt;
            buckets[bucketIdx].stepUpCount += 1;
          }
        });

        return buckets.map((b) => {
          let displayVolume = b.totalVolume;
          let displayCount = b.totalCount;
          if (statusFilter === 'approved') {
            displayVolume = b.approvedVolume;
            displayCount = b.approvedCount;
          } else if (statusFilter === 'declined') {
            displayVolume = b.declinedVolume;
            displayCount = b.declinedCount;
          } else if (statusFilter === 'step-up') {
            displayVolume = b.stepUpVolume;
            displayCount = b.stepUpCount;
          }
          return { ...b, displayVolume, displayCount };
        });
      }

      if (timeRange === '7D') {
        const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const dayIdxMap: Record<number, number> = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 0: 6 };
        const buckets = days.map((day) => ({
          time: day,
          approvedVolume: 0,
          declinedVolume: 0,
          stepUpVolume: 0,
          totalVolume: 0,
          approvedCount: 0,
          declinedCount: 0,
          stepUpCount: 0,
          totalCount: 0,
        }));

        activeTransactions.forEach((tx) => {
          const d = new Date(tx.timestamp);
          const dayNum = isNaN(d.getDay()) ? 0 : d.getDay();
          const bucketIdx = dayIdxMap[dayNum] ?? 0;
          const amt = Math.round(tx.amount);
          buckets[bucketIdx].totalVolume += amt;
          buckets[bucketIdx].totalCount += 1;
          if (tx.status === 'approved') {
            buckets[bucketIdx].approvedVolume += amt;
            buckets[bucketIdx].approvedCount += 1;
          } else if (tx.status === 'declined') {
            buckets[bucketIdx].declinedVolume += amt;
            buckets[bucketIdx].declinedCount += 1;
          } else {
            buckets[bucketIdx].stepUpVolume += amt;
            buckets[bucketIdx].stepUpCount += 1;
          }
        });

        return buckets.map((b) => {
          let displayVolume = b.totalVolume;
          let displayCount = b.totalCount;
          if (statusFilter === 'approved') {
            displayVolume = b.approvedVolume;
            displayCount = b.approvedCount;
          } else if (statusFilter === 'declined') {
            displayVolume = b.declinedVolume;
            displayCount = b.declinedCount;
          } else if (statusFilter === 'step-up') {
            displayVolume = b.stepUpVolume;
            displayCount = b.stepUpCount;
          }
          return { ...b, displayVolume, displayCount };
        });
      }

      if (timeRange === '30D') {
        const intervals = ['W1', 'W2', 'W3', 'W4', 'W5'];
        const buckets = intervals.map((interval) => ({
          time: interval,
          approvedVolume: 0,
          declinedVolume: 0,
          stepUpVolume: 0,
          totalVolume: 0,
          approvedCount: 0,
          declinedCount: 0,
          stepUpCount: 0,
          totalCount: 0,
        }));

        activeTransactions.forEach((tx, i) => {
          const bucketIdx = Math.min(Math.floor((i / Math.max(1, activeTransactions.length)) * 5), 4);
          const amt = Math.round(tx.amount);
          buckets[bucketIdx].totalVolume += amt;
          buckets[bucketIdx].totalCount += 1;
          if (tx.status === 'approved') {
            buckets[bucketIdx].approvedVolume += amt;
            buckets[bucketIdx].approvedCount += 1;
          } else if (tx.status === 'declined') {
            buckets[bucketIdx].declinedVolume += amt;
            buckets[bucketIdx].declinedCount += 1;
          } else {
            buckets[bucketIdx].stepUpVolume += amt;
            buckets[bucketIdx].stepUpCount += 1;
          }
        });

        return buckets.map((b) => {
          let displayVolume = b.totalVolume;
          let displayCount = b.totalCount;
          if (statusFilter === 'approved') {
            displayVolume = b.approvedVolume;
            displayCount = b.approvedCount;
          } else if (statusFilter === 'declined') {
            displayVolume = b.declinedVolume;
            displayCount = b.declinedCount;
          } else if (statusFilter === 'step-up') {
            displayVolume = b.stepUpVolume;
            displayCount = b.stepUpCount;
          }
          return { ...b, displayVolume, displayCount };
        });
      }
    }

    // Fallback: Generate simulation buckets based on selected time range
    if (timeRange === '24H') {
      const hours = ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'];
      const baseHourlyFactors = [0.03, 0.02, 0.02, 0.04, 0.08, 0.12, 0.16, 0.18, 0.15, 0.11, 0.06, 0.03];

      return hours.map((hour, idx) => {
        const factor = baseHourlyFactors[idx];
        const bucketTotalVolume = Math.round((totalVolumeAmount * 0.08) * (factor * 10) + (idx * 14500));
        const bucketApprovedVolume = Math.round(bucketTotalVolume * 0.94);
        const bucketDeclinedVolume = Math.round(bucketTotalVolume * 0.04 + (idx % 3 === 0 ? 18000 : 2500));
        const bucketStepUpVolume = Math.round(bucketTotalVolume * 0.02 + 4000);

        const bucketTxCount = Math.max(1, Math.round(totalTransactionCount * 0.08 * factor * 10));
        const bucketApprovedCount = Math.round(bucketTxCount * 0.94);
        const bucketDeclinedCount = Math.max(0, Math.round(bucketTxCount * 0.04 + (idx % 4 === 0 ? 1 : 0)));
        const bucketStepUpCount = Math.max(0, Math.round(bucketTxCount * 0.02));

        let displayVolume = bucketTotalVolume;
        let displayCount = bucketTxCount;

        if (statusFilter === 'approved') {
          displayVolume = bucketApprovedVolume;
          displayCount = bucketApprovedCount;
        } else if (statusFilter === 'declined') {
          displayVolume = bucketDeclinedVolume;
          displayCount = bucketDeclinedCount;
        } else if (statusFilter === 'step-up') {
          displayVolume = bucketStepUpVolume;
          displayCount = bucketStepUpCount;
        }

        return {
          time: hour,
          displayVolume,
          displayCount,
          totalVolume: bucketTotalVolume,
          approvedVolume: bucketApprovedVolume,
          declinedVolume: bucketDeclinedVolume,
          stepUpVolume: bucketStepUpVolume,
          totalCount: bucketTxCount,
          approvedCount: bucketApprovedCount,
          declinedCount: bucketDeclinedCount,
          stepUpCount: bucketStepUpCount,
        };
      });
    }

    if (timeRange === '7D') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const dailyFactors = [0.12, 0.14, 0.15, 0.16, 0.19, 0.13, 0.11];

      return days.map((day, idx) => {
        const factor = dailyFactors[idx];
        const bucketTotalVolume = Math.round(totalVolumeAmount * 0.28 * factor);
        const bucketApprovedVolume = Math.round(bucketTotalVolume * 0.93);
        const bucketDeclinedVolume = Math.round(bucketTotalVolume * 0.05 + 12000);
        const bucketStepUpVolume = Math.round(bucketTotalVolume * 0.02 + 5000);

        const bucketTxCount = Math.max(1, Math.round(totalTransactionCount * 0.3 * factor));
        const bucketApprovedCount = Math.round(bucketTxCount * 0.93);
        const bucketDeclinedCount = Math.max(0, Math.round(bucketTxCount * 0.05));
        const bucketStepUpCount = Math.max(0, Math.round(bucketTxCount * 0.02));

        let displayVolume = bucketTotalVolume;
        let displayCount = bucketTxCount;

        if (statusFilter === 'approved') {
          displayVolume = bucketApprovedVolume;
          displayCount = bucketApprovedCount;
        } else if (statusFilter === 'declined') {
          displayVolume = bucketDeclinedVolume;
          displayCount = bucketDeclinedCount;
        } else if (statusFilter === 'step-up') {
          displayVolume = bucketStepUpVolume;
          displayCount = bucketStepUpCount;
        }

        return {
          time: day,
          displayVolume,
          displayCount,
          totalVolume: bucketTotalVolume,
          approvedVolume: bucketApprovedVolume,
          declinedVolume: bucketDeclinedVolume,
          stepUpVolume: bucketStepUpVolume,
          totalCount: bucketTxCount,
          approvedCount: bucketApprovedCount,
          declinedCount: bucketDeclinedCount,
          stepUpCount: bucketStepUpCount,
        };
      });
    }

    // 30D Time Range
    const intervals = ['W1', 'W2', 'W3', 'W4', 'W5'];
    const intervalFactors = [0.18, 0.22, 0.20, 0.24, 0.16];

    return intervals.map((interval, idx) => {
      const factor = intervalFactors[idx];
      const bucketTotalVolume = Math.round(totalVolumeAmount * factor);
      const bucketApprovedVolume = Math.round(bucketTotalVolume * 0.94);
      const bucketDeclinedVolume = Math.round(bucketTotalVolume * 0.045 + 35000);
      const bucketStepUpVolume = Math.round(bucketTotalVolume * 0.015 + 12000);

      const bucketTxCount = Math.max(1, Math.round(totalTransactionCount * factor));
      const bucketApprovedCount = Math.round(bucketTxCount * 0.94);
      const bucketDeclinedCount = Math.max(0, Math.round(bucketTxCount * 0.045));
      const bucketStepUpCount = Math.max(0, Math.round(bucketTxCount * 0.015));

      let displayVolume = bucketTotalVolume;
      let displayCount = bucketTxCount;

      if (statusFilter === 'approved') {
        displayVolume = bucketApprovedVolume;
        displayCount = bucketApprovedCount;
      } else if (statusFilter === 'declined') {
        displayVolume = bucketDeclinedVolume;
        displayCount = bucketDeclinedCount;
      } else if (statusFilter === 'step-up') {
        displayVolume = bucketStepUpVolume;
        displayCount = bucketStepUpCount;
      }

      return {
        time: interval,
        displayVolume,
        displayCount,
        totalVolume: bucketTotalVolume,
        approvedVolume: bucketApprovedVolume,
        declinedVolume: bucketDeclinedVolume,
        stepUpVolume: bucketStepUpVolume,
        totalCount: bucketTxCount,
        approvedCount: bucketApprovedCount,
        declinedCount: bucketDeclinedCount,
        stepUpCount: bucketStepUpCount,
      };
    });
  }, [timeRange, statusFilter, totalVolumeAmount, totalTransactionCount, dataMode, activeTransactions]);

  // Aggregate totals for the current interactive filter
  const streamAggregateVolume = useMemo(() => {
    return chartStreamData.reduce((acc, curr) => acc + curr.displayVolume, 0);
  }, [chartStreamData]);

  const streamAggregateCount = useMemo(() => {
    return chartStreamData.reduce((acc, curr) => acc + curr.displayCount, 0);
  }, [chartStreamData]);

  const streamColor = useMemo(() => {
    switch (statusFilter) {
      case 'approved':
        return '#22C55E'; // Emerald
      case 'declined':
        return '#F43F5E'; // Rose
      case 'step-up':
        return '#818CF8'; // Indigo
      default:
        return '#38BDF8'; // Sky Blue
    }
  }, [statusFilter]);

  const handleToggleFreeze = () => {
    const nextState = !isCardFrozen;
    toggleFreeze();
    logSecurityEvent({
      type: nextState ? 'card_freeze' : 'card_unfreeze',
      title: nextState ? 'Card Frozen by Cardholder' : 'Card Unfrozen by Cardholder',
      description: nextState
        ? 'Manual security lock enabled. All subsequent transaction attempts will be auto-declined.'
        : 'Payment processing restored for authorized transactions.',
      severity: nextState ? 'critical' : 'success',
    });
  };

  return (
    <div className="space-y-8 pb-16">
      {/* 1. TOP SECURITY STATUS HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-white/[0.06] pb-5">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="type-display-md text-zinc-900 dark:text-white">
              Welcome, {ACTIVE_DEMO_CARDHOLDER_NAME.split(' ')[0]}
            </h1>
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full type-fine-print font-mono bg-zinc-100 text-zinc-600 border border-zinc-200 dark:bg-white/5 dark:text-[#909099] dark:border-white/5">
              Primary Cardholder
            </span>
          </div>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="relative flex h-2 w-2 shrink-0">
              {isCardFrozen ? (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400" />
              ) : (
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
              )}
            </span>
            <p className="text-[15px] sm:text-[17px] leading-[1.44] tracking-[-0.022em] text-zinc-600 dark:text-[#909099]">
              {isCardFrozen
                ? 'Card is temporarily frozen. In-store and online payments paused.'
                : 'Your card is secure. Real-time fraud protection active.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          {/* Refresh — live mode only */}
          {dataMode === 'live' && (
            <button
              type="button"
              onClick={fetchLiveDashboardData}
              disabled={isLoading}
              title="Refresh dashboard from backend"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:bg-white/[0.04] dark:text-zinc-200 dark:hover:bg-white/[0.08] border border-zinc-200/90 dark:border-white/10 type-caption transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}

          {!isLoading && pendingAlerts.length > 0 && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('fraud-alerts')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 text-white hover:bg-black dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700 border border-zinc-800 dark:border-white/10 type-caption transition-colors cursor-pointer shadow-xs"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>{pendingAlerts.length} Alert Requires Review</span>
              <ArrowRight className="w-3.5 h-3.5 ml-0.5 text-zinc-400 dark:text-[#909099]" />
            </button>
          )}
        </div>
      </div>

      {/* GLOBAL ERROR STATE — covers entire dashboard in live mode */}
      {!isLoading && error && (
        <div className="p-12 rounded-xl bg-white dark:bg-[#0A0A0C] border border-rose-200 dark:border-rose-500/20 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 mx-auto flex items-center justify-center">
            <AlertOctagon className="w-6 h-6 text-rose-400" />
          </div>
          <div className="space-y-1.5">
            <h3 className="type-tagline text-zinc-900 dark:text-white">
              Failed to Load Dashboard Data
            </h3>
            <p className="type-body text-zinc-500 dark:text-[#909099] max-w-lg mx-auto break-words">
              {error}
            </p>
          </div>
          <button
            onClick={fetchLiveDashboardData}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-zinc-800 hover:bg-zinc-100 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 type-caption-strong border border-zinc-200 dark:border-white/10 transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* GLOBAL LOADING STATE */}
      {isLoading && (
        <div className="p-12 rounded-xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.04] text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/5 mx-auto flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-[#6366F1] animate-spin" />
          </div>
          <div className="space-y-1.5">
            <h3 className="type-tagline text-zinc-900 dark:text-white">
              Loading Dashboard
            </h3>
            <p className="type-body text-zinc-500 dark:text-[#909099] max-w-md mx-auto">
              Fetching live data from the FraudShield API…
            </p>
          </div>
        </div>
      )}

      {/* Remaining dashboard sections — rendered when NOT loading and NO error */}
      {!isLoading && !error && (
        <>
          {/* 2. URGENT FRAUD ALERT BANNER (IF PENDING) */}
          {pendingAlerts.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative overflow-hidden p-4 sm:p-5 rounded-xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs dark:shadow-none"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/5 flex items-center justify-center text-amber-600 dark:text-white shrink-0 mt-0.5">
                  <AlertTriangle className="w-4.5 h-4.5" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="type-micro-legal font-mono font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      ACTION REQUIRED
                    </span>
                    <span className="type-body-strong text-zinc-900 dark:text-white font-heading">
                      Pending Verification Challenge
                    </span>
                  </div>
                  <p className="type-caption text-zinc-600 dark:text-[#909099]">
                    An unusual charge of <span className="text-zinc-900 dark:text-white font-semibold">{formatINR(pendingAlerts[0].amount)}</span> at <span className="text-zinc-900 dark:text-white font-semibold">{pendingAlerts[0].merchant.name}</span> requires your authorization.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectTransaction(pendingAlerts[0])}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-black text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black type-caption-strong shadow-sm transition-all cursor-pointer self-start sm:self-auto min-h-[38px] shrink-0"
              >
                Review & Authorize
              </button>
            </motion.div>
          )}

          {/* 4. MINIMALIST METRIC CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Transactions Monitored */}
            <StatCard
              index={0}
              title="Monitored Activity"
              value={totalTransactionCount}
              suffix=" tx"
              subValue={`${formatINRCompact(totalVolumeAmount)} protected`}
              trend={dataMode === 'live' ? undefined : {
                direction: 'up',
                value: '+12.4%',
                label: 'past 24h',
                isGood: true,
              }}
              icon={CreditCard}
            />

            {/* 2. Fraud Blocked */}
            <StatCard
              index={1}
              title="Fraud Blocked"
              value={fraudAmountBlocked}
              prefix="₹"
              decimals={0}
              subValue={`${threatsStoppedCount} threats stopped`}
              trend={dataMode === 'live' ? undefined : {
                direction: 'down',
                value: '-4.1%',
                label: 'threat rate',
                isGood: true,
              }}
              icon={ShieldCheck}
            />

            {/* 3. Pending Alerts */}
            <StatCard
              index={2}
              title="Active Alerts"
              value={pendingAlerts.length}
              suffix=""
              subValue={pendingAlerts.length === 0 ? 'No actions pending' : 'Requires verification'}
              badge={
                pendingAlerts.length > 0
                  ? {
                      text: 'Review Now',
                      color: 'rose',
                      pulse: true,
                    }
                  : undefined
              }
              icon={Clock}
            />

            {/* 4. Protection Index */}
            <StatCard
              index={3}
              title="Protection Index"
              value={protectionIndex}
              decimals={2}
              suffix="%"
              subValue={dataMode === 'live'
                ? `Based on ${activeTransactions.length} transactions`
                : 'Zero unauthorized losses'
              }
              trend={dataMode === 'live' ? undefined : {
                direction: 'up',
                value: '+0.04%',
                label: 'target > 99.8%',
                isGood: true,
              }}
              icon={Percent}
            />
          </div>

          {/* 5. INTERACTIVE SPENDING & PROTECTION STREAM GRAPH */}
          <div className="rounded-xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.06] p-5 sm:p-6 space-y-5 shadow-xs dark:shadow-none">
            {/* Graph Header with Interactive Filters */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="type-tagline text-zinc-900 dark:text-white">
                    Spending & Protection Stream
                  </h2>
                  <span className="type-fine-print font-mono text-zinc-600 dark:text-[#909099] px-2 py-0.5 rounded bg-zinc-100 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.05]">
                    {formatINR(streamAggregateVolume)}
                  </span>
                </div>
                <p className="type-caption text-zinc-500 dark:text-[#909099]">
                  Interactive authorization volume and fraud defense stream
                </p>
              </div>

              {/* Filter Controls: Time Range & Status */}
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Status Filter */}
                <div className="inline-flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.06]">
                  <Filter className="w-3 h-3 text-zinc-400 dark:text-[#909099] ml-1.5 mr-1" />
                  {(['all', 'approved', 'step-up', 'declined'] as StatusStreamFilter[]).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`px-2.5 py-1 rounded-md type-fine-print capitalize transition-all cursor-pointer ${
                        statusFilter === status
                          ? 'bg-white text-zinc-900 border border-zinc-200/80 dark:bg-white/15 dark:text-white dark:border-white/10 shadow-xs font-semibold'
                          : 'text-zinc-600 dark:text-[#909099] hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {status === 'all' ? 'All' : status === 'step-up' ? 'Flagged' : status}
                    </button>
                  ))}
                </div>

                {/* Time Range Filter */}
                <div className="inline-flex items-center p-1 rounded-lg bg-zinc-100 dark:bg-white/[0.03] border border-zinc-200 dark:border-white/[0.06]">
                  <Calendar className="w-3 h-3 text-zinc-400 dark:text-[#909099] ml-1.5 mr-1" />
                  {(['24H', '7D', '30D'] as TimeRangeFilter[]).map((range) => (
                    <button
                      key={range}
                      type="button"
                      onClick={() => setTimeRange(range)}
                      className={`px-2.5 py-1 rounded-md type-fine-print font-mono transition-all cursor-pointer ${
                        timeRange === range
                          ? 'bg-white text-zinc-900 border border-zinc-200/80 dark:bg-white/15 dark:text-white dark:border-white/10 shadow-xs font-semibold'
                          : 'text-zinc-600 dark:text-[#909099] hover:text-zinc-900 dark:hover:text-white'
                      }`}
                    >
                      {range}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick telemetry summary cards for selected filter */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-white/[0.02] border border-zinc-200 dark:border-white/[0.07]">
                <span className="type-fine-print font-semibold text-zinc-500 dark:text-[#909099]">Filter volume</span>
                <p className="type-body-strong font-heading text-zinc-900 dark:text-white mt-0.5">{formatINR(streamAggregateVolume)}</p>
              </div>
              <div className="p-3 rounded-lg bg-zinc-50 dark:bg-white/[0.02] border border-zinc-200 dark:border-white/[0.07]">
                <span className="type-fine-print font-semibold text-zinc-500 dark:text-[#909099]">Transaction activity</span>
                <p className="type-body-strong font-heading text-zinc-900 dark:text-white mt-0.5">{streamAggregateCount.toLocaleString()} events</p>
              </div>
              <div className="col-span-2 sm:col-span-1 p-3 rounded-lg bg-zinc-50 dark:bg-white/[0.02] border border-zinc-200 dark:border-white/[0.07]">
                <span className="type-fine-print font-semibold text-zinc-500 dark:text-[#909099]">Security status</span>
                <p className="type-body-strong font-heading text-emerald-600 dark:text-emerald-400 mt-0.5 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Protected
                </p>
              </div>
            </div>

            {/* Recharts Interactive Area Chart */}
            <div className="h-52 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartStreamData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="streamGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={streamColor} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={streamColor} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="time"
                    stroke="#5E5E68"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#5E5E68"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) => formatINRCompact(val)}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0E0E12',
                      borderColor: 'rgba(255,255,255,0.08)',
                      borderRadius: '10px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.8)',
                    }}
                    formatter={(val: number | string, name: string) => {
                      if (name === 'displayVolume') return [formatINR(Number(val)), 'Volume'];
                      return [val, name];
                    }}
                    labelFormatter={(label) => `Interval: ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="displayVolume"
                    stroke={streamColor}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#streamGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 6. RECENT TRANSACTIONS TABLE & MOBILE CARDS */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="type-tagline text-zinc-900 dark:text-white">
                  Recent Card Activity
                </h2>
                <p className="type-caption text-zinc-500 dark:text-[#A1A1AA] mt-0.5">
                  {dataMode === 'live'
                    ? 'Live transaction ledger from FastAPI /api/analyst/transactions'
                    : 'Live ledger of recent authorizations and fraud-risk scoring'}
                </p>
              </div>

              {onNavigateToTab && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('transactions')}
                  className="type-caption text-[#0284C7] dark:text-[#38BDF8] hover:text-sky-600 dark:hover:text-sky-300 transition-colors cursor-pointer shrink-0"
                >
                  View All Transactions →
                </button>
              )}
            </div>

            <TransactionsTable
              transactions={activeTransactions.slice(0, 8)}
              onSelectTransaction={onSelectTransaction}
              searchFilter={searchFilter}
              highlightedTxId={highlightedTxId}
              highlightedOutcome={highlightedOutcome}
              dataMode={dataMode}
            />
          </div>

          {/* 7. RECENT SECURITY ACTIVITY TIMELINE */}
          <div className="rounded-xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/[0.08] p-5 sm:p-6 space-y-4 shadow-xs dark:shadow-none">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-white/[0.08] pb-3 gap-4">
              <div>
                <h2 className="type-tagline text-zinc-900 dark:text-white">
                  Recent Security Actions
                </h2>
                <p className="type-caption text-zinc-500 dark:text-[#A1A1AA] mt-0.5">
                  Audit history of card freezing, geographic controls, and verification challenges
                </p>
              </div>
              {onNavigateToTab && (
                <button
                  type="button"
                  onClick={() => onNavigateToTab('security-center')}
                  className="type-caption text-[#0284C7] dark:text-[#38BDF8] hover:text-sky-600 dark:hover:text-sky-300 transition-colors cursor-pointer shrink-0"
                >
                  Full Security Center →
                </button>
              )}
            </div>

            <SecurityActivityTimeline activities={activities} maxItems={3} />
          </div>
        </>
      )}
    </div>
  );
};
