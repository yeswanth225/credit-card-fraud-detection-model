/**
 * FraudShield API Service Layer
 * 
 * Provides type-safe communication with the FastAPI backend.
 * Respects strict separation between:
 * - fraud_probability: raw XGBoost predicted probability score
 * - prediction_certainty: distance from 0.50 boundary (max(p, 1-p)), not calibrated confidence
 * - risk_score: application composite risk score (0-100)
 */

export interface TransactionInput {
  amount?: number;
  time_delta?: number;
  features?: Record<string, number>;
}

export interface ModelMetadata {
  name: string;
  version: string;
  features: number;
  threshold: number;
}

export interface PredictionResponse {
  transaction_id: string;
  is_fraud: boolean;
  fraud_probability: number;
  decision_threshold: number;
  prediction_certainty: number;
  model: ModelMetadata;
  // Backward compatibility fields
  is_fraud_classical: boolean;
  fraud_probability_classical: number;
  confidence_classical: number;
  is_fraud_quantum?: boolean | null;
  fraud_probability_quantum?: number | null;
  confidence_quantum?: number | null;
  explanation_classical: {
    model: string;
    threshold: number;
    decision: string;
    fraud_probability: number;
    probability: number;
    top_features: Array<{ feature: string; importance: number; value: number }>;
    prediction_certainty: number;
    confidence: number;
    training_samples: number;
  };
  explanation_quantum?: Record<string, unknown> | null;
  model_agreement?: boolean | null;
  recommendation: string;
}

export interface BatchPredictionResponse {
  results: PredictionResponse[];
  summary: {
    total_transactions: number;
    flagged_fraud: number;
    fraud_rate: number;
    avg_confidence: number;
    quantum_agreement_rate?: number;
  };
}

export interface SHAPValue {
  feature: string;
  value: number;
  base_value: number;
}

export interface TransactionDetail {
  id: string;
  amount: number;
  timestamp: string;
  features: Record<string, number>;
  model_verdict: 'fraud' | 'clear';
  fraud_probability: number;
  confidence: number;
  shap_values: SHAPValue[];
  explanation: string;
  database_id?: number | null;
  analyst_notes?: string | null;
  reviewed_at?: string | null;
}

export interface TransactionListItem {
  id: string;
  merchant: string;
  amount: number;
  timestamp: string;
  fraud_score: number;
  status: string;
  reviewed?: boolean;
  decision_locked?: boolean;
  analyst_notes?: string | null;
}

export interface MetricsResponse {
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
  roc_curve: { fpr: number[]; tpr: number[]; auc: number };
  pr_curve: { precision: number[]; recall: number[] };
  feature_importance: Record<string, number>;
  metrics: Record<string, number>;
}

export interface ModelInfoResponse {
  classical_model: {
    type: string;
    version: string;
    threshold: number;
    metrics: Record<string, number>;
    training_samples: number;
    test_samples: number;
  };
  quantum_models: Record<string, unknown>;
  features_selected: {
    classical: string[];
    quantum: string[];
  };
  note: string;
}

export interface HealthCheckResponse {
  status: string;
  classical_model: string;
  quantum_models: string;
  database: string;
}

export interface CardStatusResponse {
  card_id: string;
  card_last4: string;
  card_holder: string;
  expiry: string;
  is_frozen: boolean;
  frozen_reason?: string | null;
  auto_freeze_on_fraud: boolean;
  spending_limit: number;
  international_allowed: boolean;
  online_payments_allowed: boolean;
  atm_withdrawals_allowed: boolean;
  updated_at: string;
}

export interface SecurityEventItem {
  id: number;
  event_id: string;
  event_type: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  description: string;
  transaction_id?: string | null;
  timestamp: string;
}

export interface PreAuthRequest {
  transaction_id?: string;
  amount: number;
  merchant?: string;
  category?: string;
  source?: string;
  idempotency_key?: string;
  card_id?: string;
  time_delta?: number;
  features?: Record<string, number>;
}

export interface PreAuthResponse {
  transaction_id: string;
  amount: number;
  merchant: string;
  status: 'approved' | 'hold' | 'pending_verification' | 'declined_frozen';
  authorization_outcome: 'approved' | 'hold' | 'step_up' | 'declined';
  risk_level: 'low' | 'medium' | 'high';
  fraud_probability: number;
  decision_threshold: number;
  prediction_certainty: number;
  card_frozen: boolean;
  auto_freeze_triggered: boolean;
  explanation: string;
  top_contributing_features: Array<{ feature: string; importance: number; value: number }>;
  security_event_id?: string | null;
  created_at: string;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly detail: string;
  public readonly isNetworkError: boolean;
  public readonly isTimeout: boolean;

  constructor(message: string, status = 0, detail = '', isNetworkError = false, isTimeout = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail || message;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
  }
}

export type DataMode = 'demo' | 'live';

export class FraudShieldApiService {
  private readonly baseUrl: string;
  private readonly dataMode: DataMode;
  private readonly defaultTimeoutMs: number;

  constructor() {
    // Check both VITE_API_BASE_URL and VITE_API_URL (used across deployment docs)
    const envUrl = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL;
    // Fallback to empty string in production (enables relative path rewrites) or localhost in dev
    const defaultUrl = import.meta.env.DEV ? 'http://localhost:8000' : '';
    this.baseUrl = (envUrl || defaultUrl).replace(/\/+$/, '');
    this.dataMode = (import.meta.env.VITE_DATA_MODE === 'live' ? 'live' : 'demo');
    // 30-second default timeout to handle free-tier cloud cold starts (e.g., Render spin-up)
    this.defaultTimeoutMs = 30000;
  }

  public getDataMode(): DataMode {
    return this.dataMode;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public getAuthToken(): string | null {
    try {
      return sessionStorage.getItem('fraudshield_access_token');
    } catch {
      return null;
    }
  }

  public getAccessToken(): string | null {
    return this.getAuthToken();
  }

  public setAuthSession(token: string, user: Record<string, unknown>): void {
    try {
      sessionStorage.setItem('fraudshield_access_token', token);
      sessionStorage.setItem('fraudshield_user', JSON.stringify(user));
    } catch {}
  }

  public clearAuthSession(): void {
    try {
      sessionStorage.removeItem('fraudshield_access_token');
      sessionStorage.removeItem('fraudshield_user');
    } catch {}
  }

  public getCurrentUser(): { user_id: string; email: string; full_name: string; role: string; mfa_enabled: boolean } | null {
    try {
      const raw = sessionStorage.getItem('fraudshield_user');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  private async request<T>(path: string, options: RequestInit = {}, timeoutMs = this.defaultTimeoutMs): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const token = this.getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...options,
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorDetail = response.statusText;
        try {
          const errorJson = await response.json();
          errorDetail = errorJson.detail || errorJson.message || JSON.stringify(errorJson);
        } catch {
          // Response body was not JSON
        }
        throw new ApiError(
          `API request failed with HTTP ${response.status}: ${errorDetail}`,
          response.status,
          errorDetail
        );
      }

      return (await response.json()) as T;
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      if (err instanceof ApiError) {
        throw err;
      }

      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new ApiError(
          `Request timed out after ${timeoutMs / 1000}s. If your backend is hosted on Render or another free tier, it may take 50-60s to wake up from idle. Please retry in a few seconds.`,
          0,
          'Timeout',
          false,
          true
        );
      }

      const message = err instanceof Error ? err.message : 'Unknown network failure';
      throw new ApiError(`Network error: ${message}`, 0, message, true, false);
    }
  }

  /**
   * Predict fraud status for a single transaction.
   * Parameter useQuantum defaults to false for Phase 1 canonical inference.
   */
  public async predict(transaction: TransactionInput, useQuantum = false): Promise<PredictionResponse> {
    const query = useQuantum ? '?use_quantum=true' : '?use_quantum=false';
    return this.request<PredictionResponse>(`/api/verification/predict${query}`, {
      method: 'POST',
      body: JSON.stringify(transaction),
    });
  }

  /**
   * Batch predict fraud status for multiple transactions.
   */
  public async batchPredict(transactions: TransactionInput[], useQuantum = false): Promise<BatchPredictionResponse> {
    const query = useQuantum ? '?use_quantum=true' : '?use_quantum=false';
    return this.request<BatchPredictionResponse>(`/api/verification/batch-predict${query}`, {
      method: 'POST',
      body: JSON.stringify(transactions),
    });
  }

  /**
   * List transactions for review from backend.
   */
  public async listTransactions(params: { limit?: number; skip?: number; status?: string } = {}): Promise<TransactionListItem[]> {
    const searchParams = new URLSearchParams();
    if (params.limit !== undefined) searchParams.set('limit', params.limit.toString());
    if (params.skip !== undefined) searchParams.set('skip', params.skip.toString());
    if (params.status) searchParams.set('status', params.status);

    const qs = searchParams.toString() ? `?${searchParams.toString()}` : '';
    return this.request<TransactionListItem[]>(`/api/analyst/transactions${qs}`, {
      method: 'GET',
    });
  }

  /**
   * Get transaction details with SHAP explanation from backend.
   */
  public async getTransaction(transactionId: string): Promise<TransactionDetail> {
    return this.request<TransactionDetail>(`/api/analyst/transactions/${encodeURIComponent(transactionId)}`, {
      method: 'GET',
    });
  }

  /**
   * Get model metrics including confusion matrix and PR/ROC curves.
   */
  public async getMetrics(): Promise<MetricsResponse> {
    return this.request<MetricsResponse>('/api/analyst/metrics', {
      method: 'GET',
    });
  }

  /**
   * Review a transaction and record decision in backend audit trail.
   */
  public async reviewTransaction(transactionId: string, action: 'approve' | 'reject' | 'flag', notes = ''): Promise<{ transaction_id: string; action: string; notes: string; status: string }> {
    const searchParams = new URLSearchParams({ action, notes });
    return this.request(`/api/analyst/review/${encodeURIComponent(transactionId)}?${searchParams.toString()}`, {
      method: 'POST',
    });
  }

  /**
   * Get classical model metadata and benchmark info.
   */
  public async getModelInfo(): Promise<ModelInfoResponse> {
    return this.request<ModelInfoResponse>('/api/verification/model-info', {
      method: 'GET',
    });
  }

  /**
   * System health check.
   */
  public async checkHealth(timeoutMs = 15000): Promise<HealthCheckResponse> {
    return this.request<HealthCheckResponse>('/api/verification/health', {
      method: 'GET',
    }, timeoutMs);
  }

  /**
   * Retrieve canonical card status and freeze controls.
   */
  public async getCardStatus(cardId = 'card_default'): Promise<CardStatusResponse> {
    return this.request<CardStatusResponse>(`/api/analyst/card-status?card_id=${encodeURIComponent(cardId)}`, {
      method: 'GET',
    });
  }

  /**
   * Toggle manual card freeze (canonical source in Card Settings).
   */
  public async updateCardFreeze(freeze: boolean, reason?: string, cardId = 'card_default'): Promise<CardStatusResponse> {
    return this.request<CardStatusResponse>('/api/analyst/card-freeze', {
      method: 'POST',
      body: JSON.stringify({ freeze, reason, card_id: cardId }),
    });
  }

  /**
   * Update card security policies (spending limits, auto-freeze).
   */
  public async updateCardSettings(settings: Partial<CardStatusResponse>): Promise<CardStatusResponse> {
    return this.request<CardStatusResponse>('/api/analyst/card-settings', {
      method: 'POST',
      body: JSON.stringify(settings),
    });
  }

  /**
   * Fetch recent security events and prevention audit telemetry.
   */
  public async getSecurityEvents(limit = 50): Promise<SecurityEventItem[]> {
    return this.request<SecurityEventItem[]>(`/api/analyst/security-events?limit=${limit}`, {
      method: 'GET',
    });
  }

  /**
   * Verify and release a held or pending transaction.
   */
  public async verifyAndReleaseTransaction(
    transactionId: string,
    action: 'approve' | 'reject' = 'approve',
    notes = 'Verified legitimate by cardholder'
  ): Promise<{ status: string; transaction_id: string; action: string; new_status: string; message: string }> {
    return this.request(`/api/analyst/verify-release/${encodeURIComponent(transactionId)}`, {
      method: 'POST',
      body: JSON.stringify({ action, notes }),
    });
  }

  /**
   * Evaluate a transaction prior to authorization (pre-auth fraud prevention).
   */
  public async evaluatePreAuth(payload: PreAuthRequest): Promise<PreAuthResponse> {
    return this.request<PreAuthResponse>('/api/verification/pre-auth', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // ───────── Authentication, MFA, OAuth & Security ─────────

  public async login(email: string, password: string, totp_code?: string): Promise<{
    status: string;
    access_token?: string;
    expires_in?: number;
    mfa_required: boolean;
    user: { user_id: string; email: string; full_name: string; role: string; mfa_enabled: boolean };
  }> {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(totp_code ? { totp_code } : {}) }),
    });
  }

  public async logout(): Promise<void> {
    try {
      await this.request('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout; always clear client session
    } finally {
      this.clearAuthSession();
    }
  }

  public async getAuthProviders(): Promise<{
    password_auth: boolean;
    totp_mfa: boolean;
    oauth_providers: Record<string, { configured: boolean; required_env: string[] }>;
    hardware_secure_enclave: { supported_in_browser: boolean; note: string };
  }> {
    return this.request('/api/auth/providers', { method: 'GET' });
  }

  public async setupMfa(): Promise<{ mfa_enabled: boolean; secret: string; otpauth_uri: string }> {
    return this.request('/api/auth/mfa/setup', { method: 'POST' });
  }

  public async enableMfa(code: string): Promise<{ status: string; mfa_enabled: boolean }> {
    return this.request('/api/auth/mfa/enable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  public async disableMfa(code: string): Promise<{ status: string; mfa_enabled: boolean }> {
    return this.request('/api/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
  }

  public async getLinkedAccounts(): Promise<{ provider_configured: boolean; accounts: any[] }> {
    return this.request('/api/auth/security/linked-accounts', { method: 'GET' });
  }

  public async registerLinkedAccount(payload: {
    provider: string;
    tokenized_ref: string;
    institution_name: string;
    account_mask: string;
  }): Promise<any> {
    return this.request('/api/auth/security/linked-accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async getPushDevices(): Promise<{ fcm_configured: boolean; devices: any[] }> {
    return this.request('/api/auth/security/push-devices', { method: 'GET' });
  }

  public async registerPushDevice(payload: {
    device_label: string;
    platform: 'web' | 'ios' | 'android';
    fcm_token: string;
  }): Promise<any> {
    return this.request('/api/auth/security/push-devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async getRiskPolicy(): Promise<{
    policy_id: string;
    high_value_escalation_amount: number;
    offline_verification_required_above: number;
    require_step_up_on_new_device: boolean;
    ml_decision_threshold_locked: number;
    offline_authorization_note: string;
  }> {
    return this.request('/api/auth/security/risk-policy', { method: 'GET' });
  }

  public async updateRiskPolicy(payload: {
    high_value_escalation_amount: number;
    offline_verification_required_above: number;
    require_step_up_on_new_device: boolean;
  }): Promise<any> {
    return this.request('/api/auth/security/risk-policy', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // ───────── Notifications ─────────

  public async getNotifications(unreadOnly = false, limit = 50): Promise<{
    unread_count: number;
    notifications: Array<{
      id: string;
      transaction_id?: string | null;
      severity: 'info' | 'warning' | 'critical';
      title: string;
      message: string;
      risk_level: string;
      amount?: number | null;
      is_read: boolean;
      acknowledged_by?: string | null;
      created_at?: string | null;
    }>;
  }> {
    return this.request(`/api/notifications?unread_only=${unreadOnly}&limit=${limit}`, { method: 'GET' });
  }

  public async markNotificationRead(notificationId: string): Promise<any> {
    return this.request(`/api/notifications/${encodeURIComponent(notificationId)}/read`, { method: 'POST' });
  }

  public async actOnNotification(
    notificationId: string,
    action: 'approve' | 'decline',
    notes?: string
  ): Promise<any> {
    return this.request(`/api/notifications/${encodeURIComponent(notificationId)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action, ...(notes ? { notes } : {}) }),
    });
  }

  // ───────── Fraud Investigation & Live Stats ─────────

  public async searchInvestigationTransactions(params: Record<string, string | number | undefined>): Promise<{
    items: any[];
    total: number;
    page: number;
    page_size: number;
    total_pages: number;
    categories: string[];
  }> {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) query.set(k, String(v));
    });
    return this.request(`/api/analyst/investigation/transactions?${query.toString()}`, { method: 'GET' });
  }

  public async getInvestigationDetail(transactionId: string): Promise<any> {
    return this.request(`/api/analyst/investigation/transactions/${encodeURIComponent(transactionId)}`, {
      method: 'GET',
    });
  }

  public async compareInvestigationTransactions(fraudId: string, legitId: string): Promise<any> {
    const query = new URLSearchParams({ fraud_id: fraudId, legit_id: legitId });
    return this.request(`/api/analyst/investigation/compare?${query.toString()}`, { method: 'GET' });
  }

  public async exportInvestigationCsv(params: Record<string, string | number | undefined>): Promise<string> {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) query.set(k, String(v));
    });
    const token = this.getAuthToken();
    const res = await fetch(`${this.baseUrl}/api/analyst/investigation/export?${query.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      let detail = res.statusText;
      try {
        const j = await res.json();
        detail = j.detail || detail;
      } catch {}
      throw new ApiError(`Export failed (HTTP ${res.status}): ${detail}`, res.status, detail);
    }
    return res.text();
  }

  public async getLiveStats(): Promise<{
    total_live_transactions: number;
    total_live_volume: number;
    fraud_predicted_count: number;
    legitimate_predicted_count: number;
    status_breakdown: { approved: number; declined: number; hold: number; pending: number };
    risk_distribution: { low: number; medium: number; high: number };
    note: string;
  }> {
    return this.request('/api/analyst/live-stats', { method: 'GET' });
  }
}

// Singleton export
export const apiService = new FraudShieldApiService();
