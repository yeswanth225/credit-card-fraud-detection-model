# FraudShield — Credit Card Fraud Detection System (Classical & Quantum ML)

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![XGBoost](https://img.shields.io/badge/Model-XGBoost-red)](https://xgboost.readthedocs.io/)
[![Qiskit](https://img.shields.io/badge/Quantum-Qiskit%202.5-6929C4?logo=qiskit&logoColor=white)](https://qiskit.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Tests](https://img.shields.io/badge/Backend%20Tests-16%20Passed-brightgreen)](tests/test_backend.py)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An end-to-end credit card fraud detection and real-time transaction monitoring platform combining **production classical machine learning (XGBoost + TreeSHAP)**, **quantum machine learning benchmarks (QSVC, VQC)**, a **FastAPI + SQLAlchemy backend**, and an **interactive React + TypeScript financial security dashboard**.

---

## Table of Contents

1. [System Architecture](#1-system-architecture)
2. [ML & Quantum Research Pipeline](#2-ml--quantum-research-pipeline)
3. [Backend Architecture & API Endpoints](#3-backend-architecture--api-endpoints)
4. [Security, Authentication & Fraud Controls](#4-security-authentication--fraud-controls)
5. [Database Persistence Layer](#5-database-persistence-layer)
6. [Frontend Architecture & Views](#6-frontend-architecture--views)
7. [Project Structure](#7-project-structure)
8. [Quick Start & Local Development](#8-quick-start--local-development)
9. [Deployment Notes (Render & Vercel)](#9-deployment-notes-render--vercel)
10. [Honest Capability Boundaries & Limitations](#10-honest-capability-boundaries--limitations)
11. [License](#11-license)

---

## 1. System Architecture

FraudShield connects an offline zero-leakage ML/QML research pipeline with a real-time FastAPI inference/monitoring service and a responsive React + TypeScript analyst and cardholder console:

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                     Frontend (React 19 + TypeScript + Vite)                  │
│  Sidebar Navigation • Dark/Light Theme • Recharts Telemetry • TreeSHAP UI    │
│                                                                              │
│  Views: Dashboard | Fraud Investigation | Transactions | Fraud Alerts |        │
│         Card Security | Security Center | Analytics | Settings               │
└──────────────────────────────────────┬───────────────────────────────────────┘
                                       │ HTTPS / JSON + Bearer JWT
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                       FastAPI Backend (src/api/main.py)                      │
│  CORS + GZIP Middleware • Global Exception Sanitization • Startup Seeding    │
│                                                                              │
│  Routers:                                                                    │
│  ├── /api/auth          (PBKDF2 Login, JWT Sessions, RBAC, RFC 6238 TOTP MFA)│
│  ├── /api/verification  (Predict, Batch Predict, Pre-Auth Gate, Model Info)  │
│  ├── /api/analyst       (Transactions, Investigation Explorer, Live Stats)   │
│  ├── /api/notifications (Persistent Alert Feed, Read/Approve/Decline Actions)│
│  └── /api/admin         (Benchmarks, Drift Monitor, Analyst-Only Config)     │
└──────────────┬───────────────────────────────────────────┬───────────────────┘
               │                                           │
               ▼                                           ▼
┌──────────────────────────────────────┐    ┌──────────────────────────────────┐
│     ML & Explainability Engine       │    │   SQLAlchemy Persistence Layer   │
│                                      │    │   (SQLite Dev / PostgreSQL Prod) │
│  • Phase 1: XGBoost (30 Features)    │    │                                  │
│    - StandardScaler + 0.70 Threshold │    │  • Transaction (30F + SHAP +     │
│    - Per-Tx TreeExplainer (SHAP)     │    │    idempotency_key + lock state) │
│  • Phase 2: Quantum Benchmark (4Q)   │    │  • User & UserSession (RBAC/MFA) │
│    - ZZFeatureMap + QSVC / VQC       │    │  • NotificationRecord (Deduped)  │
│    - XGBoost-4F Classical Control    │    │  • CardControl & SecurityEvent   │
└──────────────────────────────────────┘    │  • RiskPolicyConfig              │
                                            │  • LinkedAccountToken & PushToken│
                                            └──────────────────────────────────┘
```

---

## 2. ML & Quantum Research Pipeline

### Dataset & Zero-Leakage Guarantee
- **Source:** European Credit Card Fraud Detection dataset (`data/raw/creditcard.csv`) — **284,807 transactions** (284,315 legitimate / 492 fraud; **0.1727%** fraud incidence).
- **Stratified Split:** 60% Train (`170,883`), 20% Validation (`56,962`), 20% Test (`56,962`) with `random_state=42` (`len(train ∩ test) == 0`).
- **Zero Data Leakage:**
  - `StandardScaler` (`phase1/data/scaler.joblib`) and `MinMaxScaler([-π, π])` are fitted **exclusively on the training split**.
  - Top 4 quantum features (`V14`, `V4`, `V12`, `V8`) are selected from Phase 1 training feature importances.
  - The classical production decision threshold (`0.70`) is tuned on the validation split and kept fixed during evaluation and live inference.

### Benchmark Results

| Model | Features | Qubits | Training Size | PR-AUC (Primary) | ROC-AUC | F1 Score | Recall | Precision | FPR | Train Time |
|:---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **XGBoost (Phase 1 Baseline)** | 30 | N/A | 227,845 | **0.8716** | **0.9692** | **0.8723** | 0.8367 | 0.9111 | 0.00014 | ~4 min |
| **XGBoost-4F (Classical Control)** | 4 | N/A | 150 | 1.0000* | 1.0000* | 0.0606 | 1.0000 | 0.0313 | 0.1558 | 0.14 s |
| **QSVC (Quantum Kernel SVM)** | 4 | 4 | 150 | 0.0333 | 0.8543 | 0.0211 | 1.0000 | 0.0106 | 0.4673 | 51.4 s |
| **VQC (Variational QC)** | 4 | 4 | 150 | 0.0152 | 0.6734 | 0.0000 | 0.0000 | 0.0000 | 0.1407 | 4.6 s |

*\*Statistical Caveat:* Phase 2 quantum subsamples contain small test fraud counts with wide confidence intervals; Phase 1 XGBoost evaluated on 56,962 test transactions provides the authoritative benchmark.

### Generated Visualizations (`phase2/results/plots/`)
- `pr_curve_comparison.png`, `roc_curve_comparison.png`, `model_comparison_bar.png`
- `feature_importance_top4.png`, `confusion_matrices.png`, `computational_cost_comparison.png`
- `class_distribution.png`, `quantum_circuit_diagram.png`

---

## 3. Backend Architecture & API Endpoints

The FastAPI application entry point is `src/api/main.py` (`app`).

| Router Prefix | Module | Key Endpoints & Responsibilities |
|:---|:---|:---|
| `/api/auth` | `src/api/auth.py` | `POST /login`, `POST /logout`, `GET /me`, `GET /providers`, `POST /oauth/{provider}/authorize`, `POST /mfa/setup`, `POST /mfa/enable`, `POST /mfa/disable`, `GET/POST /security/linked-accounts`, `GET/POST /security/push-devices`, `GET/POST /security/risk-policy` |
| `/api/verification` | `src/api/verification.py` | `POST /predict` (classical XGBoost + optional quantum comparison), `POST /batch-predict`, `GET /model-info`, `POST /pre-auth` (atomic pre-authorization gate, card control enforcement, idempotency, TreeSHAP persistence, notification emission) |
| `/api/analyst` | `src/api/analyst.py` | `GET /transactions` (deduplicated DB + reference dataset list), `GET /transactions/{id}` (full 30 features + TreeSHAP), `POST /review/{id}` (analyst-only + decision locking), `GET /metrics`, `GET /live-stats`, `GET /investigation/transactions`, `GET /investigation/transactions/{id}`, `GET /investigation/compare`, `GET /investigation/export` (analyst-only CSV), `GET/POST /card/*`, `GET /security-events` |
| `/api/notifications` | `src/api/notifications.py` | `GET ""`, `POST /{id}/read`, `POST /read-all`, `POST /{id}/action` (analyst-only approve/decline with decision locking) |
| `/api/admin` | `src/api/admin.py` | `GET /models`, `GET /benchmarks`, `GET /drift-monitor`, `GET /system-health`, `POST /retrain`, `POST /thresholds` (analyst-only) |
| `/` & `/health` | `src/api/main.py` | Service metadata, component readiness (`classical_model`, `quantum_models`, `database`), OpenAPI `/docs` and `/redoc` |

---

## 4. Security, Authentication & Fraud Controls

- **Password & Token Security (`src/api/security_utils.py`):**
  - Passwords hashed with `PBKDF2-HMAC-SHA256` (200,000 iterations, random salt).
  - Sessions use `HMAC-SHA256` signed JWTs backed by server-side `UserSession` records (supporting immediate revocation on logout).
- **Role-Based Access Control (RBAC):**
  - `analyst` / `admin` role (`require_analyst`) required for transaction review decisions, notification approve/decline actions, investigation CSV exports, risk policy updates, and admin configuration endpoints.
  - Seeded demo accounts (`seed_default_users`):
    - Analyst: `alex.vance@fraudshield.internal` (override password via `DEMO_ANALYST_PASSWORD`)
    - Cardholder: `eleanor.vance@fraudshield.me` (override password via `DEMO_CARDHOLDER_PASSWORD`)
- **RFC 6238 TOTP Multi-Factor Authentication:**
  - Users can generate a Base32 TOTP secret (`/api/auth/mfa/setup`), verify a 6-digit authenticator code (`/api/auth/mfa/enable`), and enforce MFA on `/api/auth/login`.
- **Sensitive Credential Rejection & Input Sanitization:**
  - `assert_no_sensitive_credentials` rejects payloads containing raw `pan`, `cvv`, `pin`, or `bank_password` fields with **HTTP 422**.
  - `sanitize_text` strips control characters and caps string lengths; global exception handler prevents stack trace leakage.
- **Decision Locking & Idempotency:**
  - Finalized transactions (`approved` / `rejected` / `decision_locked=True`) reject duplicate decision overrides with **HTTP 409 Conflict**.
  - `/api/verification/pre-auth` deduplicates repeated submissions via `idempotency_key` and `transaction_id`.

---

## 5. Database Persistence Layer

Configured via `DATABASE_URL` in `src/database/connection.py` (defaults to SQLite `sqlite:///./data/fraud_detection.db`, Postgres-compatible via `psycopg2-binary`):

- `Transaction`: Stores `transaction_id`, `amount`, `time_delta`, 30 `features`, `merchant`, `category`, `source`, `idempotency_key`, classical/quantum probabilities, persisted TreeSHAP explanations, `status`, `reviewed_by`, `decision_locked`, `risk_level`, `prediction_timestamp`, and optional `ground_truth_label`.
- `User` & `UserSession`: Credentials, role (`analyst` / `cardholder`), TOTP MFA secret/status, and revocable session records.
- `NotificationRecord`: Persistent alert records with `dedupe_key`, severity, read state, and action state.
- `CardControl` & `SecurityEvent`: Persistent card freeze state, spending limits, channel toggles (international, online, ATM), auto-freeze on fraud, and security audit trail.
- `RiskPolicyConfig`: Configurable high-value escalation and step-up rules (with locked ML threshold `0.70`).
- `LinkedAccountToken` & `PushDeviceToken`: Tokenized bank references (masked suffix + token only) and FCM device token registrations.

---

## 6. Frontend Architecture & Views

Built with **React 19**, **TypeScript**, **Vite 6**, **Tailwind CSS v4**, **Lucide Icons**, and **Recharts** (`frontend/`):

- **Navigation & Theme:** Collapsible/responsive left **Sidebar** + **TopBar** (global search, live API status indicator, single dark/light theme switcher, notification bell with unread count and quick `Inspect` / `Approve` / `Decline` actions).
- **Views (`frontend/src/components/views/`):**
  - `DashboardView`: Overview KPIs, spending & protection stream, recent transactions, and card status summary.
  - `FraudInvestigationView`: Server-side search, multi-criteria filtering, pagination, 30-feature inspection, per-transaction TreeSHAP bar chart, side-by-side Fraud vs. Legitimate comparison, Evaluation Mode, Demo Transaction Event simulator, and analyst-only CSV export.
  - `TransactionsView`: Searchable transaction ledger with status pills and slide-over `TransactionDetailModal`.
  - `FraudAlertsView`: Actionable alert queue with inline feedback banners, automatic 409 lock handling, and finalized decision badges.
  - `CardSecurityView` & `SecurityCenterView`: Card freeze/unfreeze controls, channel restrictions, spending limit controls, and security event timeline.
  - `AnalyticsView`: Explicitly separates **Live Database Monitoring Statistics** (unverified model predictions from `/api/analyst/live-stats`) from **Historical Phase 1 Model Evaluation Metrics** (56,962 ground-truth test transactions).
  - `SettingsView`: Account preferences, theme settings, notification channels, RFC 6238 TOTP MFA enrollment, OAuth/Hardware Enclave status, tokenized bank account linking, push device token registration, and risk policy configuration.

---

## 7. Project Structure

```
.
├── data/
│   ├── raw/creditcard.csv                  # European Cardholder dataset (284,807 rows)
│   └── processed/                          # Processed splits & scalers
├── docs/                                   # Architecture and project documentation
├── frontend/
│   ├── src/
│   │   ├── components/                     # Sidebar, TopBar, modals, admin, auth, views/
│   │   ├── hooks/                          # useCardControls, useAdminConfig, useSecurityActivity
│   │   ├── services/api.ts                 # Typed API client + Bearer token management
│   │   ├── utils/                          # Adapters, formatters, transaction enricher
│   │   ├── App.tsx                         # Main application shell & routing
│   │   └── types.ts                        # Shared TypeScript interfaces
│   └── package.json
├── phase1/                                 # Phase 1 XGBoost model, scaler & training artifacts
├── phase2/                                 # Phase 2 QML pipeline (QSVC, VQC, circuits, plots)
├── src/
│   ├── api/
│   │   ├── main.py                         # FastAPI app, CORS, lifespan, exception handler
│   │   ├── auth.py                         # Login, sessions, RBAC, TOTP MFA, security settings
│   │   ├── verification.py                 # Predict, batch-predict, pre-auth gate
│   │   ├── analyst.py                      # Transactions, Investigation Explorer, live stats
│   │   ├── notifications.py                # Persistent notifications & actions
│   │   ├── admin.py                        # Benchmarks, drift monitor, thresholds
│   │   └── security_utils.py               # PBKDF2, JWT, TOTP, credential rejection, sanitization
│   ├── database/
│   │   ├── connection.py                   # SQLAlchemy engine, session factory, additive migrations
│   │   └── models.py                       # ORM models
│   ├── ml/                                 # Quantum model inference wrapper
│   └── config.py                           # Thresholds (0.70 / 0.30) & canonical feature names
├── tests/
│   └── test_backend.py                     # Automated pytest suite (16 tests)
├── requirements.txt                        # Core Python backend dependencies
└── README.md
```

---

## 8. Quick Start & Local Development

### Prerequisites
- **Python 3.10+** (verified on Python 3.11)
- **Node.js 18+** & npm
- Dataset placed at `data/raw/creditcard.csv` (and Phase 1 artifacts in `phase1/data/`)

### 1. Start the Backend (FastAPI — Port 8000)
```bash
# Install backend dependencies
pip install -r requirements.txt

# Start FastAPI server from repository root
python -m uvicorn src.api.main:app --host 0.0.0.0 --port 8000
```
- Health Check: `http://localhost:8000/health`
- Swagger UI: `http://localhost:8000/docs`

### 2. Start the Frontend (React + Vite — Port 3000)
```bash
cd frontend
npm install
npm run dev
```
- Optionally configure `frontend/.env.local` with:
  ```env
  VITE_API_BASE_URL=http://localhost:8000
  VITE_DATA_MODE=live
  ```

### 3. Run Verification Tests & Production Build
```bash
# Backend test suite (from project root)
pytest tests/test_backend.py -v

# Frontend typecheck and production build
cd frontend
npm run lint
npm run build
```

### 4. Run Phase 2 Quantum ML Benchmarks (Optional)
```bash
pip install -r phase2/requirements_quantum.txt
python -m phase2.experiments.phase2_benchmark_real --quick-test
```

---

## 9. Deployment Notes (Render & Vercel)

- **Backend (Render):**
  - Build command: `pip install -r requirements.txt`
  - Start command: `uvicorn src.api.main:app --host 0.0.0.0 --port $PORT`
  - Environment variables: `CORS_ORIGINS` (your Vercel frontend URL), `JWT_SECRET_KEY` (recommended in production), and optional `DATABASE_URL` (PostgreSQL recommended for persistent production storage, since Render free-tier ephemeral SQLite resets on redeploy).
- **Frontend (Vercel):**
  - Root directory: `frontend`
  - Build command: `npm run build`
  - Output directory: `dist`
  - Environment variables: `VITE_API_BASE_URL` (your Render backend URL), `VITE_DATA_MODE=live`.

---

## 10. Honest Capability Boundaries & Limitations

- **OAuth 2.0 Providers:** `GET /api/auth/providers` and `POST /api/auth/oauth/{provider}/authorize` are implemented and return `501` until `OAUTH_GOOGLE_CLIENT_ID`/`SECRET` or `OAUTH_GITHUB_CLIENT_ID`/`SECRET` are configured.
- **Push Notifications (FCM) & Bank Linking:** Device push tokens and tokenized bank references are persisted in the database, while live push dispatch and external open-banking verification await provider credentials.
- **Hardware Enclave & Physical POS Blocking:** Standard web browsers cannot directly attest iOS Secure Enclave / Android Keystore keys without native SDK or WebAuthn integration, and physical POS blocking requires card-network/issuer processor integration.
- **Quantum ML Assessment:** No quantum advantage is claimed on tabular financial data; 30-feature classical XGBoost substantially outperforms 4-qubit QSVC/VQC models.

---

## 11. License

MIT License — see [LICENSE](LICENSE) for details.
