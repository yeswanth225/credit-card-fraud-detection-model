import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  User,
  Sun,
  Moon,
  Laptop,
  Bell,
  Shield,
  Smartphone,
  CheckCircle2,
  Lock,
  Globe,
  Sliders,
  LogOut,
  Save,
  Key,
  Fingerprint,
  Mail,
  Phone,
  Clock,
  AlertCircle,
  Info,
  ChevronRight,
  ShieldCheck,
  CreditCard,
} from 'lucide-react';
import { useAdminConfig } from '../../hooks/useAdminConfig';
import { apiService } from '../../services/api';

interface SettingsViewProps {
  adminConfigHook?: ReturnType<typeof useAdminConfig>;
}

type SettingsTab = 'account' | 'appearance' | 'notifications' | 'security' | 'sessions';

export const SettingsView: React.FC<SettingsViewProps> = () => {
  const shouldReduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');
  const [savedSuccess, setSavedSuccess] = useState<string | null>(null);

  // --- Account State ---
  const [name, setName] = useState('S. Yeshwanth');
  const [email, setEmail] = useState('cardholder@fraudshield.bank');
  const [phone, setPhone] = useState('+91 98765 43210');
  const [currency, setCurrency] = useState('INR');
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  // --- Appearance State ---
  const [selectedTheme, setSelectedTheme] = useState<'dark' | 'light' | 'system'>('dark');

  // Read current theme on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('theme');
      if (stored === 'light' || stored === 'dark') {
        setSelectedTheme(stored);
      } else {
        setSelectedTheme(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
      }
    }
  }, []);

  const handleThemeChange = (newTheme: 'dark' | 'light' | 'system') => {
    setSelectedTheme(newTheme);
    if (newTheme === 'system') {
      localStorage.removeItem('theme');
      const isSystemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', isSystemDark);
    } else {
      localStorage.setItem('theme', newTheme);
      document.documentElement.classList.toggle('dark', newTheme === 'dark');
    }
    // Trigger custom event so SwitchButton syncs state
    window.dispatchEvent(new Event('storage'));
    showToast('Appearance preference applied');
  };

  // --- Notifications State ---
  const [notifyPreAuthHold, setNotifyPreAuthHold] = useState(true);
  const [notifyHighRiskFraud, setNotifyHighRiskFraud] = useState(true);
  const [notifyCardFreeze, setNotifyCardFreeze] = useState(true);
  const [notifyWeeklyDigest, setNotifyWeeklyDigest] = useState(false);
  const [channelEmail, setChannelEmail] = useState(true);
  const [channelSMS, setChannelSMS] = useState(true);
  const [channelPush, setChannelPush] = useState(true);

  // --- Privacy & Security State ---
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [biometricVerification, setBiometricVerification] = useState(true);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState('30');
  const [explainabilityTransparency, setExplainabilityTransparency] = useState(true);

  // --- Backend Security Integrations State ---
  const [mfaSetupSecret, setMfaSetupSecret] = useState<string | null>(null);
  const [mfaOtpUri, setMfaOtpUri] = useState<string | null>(null);
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaFeedback, setMfaFeedback] = useState<string | null>(null);
  const [authProviders, setAuthProviders] = useState<Awaited<ReturnType<typeof apiService.getAuthProviders>> | null>(null);
  const [linkedAccountsState, setLinkedAccountsState] = useState<{ provider_configured: boolean; accounts: any[] } | null>(null);
  const [newBankInstitution, setNewBankInstitution] = useState('');
  const [newBankMask, setNewBankMask] = useState('');
  const [newBankTokenRef, setNewBankTokenRef] = useState('');
  const [pushDevicesState, setPushDevicesState] = useState<{ fcm_configured: boolean; devices: any[] } | null>(null);
  const [newPushLabel, setNewPushLabel] = useState('Chrome Security Console');
  const [newPushToken, setNewPushToken] = useState('');
  const [riskPolicyState, setRiskPolicyState] = useState<Awaited<ReturnType<typeof apiService.getRiskPolicy>> | null>(null);

  useEffect(() => {
    if (activeTab !== 'security') return;
    apiService.getAuthProviders().then(setAuthProviders).catch(() => null);
    if (apiService.getAccessToken()) {
      apiService.getLinkedAccounts().then(setLinkedAccountsState).catch(() => null);
      apiService.getPushDevices().then(setPushDevicesState).catch(() => null);
      apiService.getRiskPolicy().then(setRiskPolicyState).catch(() => null);
    }
  }, [activeTab]);

  // --- Sessions State ---
  const [otherSessionsTerminated, setOtherSessionsTerminated] = useState(false);

  const showToast = (message: string) => {
    setSavedSuccess(message);
    setTimeout(() => {
      setSavedSuccess(null);
    }, 3000);
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    showToast('Account preferences successfully updated');
  };

  const handleTerminateOtherSessions = () => {
    setOtherSessionsTerminated(true);
    showToast('All other remote device sessions have been revoked');
  };

  return (
    <div
      className="space-y-8 pb-16"
      style={{ '--border': 'currentColor', '--color-border': 'currentColor' } as React.CSSProperties}
    >
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-1.5">
          <h1 className="type-display-md text-foreground">
            Application Settings & Preferences
          </h1>
          <p className="text-[15px] sm:text-[17px] leading-[1.44] tracking-[-0.022em] text-muted-foreground max-w-3xl">
            Manage your cardholder account profile, display appearance, real-time fraud alert channels, multi-factor security, and active device sessions.
          </p>
        </div>

        {savedSuccess && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-medium self-start md:self-auto"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{savedSuccess}</span>
          </motion.div>
        )}
      </div>

      {/* Main Settings Container: Sidebar Navigation Tabs + Active Content */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Navigation Sidebar */}
        <div className="lg:col-span-1 space-y-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'account'
                ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <User className="w-4 h-4" />
              <span>Account Preferences</span>
            </div>
            <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'account' ? 'opacity-100' : 'opacity-40'}`} />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('appearance')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'appearance'
                ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Sun className="w-4 h-4" />
              <span>Appearance & Theme</span>
            </div>
            <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'appearance' ? 'opacity-100' : 'opacity-40'}`} />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Bell className="w-4 h-4" />
              <span>Fraud Alerts & Notices</span>
            </div>
            <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'notifications' ? 'opacity-100' : 'opacity-40'}`} />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'security'
                ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Shield className="w-4 h-4" />
              <span>Privacy & 2FA Security</span>
            </div>
            <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'security' ? 'opacity-100' : 'opacity-40'}`} />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('sessions')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              activeTab === 'sessions'
                ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Laptop className="w-4 h-4" />
              <span>Session Management</span>
            </div>
            <ChevronRight className={`w-3.5 h-3.5 ${activeTab === 'sessions' ? 'opacity-100' : 'opacity-40'}`} />
          </button>
        </div>

        {/* Tab Content Panes */}
        <div className="lg:col-span-3">
          {/* TAB 1: Account Preferences */}
          {activeTab === 'account' && (
            <div className="rounded-2xl bg-card border border-border p-6 shadow-xs space-y-6">
              <div>
                <h2 className="text-base sm:text-lg font-heading font-semibold text-foreground">
                  Cardholder Account Profile
                </h2>
                <p className="text-xs text-muted-foreground">
                  Personal identity, communication endpoints, and localized financial formatting.
                </p>
              </div>

              <form onSubmit={handleSavePreferences} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">Cardholder Full Name</label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">Registered Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">Mobile Phone (SMS 2FA)</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">Base Currency</label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="INR">Indian Rupee (INR - ₹)</option>
                      <option value="USD">United States Dollar (USD - $)</option>
                      <option value="EUR">Euro (EUR - €)</option>
                      <option value="GBP">British Pound (GBP - £)</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">Timezone</label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="Asia/Kolkata">Asia/Kolkata (IST - UTC+05:30)</option>
                    <option value="America/New_York">America/New_York (EST - UTC-05:00)</option>
                    <option value="Europe/London">Europe/London (GMT - UTC+00:00)</option>
                    <option value="Asia/Singapore">Asia/Singapore (SGT - UTC+08:00)</option>
                  </select>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-black text-white dark:bg-primary dark:text-primary-foreground font-medium text-xs shadow-xs transition-all cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Profile Changes</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 2: Appearance & Theme */}
          {activeTab === 'appearance' && (
            <div className="rounded-2xl bg-card border border-border p-6 shadow-xs space-y-6">
              <div>
                <h2 className="text-base sm:text-lg font-heading font-semibold text-foreground">
                  Appearance & Display Theme
                </h2>
                <p className="text-xs text-muted-foreground">
                  Customize the interface palette. Themes dynamically synchronize with the top-right toggle button.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Dark Theme Option */}
                <div
                  onClick={() => handleThemeChange('dark')}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer space-y-3 ${
                    selectedTheme === 'dark'
                      ? 'border-primary bg-primary/5 shadow-xs'
                      : 'border-border bg-muted/20 hover:border-border/80'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-white">
                    <Moon className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-foreground block">
                      Dark Theme
                    </span>
                    <span className="text-[11px] text-muted-foreground block mt-0.5">
                      High-contrast midnight fintech aesthetic.
                    </span>
                  </div>
                </div>

                {/* Light Theme Option */}
                <div
                  onClick={() => handleThemeChange('light')}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer space-y-3 ${
                    selectedTheme === 'light'
                      ? 'border-primary bg-primary/5 shadow-xs'
                      : 'border-border bg-muted/20 hover:border-border/80'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-white border border-neutral-200 flex items-center justify-center text-black shadow-xs">
                    <Sun className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-foreground block">
                      Light Theme
                    </span>
                    <span className="text-[11px] text-muted-foreground block mt-0.5">
                      Clean white executive banking palette.
                    </span>
                  </div>
                </div>

                {/* System Preference */}
                <div
                  onClick={() => handleThemeChange('system')}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer space-y-3 ${
                    selectedTheme === 'system'
                      ? 'border-primary bg-primary/5 shadow-xs'
                      : 'border-border bg-muted/20 hover:border-border/80'
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg bg-secondary border border-border flex items-center justify-center text-primary">
                    <Laptop className="w-4.5 h-4.5" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-foreground block">
                      System Synchronized
                    </span>
                    <span className="text-[11px] text-muted-foreground block mt-0.5">
                      Automatically follows OS color scheme.
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-muted/30 border border-border flex items-center gap-3">
                <Info className="w-4 h-4 text-primary shrink-0" />
                <span className="text-xs text-muted-foreground leading-relaxed">
                  Tip: You can also use the circular-reveal theme toggle in the top-right header at any time.
                </span>
              </div>
            </div>
          )}

          {/* TAB 3: Notifications & Fraud Alerts */}
          {activeTab === 'notifications' && (
            <div className="rounded-2xl bg-card border border-border p-6 shadow-xs space-y-6">
              <div>
                <h2 className="text-base sm:text-lg font-heading font-semibold text-foreground">
                  Fraud Alert Channels & Delivery Preferences
                </h2>
                <p className="text-xs text-muted-foreground">
                  Determine how and when you receive real-time pre-authorization warnings and hold notifications.
                </p>
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-semibold text-muted-foreground">
                  Event triggers
                </h3>

                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-muted/20 border border-border">
                    <div className="space-y-0.5">
                      <span className="text-xs font-medium text-foreground block">
                        Pre-Authorization Hold Alerts
                      </span>
                      <span className="text-[11px] text-muted-foreground block">
                        Instant notification when a transaction exceeds the 0.70 fraud score and is quarantined.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifyPreAuthHold}
                      onClick={() => setNotifyPreAuthHold(!notifyPreAuthHold)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                        notifyPreAuthHold ? 'bg-primary' : 'bg-muted border border-border'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full shadow-xs transition-transform ${
                        notifyPreAuthHold ? 'translate-x-5 bg-primary-foreground' : 'translate-x-0 bg-background'
                      }`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-muted/20 border border-border">
                    <div className="space-y-0.5">
                      <span className="text-xs font-medium text-foreground block">
                        Autonomous Card Freeze Warnings
                      </span>
                      <span className="text-[11px] text-muted-foreground block">
                        Critical alert dispatched when the system freezes your card following a high-risk event.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifyCardFreeze}
                      onClick={() => setNotifyCardFreeze(!notifyCardFreeze)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                        notifyCardFreeze ? 'bg-primary' : 'bg-muted border border-border'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full shadow-xs transition-transform ${
                        notifyCardFreeze ? 'translate-x-5 bg-primary-foreground' : 'translate-x-0 bg-background'
                      }`} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-muted/20 border border-border">
                    <div className="space-y-0.5">
                      <span className="text-xs font-medium text-foreground block">
                        Weekly Security Summary
                      </span>
                      <span className="text-[11px] text-muted-foreground block">
                        Summary digest of monitored volume, prevented attacks, and login telemetry.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifyWeeklyDigest}
                      onClick={() => setNotifyWeeklyDigest(!notifyWeeklyDigest)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                        notifyWeeklyDigest ? 'bg-primary' : 'bg-muted border border-border'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full shadow-xs transition-transform ${
                        notifyWeeklyDigest ? 'translate-x-5 bg-primary-foreground' : 'translate-x-0 bg-background'
                      }`} />
                    </button>
                  </div>
                </div>

                <h3 className="text-xs font-semibold text-muted-foreground pt-3">
                  Delivery channels
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div
                    onClick={() => setChannelSMS(!channelSMS)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      channelSMS ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-muted/20 border-border'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 text-primary" />
                      <span className="text-xs font-medium text-foreground">SMS Alert</span>
                    </div>
                    <span className="text-[10px] font-mono font-semibold">
                      {channelSMS ? 'ENABLED' : 'OFF'}
                    </span>
                  </div>

                  <div
                    onClick={() => setChannelEmail(!channelEmail)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      channelEmail ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-muted/20 border-border'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-primary" />
                      <span className="text-xs font-medium text-foreground">Email Alert</span>
                    </div>
                    <span className="text-[10px] font-mono font-semibold">
                      {channelEmail ? 'ENABLED' : 'OFF'}
                    </span>
                  </div>

                  <div
                    onClick={() => setChannelPush(!channelPush)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      channelPush ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-muted/20 border-border'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-primary" />
                      <span className="text-xs font-medium text-foreground">Web Push</span>
                    </div>
                    <span className="text-[10px] font-mono font-semibold">
                      {channelPush ? 'ENABLED' : 'OFF'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Privacy & 2FA Security */}
          {activeTab === 'security' && (
            <div className="rounded-2xl bg-card border border-border p-6 shadow-xs space-y-6">
              <div>
                <h2 className="text-base sm:text-lg font-heading font-semibold text-foreground">
                  Privacy, Biometrics & Authorization Controls
                </h2>
                <p className="text-xs text-muted-foreground">
                  Enforce strong cryptographic verification for releasing held transactions and signing administrative changes.
                </p>
              </div>

              <div className="space-y-4">
                {/* Real RFC 6238 TOTP MFA Enrollment */}
                <div className="p-4 rounded-xl bg-muted/20 border border-border space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Key className="w-4 h-4 text-primary" />
                        <span className="text-xs sm:text-sm font-semibold text-foreground">
                          Two-Factor Authentication (RFC 6238 TOTP)
                        </span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                          twoFactorEnabled
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                            : 'bg-muted text-muted-foreground border-border'
                        }`}>
                          {twoFactorEnabled ? 'ENABLED' : 'OPTIONAL / OFF'}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground max-w-xl">
                        Generate a TOTP secret for Google Authenticator, 1Password, or Authy and verify a 6-digit code to enforce MFA on login.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setMfaFeedback(null);
                        try {
                          const res = await apiService.setupMfa();
                          setMfaSetupSecret(res.secret);
                          setMfaOtpUri(res.otpauth_uri);
                          setTwoFactorEnabled(res.mfa_enabled);
                          setMfaFeedback('TOTP secret generated. Add it to your authenticator app and confirm with a 6-digit code below.');
                        } catch (err: any) {
                          setMfaFeedback(err?.message || 'Sign in with Live backend credentials to configure TOTP MFA.');
                        }
                      }}
                      className="px-3 py-1.5 rounded-xl bg-secondary border border-border text-foreground text-xs font-medium hover:bg-muted transition-colors shrink-0 cursor-pointer"
                    >
                      Generate TOTP Secret
                    </button>
                  </div>

                  {mfaSetupSecret && (
                    <div className="p-3 rounded-lg bg-background border border-border space-y-2">
                      <div className="text-[11px] font-mono text-foreground break-all">
                        Secret: <span className="font-semibold">{mfaSetupSecret}</span>
                      </div>
                      {mfaOtpUri && (
                        <div className="text-[10px] font-mono text-muted-foreground break-all">
                          URI: {mfaOtpUri}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={mfaCodeInput}
                          onChange={(e) => setMfaCodeInput(e.target.value)}
                          placeholder="6-digit TOTP code"
                          maxLength={6}
                          className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono text-foreground w-40"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await apiService.enableMfa(mfaCodeInput);
                              setTwoFactorEnabled(res.mfa_enabled);
                              setMfaCodeInput('');
                              setMfaFeedback('TOTP MFA enabled and persisted on backend.');
                              showToast('TOTP MFA enabled');
                            } catch (err: any) {
                              setMfaFeedback(err?.message || 'Invalid TOTP code');
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium cursor-pointer"
                        >
                          Verify & Enable
                        </button>
                        {twoFactorEnabled && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await apiService.disableMfa(mfaCodeInput);
                                setTwoFactorEnabled(res.mfa_enabled);
                                setMfaCodeInput('');
                                setMfaFeedback('TOTP MFA disabled.');
                              } catch (err: any) {
                                setMfaFeedback(err?.message || 'Provide current 6-digit TOTP code to disable');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium cursor-pointer"
                          >
                            Disable MFA
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {mfaFeedback && (
                    <p className="text-[11px] text-primary font-medium">{mfaFeedback}</p>
                  )}
                </div>

                {/* OAuth & Hardware Enclave Honesty Notice */}
                <div className="p-4 rounded-xl bg-muted/20 border border-border space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Fingerprint className="w-4 h-4 text-primary" />
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        OAuth Providers & Hardware Secure Enclave
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      Web Browser Environment
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {authProviders?.hardware_secure_enclave?.note ||
                      'Hardware Secure Enclave / Android Keystore / Apple Secure Enclave is not directly accessible from standard web browser JavaScript without WebAuthn or a native mobile app.'}
                  </p>
                  {authProviders && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {Object.entries(authProviders.oauth_providers).map(
                        ([provider, info]: [string, { configured: boolean; required_env: string[] }]) => (
                        <span
                          key={provider}
                          className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-background border border-border text-muted-foreground"
                        >
                          {provider}: {info.configured ? 'Configured' : 'Awaiting OAuth Credentials'}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Tokenized Bank Linking (No raw passwords/PANs) */}
                <div className="p-4 rounded-xl bg-muted/20 border border-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-primary" />
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        Tokenized Bank Account References
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {linkedAccountsState?.provider_configured ? 'Provider Live' : 'Tokenized Storage Only'}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Only non-sensitive tokenized references and masked suffixes (e.g., last 4 digits) are accepted. Raw PANs, CVVs, PINs, and banking passwords are rejected by the API.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newBankInstitution}
                      onChange={(e) => setNewBankInstitution(e.target.value)}
                      placeholder="Institution (e.g. HDFC)"
                      className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground"
                    />
                    <input
                      type="text"
                      value={newBankMask}
                      onChange={(e) => setNewBankMask(e.target.value)}
                      placeholder="Mask (e.g. ****4242)"
                      className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono text-foreground"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newBankTokenRef}
                        onChange={(e) => setNewBankTokenRef(e.target.value)}
                        placeholder="tok_bank_..."
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono text-foreground"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newBankInstitution || !newBankMask || !newBankTokenRef) return;
                          try {
                            await apiService.registerLinkedAccount({
                              provider: 'plaid_tokenized',
                              institution_name: newBankInstitution,
                              account_mask: newBankMask,
                              tokenized_ref: newBankTokenRef,
                            });
                            const refreshed = await apiService.getLinkedAccounts();
                            setLinkedAccountsState(refreshed);
                            setNewBankInstitution('');
                            setNewBankMask('');
                            setNewBankTokenRef('');
                            showToast('Tokenized bank reference saved');
                          } catch (err: any) {
                            showToast(err?.message || 'Failed to save tokenized reference');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-secondary border border-border text-xs font-medium text-foreground cursor-pointer shrink-0"
                      >
                        Link Token
                      </button>
                    </div>
                  </div>
                  {linkedAccountsState && linkedAccountsState.accounts.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {linkedAccountsState.accounts.map((acc) => (
                        <div key={acc.token_id} className="text-[11px] font-mono px-3 py-1.5 rounded-lg bg-background border border-border flex items-center justify-between">
                          <span>{acc.institution_name} ({acc.account_mask})</span>
                          <span className="text-muted-foreground">{acc.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Push Device Token Registration (FCM) */}
                <div className="p-4 rounded-xl bg-muted/20 border border-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-primary" />
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        Push Notification Device Tokens (FCM)
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      {pushDevicesState?.fcm_configured ? 'FCM Configured' : 'FCM Awaiting Server Key'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newPushLabel}
                      onChange={(e) => setNewPushLabel(e.target.value)}
                      placeholder="Device label"
                      className="px-3 py-1.5 rounded-lg bg-background border border-border text-xs text-foreground w-44"
                    />
                    <input
                      type="text"
                      value={newPushToken}
                      onChange={(e) => setNewPushToken(e.target.value)}
                      placeholder="FCM registration token"
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono text-foreground"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newPushToken.trim()) return;
                        try {
                          await apiService.registerPushDevice({
                            device_label: newPushLabel || 'Web Console',
                            platform: 'web',
                            fcm_token: newPushToken.trim(),
                          });
                          const refreshed = await apiService.getPushDevices();
                          setPushDevicesState(refreshed);
                          setNewPushToken('');
                          showToast('Push device token registered');
                        } catch (err: any) {
                          showToast(err?.message || 'Failed to register push token');
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-secondary border border-border text-xs font-medium text-foreground cursor-pointer"
                    >
                      Register Token
                    </button>
                  </div>
                </div>

                {/* Configurable Risk Policy */}
                {riskPolicyState && (
                  <div className="p-4 rounded-xl bg-muted/20 border border-border space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sliders className="w-4 h-4 text-primary" />
                        <span className="text-xs sm:text-sm font-semibold text-foreground">
                          Configurable Fraud Risk Policy
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                        ML Threshold Locked: {riskPolicyState.ml_decision_threshold_locked.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {riskPolicyState.offline_authorization_note}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-muted-foreground mb-1">
                          High-Value Escalation Amount (INR)
                        </label>
                        <input
                          type="number"
                          value={riskPolicyState.high_value_escalation_amount}
                          onChange={(e) =>
                            setRiskPolicyState({
                              ...riskPolicyState,
                              high_value_escalation_amount: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono text-foreground"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-muted-foreground mb-1">
                          Offline Verification Required Above (INR)
                        </label>
                        <input
                          type="number"
                          value={riskPolicyState.offline_verification_required_above}
                          onChange={(e) =>
                            setRiskPolicyState({
                              ...riskPolicyState,
                              offline_verification_required_above: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg bg-background border border-border text-xs font-mono text-foreground"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                        <input
                          type="checkbox"
                          checked={riskPolicyState.require_step_up_on_new_device}
                          onChange={(e) =>
                            setRiskPolicyState({
                              ...riskPolicyState,
                              require_step_up_on_new_device: e.target.checked,
                            })
                          }
                        />
                        Require step-up verification on unrecognized devices
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiService.updateRiskPolicy({
                              high_value_escalation_amount: riskPolicyState.high_value_escalation_amount,
                              offline_verification_required_above: riskPolicyState.offline_verification_required_above,
                              require_step_up_on_new_device: riskPolicyState.require_step_up_on_new_device,
                            });
                            showToast('Risk policy updated');
                          } catch (err: any) {
                            showToast(err?.message || 'Analyst sign-in required to update risk policy');
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-secondary border border-border text-xs font-medium text-foreground cursor-pointer"
                      >
                        Save Risk Policy
                      </button>
                    </div>
                  </div>
                )}

                {/* Biometric Release */}
                <div className="p-4 rounded-xl bg-muted/20 border border-border flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Fingerprint className="w-4 h-4 text-primary" />
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        Biometric Quick-Release (Windows Hello / Touch ID)
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground max-w-xl">
                      UI preference for device-level WebAuthn quick-release prompts when supported by your browser.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={biometricVerification}
                    onClick={() => setBiometricVerification(!biometricVerification)}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                      biometricVerification ? 'bg-primary' : 'bg-muted border border-border'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full shadow-xs transition-transform ${
                      biometricVerification ? 'translate-x-5 bg-primary-foreground' : 'translate-x-0 bg-background'
                    }`} />
                  </button>
                </div>

                {/* Session Timeout */}
                <div className="p-4 rounded-xl bg-muted/20 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-primary" />
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        Inactivity Session Timeout
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Automatically lock security access after period of inactivity.
                    </p>
                  </div>
                  <select
                    value={sessionTimeoutMinutes}
                    onChange={(e) => setSessionTimeoutMinutes(e.target.value)}
                    className="px-3.5 py-1.5 rounded-xl bg-background border border-border text-foreground text-xs font-mono"
                  >
                    <option value="15">15 Minutes</option>
                    <option value="30">30 Minutes (Recommended)</option>
                    <option value="60">1 Hour</option>
                    <option value="240">4 Hours</option>
                  </select>
                </div>

                {/* Model Explainability Transparency */}
                <div className="p-4 rounded-xl bg-muted/20 border border-border flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      <span className="text-xs sm:text-sm font-semibold text-foreground">
                        SHAP Reason Code Transparency
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground max-w-xl">
                      Display human-readable explanations (e.g. Unusual Merchant Location, Spiked Velocity) alongside fraud alerts.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={explainabilityTransparency}
                    onClick={() => setExplainabilityTransparency(!explainabilityTransparency)}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                      explainabilityTransparency ? 'bg-primary' : 'bg-muted border border-border'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full shadow-xs transition-transform ${
                      explainabilityTransparency ? 'translate-x-5 bg-primary-foreground' : 'translate-x-0 bg-background'
                    }`} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: Session Management */}
          {activeTab === 'sessions' && (
            <div className="rounded-2xl bg-card border border-border p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-heading font-semibold text-foreground">
                    Active Login Sessions
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Review and terminate sessions logged into your card security dashboard.
                  </p>
                </div>
                {!otherSessionsTerminated && (
                  <button
                    type="button"
                    onClick={handleTerminateOtherSessions}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-medium text-xs transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Terminate All Other Sessions</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {/* Current Active Session */}
                <div className="p-4 rounded-xl bg-muted/30 border border-border flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-secondary border border-border flex items-center justify-center text-primary shrink-0">
                      <Laptop className="w-4.5 h-4.5" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-foreground">
                          Windows 11 • Chrome 134
                        </span>
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          THIS DEVICE
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground block font-mono">
                        IP: 49.207.214.18 • Bangalore, India • Active Now
                      </span>
                    </div>
                  </div>

                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    Verified
                  </span>
                </div>

                {/* Secondary Session */}
                {!otherSessionsTerminated ? (
                  <div className="p-4 rounded-xl bg-muted/20 border border-border flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-secondary border border-border flex items-center justify-center text-primary shrink-0">
                        <Smartphone className="w-4.5 h-4.5" />
                      </div>
                      <div className="space-y-0.5">
                        <span className="text-xs sm:text-sm font-semibold text-foreground">
                          iPhone 16 Pro • Mobile Safari
                        </span>
                        <span className="text-xs text-muted-foreground block font-mono">
                          IP: 152.57.19.82 • Mumbai, India • Last active 2 hours ago
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setOtherSessionsTerminated(true);
                        showToast('Mobile session revoked');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-100 text-zinc-700 hover:text-zinc-900 dark:bg-secondary dark:hover:bg-muted dark:text-foreground border border-zinc-300 dark:border-border text-xs font-medium transition-colors cursor-pointer"
                    >
                      Revoke
                    </button>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>No other active sessions. Only this browser is authorized.</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
