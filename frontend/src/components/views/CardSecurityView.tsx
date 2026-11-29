import React from 'react';
import { motion } from 'motion/react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  CreditCard,
  Globe,
  Tag,
  Smartphone,
  CheckCircle2,
  AlertOctagon,
  RefreshCw,
  KeyRound,
  FileCheck,
} from 'lucide-react';
import { useCardControls, ACTIVE_DEMO_CARDHOLDER_NAME, ACTIVE_DEMO_CARDHOLDER_MASKED } from '../../hooks/useCardControls';
import { useSecurityActivity } from '../../hooks/useSecurityActivity';
import { CardSecurityHero } from '../CardSecurityHero';
import { SecurityActivityTimeline } from '../SecurityActivityTimeline';

interface CardSecurityViewProps {
  cardControls: ReturnType<typeof useCardControls>;
  securityActivity: ReturnType<typeof useSecurityActivity>;
  onNavigateToSecurityCenter?: () => void;
}

export const CardSecurityView: React.FC<CardSecurityViewProps> = ({
  cardControls,
  securityActivity,
  onNavigateToSecurityCenter,
}) => {
  const {
    isCardFrozen,
    frozenAt,
    freezeReason,
    isGeoLocked,
    homeRegion,
    blockedCategories,
    toggleFreeze,
  } = cardControls;

  const { activities, logSecurityEvent } = securityActivity;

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
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-white/[0.18] pb-5">
        <div>
          <h1 className="type-display-md text-zinc-900 dark:text-white">
            Card Security & Controls
          </h1>
          <p className="text-[15px] sm:text-[17px] leading-[1.44] tracking-[-0.022em] text-zinc-500 dark:text-[#909099] mt-1.5 max-w-3xl">
            Canonical source for manual card freeze/unfreeze, biometric challenges, and automated fraud prevention policies.
          </p>
        </div>
      </div>

      {/* Primary Card Security Hero */}
      <CardSecurityHero
        isCardFrozen={isCardFrozen}
        onToggleFreeze={handleToggleFreeze}
        isGeoLocked={isGeoLocked}
        homeRegion={homeRegion}
        blockedCategoriesCount={blockedCategories.length}
        onNavigateToSecurityCenter={onNavigateToSecurityCenter}
      />

      {/* Grid of 3 Card Security Feature Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Instant Card Freeze Status (Canonical Control) */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] space-y-3 shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)]">
          <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.18] flex items-center justify-center text-zinc-800 dark:text-white">
            {isCardFrozen ? <Lock className="w-4.5 h-4.5 text-rose-500 dark:text-rose-400" /> : <Unlock className="w-4.5 h-4.5 text-emerald-500 dark:text-emerald-400" />}
          </div>
          <div className="space-y-1.5">
            <h3 className="type-body-strong font-heading text-zinc-900 dark:text-white">
              Instant Card Lock
            </h3>
            <p className="type-caption text-zinc-500 dark:text-[#909099]">
              Canonical manual freeze switch. Instantly stops all in-store, online, and ATM payment authorizations worldwide.
            </p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={handleToggleFreeze}
              className={`w-full py-2.5 px-3 rounded-xl type-caption-strong transition-all cursor-pointer shadow-xs ${
                isCardFrozen
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-rose-600 hover:bg-rose-500 text-white'
              }`}
            >
              {isCardFrozen ? 'Unfreeze Card' : 'Freeze Card'}
            </button>
          </div>
        </div>

        {/* 2. EMV 3DS 2.0 Biometric Challenge */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] space-y-3 shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)]">
          <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.18] flex items-center justify-center text-zinc-800 dark:text-white">
            <KeyRound className="w-4.5 h-4.5 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="space-y-1.5">
            <h3 className="type-body-strong font-heading text-zinc-900 dark:text-white">
              3DS 2.0 Biometrics
            </h3>
            <p className="type-caption text-zinc-500 dark:text-[#909099]">
              Unusual transactions automatically trigger a fast 2-way confirmation on your mobile device before clearing.
            </p>
          </div>
          <div className="flex items-center gap-1.5 type-fine-print text-emerald-600 dark:text-emerald-400 font-semibold pt-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Active & Enforced</span>
          </div>
        </div>

        {/* 3. Autonomous Fraud Freeze Policy */}
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] space-y-3 shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)]">
          <div className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.18] flex items-center justify-center text-zinc-800 dark:text-white">
            <ShieldAlert className="w-4.5 h-4.5 text-amber-500 dark:text-amber-400" />
          </div>
          <div className="space-y-1.5">
            <h3 className="type-body-strong font-heading text-zinc-900 dark:text-white">
              Autonomous Fraud Guard
            </h3>
            <p className="type-caption text-zinc-500 dark:text-[#909099]">
              Pre-authorization policy automatically freezes your card if an attempted transaction exceeds the 0.70 high-risk threshold.
            </p>
          </div>
          <div className="flex items-center gap-1.5 type-fine-print text-emerald-600 dark:text-emerald-400 font-semibold pt-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>Auto-Freeze Protection Enabled</span>
          </div>
        </div>
      </div>

      {/* Security Activity Timeline */}
      <div className="rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/[0.18] p-5 sm:p-6 space-y-4 shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)]">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-white/[0.18] pb-3">
          <h2 className="type-tagline text-zinc-900 dark:text-white">
            Recent Card Security Events
          </h2>
          <span className="type-fine-print text-zinc-500 dark:text-[#71717A] font-mono">Live Stream</span>
        </div>
        <SecurityActivityTimeline activities={activities} maxItems={4} />
      </div>
    </div>
  );
};
