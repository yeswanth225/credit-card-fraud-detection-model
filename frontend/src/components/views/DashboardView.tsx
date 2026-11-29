import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion } from 'motion/react';
import { StatCard } from '../StatCard';
import { ChartBarInteractive, FraudChartPoint } from '../ChartBarInteractive';
import { ChartPieDonutText } from '../ChartPieDonutText';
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
} from 'lucide-react';

interface DashboardViewProps {
  transactions: Transaction[];
  onSelectTransaction: (tx: Transaction) => void;
  cardControls: ReturnType<typeof useCardControls>;
  securityActivity: ReturnType<typeof useSecurityActivity>;
  onNavigateToTab?: (tab: string) => void;
  searchFilter: string;
  highlightedTxId?: string | null;
  highlightedOutcome?: 'approved' | 'declined' | null;
  resolvedStatusOverrides?: Record<string, 'approved' | 'declined'>;
}


export const DashboardView: React.FC<DashboardViewProps> = ({
  transactions,
  onSelectTransaction,
  cardControls,
  securityActivity,
  onNavigateToTab,
  searchFilter,
  highlightedTxId,
  highlightedOutcome,
  resolvedStatusOverrides = {},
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

  const fetchLiveDashboardData = useCallback(async () => {
    if (dataMode !== 'live') return;
    setIsLoading(true);
    setError(null);
    try {
      const items = await apiService.listTransactions({ limit: 2000, skip: 0 });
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
  const activeTransactions = useMemo(() => {
    const base = dataMode === 'live' ? liveTransactions : transactions;
    if (!Object.keys(resolvedStatusOverrides).length) return base;
    return base.map((t) =>
      resolvedStatusOverrides[t.id]
        ? { ...t, status: resolvedStatusOverrides[t.id], decisionLocked: true }
        : t
    );
  }, [dataMode, liveTransactions, transactions, resolvedStatusOverrides]);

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

  // Map backend transactions into daily Fraud Predicted vs Legitimate Predicted counts
  // across every calendar day of the current month using local calendar dates (no UTC shift)
  const barChartData = useMemo<FraudChartPoint[]>(() => {
    const now = new Date();
    const year = now.getFullYear();
    const monthIndex = now.getMonth(); // 0-based (10 = November)
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

    const byDate = new Map<string, FraudChartPoint>();
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${monthPrefix}-${String(day).padStart(2, '0')}`;
      byDate.set(dateKey, { date: dateKey, fraud: 0, legitimate: 0 });
    }

    activeTransactions.forEach((tx) => {
      const parsed = new Date(tx.timestamp);
      let dateKey: string;
      if (!isNaN(parsed.getTime())) {
        dateKey = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
      } else {
        dateKey = String(tx.timestamp || '').slice(0, 10);
      }

      const entry = byDate.get(dateKey);
      if (!entry) return;

      const isFraudPredicted =
        (tx.rawFraudProbability !== undefined && tx.rawFraudProbability >= 0.7) ||
        tx.status === 'declined';
      if (isFraudPredicted) {
        entry.fraud += 1;
      } else {
        entry.legitimate += 1;
      }
    });

    return Array.from(byDate.values());
  }, [activeTransactions]);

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-white/[0.18] pb-5">
        <div>
          <h1 className="type-display-md text-zinc-900 dark:text-white">
            Welcome, {ACTIVE_DEMO_CARDHOLDER_NAME.split(' ')[0]}
          </h1>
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

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {/* Refresh — live mode only */}
          {dataMode === 'live' && (
            <button
              type="button"
              onClick={fetchLiveDashboardData}
              disabled={isLoading}
              title="Refresh dashboard from backend"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:bg-[#161822] dark:text-zinc-200 dark:hover:bg-[#1E2230] border border-zinc-200/90 dark:border-white/[0.18] type-caption transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}

          {!isLoading && pendingAlerts.length > 0 && onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('fraud-alerts')}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/90 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20 dark:border-rose-500/20 type-caption font-medium transition-colors cursor-pointer shadow-xs"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
              <span>{pendingAlerts.length} Alert Requires Review</span>
              <ArrowRight className="w-3.5 h-3.5 ml-0.5 text-rose-500/80 dark:text-rose-300/80" />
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
        <div className="p-12 rounded-xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.18] mx-auto flex items-center justify-center">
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
              className="relative overflow-hidden p-4 sm:p-5 rounded-xl bg-amber-50/50 dark:bg-amber-500/[0.04] border border-amber-200/80 dark:border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)]"
            >
              <div className="flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
                  <AlertTriangle className="w-4.5 h-4.5" />
                </div>
                <div className="space-y-1">
                  <span className="type-body-strong text-zinc-900 dark:text-white font-heading block">
                    Pending Verification Challenge
                  </span>
                  <p className="type-caption text-zinc-600 dark:text-[#909099]">
                    An unusual charge of <span className="text-zinc-900 dark:text-white font-semibold">{formatINR(pendingAlerts[0].amount)}</span> at <span className="text-zinc-900 dark:text-white font-semibold">{pendingAlerts[0].merchant.name}</span> requires your authorization.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectTransaction(pendingAlerts[0])}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] border border-[#2563EB]/20 type-caption-strong shadow-xs transition-all cursor-pointer self-start sm:self-auto min-h-[38px] shrink-0"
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

          {/* 5. TRANSACTION ANALYTICS: BAR CHART & PIE CHART */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <ChartBarInteractive chartData={barChartData} />
            <ChartPieDonutText
              fraudCount={barChartData.reduce((acc, d) => acc + d.fraud, 0)}
              legitimateCount={barChartData.reduce((acc, d) => acc + d.legitimate, 0)}
            />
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
          <div className="rounded-xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] p-5 sm:p-6 space-y-4 shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)]">
            <div className="flex items-center justify-between border-b border-zinc-100 dark:border-white/[0.18] pb-3 gap-4">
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
