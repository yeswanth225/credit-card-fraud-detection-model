import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Shield, Search, Bell, AlertTriangle, ShieldCheck, Menu } from 'lucide-react';
import { NavTab, NotificationItem } from '../types';
import { apiService } from '../services/api';
import SwitchButton from './common/SwitchButton';

interface TopBarProps {
  notifications: NotificationItem[];
  onSelectTransaction?: (txId: string) => void;
  onTriggerPushConfirmation?: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSignOut?: () => void;
  onNavigateHome?: () => void;
  currentTab?: NavTab;
  onSelectTab?: (tab: NavTab) => void;
  onOpenMobileSidebar?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  notifications,
  onSelectTransaction,
  searchQuery,
  onSearchChange,
  onSignOut,
  onNavigateHome,
  currentTab = 'dashboard',
  onSelectTab,
  onOpenMobileSidebar,
}) => {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const pendingCount = notifications.filter((n) => n.unread).length;

  const [backendStatus, setBackendStatus] = useState<'checking' | 'connected' | 'disconnected' | 'demo'>('checking');

  const tabTitles: Record<NavTab, string> = {
    dashboard: 'Dashboard',
    'fraud-investigation': 'Fraud Investigation',
    transactions: 'Transactions',
    'fraud-alerts': 'Fraud Alerts',
    'review-queue': 'Analyst Review Queue',
    'card-security': 'Card Security',
    'security-center': 'Security Center',
    'notification-logs': 'Notification Logs',
    analytics: 'Analytics',
    settings: 'Settings',
  };

  const checkBackendHealth = useCallback(async () => {
    if (apiService.getDataMode() !== 'live') {
      setBackendStatus('demo');
      return;
    }
    setBackendStatus('checking');
    try {
      const res = await apiService.checkHealth(10000);
      if (res && (res.status === 'healthy' || res.status === 'operational' || res.classical_model === 'operational')) {
        setBackendStatus('connected');
      } else {
        setBackendStatus('connected');
      }
    } catch {
      setBackendStatus('disconnected');
    }
  }, []);

  useEffect(() => {
    checkBackendHealth();
    const interval = setInterval(() => {
      if (apiService.getDataMode() === 'live') {
        checkBackendHealth();
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [checkBackendHealth]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 h-16 w-full bg-white/95 dark:bg-[#0A0A0E]/95 backdrop-blur-xl border-b border-zinc-200/70 dark:border-white/[0.18] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4 transition-colors">
      {/* Left section: Mobile Sidebar Trigger / Mobile Brand / Active Section */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onOpenMobileSidebar && (
          <button
            onClick={onOpenMobileSidebar}
            type="button"
            className="lg:hidden p-2 rounded-xl bg-white hover:bg-zinc-100 text-zinc-700 dark:bg-white/[0.04] dark:text-[#EDEDED] dark:hover:bg-white/10 border border-zinc-200/80 dark:border-white/[0.18] transition-colors cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}

        <button
          onClick={onNavigateHome}
          className="lg:hidden flex items-center gap-2.5 group cursor-pointer focus:outline-none shrink-0"
        >
          <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/10 flex items-center justify-center group-hover:bg-zinc-200 dark:group-hover:bg-white/10 transition-colors">
            <Shield className="w-4 h-4 text-indigo-600 dark:text-white" />
          </div>
          <span className="hidden xs:inline font-heading font-semibold text-[15px] tracking-[-0.02em] text-zinc-900 dark:text-white truncate">
            FraudShield
          </span>
        </button>

        <div className="hidden lg:flex items-center gap-2 text-zinc-500 dark:text-[#8E8E98] type-caption">
          <span className="text-zinc-400 dark:text-[#5E5E68]">Operations</span>
          <span className="text-zinc-300 dark:text-white/15">/</span>
          <span className="text-zinc-900 dark:text-white font-semibold">
            {tabTitles[currentTab] || 'Dashboard'}
          </span>
        </div>
      </div>

      {/* Middle/Right: Global Search, Backend Status, Notification bell, User avatar */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Global Search Input */}
        <div className="relative w-44 md:w-64 hidden sm:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 dark:text-[#5E5E68]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search transactions..."
            className="w-full bg-zinc-50 dark:bg-[#111115] border border-zinc-200 dark:border-white/[0.18] rounded-xl pl-8 pr-8 py-1.5 text-[13px] tracking-[-0.014em] text-zinc-900 dark:text-[#EDEDED] placeholder-zinc-400 dark:placeholder-[#5E5E68] focus:outline-none focus:border-zinc-400 dark:focus:border-white/20 transition-all"
          />
          <kbd className="hidden md:inline-flex absolute right-2 top-1/2 -translate-y-1/2 px-1 py-0.2 text-[9px] font-mono text-zinc-400 dark:text-[#5E5E68] bg-zinc-100 dark:bg-[#18181E] border border-zinc-200 dark:border-white/[0.18] rounded">
            ⌘K
          </kbd>
        </div>
        {/* Backend Connection Status Badge */}
        <button
          onClick={checkBackendHealth}
          type="button"
          title={
            backendStatus === 'connected'
              ? `FastAPI Backend Connected (${apiService.getBaseUrl() || 'Live API'}). Click to test.`
              : backendStatus === 'demo'
              ? 'Running in Demo Mode (Simulated Data). Set VITE_DATA_MODE=live in Vercel to connect live FastAPI.'
              : backendStatus === 'checking'
              ? 'Testing connection to FastAPI backend...'
              : `FastAPI Backend Offline (${apiService.getBaseUrl() || 'URL unset'}). Click to retry.`
          }
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition-all cursor-pointer ${
            backendStatus === 'connected'
              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
              : backendStatus === 'demo'
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20 hover:bg-amber-500/20'
              : backendStatus === 'checking'
              ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20'
              : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20 hover:bg-rose-500/20'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              backendStatus === 'connected'
                ? 'bg-emerald-400'
                : backendStatus === 'demo'
                ? 'bg-amber-400'
                : backendStatus === 'checking'
                ? 'bg-blue-400 opacity-60'
                : 'bg-rose-400'
            }`}
          />
          <span className="hidden xs:inline">
            {backendStatus === 'connected'
              ? 'API Live'
              : backendStatus === 'demo'
              ? 'Demo Mode'
              : backendStatus === 'checking'
              ? 'Checking...'
              : 'API Offline'}
          </span>
          <span className="xs:hidden">
            {backendStatus === 'connected'
              ? 'Live'
              : backendStatus === 'demo'
              ? 'Demo'
              : backendStatus === 'checking'
              ? '...'
              : 'Offline'}
          </span>
        </button>

        {/* KokonutUI Dark/Light Theme Toggle */}
        <SwitchButton size="sm" showLabel={false} />

        {/* Notification Bell with pending badge */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="relative p-2 rounded-xl bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:bg-[#161822] dark:text-zinc-200 dark:hover:bg-[#1E2230] border border-zinc-200/90 dark:border-white/[0.18] shadow-xs transition-colors cursor-pointer"
            aria-label="View notifications"
          >
            <Bell className="w-4 h-4 text-zinc-700 dark:text-zinc-200" />
            {pendingCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 inline-flex items-center justify-center rounded-full bg-amber-500 text-[10px] font-mono font-bold text-black">
                {pendingCount > 9 ? '9+' : pendingCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown */}
          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] sm:w-96 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] shadow-2xl z-50 overflow-hidden text-zinc-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">
              <div className="px-4 py-3 border-b border-zinc-100 dark:border-white/[0.18] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-heading type-caption-strong text-zinc-900 dark:text-white">
                    Risk Alerts & Step-Ups
                  </span>
                  <span className="type-micro-legal font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    {pendingCount} Pending
                  </span>
                </div>
                <button
                  onClick={() => setNotificationsOpen(false)}
                  className="type-fine-print text-zinc-500 dark:text-[#5E5E68] hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-zinc-100 dark:divide-white/[0.10]">
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    onClick={() => {
                      if (notif.unread && apiService.getAccessToken()) {
                        apiService.markNotificationRead(notif.id).catch(() => null);
                      }
                      if (notif.transactionId && onSelectTransaction) {
                        onSelectTransaction(notif.transactionId);
                        setNotificationsOpen(false);
                      }
                    }}
                    className={`p-3.5 hover:bg-zinc-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer flex gap-3 ${
                      notif.unread ? 'bg-zinc-50/60 dark:bg-white/[0.02]' : ''
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      <div className="w-6 h-6 rounded-lg bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/10 flex items-center justify-center text-zinc-700 dark:text-white">
                        {notif.type === 'alert' && <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />}
                        {notif.type === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />}
                        {notif.type === 'info' && <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />}
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <p className="type-caption-strong text-zinc-900 dark:text-white truncate">
                          {notif.title}
                        </p>
                        <span className="type-micro-legal text-zinc-400 dark:text-[#5E5E68] shrink-0 font-mono">
                          {notif.timeAgo}
                        </span>
                      </div>
                      <p className="type-fine-print text-zinc-500 dark:text-[#909099] mt-0.5 line-clamp-2 leading-relaxed">
                        {notif.message}
                      </p>
                      {notif.transactionId && (
                        <div className="flex items-center gap-1.5 mt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelectTransaction) {
                                onSelectTransaction(notif.transactionId!);
                                setNotificationsOpen(false);
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-white/10 text-[10px] font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-white/15 cursor-pointer"
                          >
                            Inspect
                          </button>
                          {apiService.getAccessToken() && (notif.type === 'alert' || notif.type === 'warning') && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  apiService.actOnNotification(notif.id, 'approve').catch(() => null);
                                }}
                                className="px-2 py-0.5 rounded bg-emerald-500/15 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  apiService.actOnNotification(notif.id, 'decline').catch(() => null);
                                }}
                                className="px-2 py-0.5 rounded bg-rose-500/15 text-[10px] font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                              >
                                Decline
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Avatar & Menu */}
        <div className="relative" ref={userRef}>
          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-2.5 p-1 sm:pl-1.5 sm:pr-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/5 border border-transparent hover:border-zinc-200 dark:border-white/[0.16] dark:hover:border-white/[0.16] transition-colors cursor-pointer"
            aria-label="User profile options"
          >
            <div className="relative w-8 h-8 rounded-lg bg-indigo-600 dark:bg-indigo-500/20 border border-indigo-600/30 dark:border-indigo-400/30 flex items-center justify-center type-fine-print font-semibold text-white dark:text-indigo-200">
              EV
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="type-fine-print font-semibold text-zinc-900 dark:text-white leading-none">
                Eleanor Vance
              </span>
              <span className="type-micro-legal text-zinc-500 dark:text-[#909099] mt-1 leading-none">
                Cardholder
              </span>
            </div>
          </button>

          {/* User Popover Menu */}
          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] shadow-2xl z-50 p-2 type-fine-print text-zinc-700 dark:text-[#909099] animate-in fade-in zoom-in-95 duration-150">
              <div className="px-3 py-2 border-b border-zinc-100 dark:border-white/[0.18]">
                <p className="type-caption-strong text-zinc-900 dark:text-white">Eleanor Vance</p>
                <p className="text-[11px] text-zinc-400 dark:text-[#5E5E68] font-mono mt-0.5">
                  eleanor.vance@fraudshield.me
                </p>
              </div>
              <div className="py-1 space-y-0.5">
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    onSelectTab?.('settings');
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/5 text-zinc-700 dark:text-[#EDEDED] hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Security Preferences
                </button>
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    onSelectTab?.('card-security');
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-white/5 text-zinc-700 dark:text-[#EDEDED] hover:text-zinc-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  Card Verification Settings
                </button>
              </div>
              <div className="pt-1 mt-1 border-t border-zinc-100 dark:border-white/[0.18]">
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    onSignOut?.();
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                >
                  Sign Out Session
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
