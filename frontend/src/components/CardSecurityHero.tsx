import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Unlock,
  CreditCard,
  Globe,
  Tag,
  AlertOctagon,
  CheckCircle2,
} from 'lucide-react';
import { ACTIVE_DEMO_CARDHOLDER_NAME, ACTIVE_DEMO_CARDHOLDER_MASKED } from '../hooks/useCardControls';

interface CardSecurityHeroProps {
  isCardFrozen: boolean;
  onToggleFreeze: () => void;
  isGeoLocked: boolean;
  homeRegion: string;
  blockedCategoriesCount: number;
  onNavigateToSecurityCenter?: () => void;
  maskedCard?: string;
  className?: string;
}

export const CardSecurityHero: React.FC<CardSecurityHeroProps> = ({
  isCardFrozen,
  onToggleFreeze,
  isGeoLocked,
  homeRegion,
  blockedCategoriesCount,
  onNavigateToSecurityCenter,
  maskedCard = ACTIVE_DEMO_CARDHOLDER_MASKED,
  className = '',
}) => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-white dark:bg-[#0A0A0C] border border-zinc-200 dark:border-white/[0.18] p-5 sm:p-6 transition-all shadow-xs dark:shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)] ${className}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Card Visual Mini-Container + Status Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          {/* Card Physical Representation */}
          <motion.div
            layout
            transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full sm:w-64 h-38 rounded-xl p-4 flex flex-col justify-between overflow-hidden border transition-all duration-200 ${
              isCardFrozen
                ? 'bg-[#101014] border-cyan-500/20 shadow-inner'
                : 'bg-[#121217] border-zinc-800 dark:border-white/10'
            }`}
          >
            {/* Card Chip & Network Logo */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-6 rounded bg-white/5 border border-white/10 flex items-center justify-center">
                  <div className="w-5 h-3 border border-white/20 rounded-[2px]" />
                </div>
                <span className="text-[10px] font-mono tracking-widest text-[#909099] uppercase">
                  FraudShield
                </span>
              </div>
              <span
                className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                  isCardFrozen
                    ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20'
                    : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                }`}
              >
                {isCardFrozen ? 'Frozen' : 'Active'}
              </span>
            </div>

            {/* Frozen Overlay if applicable */}
            {isCardFrozen && (
              <div className="absolute inset-0 bg-black/70 backdrop-blur-[1px] flex items-center justify-center pointer-events-none">
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-white text-xs font-medium">
                  <Lock className="w-3.5 h-3.5 text-white" />
                  <span>Payments Paused</span>
                </div>
              </div>
            )}

            {/* Cardholder & PAN info */}
            <div>
              <div className="font-mono text-sm sm:text-base font-medium tracking-wider text-white">
                •••• •••• •••• {maskedCard.replace(/[^0-9]/g, '') || '4821'}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#909099] mt-1">
                <span>{ACTIVE_DEMO_CARDHOLDER_NAME}</span>
                <span>EXP 08/29</span>
              </div>
            </div>
          </motion.div>

          {/* Status Message & Reassurance */}
          <div className="space-y-2 max-w-md">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                {isCardFrozen ? (
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500" />
                ) : (
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                )}
              </span>
              <h2 className="type-tagline text-zinc-900 dark:text-white">
                {isCardFrozen ? 'Card is Currently Frozen' : 'Card is Active & Protected'}
              </h2>
            </div>

            <p className="type-caption text-zinc-600 dark:text-[#909099]">
              {isCardFrozen
                ? 'All new transaction attempts and contactless charges are automatically declined. Instant unfreeze is available whenever you are ready.'
                : 'FraudShield is continuously monitoring your transactions. If an unrecognized charge occurs, you can freeze your card in 1 tap.'}
            </p>

            {/* Control Badges / Summary */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.18] type-fine-print text-zinc-700 dark:text-[#909099]">
                <Globe className="w-3 h-3 text-zinc-600 dark:text-white" />
                <span>
                  {isGeoLocked ? `Geo-Locked: ${homeRegion}` : 'Global Purchases Allowed'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200 dark:border-white/[0.18] type-fine-print text-zinc-700 dark:text-[#909099]">
                <Tag className="w-3 h-3 text-zinc-600 dark:text-white" />
                <span>
                  {blockedCategoriesCount > 0
                    ? `${blockedCategoriesCount} Categories Restricted`
                    : 'All Categories Allowed'}
                </span>
              </div>

              {onNavigateToSecurityCenter && (
                <button
                  type="button"
                  onClick={onNavigateToSecurityCenter}
                  className="type-fine-print text-zinc-700 dark:text-white/70 hover:text-zinc-950 dark:hover:text-white transition-colors font-semibold cursor-pointer"
                >
                  Manage Controls →
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Primary Instant Action Button */}
        <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-center gap-2 shrink-0">
          <div className="w-full sm:w-auto">
            <button
              type="button"
              onClick={onToggleFreeze}
              className={`w-full flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl type-caption-strong transition-all duration-150 cursor-pointer shadow-xs ${
                isCardFrozen
                  ? 'bg-cyan-600 hover:bg-cyan-500 text-white dark:bg-cyan-500 dark:hover:bg-cyan-400 dark:text-black font-semibold'
                  : 'bg-zinc-900 hover:bg-black text-white dark:bg-white dark:hover:bg-neutral-100 dark:text-black font-semibold'
              }`}
              aria-label={isCardFrozen ? 'Unfreeze your credit card' : 'Instant emergency card freeze'}
            >
              {isCardFrozen ? (
                <>
                  <Unlock className="w-4 h-4 text-white dark:text-black" />
                  <span>Unfreeze Card</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-white dark:text-black" />
                  <span>Freeze Card</span>
                </>
              )}
            </button>
          </div>

          <span className="text-[11px] text-zinc-500 dark:text-[#5E5E68] text-center lg:text-right font-mono">
            {isCardFrozen ? 'Tap to restore processing' : '1-tap instant security lock'}
          </span>
        </div>
      </div>
    </div>
  );
};
