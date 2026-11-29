import React from 'react';
import { NavTab } from '../types';
import {
  LayoutDashboard,
  CreditCard,
  ShieldAlert,
  ReceiptText,
  Shield,
  BarChart3,
  Settings,
  Lock,
  X,
  Compass,
  FileSearch,
} from 'lucide-react';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  pendingCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isCardFrozen?: boolean;
  maskedCard?: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  pendingCount,
  mobileOpen,
  onCloseMobile,
  isCardFrozen = false,
  maskedCard = '•••• 4821',
}) => {
  const navItems: { id: NavTab; label: string; icon: React.ElementType; badge?: number; alertDot?: boolean }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'fraud-investigation', label: 'Fraud Investigation', icon: FileSearch },
    { id: 'transactions', label: 'Transactions', icon: ReceiptText },
    { id: 'fraud-alerts', label: 'Fraud Alerts', icon: ShieldAlert, badge: pendingCount },
    { id: 'card-security', label: 'Card Security', icon: CreditCard, alertDot: isCardFrozen },
    { id: 'security-center', label: 'Security Center', icon: Shield },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleNavClick = (id: NavTab) => {
    onSelectTab(id);
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile backdrop overlay */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/50 dark:bg-black/80 backdrop-blur-xs z-40 lg:hidden transition-opacity"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 flex flex-col justify-between bg-white/95 dark:bg-[#0A0A0C]/95 backdrop-blur-xl border-r border-zinc-200/70 dark:border-white/[0.06] transition-transform duration-300 ease-out lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div>
          <div className="h-16 flex items-center justify-between px-5 border-b border-zinc-200/60 dark:border-white/[0.05]">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:bg-sky-500/15 dark:text-sky-400 border border-indigo-500/20 dark:border-sky-400/25">
                <Shield className="w-4.5 h-4.5 stroke-[2.2]" />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-heading text-[16px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-white">
                    FraudShield
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-zinc-100 text-zinc-600 border border-zinc-200/80 dark:bg-[#181822] dark:text-[#A1A1AA] dark:border-white/[0.08]">
                    Live
                  </span>
                </div>
                <span className="text-[11px] text-zinc-500 dark:text-[#71717A]">Consumer Card Defense</span>
              </div>
            </div>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 text-zinc-500 hover:text-zinc-900 dark:text-[#A1A1AA] dark:hover:text-white rounded-lg hover:bg-zinc-100 dark:hover:bg-[#181822] cursor-pointer"
              aria-label="Close navigation drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 mt-2" aria-label="Main Navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                currentTab === item.id ||
                (item.id === 'fraud-alerts' && currentTab === 'review-queue') ||
                (item.id === 'security-center' && currentTab === 'notification-logs');

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  type="button"
                  className="w-full text-left block"
                >
                  <div
                    className={`group relative flex items-center justify-between px-3.5 py-2.5 rounded-xl type-caption transition-colors duration-200 cursor-pointer ${
                      isActive
                        ? 'bg-zinc-100/90 text-zinc-900 font-semibold border border-zinc-200/70 dark:bg-white/[0.07] dark:text-white dark:border-white/[0.07] shadow-2xs'
                        : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/50 border border-transparent dark:text-[#909099] dark:hover:text-white dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    {/* Subtle Active Indicator Bar on Left */}
                    {isActive && (
                      <span className="absolute left-0 top-2.5 bottom-2.5 w-0.5 bg-zinc-900 dark:bg-[#38BDF8] rounded-r-full" />
                    )}

                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4.5 h-4.5 transition-colors shrink-0 ${
                          isActive
                            ? 'text-zinc-900 dark:text-[#38BDF8]'
                            : 'text-zinc-400 group-hover:text-zinc-700 dark:text-[#71717A] dark:group-hover:text-white'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    {/* Badge or Dot */}
                    <div className="flex items-center gap-1.5">
                      {item.alertDot && (
                        <span className="w-2 h-2 rounded-full bg-cyan-500 dark:bg-cyan-400" title="Card Frozen" />
                      )}

                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-full bg-rose-500/15 text-rose-600 border border-rose-500/25 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30">
                          {item.badge}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Protection Telemetry Bottom Box */}
        <div className="p-4 border-t border-zinc-200/60 dark:border-white/[0.05] space-y-3">
          <div className="rounded-xl bg-zinc-50 dark:bg-[#121216] border border-zinc-200/70 dark:border-white/[0.06] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="inline-flex rounded-full h-2 w-2 bg-emerald-500 dark:bg-emerald-400" />
                <span className="type-fine-print font-semibold text-zinc-900 dark:text-white">FraudShield Active</span>
              </div>
              <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                Live
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-[#71717A]">
              <span>Card: •••• {maskedCard.replace(/[^0-9]/g, '') || '4821'}</span>
              <span>{isCardFrozen ? 'Status: Frozen' : 'Status: Guarded'}</span>
            </div>
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500 dark:text-[#71717A] font-mono">
            <span>2-Way 3DS Active</span>
            <span>TLS 1.3 Strict</span>
          </div>
        </div>
      </aside>
    </>
  );
};
