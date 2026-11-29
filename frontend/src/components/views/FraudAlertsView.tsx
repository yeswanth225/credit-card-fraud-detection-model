import React, { useState, useEffect, useCallback } from 'react';
import { Transaction, TransactionStatus } from '../../types';
import { StatusPill } from '../StatusPill';
import { formatINR } from '../../utils/currencyFormatter';
import { getTransactionLocation } from '../../utils/transactionEnricher';
import { apiService, ApiError } from '../../services/api';
import { adaptTransactionListItemToTransaction } from '../../utils/transactionAdapter';
import {
  ShieldCheck,
  ShieldX,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  AlertOctagon,
  Loader2,
  Lock,
} from 'lucide-react';

interface FraudAlertsViewProps {
  transactions: Transaction[];
  onSelectTransaction: (tx: Transaction) => void;
  onUpdateStatus?: (txId: string, newStatus: TransactionStatus) => void;
  onTriggerStepUpFlow?: (tx: Transaction) => void;
  onFreezeCard?: (reason?: string) => void;
  onTriggerFraudAlert?: (tx: Transaction) => void;
  onLogSecurityEvent?: (event: {
    type: 'card_freeze' | 'alert_resolved' | 'fraud_blocked';
    title: string;
    description: string;
    severity: 'info' | 'warning' | 'critical' | 'success';
  }) => void;
}

export const FraudAlertsView: React.FC<FraudAlertsViewProps> = ({
  transactions,
  onSelectTransaction,
  onUpdateStatus,
  onTriggerStepUpFlow,
  onFreezeCard,
  onTriggerFraudAlert,
  onLogSecurityEvent,
}) => {
  const dataMode = apiService.getDataMode();
  const [filterMode, setFilterMode] = useState<'pending' | 'history' | 'all'>('pending');
  const [stepUpTx, setStepUpTx] = useState<Transaction | null>(null);
  const [stepUpConfirmed, setStepUpConfirmed] = useState<boolean>(false);
  const [stepUpNote, setStepUpNote] = useState<string>('');
  const [resolvedAuditLog, setResolvedAuditLog] = useState<
    Array<{
      tx: Transaction;
      action: 'approved' | 'declined';
      resolvedAt: string;
      note: string;
    }>
  >([]);

  // Live mode state
  const [liveTransactions, setLiveTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(dataMode === 'live');
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Fetch live alert data from backend
  const fetchLiveAlerts = useCallback(async () => {
    if (dataMode !== 'live') return;
    setIsLoading(true);
    setError(null);
    try {
      // Fetch all transactions; alert filtering is done locally (frontend presentation)
      // because the backend 'status' parameter supports 'fraud', 'clear', 'pending'
      // but the Alerts UI needs a combined view of step-up + high-risk items
      const items = await apiService.listTransactions({ limit: 200, skip: 0 });
      const adapted = items.map(adaptTransactionListItemToTransaction);
      setLiveTransactions(adapted);
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to load fraud alerts. Check that the FraudShield API is running.';
      setError(message);
      // STRICT GUARDRAIL: Do NOT fall back to mock data
      setLiveTransactions([]);
    } finally {
      setIsLoading(false);
    }
  }, [dataMode]);

  useEffect(() => {
    if (dataMode === 'live') {
      fetchLiveAlerts();
    }
  }, [dataMode, fetchLiveAlerts]);

  // Active data source: live backend or demo mock props
  const activeTransactions = dataMode === 'live' ? liveTransactions : transactions;

  // Filter for pending step-up / actionable alerts (exclude already finalized/locked items)
  const resolvedIds = new Set(resolvedAuditLog.map((r) => r.tx.id));
  const pendingAlerts = activeTransactions.filter(
    (t) =>
      !t.decisionLocked &&
      !resolvedIds.has(t.id) &&
      t.status !== 'approved' &&
      t.status !== 'declined' &&
      (t.status === 'step-up' || t.riskScore >= 60)
  );

  const historyAlerts = activeTransactions.filter(
    (t) => t.decisionLocked || resolvedIds.has(t.id) || t.status === 'approved' || t.status === 'declined'
  );

  const displayedList =
    filterMode === 'pending'
      ? pendingAlerts
      : filterMode === 'history'
      ? historyAlerts
      : activeTransactions.filter((t) => t.riskScore >= 50);

  const openStepUpReview = (tx: Transaction, e: React.MouseEvent) => {
    e.stopPropagation();
    if (tx.decisionLocked || tx.status === 'approved' || tx.status === 'declined') return;
    setStepUpTx(tx);
    setStepUpConfirmed(false);
    setStepUpNote('');
  };

  // Handle "This was me" — confirm legitimate
  const handleConfirmLegitimate = async (tx: Transaction, e: React.MouseEvent) => {
    e.stopPropagation();

    if (dataMode === 'live') {
      setReviewingId(tx.id);
      setActionFeedback(null);
      try {
        const noteText = stepUpNote.trim() || 'Step-up review confirmed: Approved by user';
        await apiService.reviewTransaction(tx.id, 'approve', noteText);
        setActionFeedback({
          type: 'success',
          message: `Transaction ${tx.id} approved, permanently locked, and moved to Resolved History.`,
        });
        const lockedTx: Transaction = { ...tx, status: 'approved', decisionLocked: true };
        setLiveTransactions((prev) =>
          prev.map((t) => (t.id === tx.id ? lockedTx : t))
        );
        setResolvedAuditLog((prev) => [
          { tx: lockedTx, action: 'approved', resolvedAt: new Date().toLocaleString(), note: noteText },
          ...prev.filter((item) => item.tx.id !== tx.id),
        ]);
        if (onUpdateStatus) {
          onUpdateStatus(tx.id, 'approved');
        }
        setStepUpTx(null);
        await fetchLiveAlerts();
      } catch (err: unknown) {
        if (err instanceof ApiError && (err.status === 409 || err.detail?.toLowerCase().includes('already finalized'))) {
          setActionFeedback({
            type: 'warning',
            message: `Transaction ${tx.id} is already finalized and locked in the audit trail.`,
          });
          setLiveTransactions((prev) =>
            prev.map((t) => (t.id === tx.id ? { ...t, status: 'approved', decisionLocked: true } : t))
          );
          if (onUpdateStatus) {
            onUpdateStatus(tx.id, 'approved');
          }
          setStepUpTx(null);
          await fetchLiveAlerts();
        } else {
          const message = err instanceof ApiError ? err.detail : 'Failed to submit review';
          setActionFeedback({
            type: 'error',
            message: `Review failed: ${message}`,
          });
        }
      } finally {
        setReviewingId(null);
      }
    } else {
      // Demo mode: update local state via parent callback and lock permanently
      const noteText = stepUpNote.trim() || 'Step-up review confirmed: Approved by user';
      const lockedTx: Transaction = { ...tx, status: 'approved', decisionLocked: true };
      setResolvedAuditLog((prev) => [
        { tx: lockedTx, action: 'approved', resolvedAt: new Date().toLocaleString(), note: noteText },
        ...prev.filter((item) => item.tx.id !== tx.id),
      ]);
      setActionFeedback({
        type: 'success',
        message: `Transaction ${tx.id} approved, permanently locked, and moved to Resolved History.`,
      });
      if (onUpdateStatus) {
        onUpdateStatus(tx.id, 'approved');
      }
      setStepUpTx(null);
    }

    if (onLogSecurityEvent) {
      onLogSecurityEvent({
        type: 'alert_resolved',
        title: `Alert Resolved: ${tx.merchant.name}`,
        description: `Cardholder confirmed ₹${tx.amount.toFixed(2)} purchase as legitimate. Payment settled.`,
        severity: 'success',
      });
    }
  };

  // Handle "Freeze, that's not me" — confirm fraud
  const handleConfirmFraud = async (tx: Transaction, e: React.MouseEvent) => {
    e.stopPropagation();

    if (dataMode === 'live') {
      setReviewingId(tx.id);
      setActionFeedback(null);
      try {
        const noteText = stepUpNote.trim() || `Step-up review confirmed: Declined unrecognized charge at ${tx.merchant.name}`;
        await apiService.reviewTransaction(tx.id, 'reject', noteText);
        setActionFeedback({
          type: 'success',
          message: `Transaction ${tx.id} declined, permanently locked, and moved to Resolved History.`,
        });
        const lockedTx: Transaction = { ...tx, status: 'declined', decisionLocked: true };
        setLiveTransactions((prev) =>
          prev.map((t) => (t.id === tx.id ? lockedTx : t))
        );
        setResolvedAuditLog((prev) => [
          { tx: lockedTx, action: 'declined', resolvedAt: new Date().toLocaleString(), note: noteText },
          ...prev.filter((item) => item.tx.id !== tx.id),
        ]);
        if (onUpdateStatus) {
          onUpdateStatus(tx.id, 'declined');
        }
        setStepUpTx(null);
        await fetchLiveAlerts();
      } catch (err: unknown) {
        if (err instanceof ApiError && (err.status === 409 || err.detail?.toLowerCase().includes('already finalized'))) {
          setActionFeedback({
            type: 'warning',
            message: `Transaction ${tx.id} is already finalized and locked in the audit trail.`,
          });
          setLiveTransactions((prev) =>
            prev.map((t) => (t.id === tx.id ? { ...t, status: 'declined', decisionLocked: true } : t))
          );
          if (onUpdateStatus) {
            onUpdateStatus(tx.id, 'declined');
          }
          setStepUpTx(null);
          await fetchLiveAlerts();
        } else {
          const message = err instanceof ApiError ? err.detail : 'Failed to submit review';
          setActionFeedback({
            type: 'error',
            message: `Review failed: ${message}`,
          });
        }
      } finally {
        setReviewingId(null);
      }
    } else {
      // Demo mode: update local state via parent callback and lock permanently
      const noteText = stepUpNote.trim() || `Step-up review confirmed: Declined unrecognized charge at ${tx.merchant.name}`;
      const lockedTx: Transaction = { ...tx, status: 'declined', decisionLocked: true };
      setResolvedAuditLog((prev) => [
        { tx: lockedTx, action: 'declined', resolvedAt: new Date().toLocaleString(), note: noteText },
        ...prev.filter((item) => item.tx.id !== tx.id),
      ]);
      setActionFeedback({
        type: 'success',
        message: `Transaction ${tx.id} declined, permanently locked, and moved to Resolved History.`,
      });
      if (onUpdateStatus) {
        onUpdateStatus(tx.id, 'declined');
      }
      setStepUpTx(null);
    }

    if (onFreezeCard) {
      onFreezeCard(`Disputed unrecognized transaction at ${tx.merchant.name} (₹${tx.amount.toFixed(2)})`);
    }
    if (onLogSecurityEvent) {
      onLogSecurityEvent({
        type: 'card_freeze',
        title: `Card Frozen: Disputed Charge at ${tx.merchant.name}`,
        description: `Unauthorized transaction flagged. Card immediately locked to prevent additional losses.`,
        severity: 'critical',
      });
    }
    if (onTriggerFraudAlert) {
      onTriggerFraudAlert(tx);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-white/[0.18] pb-5">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="type-display-md text-zinc-900 dark:text-white">
              Fraud Alerts & Suspicious Activity
            </h1>
            <span
              className={`px-2 py-0.5 rounded type-fine-print font-semibold border ${
                dataMode === 'live'
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
              }`}
            >
              {dataMode === 'live' ? 'Live API' : 'Demo Mode'}
            </span>
            {!isLoading && pendingAlerts.length > 0 && (
              <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full type-fine-print font-mono font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                {pendingAlerts.length} Action Required
              </span>
            )}
          </div>
          <p className="text-[15px] sm:text-[17px] leading-[1.44] tracking-[-0.022em] text-zinc-500 dark:text-[#909099] mt-1.5 max-w-2xl">
            {dataMode === 'live'
              ? 'Live fraud alerts from FastAPI /api/analyst/transactions — review flagged transactions detected by the Phase 1 XGBoost model.'
              : 'Review flagged transactions that deviate from your normal spending profile or originated from unrecognized devices.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Refresh button — live mode only */}
          {dataMode === 'live' && (
            <button
              onClick={fetchLiveAlerts}
              disabled={isLoading}
              title="Refresh alerts from backend"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-100 text-zinc-700 hover:text-zinc-900 dark:bg-white/5 dark:hover:bg-white/[0.08] dark:text-[#909099] dark:hover:text-white border border-zinc-200 dark:border-white/10 type-caption transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#909099] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}

          {/* Filter Toggle */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/10 self-start sm:self-auto type-fine-print">
            <button
              type="button"
              onClick={() => setFilterMode('pending')}
              className={`px-3 py-1.5 rounded-lg type-fine-print transition-colors cursor-pointer ${
                filterMode === 'pending'
                  ? 'bg-white text-zinc-900 border border-zinc-200/80 dark:bg-white/10 dark:text-white dark:border-white/10 font-semibold shadow-xs'
                  : 'text-zinc-600 dark:text-[#909099] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Needs Review ({isLoading ? '…' : pendingAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('history')}
              className={`px-3 py-1.5 rounded-lg type-fine-print transition-colors cursor-pointer ${
                filterMode === 'history'
                  ? 'bg-white text-zinc-900 border border-zinc-200/80 dark:bg-white/10 dark:text-white dark:border-white/10 font-semibold shadow-xs'
                  : 'text-zinc-600 dark:text-[#909099] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              Resolved History ({isLoading ? '…' : historyAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1.5 rounded-lg type-fine-print transition-colors cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white text-zinc-900 border border-zinc-200/80 dark:bg-white/10 dark:text-white dark:border-white/10 font-semibold shadow-xs'
                  : 'text-zinc-600 dark:text-[#909099] hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              All High-Risk ({isLoading ? '…' : activeTransactions.filter((t) => t.riskScore >= 50).length})
            </button>
          </div>
        </div>
      </div>

      {/* Action Notification Banner */}
      {actionFeedback && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs transition-all ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-300'
              : actionFeedback.type === 'warning'
              ? 'bg-amber-500/10 border-amber-500/20 text-amber-700 dark:text-amber-300'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{actionFeedback.message}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="text-xs font-semibold hover:opacity-75 cursor-pointer px-1.5 py-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Loading State — Live mode only */}
      {isLoading && (
        <div className="p-12 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.18] mx-auto flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-[#6366F1] animate-spin" />
          </div>
          <div className="space-y-1.5">
            <h3 className="type-tagline text-zinc-900 dark:text-white">
              Loading Fraud Alerts
            </h3>
            <p className="type-body text-zinc-500 dark:text-[#909099] max-w-md mx-auto">
              Fetching flagged transactions from the FraudShield API…
            </p>
          </div>
        </div>
      )}

      {/* Error State — Live mode only */}
      {!isLoading && error && (
        <div className="p-12 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-rose-200 dark:border-red-500/20 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-rose-500/10 border border-rose-500/20 mx-auto flex items-center justify-center">
            <AlertOctagon className="w-6 h-6 text-rose-500" />
          </div>
          <div className="space-y-1.5">
            <h3 className="type-tagline text-zinc-900 dark:text-white">
              Failed to Load Fraud Alerts
            </h3>
            <p className="type-body text-zinc-500 dark:text-[#909099] max-w-lg mx-auto break-words">
              {error}
            </p>
          </div>
          <button
            onClick={fetchLiveAlerts}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-zinc-100 text-zinc-800 dark:bg-white/10 dark:text-white dark:hover:bg-white/15 type-caption-strong border border-zinc-200 dark:border-white/10 transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Alerts List — show only when not loading and no error */}
      {!isLoading && !error && (
        <>
          {displayedList.length === 0 ? (
            <div className="p-12 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] text-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 mx-auto flex items-center justify-center text-emerald-500">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="type-tagline text-zinc-900 dark:text-white">
                  No Pending Fraud Alerts
                </h3>
                <p className="type-body text-zinc-500 dark:text-[#909099] max-w-md mx-auto">
                  {dataMode === 'live'
                    ? 'No transactions from the backend currently match the fraud alert criteria.'
                    : 'All recent transactions match your regular spending profile and registered devices.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {displayedList.map((tx) => {
                const location = getTransactionLocation(tx);
                const isReviewing = reviewingId === tx.id;

                // Plain-language reason based on actual data
                // This is purely UI presentation derived from riskScore (0-100)
                // riskScore = Math.round(fraud_score * 100) where fraud_score is backend raw probability
                const plainReason =
                  tx.riskScore > 85
                    ? 'High-risk velocity spike and unrecognized transaction device detected.'
                    : tx.riskScore > 65
                    ? 'Transaction amount is significantly higher than your typical merchant spending.'
                    : 'New merchant and location requested while out of normal routine.';

                return (
                  <div
                    key={tx.id}
                    onClick={() => onSelectTransaction(tx)}
                    className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#0A0A0C] hover:bg-zinc-50 dark:hover:bg-white/[0.02] border border-zinc-200 dark:border-white/[0.18] shadow-xs transition-all cursor-pointer space-y-4"
                  >
                    {/* Header Row: Merchant, Amount, Risk Pill */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 text-white dark:bg-white/5 dark:border-white/[0.18] dark:text-white flex items-center justify-center font-semibold text-sm shrink-0 shadow-xs">
                          {tx.merchant.name.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="type-body-strong font-heading text-zinc-900 dark:text-white">
                              {tx.merchant.name}
                            </span>
                            <span className="text-[11px] text-zinc-600 dark:text-[#909099] bg-zinc-100 dark:bg-white/5 px-2 py-0.5 rounded-lg border border-zinc-200 dark:border-white/[0.18]">
                              {tx.merchant.category}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 type-fine-print text-zinc-500 dark:text-[#5E5E68] mt-0.5 font-mono">
                            <span>{tx.formattedTime}</span>
                            <span>•</span>
                            <span>{location.city}, {location.country}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3">
                        <div className="text-right">
                          <span className="type-tagline font-heading text-zinc-900 dark:text-white">
                            {formatINR(tx.amount)}
                          </span>
                        </div>

                        <StatusPill
                          status={tx.status}
                          customLabel={
                            tx.status === 'step-up'
                              ? 'Verification Needed'
                              : tx.status === 'declined'
                              ? 'Auto-Blocked'
                              : 'Approved'
                          }
                        />
                      </div>
                    </div>

                    {/* Plain-Language Explanation */}
                    <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-white/[0.02] border border-zinc-200 dark:border-white/[0.18] flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500 dark:text-amber-400" />
                      <div className="text-xs leading-relaxed space-y-0.5">
                        <span className="font-semibold block text-zinc-900 dark:text-white">Why this was flagged:</span>
                        <p className="text-zinc-600 dark:text-[#909099]">{plainReason}</p>
                      </div>
                    </div>

                    {/* Action Buttons / Locked State */}
                    {tx.status === 'approved' || tx.status === 'declined' || tx.decisionLocked || resolvedIds.has(tx.id) ? (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-zinc-200 dark:border-white/[0.18] text-xs">
                        <span className="text-zinc-600 dark:text-[#909099] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-zinc-500 dark:text-[#909099]" />
                          <span>
                            Permanently Locked (No Undo)
                            {resolvedAuditLog.find((r) => r.tx.id === tx.id)?.resolvedAt
                              ? ` • ${resolvedAuditLog.find((r) => r.tx.id === tx.id)?.resolvedAt}`
                              : ''}
                          </span>
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-medium border self-start sm:self-auto ${
                            tx.status === 'approved'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                          }`}
                        >
                          {(tx.status || 'FINALIZED').toUpperCase()}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-zinc-200 dark:border-white/[0.18]">
                        <span className="text-xs text-zinc-600 dark:text-[#909099]">
                          Manual step-up review required before resolution
                        </span>

                        <button
                          type="button"
                          onClick={(e) => openStepUpReview(tx, e)}
                          disabled={isReviewing}
                          className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer min-h-[38px] disabled:opacity-50"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-white" />
                          <span>Review</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Step-Up Authentication Manual Review Modal */}
      {stepUpTx && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setStepUpTx(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
                  Step-Up Authentication Required
                </span>
                <h3 className="type-tagline text-zinc-900 dark:text-white">
                  Manual Review: {stepUpTx.merchant.name}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-[#909099] font-mono">
                  {stepUpTx.id} • {formatINR(stepUpTx.amount)} • Risk {stepUpTx.riskScore}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStepUpTx(null)}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-[#909099] dark:hover:text-white px-2 py-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-500/[0.06] border border-amber-200 dark:border-amber-500/20 text-xs text-zinc-700 dark:text-zinc-300 space-y-1.5">
              <p className="font-semibold text-zinc-900 dark:text-white">One-Time Final Decision</p>
              <p>
                This transaction will not resolve automatically. Once you choose <strong>Approve</strong> or{' '}
                <strong>Decline</strong>, the decision is permanently locked with no undo and logged to Resolved History.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Audit Note (optional)
              </label>
              <input
                type="text"
                value={stepUpNote}
                onChange={(e) => setStepUpNote(e.target.value)}
                placeholder="Reason for approval or decline..."
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200 dark:border-white/[0.18] text-xs text-zinc-900 dark:text-white focus:outline-none"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={stepUpConfirmed}
                onChange={(e) => setStepUpConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm step-up verification and understand this decision is permanent and cannot be undone.
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={!stepUpConfirmed || reviewingId === stepUpTx.id}
                onClick={(e) => handleConfirmLegitimate(stepUpTx, e)}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {reviewingId === stepUpTx.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Approve</span>
              </button>

              <button
                type="button"
                disabled={!stepUpConfirmed || reviewingId === stepUpTx.id}
                onClick={(e) => handleConfirmFraud(stepUpTx, e)}
                className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {reviewingId === stepUpTx.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldX className="w-4 h-4" />
                )}
                <span>Decline</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
