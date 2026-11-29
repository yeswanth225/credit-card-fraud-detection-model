import React, { useState, useEffect, useCallback } from 'react';
import {
  FileSearch,
  Search,
  Filter,
  RotateCcw,
  Download,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Presentation,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Lock,
  Loader2,
  Play,
  X,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ReferenceLine,
} from 'recharts';
import { apiService, ApiError } from '../../services/api';
import { formatINR } from '../../utils/currencyFormatter';

interface InvestigationItem {
  id: string;
  amount: number;
  time_delta: number;
  merchant: string;
  category: string;
  timestamp: string;
  status: string;
  model_prediction: 'fraud' | 'legitimate';
  fraud_probability: number;
  risk_level: 'high' | 'medium' | 'low';
  decision_threshold: number;
  model_name: string;
  model_version: string;
  prediction_timestamp: string;
  reviewed: boolean;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  decision_locked: boolean;
  analyst_notes?: string | null;
  ground_truth_label?: boolean | null;
  source: string;
}

interface FeatureRow {
  name: string;
  value: number | null;
  data_type: string;
  transformed: boolean;
  description: string;
  present_in_record: boolean;
}

interface ShapItem {
  feature: string;
  shap_value: number;
  abs_impact: number;
  direction: string;
  feature_value: number | null;
  base_value: number;
}

interface InvestigationDetail {
  transaction: InvestigationItem;
  model_info: {
    model_name: string;
    model_version: string;
    prediction: 'fraud' | 'legitimate';
    fraud_probability: number;
    decision_threshold: number;
    risk_level: string;
    prediction_timestamp: string;
  };
  features: FeatureRow[];
  explainability: {
    shap_available: boolean;
    base_value: number | null;
    shap_values: ShapItem[];
    explanation: string;
  };
}

interface FraudInvestigationViewProps {
  onTransactionUpdated?: () => void;
}

export const FraudInvestigationView: React.FC<FraudInvestigationViewProps> = ({
  onTransactionUpdated,
}) => {
  // Search & Multi-filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [predictionFilter, setPredictionFilter] = useState<'all' | 'fraud' | 'legitimate'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'declined' | 'hold'>('all');
  const [riskFilter, setRiskFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'live_db' | 'reference_dataset'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [minAmount, setMinAmount] = useState<string>('');
  const [maxAmount, setMaxAmount] = useState<string>('');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 15;

  // Data state
  const [items, setItems] = useState<InvestigationItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Detail inspection state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<InvestigationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [decisionBusy, setDecisionBusy] = useState<boolean>(false);
  const [decisionNote, setDecisionNote] = useState<string>('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Comparison state
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [selectedFraudId, setSelectedFraudId] = useState<string>('');
  const [selectedLegitId, setSelectedLegitId] = useState<string>('');
  const [comparisonData, setComparisonData] = useState<any | null>(null);
  const [compareLoading, setCompareLoading] = useState<boolean>(false);

  // Evaluation Presentation Mode
  const [evaluationMode, setEvaluationMode] = useState<boolean>(false);

  // Live Demo Transaction Simulator Modal
  const [simOpen, setSimOpen] = useState<boolean>(false);
  const [simPreset, setSimPreset] = useState<'fraud' | 'legitimate'>('fraud');
  const [simMerchant, setSimMerchant] = useState<string>('Luxury Watch Exchange');
  const [simAmount, setSimAmount] = useState<string>('1850');
  const [simBusy, setSimBusy] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<any | null>(null);

  const [exporting, setExporting] = useState<boolean>(false);

  const fetchTransactions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await apiService.searchInvestigationTransactions({
        q: searchQuery.trim() || undefined,
        prediction: predictionFilter,
        status: statusFilter,
        risk_level: riskFilter,
        source: sourceFilter,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        min_amount: minAmount !== '' ? Number(minAmount) : undefined,
        max_amount: maxAmount !== '' ? Number(maxAmount) : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.total_pages || 1);
      setCategories(res.categories || []);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to load investigation records from the backend.'
      );
      setItems([]);
    } finally {
      setIsLoading(false);
    }
  }, [
    searchQuery,
    predictionFilter,
    statusFilter,
    riskFilter,
    sourceFilter,
    categoryFilter,
    minAmount,
    maxAmount,
    dateFrom,
    dateTo,
    page,
  ]);

  useEffect(() => {
    fetchTransactions();
  }, [fetchTransactions]);

  const handleSelectTransaction = async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    setDetailError(null);
    setActionMessage(null);
    try {
      const res = await apiService.getInvestigationDetail(id);
      setDetail(res);
    } catch (err) {
      setDetailError(err instanceof ApiError ? err.message : 'Failed to load transaction details.');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setPredictionFilter('all');
    setStatusFilter('all');
    setRiskFilter('all');
    setSourceFilter('all');
    setCategoryFilter('all');
    setMinAmount('');
    setMaxAmount('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setActionMessage(null);
    try {
      const csvText = await apiService.exportInvestigationCsv({
        q: searchQuery.trim() || undefined,
        prediction: predictionFilter,
        status: statusFilter,
        risk_level: riskFilter,
        source: sourceFilter,
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        min_amount: minAmount !== '' ? Number(minAmount) : undefined,
        max_amount: maxAmount !== '' ? Number(maxAmount) : undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fraudshield_investigation_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setActionMessage('Filtered investigation records exported to CSV.');
    } catch (err) {
      setActionMessage(
        err instanceof ApiError
          ? err.message
          : 'CSV export requires an authenticated analyst session.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleAnalystVerdict = async (action: 'approve' | 'reject') => {
    if (!detail) return;
    setDecisionBusy(true);
    setActionMessage(null);
    try {
      await apiService.reviewTransaction(
        detail.transaction.id,
        action,
        decisionNote || `Analyst ${action} from Fraud Investigation`
      );
      setActionMessage(`Decision locked: ${detail.transaction.id} marked ${action === 'approve' ? 'Approved' : 'Declined'}.`);
      setDecisionNote('');
      await handleSelectTransaction(detail.transaction.id);
      await fetchTransactions();
      onTransactionUpdated?.();
    } catch (err) {
      setActionMessage(
        err instanceof ApiError ? err.message : 'Unable to record analyst decision.'
      );
    } finally {
      setDecisionBusy(false);
    }
  };

  const handleRunComparison = async () => {
    if (!selectedFraudId || !selectedLegitId) return;
    setCompareLoading(true);
    setComparisonData(null);
    try {
      const res = await apiService.compareInvestigationTransactions(selectedFraudId, selectedLegitId);
      setComparisonData(res);
    } catch (err) {
      setActionMessage(err instanceof ApiError ? err.message : 'Comparison failed.');
    } finally {
      setCompareLoading(false);
    }
  };

  const handleRunDemoSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimBusy(true);
    setSimResult(null);
    try {
      const features =
        simPreset === 'fraud'
          ? { V14: -7.2, V4: 4.5, V12: -5.4, V10: -4.0, V16: -3.6, V17: -5.8 }
          : { V14: 0.4, V4: -0.2, V12: 0.3, V10: 0.1 };
      const res = await apiService.evaluatePreAuth({
        amount: Number(simAmount) || 100,
        merchant: simMerchant || 'Demo Merchant',
        category: simPreset === 'fraud' ? 'Luxury & High-Risk' : 'Retail',
        source: 'demo_simulation',
        features,
      });
      setSimResult(res);
      await fetchTransactions();
      onTransactionUpdated?.();
    } catch (err) {
      setSimResult({ error: err instanceof ApiError ? err.message : 'Submission failed' });
    } finally {
      setSimBusy(false);
    }
  };

  const shapChartData =
    detail?.explainability.shap_values.slice(0, 8).map((s) => ({
      feature: s.feature,
      shap: s.shap_value,
    })) || [];

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="type-display-md text-foreground flex items-center gap-2.5">
              <FileSearch className="w-7 h-7 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Fraud Investigation & Transaction Explorer</span>
            </h1>
            <span className="type-micro-legal font-mono px-2 py-0.5 rounded-md bg-secondary text-muted-foreground border border-border">
              XGBoost 0.70 Threshold • TreeSHAP
            </span>
          </div>
          <p className="text-[15px] sm:text-[17px] leading-[1.44] tracking-[-0.022em] text-muted-foreground max-w-3xl">
            Search, filter, inspect 30 canonical input features, examine individual SHAP attributions, and compare fraud vs. legitimate predictions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setEvaluationMode((v) => !v)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl type-caption border transition-colors cursor-pointer ${
              evaluationMode
                ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                : 'bg-card hover:bg-secondary text-foreground border-border'
            }`}
          >
            <Presentation className="w-4 h-4" />
            <span>Evaluation Mode</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl type-caption border transition-colors cursor-pointer ${
              compareMode
                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-950 font-semibold'
                : 'bg-card hover:bg-secondary text-foreground border-border'
            }`}
          >
            <GitCompare className="w-4 h-4" />
            <span>Compare ({selectedFraudId ? 1 : 0}/2)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSimResult(null);
              setSimOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-black text-white dark:bg-white dark:hover:bg-zinc-200 dark:text-zinc-950 type-caption-strong transition-colors cursor-pointer shadow-xs"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Submit Demo Event</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-card hover:bg-secondary text-foreground border border-border type-caption transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Evaluation Presentation Guide */}
      {evaluationMode && (
        <div className="rounded-2xl bg-indigo-500/5 border border-indigo-500/25 p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Presentation className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="type-body-strong text-foreground">
                Evaluation Walkthrough Mode
              </h2>
            </div>
            <span className="type-micro-legal font-mono text-indigo-600 dark:text-indigo-400">
              Guided 5-Step Demonstration
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 type-fine-print">
            <button
              type="button"
              onClick={() => {
                setPredictionFilter('fraud');
                setPage(1);
              }}
              className="p-3 rounded-xl bg-card border border-border text-left hover:border-indigo-500/40 transition-colors cursor-pointer"
            >
              <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400 block">STEP 1</span>
              <span className="font-semibold text-foreground block mt-0.5">Filter Fraud Predictions</span>
              <span className="text-muted-foreground">Show model-flagged cases</span>
            </button>
            <div className="p-3 rounded-xl bg-card border border-border">
              <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400 block">STEP 2</span>
              <span className="font-semibold text-foreground block mt-0.5">Select a Fraud Row</span>
              <span className="text-muted-foreground">Inspect 30 features & SHAP</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setPredictionFilter('legitimate');
                setPage(1);
              }}
              className="p-3 rounded-xl bg-card border border-border text-left hover:border-indigo-500/40 transition-colors cursor-pointer"
            >
              <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400 block">STEP 3</span>
              <span className="font-semibold text-foreground block mt-0.5">Pick Legitimate Row</span>
              <span className="text-muted-foreground">Pin for side-by-side diff</span>
            </button>
            <button
              type="button"
              onClick={() => setCompareMode(true)}
              className="p-3 rounded-xl bg-card border border-border text-left hover:border-indigo-500/40 transition-colors cursor-pointer"
            >
              <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400 block">STEP 4</span>
              <span className="font-semibold text-foreground block mt-0.5">Compare Side-by-Side</span>
              <span className="text-muted-foreground">Contrast SHAP & features</span>
            </button>
            <div className="p-3 rounded-xl bg-card border border-border">
              <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400 block">STEP 5</span>
              <span className="font-semibold text-foreground block mt-0.5">Decision & CSV Export</span>
              <span className="text-muted-foreground">Analyst lock & audit log</span>
            </div>
          </div>
        </div>
      )}

      {actionMessage && (
        <div className="p-3.5 rounded-xl bg-secondary border border-border type-caption text-foreground flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-indigo-500 shrink-0" />
            <span>{actionMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            className="text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Advanced Filters */}
      <div className="rounded-2xl bg-card border border-border p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by Transaction ID, merchant, amount, category, timestamp, status, or prediction..."
              className="w-full bg-background border border-border rounded-xl pl-10 pr-4 py-2 type-caption text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
            />
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-secondary hover:bg-muted text-foreground border border-border type-fine-print font-semibold cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Filters</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 type-fine-print">
          <select
            value={predictionFilter}
            onChange={(e) => {
              setPredictionFilter(e.target.value as any);
              setPage(1);
            }}
            aria-label="Filter by model prediction"
            className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground"
          >
            <option value="all">All Predictions</option>
            <option value="fraud">Fraud Predicted</option>
            <option value="legitimate">Legitimate Predicted</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as any);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Review</option>
            <option value="hold">On Hold</option>
            <option value="approved">Approved</option>
            <option value="declined">Declined</option>
          </select>

          <select
            value={riskFilter}
            onChange={(e) => {
              setRiskFilter(e.target.value as any);
              setPage(1);
            }}
            aria-label="Filter by risk level"
            className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground"
          >
            <option value="all">All Risk Tiers</option>
            <option value="high">High Risk (≥0.70)</option>
            <option value="medium">Medium Risk (0.30-0.69)</option>
            <option value="low">Low Risk (&lt;0.30)</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
            className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value as any);
              setPage(1);
            }}
            aria-label="Filter by data source"
            className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground"
          >
            <option value="all">All Sources</option>
            <option value="live_db">Live DB Submissions</option>
            <option value="reference_dataset">Reference Partition</option>
          </select>

          <input
            type="number"
            min="0"
            placeholder="Min Amount"
            value={minAmount}
            onChange={(e) => {
              setMinAmount(e.target.value);
              setPage(1);
            }}
            className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground font-mono"
          />

          <input
            type="number"
            min="0"
            placeholder="Max Amount"
            value={maxAmount}
            onChange={(e) => {
              setMaxAmount(e.target.value);
              setPage(1);
            }}
            className="bg-background border border-border rounded-lg px-2.5 py-1.5 text-foreground font-mono"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 type-fine-print text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5" />
            <span>Date Range:</span>
          </div>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="bg-background border border-border rounded-lg px-2.5 py-1 text-foreground font-mono"
          />
          <span>to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="bg-background border border-border rounded-lg px-2.5 py-1 text-foreground font-mono"
          />
          <span className="ml-auto font-mono">
            {total.toLocaleString()} matching records
          </span>
        </div>
      </div>

      {/* Comparison Mode Panel */}
      {compareMode && (
        <div className="rounded-2xl bg-card border border-border p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <h2 className="type-tagline text-foreground flex items-center gap-2">
                <GitCompare className="w-5 h-5 text-indigo-500" />
                <span>Fraud vs. Legitimate Comparison</span>
              </h2>
              <p className="type-fine-print text-muted-foreground mt-0.5">
                Select one fraud-predicted and one legitimate-predicted transaction from the table below (or enter IDs) to inspect feature & SHAP differences.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunComparison}
              disabled={!selectedFraudId || !selectedLegitId || compareLoading}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-black text-white dark:bg-white dark:text-zinc-950 type-caption-strong disabled:opacity-40 cursor-pointer shrink-0"
            >
              {compareLoading ? 'Comparing...' : 'Run Side-by-Side Comparison'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 type-fine-print">
            <div className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 flex items-center justify-between gap-2">
              <div>
                <span className="text-rose-600 dark:text-rose-400 font-semibold block">Fraud-Predicted Record</span>
                <span className="font-mono text-foreground">{selectedFraudId || 'Click "Pin Fraud" on any row'}</span>
              </div>
              {selectedFraudId && (
                <button
                  type="button"
                  onClick={() => setSelectedFraudId('')}
                  className="text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex items-center justify-between gap-2">
              <div>
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold block">Legitimate-Predicted Record</span>
                <span className="font-mono text-foreground">{selectedLegitId || 'Click "Pin Legit" on any row'}</span>
              </div>
              {selectedLegitId && (
                <button
                  type="button"
                  onClick={() => setSelectedLegitId('')}
                  className="text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {comparisonData && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { label: 'Fraud-Predicted Case', data: comparisonData.fraud_transaction, tone: 'rose' },
                  { label: 'Legitimate-Predicted Case', data: comparisonData.legitimate_transaction, tone: 'emerald' },
                ].map((side) => (
                  <div
                    key={side.label}
                    className="p-4 rounded-xl bg-secondary/40 border border-border space-y-2 type-fine-print"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{side.label}</span>
                      <span className="font-mono text-muted-foreground">{side.data.transaction.id}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-muted-foreground block">Merchant</span>
                        <span className="font-semibold text-foreground">{side.data.transaction.merchant}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Amount</span>
                        <span className="font-mono font-semibold text-foreground">
                          {formatINR(side.data.transaction.amount)}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Model Probability</span>
                        <span className="font-mono font-semibold text-foreground">
                          {(side.data.model_info.fraud_probability * 100).toFixed(2)}%
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block">Risk Classification</span>
                        <span className="uppercase font-mono font-semibold text-foreground">
                          {side.data.model_info.risk_level}
                        </span>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-border">
                      <span className="text-muted-foreground block mb-1">Top SHAP Contributors</span>
                      <div className="flex flex-wrap gap-1.5">
                        {side.data.explainability.shap_values.slice(0, 4).map((s: ShapItem) => (
                          <span
                            key={s.feature}
                            className="px-2 py-0.5 rounded bg-card border border-border font-mono text-[11px]"
                          >
                            {s.feature}: {s.shap_value > 0 ? '+' : ''}
                            {s.shap_value.toFixed(3)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-left border-collapse type-fine-print">
                  <thead>
                    <tr className="bg-secondary/60 border-b border-border text-muted-foreground">
                      <th className="py-2 px-3">Feature</th>
                      <th className="py-2 px-3 font-mono">Fraud Value</th>
                      <th className="py-2 px-3 font-mono">Legitimate Value</th>
                      <th className="py-2 px-3 font-mono">Difference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {comparisonData.feature_differences.slice(0, 10).map((d: any) => (
                      <tr key={d.feature}>
                        <td className="py-2 px-3 font-mono font-semibold text-foreground">{d.feature}</td>
                        <td className="py-2 px-3 font-mono text-rose-600 dark:text-rose-400">
                          {d.fraud_value !== null ? d.fraud_value : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono text-emerald-600 dark:text-emerald-400">
                          {d.legit_value !== null ? d.legit_value : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono text-foreground">
                          {d.difference !== null ? `${d.difference > 0 ? '+' : ''}${d.difference}` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="type-fine-print text-muted-foreground italic">
                {comparisonData.methodology_note}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Main Split: Paginated Records Table + Investigation Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Table */}
        <div className={`${selectedId ? 'xl:col-span-6' : 'xl:col-span-12'} rounded-2xl bg-card border border-border overflow-hidden shadow-xs`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse type-fine-print">
              <thead>
                <tr className="border-b border-border bg-secondary/50 text-muted-foreground font-semibold">
                  <th className="py-3 px-4">Transaction ID</th>
                  <th className="py-3 px-3">Merchant</th>
                  <th className="py-3 px-3">Amount</th>
                  <th className="py-3 px-3">Model Prediction</th>
                  <th className="py-3 px-3">Status</th>
                  {compareMode && <th className="py-3 px-3 text-right">Compare</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted-foreground">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                      Loading records from backend...
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-rose-500">
                      {error}
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-muted-foreground">
                      No transactions match the selected filters.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const isSelected = selectedId === item.id;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => handleSelectTransaction(item.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-indigo-500/10'
                            : 'hover:bg-secondary/40'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-foreground">{item.id}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {item.source === 'reference_dataset' ? 'Reference Partition' : 'Live DB'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-foreground truncate max-w-[160px]">{item.merchant}</div>
                          <div className="text-[11px] text-muted-foreground truncate max-w-[160px]">{item.category}</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-foreground">
                          {formatINR(item.amount)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                item.model_prediction === 'fraud'
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                              }`}
                            >
                              {item.model_prediction === 'fraud' ? 'Fraud' : 'Legit'} ({(item.fraud_probability * 100).toFixed(1)}%)
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className="capitalize font-mono text-xs text-foreground">
                            {item.status}
                          </span>
                        </td>
                        {compareMode && (
                          <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                            {item.model_prediction === 'fraud' ? (
                              <button
                                type="button"
                                onClick={() => setSelectedFraudId(item.id)}
                                className="px-2 py-1 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/25 text-[11px] font-semibold cursor-pointer"
                              >
                                Pin Fraud
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedLegitId(item.id)}
                                className="px-2 py-1 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 text-[11px] font-semibold cursor-pointer"
                              >
                                Pin Legit
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-4 py-3 border-t border-border flex items-center justify-between type-fine-print text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-border bg-background hover:bg-secondary disabled:opacity-40 cursor-pointer"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-border bg-background hover:bg-secondary disabled:opacity-40 cursor-pointer"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Detailed Investigation Drawer */}
        {selectedId && (
          <div className="xl:col-span-6 rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <span className="type-micro-legal font-mono text-muted-foreground block">
                  TRANSACTION INVESTIGATION
                </span>
                <h2 className="type-tagline text-foreground font-mono">{selectedId}</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setDetail(null);
                }}
                className="p-1.5 rounded-lg bg-secondary hover:bg-muted text-foreground border border-border cursor-pointer"
                aria-label="Close investigation details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {detailLoading ? (
              <div className="py-12 text-center text-muted-foreground type-caption">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
                Computing TreeSHAP attribution & loading 30 features...
              </div>
            ) : detailError ? (
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 type-caption">
                {detailError}
              </div>
            ) : detail ? (
              <div className="space-y-5">
                {/* A. Transaction Info & B. Model Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 type-fine-print">
                  <div className="p-4 rounded-xl bg-secondary/40 border border-border space-y-1.5">
                    <span className="font-semibold text-foreground block">A. Transaction Information</span>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Amount</span>
                      <span className="font-mono font-semibold text-foreground">
                        {formatINR(detail.transaction.amount)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Merchant</span>
                      <span className="text-foreground font-semibold">{detail.transaction.merchant}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Category</span>
                      <span className="text-foreground">{detail.transaction.category}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Ground Truth Label</span>
                      <span className="font-mono text-foreground">
                        {detail.transaction.ground_truth_label === null || detail.transaction.ground_truth_label === undefined
                          ? 'Unverified (Live)'
                          : detail.transaction.ground_truth_label
                          ? 'Verified Fraud'
                          : 'Verified Legitimate'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-secondary/40 border border-border space-y-1.5">
                    <span className="font-semibold text-foreground block">B. Model Information</span>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Model</span>
                      <span className="font-mono text-foreground">
                        {detail.model_info.model_name} ({detail.model_info.model_version})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Prediction</span>
                      <span
                        className={`font-semibold uppercase ${
                          detail.model_info.prediction === 'fraud'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {detail.model_info.prediction}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Fraud Probability</span>
                      <span className="font-mono font-semibold text-foreground">
                        {(detail.model_info.fraud_probability * 100).toFixed(2)}%
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Threshold / Risk</span>
                      <span className="font-mono text-foreground">
                        {detail.model_info.decision_threshold} / {detail.model_info.risk_level.toUpperCase()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* D. Individual SHAP Explainability */}
                <div className="p-4 rounded-xl bg-secondary/30 border border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="type-caption-strong text-foreground">
                      D. Individual SHAP Explainability
                    </span>
                    <span className="type-micro-legal font-mono text-muted-foreground">
                      {detail.explainability.shap_available ? 'TreeSHAP Active' : 'Unavailable'}
                    </span>
                  </div>

                  {detail.explainability.shap_available ? (
                    <>
                      <p className="type-fine-print text-muted-foreground">
                        {detail.explainability.explanation}
                      </p>
                      <div className="h-48 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={shapChartData} layout="vertical" margin={{ top: 4, right: 16, left: 10, bottom: 4 }}>
                            <XAxis type="number" tick={{ fontSize: 10, fill: 'currentColor' }} />
                            <YAxis dataKey="feature" type="category" tick={{ fontSize: 10, fill: 'currentColor' }} width={52} />
                            <ReferenceLine x={0} stroke="currentColor" strokeOpacity={0.2} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: 'var(--card)',
                                borderColor: 'var(--border)',
                                borderRadius: '0.5rem',
                                fontSize: '11px',
                              }}
                              formatter={(val: any) => [Number(val).toFixed(4), 'SHAP Contribution']}
                            />
                            <Bar dataKey="shap" radius={[0, 4, 4, 0]}>
                              {shapChartData.map((entry, idx) => (
                                <Cell
                                  key={`shap-${idx}`}
                                  fill={entry.shap >= 0 ? '#ef4444' : '#10b981'}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </>
                  ) : (
                    <p className="type-fine-print text-amber-600 dark:text-amber-400">
                      {detail.explainability.explanation}
                    </p>
                  )}
                </div>

                {/* C. 30-Feature Inspection Table */}
                <div className="space-y-2">
                  <span className="type-caption-strong text-foreground block">
                    C. Canonical Model Input Features ({detail.features.length})
                  </span>
                  <div className="max-h-60 overflow-y-auto rounded-xl border border-border">
                    <table className="w-full text-left border-collapse type-fine-print">
                      <thead className="sticky top-0 bg-secondary border-b border-border text-muted-foreground">
                        <tr>
                          <th className="py-2 px-3">Feature</th>
                          <th className="py-2 px-3">Actual Value</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3">Scaled</th>
                          <th className="py-2 px-3">Description</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {detail.features.map((f) => (
                          <tr key={f.name}>
                            <td className="py-1.5 px-3 font-mono font-semibold text-foreground">{f.name}</td>
                            <td className="py-1.5 px-3 font-mono text-foreground">
                              {f.value !== null ? f.value : 'Not recorded'}
                            </td>
                            <td className="py-1.5 px-3 font-mono text-muted-foreground">{f.data_type}</td>
                            <td className="py-1.5 px-3 text-muted-foreground">
                              {f.transformed ? 'Yes' : 'No'}
                            </td>
                            <td className="py-1.5 px-3 text-muted-foreground">{f.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Analyst Decision & Audit Lock */}
                <div className="p-4 rounded-xl bg-secondary/40 border border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="type-caption-strong text-foreground">
                      Analyst Decision & Audit Trail
                    </span>
                    {detail.transaction.decision_locked && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        <Lock className="w-3 h-3" />
                        Decision Locked
                      </span>
                    )}
                  </div>

                  {detail.transaction.decision_locked ? (
                    <div className="type-fine-print text-muted-foreground space-y-1">
                      <p>
                        Status: <strong className="text-foreground uppercase">{detail.transaction.status}</strong>
                        {detail.transaction.reviewed_by ? ` • By ${detail.transaction.reviewed_by}` : ''}
                      </p>
                      {detail.transaction.analyst_notes && (
                        <p>Notes: {detail.transaction.analyst_notes}</p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <input
                        type="text"
                        value={decisionNote}
                        onChange={(e) => setDecisionNote(e.target.value)}
                        placeholder="Optional analyst audit notes..."
                        className="w-full bg-background border border-border rounded-lg px-3 py-1.5 type-fine-print text-foreground"
                      />
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={decisionBusy}
                          onClick={() => handleAnalystVerdict('approve')}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white type-fine-print font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve (Legitimate)</span>
                        </button>
                        <button
                          type="button"
                          disabled={decisionBusy}
                          onClick={() => handleAnalystVerdict('reject')}
                          className="flex-1 py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white type-fine-print font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Decline (Confirm Fraud)</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Live Demo Transaction Event Modal */}
      {simOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-card border border-border p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="type-tagline text-foreground">Submit Demo Transaction Event</h3>
                <p className="type-fine-print text-muted-foreground">
                  Simulation only — runs real XGBoost + TreeSHAP + DB persistence.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimOpen(false)}
                className="p-1.5 rounded-lg bg-secondary hover:bg-muted text-foreground cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRunDemoSubmission} className="space-y-3 type-fine-print">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSimPreset('fraud');
                    setSimMerchant('Luxury Watch Exchange');
                    setSimAmount('1850');
                  }}
                  className={`py-2 px-3 rounded-xl border font-semibold cursor-pointer ${
                    simPreset === 'fraud'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                      : 'bg-secondary text-muted-foreground border-border'
                  }`}
                >
                  High-Risk Fraud Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimPreset('legitimate');
                    setSimMerchant('Trader Joe\'s');
                    setSimAmount('48.50');
                  }}
                  className={`py-2 px-3 rounded-xl border font-semibold cursor-pointer ${
                    simPreset === 'legitimate'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                      : 'bg-secondary text-muted-foreground border-border'
                  }`}
                >
                  Normal Legit Profile
                </button>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-foreground block">Merchant</label>
                <input
                  type="text"
                  required
                  value={simMerchant}
                  onChange={(e) => setSimMerchant(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-foreground"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-foreground block">Amount</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-foreground font-mono"
                />
              </div>

              <button
                type="submit"
                disabled={simBusy}
                className="w-full py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-black text-white dark:bg-white dark:text-zinc-950 font-semibold cursor-pointer disabled:opacity-50"
              >
                {simBusy ? 'Evaluating with XGBoost...' : 'Evaluate & Persist Transaction'}
              </button>
            </form>

            {simResult && (
              <div className="p-3 rounded-xl bg-secondary border border-border type-fine-print space-y-1">
                {simResult.error ? (
                  <span className="text-rose-500">{simResult.error}</span>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Transaction ID</span>
                      <span className="font-mono font-semibold text-foreground">{simResult.transaction_id}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Outcome / Risk</span>
                      <span className="font-semibold text-foreground uppercase">
                        {simResult.status} ({simResult.risk_level})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">XGBoost Score</span>
                      <span className="font-mono font-semibold text-foreground">
                        {(simResult.fraud_probability * 100).toFixed(2)}%
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
