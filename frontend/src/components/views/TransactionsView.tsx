import React, { useState, useEffect, useCallback } from 'react';
import { Transaction } from '../../types';
import { TransactionsTable } from '../TransactionsTable';
import { DatePickerPopover } from '../DatePickerPopover';
import { Download, Filter, Search, Calendar, RefreshCw } from 'lucide-react';
import { formatFullDate } from '../../utils/dateUtils';
import { apiService, ApiError } from '../../services/api';
import { adaptTransactionListItemToTransaction } from '../../utils/transactionAdapter';

interface TransactionsViewProps {
  transactions: Transaction[];
  onSelectTransaction: (tx: Transaction) => void;
  searchFilter: string;
  highlightedTxId?: string | null;
  highlightedOutcome?: 'approved' | 'declined' | null;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  onSelectTransaction,
  searchFilter,
  highlightedTxId,
  highlightedOutcome,
}) => {
  const dataMode = apiService.getDataMode();
  const [liveTransactions, setLiveTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(dataMode === 'live');
  const [error, setError] = useState<string | null>(null);

  const [selectedBrand, setSelectedBrand] = useState<string>('all');
  const [minAmount, setMinAmount] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [ariaAnnouncement, setAriaAnnouncement] = useState<string>('');

  const fetchLiveTransactions = useCallback(async () => {
    if (dataMode !== 'live') return;
    setIsLoading(true);
    setError(null);
    try {
      // Backend supported params: limit, skip
      const items = await apiService.listTransactions({ limit: 100, skip: 0 });
      const adapted = items.map(adaptTransactionListItemToTransaction);
      setLiveTransactions(adapted);
    } catch (err: unknown) {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to load live transactions. Check that the FraudShield API is running.';
      setError(message);
      // STRICT GUARDRAIL: Do NOT fall back to mock data
      setLiveTransactions([]);
    } finally {
      setIsLoading(false);
    }
  }, [dataMode]);

  useEffect(() => {
    if (dataMode === 'live') {
      fetchLiveTransactions();
    }
  }, [dataMode, fetchLiveTransactions]);

  const activeTransactions = dataMode === 'live' ? liveTransactions : transactions;

  const handleSelectDate = (date: Date | null) => {
    setSelectedDate(date);
    if (date) {
      const count = activeTransactions.filter((tx) => {
        if (selectedBrand !== 'all' && tx.cardholder.cardBrand.toLowerCase() !== selectedBrand.toLowerCase()) {
          return false;
        }
        if (minAmount && tx.amount < parseFloat(minAmount)) {
          return false;
        }
        const txD = new Date(tx.timestamp);
        return (
          txD.getFullYear() === date.getFullYear() &&
          txD.getMonth() === date.getMonth() &&
          txD.getDate() === date.getDate()
        );
      }).length;
      setAriaAnnouncement(
        `Showing ${count} transaction${count === 1 ? '' : 's'} for ${formatFullDate(date)}`
      );
    } else {
      setAriaAnnouncement('Cleared date filter. Showing all transactions.');
    }
  };

  const filteredTransactions = activeTransactions.filter((tx) => {
    if (selectedBrand !== 'all' && tx.cardholder.cardBrand.toLowerCase() !== selectedBrand.toLowerCase()) {
      return false;
    }
    if (minAmount && tx.amount < parseFloat(minAmount)) {
      return false;
    }
    if (selectedDate) {
      const txD = new Date(tx.timestamp);
      if (
        txD.getFullYear() !== selectedDate.getFullYear() ||
        txD.getMonth() !== selectedDate.getMonth() ||
        txD.getDate() !== selectedDate.getDate()
      ) {
        return false;
      }
    }
    return true;
  });

  const handleExportCSV = () => {
    const headers = 'ID,Timestamp,Merchant,Cardholder,Amount,Status,RiskScore\n';
    const rows = filteredTransactions
      .map(
        (t) =>
          `"${t.id}","${t.timestamp}","${t.merchant.name}","${t.cardholder.name}",${t.amount},"${t.status}",${t.riskScore}`
      )
      .join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fraudshield_transactions_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Screen Reader Aria-Live Announcement */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {ariaAnnouncement}
      </div>

      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="type-display-md text-zinc-900 dark:text-white">
              Transaction Ledger & Historical Audit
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
          </div>
          <p className="text-[15px] sm:text-[17px] leading-[1.44] tracking-[-0.022em] text-zinc-500 dark:text-[#88889C] mt-1.5">
            {dataMode === 'live'
              ? 'Real-time telemetry and fraud inferences streamed from FastAPI /api/analyst/transactions'
              : 'Query across historical card authorizations, token telemetry, and decision outcomes'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {dataMode === 'live' && (
            <button
              onClick={fetchLiveTransactions}
              disabled={isLoading}
              title="Refresh live transactions from backend"
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-zinc-100 text-zinc-700 hover:text-zinc-900 dark:bg-[#141418] dark:hover:bg-[#1A1A22] dark:text-[#D0D0DC] dark:hover:text-white border border-zinc-200 dark:border-[#23232A] type-caption transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-zinc-500 dark:text-[#88889C] ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white hover:bg-zinc-100 text-zinc-700 hover:text-zinc-900 dark:bg-[#141418] dark:hover:bg-[#1A1A22] dark:text-[#D0D0DC] dark:hover:text-white border border-zinc-200 dark:border-[#23232A] type-caption transition-colors cursor-pointer shadow-xs"
          >
            <Download className="w-4 h-4 text-zinc-500 dark:text-[#88889C]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#131316] border border-zinc-200 dark:border-[#23232A] flex flex-wrap items-center justify-between gap-3 type-fine-print shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)]">
        <div className="flex flex-wrap items-center gap-3">
          {/* Card Brand Filter */}
          <div className="flex items-center gap-1.5 text-zinc-500 dark:text-[#88889C]">
            <Filter className="w-3.5 h-3.5" />
            <span>Card Brand:</span>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-zinc-100 dark:bg-[#0E0E11] border border-zinc-200 dark:border-[#1F1F26]">
            {['all', 'visa', 'mastercard', 'amex'].map((brand) => (
              <button
                key={brand}
                onClick={() => setSelectedBrand(brand)}
                className={`px-2.5 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                  selectedBrand === brand
                    ? 'bg-white text-zinc-900 border border-zinc-200/80 dark:bg-[#1C1C24] dark:text-white dark:border-white/10 font-semibold shadow-xs'
                    : 'text-zinc-600 dark:text-[#7A7A8C] hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {brand}
              </button>
            ))}
          </div>

          {/* Min Amount Filter */}
          <div className="flex items-center gap-2 pl-2 border-l border-zinc-200 dark:border-[#202028]">
            <span className="text-zinc-500 dark:text-[#88889C]">Min Amount:</span>
            <input
              type="number"
              placeholder="$0.00"
              value={minAmount}
              onChange={(e) => setMinAmount(e.target.value)}
              className="w-20 bg-zinc-50 dark:bg-[#0E0E11] border border-zinc-200 dark:border-[#23232A] rounded-lg px-2 py-1 text-zinc-900 dark:text-white font-mono placeholder-zinc-400 dark:placeholder-[#505060] focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Date Picker Filter */}
          <div className="flex items-center gap-2 pl-2 border-l border-zinc-200 dark:border-[#202028]">
            <span className="text-zinc-500 dark:text-[#88889C]">Date:</span>
            <DatePickerPopover
              selectedDate={selectedDate}
              onSelectDate={handleSelectDate}
              transactions={activeTransactions}
            />
          </div>
        </div>

        <div className="text-[11px] text-zinc-500 dark:text-[#707080] font-mono">
          {isLoading ? (
            <span className="flex items-center gap-1.5 text-zinc-500 dark:text-[#909099]">
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>Loading live transactions...</span>
            </span>
          ) : error ? (
            <span className="text-rose-500">Failed to load live data</span>
          ) : (
            <span>Showing {filteredTransactions.length} records matching criteria</span>
          )}
        </div>
      </div>

      {/* Main Table */}
      <TransactionsTable
        transactions={filteredTransactions}
        onSelectTransaction={onSelectTransaction}
        searchFilter={searchFilter}
        highlightedTxId={highlightedTxId}
        highlightedOutcome={highlightedOutcome}
        selectedDate={selectedDate}
        onClearDateFilter={() => handleSelectDate(null)}
        isLoading={isLoading}
        error={error}
        onRetry={fetchLiveTransactions}
        dataMode={dataMode}
      />
    </div>
  );
};
