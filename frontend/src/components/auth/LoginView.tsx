import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Shield,
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  Cpu,
  KeyRound,
  AlertCircle,
} from 'lucide-react';
import { NetworkMeshBackground } from './NetworkMeshBackground';
import { apiService, ApiError } from '../../services/api';

interface LoginViewProps {
  onLogin: () => void;
  reducedMotion?: boolean;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLogin, reducedMotion = false }) => {
  const [email, setEmail] = useState('alex.vance@fraudshield.internal');
  const [password, setPassword] = useState('FraudShield#Analyst2026');
  const [totpCode, setTotpCode] = useState('');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [oauthConfigured, setOauthConfigured] = useState<{ google: boolean; github: boolean }>({
    google: false,
    github: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    apiService
      .getAuthProviders()
      .then((res) => {
        setOauthConfigured({
          google: Boolean(res.oauth_providers?.google?.configured),
          github: Boolean(res.oauth_providers?.github?.configured),
        });
      })
      .catch(() => {});
  }, []);

  const performLogin = async (loginEmail: string, loginPass: string, code?: string) => {
    setIsSubmitting(true);
    setAuthError(null);
    try {
      const res = await apiService.login(loginEmail, loginPass, code);
      if (res.mfa_required) {
        setMfaRequired(true);
        setIsSubmitting(false);
        return;
      }
      if (res.access_token) {
        apiService.setAuthSession(res.access_token, res.user);
        onLogin();
        return;
      }
      setAuthError('Authentication did not return a valid session token.');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 422)) {
        setAuthError(err.detail || err.message);
      } else if (apiService.getDataMode() === 'demo') {
        // Offline demo mode fallback only when backend is unreachable
        onLogin();
        return;
      } else {
        setAuthError(err instanceof Error ? err.message : 'Unable to reach authentication server.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email, password, mfaRequired ? totpCode : undefined);
  };

  const handleQuickDemoAccess = () => {
    performLogin('alex.vance@fraudshield.internal', 'FraudShield#Analyst2026');
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between items-center px-4 py-8 sm:py-12 bg-[#F8FAFC] dark:bg-[#0A0A0B] text-zinc-900 dark:text-[#EDEDED] overflow-x-hidden selection:bg-[#6366F1]/30 selection:text-white transition-colors duration-200">
      {/* 1. Ambient 3D Network Mesh Background (Exclusive to Login/Landing) */}
      <NetworkMeshBackground reducedMotion={reducedMotion} />

      {/* Top Brand Bar */}
      <header className="relative z-10 w-full max-w-5xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 text-white dark:bg-[#6366F1]/15 dark:border-[#6366F1]/30 dark:text-[#818CF8] flex items-center justify-center shadow-xs">
            <Shield className="w-5 h-5 stroke-[2.2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-heading text-[19px] font-semibold tracking-[-0.022em] text-zinc-900 dark:text-white">
                FraudShield
              </span>
              <span className="px-1.5 py-0.5 rounded type-micro-legal font-mono text-zinc-700 bg-zinc-200 border border-zinc-300 dark:text-[#818CF8] dark:bg-[#6366F1]/15 dark:border-[#6366F1]/30">
                SOC v4.2
              </span>
            </div>
            <p className="type-fine-print text-zinc-500 dark:text-[#7E7E94] hidden sm:block mt-0.5">
              Credit Card Fraud Prevention & Telemetry
            </p>
          </div>
        </div>

        {/* Live Network Status Indicator */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-[#131317] border border-zinc-200 dark:border-[#23232C] type-fine-print text-zinc-600 dark:text-[#A4A4B4] shadow-xs">
          <span className="inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          <span className="type-fine-print text-zinc-700 dark:text-[#C2C2D4] font-semibold">System operational</span>
        </div>
      </header>

      {/* Center: High-Contrast Login Card */}
      <main className="relative z-10 w-full max-w-md my-auto py-6">
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-2xl bg-white/95 dark:bg-[#131316]/95 backdrop-blur-xl border border-zinc-200 dark:border-[#262633] p-6 sm:p-8 shadow-2xl space-y-6 text-zinc-900 dark:text-white"
        >
          {/* Card Title & Explainer */}
          <div className="space-y-2 text-center sm:text-left">
            <h1 className="font-heading text-[24px] sm:text-[28px] font-semibold text-zinc-900 dark:text-white leading-[1.15] tracking-[-0.024em]">
              Sign In to Operations Console
            </h1>
            <p className="type-caption text-zinc-500 dark:text-[#8E8EA2]">
              Verify transactions, calibrate cost thresholds, and inspect real-time risk telemetry.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email Field */}
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block type-caption-strong text-zinc-700 dark:text-[#C5C5D6]"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-[#727288]" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="analyst@fraudshield.internal"
                  className="w-full bg-zinc-50 dark:bg-[#0D0D11] border border-zinc-200 dark:border-[#23232F] rounded-xl pl-10 pr-4 py-2.5 type-caption text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-[#5A5A6E] focus:outline-none focus:border-zinc-900 dark:focus:border-[#6366F1] focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-[#6366F1]/20 font-mono transition-colors"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="block type-caption-strong text-zinc-700 dark:text-[#C5C5D6]"
                >
                  Password
                </label>
                <span className="type-fine-print text-zinc-500 hover:text-zinc-900 dark:text-[#7A7A90] dark:hover:text-[#A5B4FC] cursor-pointer transition-colors">
                  Reset credentials?
                </span>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-[#727288]" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter security key"
                  className="w-full bg-zinc-50 dark:bg-[#0D0D11] border border-zinc-200 dark:border-[#23232F] rounded-xl pl-10 pr-11 py-2.5 type-caption text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-[#5A5A6E] focus:outline-none focus:border-zinc-900 dark:focus:border-[#6366F1] focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-[#6366F1]/20 font-mono transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:text-[#727288] dark:hover:text-white transition-colors p-0.5"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Remember workstation */}
            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-2 cursor-pointer type-fine-print text-zinc-600 dark:text-[#8E8EA2] select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-zinc-300 dark:border-[#2E2E3C] bg-white dark:bg-[#0D0D11] text-zinc-900 dark:text-[#6366F1] focus:ring-zinc-900/20 dark:focus:ring-[#6366F1]/25 focus:ring-offset-0 transition-colors"
                />
                <span>Remember session on this device</span>
              </label>
              <div className="flex items-center gap-1 type-fine-print font-mono text-emerald-600 dark:text-[#22C55E]">
                <CheckCircle2 className="w-3 h-3" />
                <span>MFA Verified</span>
              </div>
            </div>

            {/* TOTP MFA Input when enabled on account */}
            {mfaRequired && (
              <div className="space-y-1.5 p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25">
                <label
                  htmlFor="login-totp"
                  className="block type-caption-strong text-zinc-800 dark:text-white"
                >
                  Authenticator MFA Code (6 digits)
                </label>
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full bg-white dark:bg-[#0D0D11] border border-zinc-300 dark:border-[#23232F] rounded-xl px-3.5 py-2 type-caption text-zinc-900 dark:text-white font-mono tracking-widest"
                />
              </div>
            )}

            {authError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 type-fine-print flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {/* Submit Button */}
            <div className="pt-2 space-y-2.5">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl type-body text-white bg-zinc-900 hover:bg-black dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] active:scale-[0.98] transition-all cursor-pointer shadow-xs flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Authorizing Session...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In to Console</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {/* 1-Click Demo Shortcut */}
              <button
                type="button"
                onClick={handleQuickDemoAccess}
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-xl type-caption text-zinc-700 hover:text-zinc-900 dark:text-[#A5B4FC] bg-zinc-100 hover:bg-zinc-200/80 border border-zinc-200 dark:bg-[#181824] dark:hover:bg-[#202030] dark:border-[#2B2B3E] active:scale-[0.98] transition-all cursor-pointer flex items-center justify-center gap-2 shadow-xs"
              >
                <KeyRound className="w-3.5 h-3.5 text-zinc-500 dark:text-[#818CF8]" />
                <span>Quick Demo Access (Lead Analyst)</span>
              </button>
            </div>
          </form>

          {/* Security Telemetry Footer inside Card */}
          <div className="pt-4 border-t border-zinc-200 dark:border-[#1F1F2A] flex items-center justify-between type-fine-print text-zinc-500 dark:text-[#7A7A8E]">
            <div className="flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-zinc-700 dark:text-[#6366F1]" />
              <span>
                OAuth: {oauthConfigured.google || oauthConfigured.github ? 'Configured' : 'Awaiting Provider Env'}
              </span>
            </div>
            <span className="font-mono text-emerald-600 dark:text-[#22C55E]">TOTP MFA Ready</span>
          </div>
        </motion.div>
      </main>

      {/* Footer Info */}
      <footer className="relative z-10 w-full max-w-5xl flex flex-col sm:flex-row items-center justify-between gap-3 type-fine-print text-zinc-500 dark:text-[#707085] pt-4 border-t border-zinc-200 dark:border-[#1C1C24]">
        <div className="flex items-center gap-3">
          <span>SOC 2 Type II Certified</span>
          <span className="w-1 h-1 rounded-full bg-zinc-300 dark:bg-[#353545]" />
          <span>PCI-DSS Level 1 Compliant</span>
          <span className="w-1 h-1 rounded-full bg-zinc-300 dark:bg-[#353545]" />
          <span>ISO 27001</span>
        </div>
        <div>
          <span>© 2026 FraudShield Systems Inc. • All rights reserved</span>
        </div>
      </footer>
    </div>
  );
};
