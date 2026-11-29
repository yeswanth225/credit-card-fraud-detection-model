import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ShieldCheck,
  ShieldAlert,
  ShieldBan,
  Globe,
  Lock,
  Unlock,
  Coins,
  Gamepad2,
  Tv,
  ShoppingBag,
  Plane,
  Laptop,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Clock,
  Compass,
  ArrowRight,
  SlidersHorizontal,
  Activity,
  Zap,
} from 'lucide-react';
import { useCardControls, ACTIVE_DEMO_CARDHOLDER_NAME, ACTIVE_DEMO_CARDHOLDER_MASKED } from '../../hooks/useCardControls';
import { useDeviceSession, DeviceRecord } from '../../hooks/useDeviceSession';
import { useSecurityActivity } from '../../hooks/useSecurityActivity';
import { SecurityActivityTimeline } from '../SecurityActivityTimeline';
import { apiService, SecurityEventItem } from '../../services/api';
import { SecurityActivityEvent } from '../../types';

interface SecurityCenterViewProps {
  cardControls: ReturnType<typeof useCardControls>;
  deviceSession: ReturnType<typeof useDeviceSession>;
  securityActivity: ReturnType<typeof useSecurityActivity>;
  onNavigateToCardSettings?: () => void;
  onTriggerTravelSimulation?: () => void;
}

interface CategoryOption {
  id: string;
  name: string;
  description: string;
  riskNote: string;
  icon: React.ReactNode;
}

const AVAILABLE_CATEGORIES: CategoryOption[] = [
  {
    id: 'crypto',
    name: 'Virtual Assets / Exchange',
    description: 'Cryptocurrency on-ramps, DEX protocol swaps, and crypto wallets.',
    riskNote: 'High risk category',
    icon: <Coins className="w-4 h-4 text-primary" />,
  },
  {
    id: 'gambling',
    name: 'Gambling & Betting',
    description: 'Online casinos, sportsbooks, lottery platforms, and wager deposits.',
    riskNote: 'High dispute risk',
    icon: <Gamepad2 className="w-4 h-4 text-primary" />,
  },
  {
    id: 'luxury',
    name: 'Luxury Horology & Jewelry',
    description: 'High-end watches, fine jewelry, and luxury boutique goods.',
    riskNote: 'Targeted fraud SKU',
    icon: <ShoppingBag className="w-4 h-4 text-primary" />,
  },
  {
    id: 'aviation',
    name: 'Executive Aviation & Charters',
    description: 'Private charter flights and luxury travel booking portals.',
    riskNote: 'High transaction amounts',
    icon: <Plane className="w-4 h-4 text-primary" />,
  },
  {
    id: 'digital_goods',
    name: 'Digital Goods & Gaming Keys',
    description: 'Digital gift cards, game keys, and virtual in-game items.',
    riskNote: 'Rapid resale velocity',
    icon: <Laptop className="w-4 h-4 text-primary" />,
  },
  {
    id: 'streaming',
    name: 'Digital Media & Streaming',
    description: 'Recurring monthly subscriptions, streaming bundles, and media memberships.',
    riskNote: 'Low risk baseline',
    icon: <Tv className="w-4 h-4 text-primary" />,
  },
];

export const SecurityCenterView: React.FC<SecurityCenterViewProps> = ({
  cardControls,
  deviceSession,
  securityActivity,
  onNavigateToCardSettings,
  onTriggerTravelSimulation,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [travelPromptResolved, setTravelPromptResolved] = useState<boolean>(false);
  const [backendEvents, setBackendEvents] = useState<SecurityEventItem[]>([]);

  const {
    isCardFrozen,
    frozenAt,
    freezeReason,
    isGeoLocked,
    homeRegion,
    blockedCategories,
    toggleGeoLock,
    toggleCategoryBlock,
    cardLast4,
  } = cardControls;

  const {
    currentDevice,
    trustedDevices,
  } = deviceSession;

  const { activities, logSecurityEvent } = securityActivity;

  // Fetch real security telemetry from backend
  useEffect(() => {
    let isMounted = true;
    apiService.getSecurityEvents(30)
      .then((events) => {
        if (isMounted && Array.isArray(events)) {
          setBackendEvents(events);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Merge backend events with local activities
  const combinedActivities: SecurityActivityEvent[] = React.useMemo(() => {
    const backendMapped: SecurityActivityEvent[] = backendEvents.map((ev) => ({
      id: `backend-${ev.id || ev.event_id}`,
      type: ev.event_type.includes('freeze') ? 'card_freeze' : ev.event_type.includes('hold') ? 'fraud_blocked' : 'card_freeze',
      title: ev.title,
      description: ev.description,
      timestamp: ev.timestamp,
      formattedTime: new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      severity: ev.severity === 'critical' ? 'critical' : ev.severity === 'warning' ? 'warning' : 'info',
    }));

    // Avoid exact duplicates by title & timestamp proximity
    const existingTitles = new Set(activities.map((a) => a.title));
    const uniqueBackend = backendMapped.filter((b) => !existingTitles.has(b.title));
    return [...activities, ...uniqueBackend];
  }, [activities, backendEvents]);

  // Handler for geo-lock with logging
  const handleToggleGeoLock = () => {
    const nextState = !isGeoLocked;
    toggleGeoLock();
    logSecurityEvent({
      type: nextState ? 'geo_locked' : 'geo_unlocked',
      title: nextState ? 'Geographic Lock Enabled' : 'Geographic Lock Disabled',
      description: nextState
        ? `Transactions strictly restricted to ${homeRegion}. Foreign charges will be automatically blocked.`
        : 'International purchases are now permitted.',
      severity: nextState ? 'info' : 'warning',
    });
  };

  // Handler for category block with logging
  const handleToggleCategory = (categoryName: string) => {
    const wasBlocked = blockedCategories.includes(categoryName);
    toggleCategoryBlock(categoryName);
    logSecurityEvent({
      type: wasBlocked ? 'category_unblocked' : 'category_blocked',
      title: wasBlocked ? `Category Unblocked: ${categoryName}` : `Category Blocked: ${categoryName}`,
      description: wasBlocked
        ? `Authorizations for ${categoryName} are now allowed.`
        : `Transactions for ${categoryName} will be intercepted before authorization.`,
      severity: wasBlocked ? 'info' : 'warning',
    });
  };

  // Travel Notification Handler
  const handleAllowTravel = () => {
    setTravelPromptResolved(true);
    if (isGeoLocked) {
      toggleGeoLock();
    }
    logSecurityEvent({
      type: 'geo_unlocked',
      title: 'Travel Authorization Granted (Singapore)',
      description: 'Temporary international travel exception enabled for upcoming card transactions.',
      severity: 'success',
    });
  };

  const handleDeclineTravel = () => {
    setTravelPromptResolved(true);
    if (!isGeoLocked) {
      toggleGeoLock();
    }
    logSecurityEvent({
      type: 'geo_locked',
      title: 'Travel Authorization Declined',
      description: 'Card locked strictly to home region. Unrecognized foreign attempts will be declined.',
      severity: 'info',
    });
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="type-display-md text-foreground">
            Security Center & Prevention Telemetry
          </h1>
          <p className="text-[15px] sm:text-[17px] leading-[1.44] tracking-[-0.022em] text-muted-foreground mt-1.5">
            Real-time autonomous threat monitoring, merchant restrictions, trusted devices, and audit event logs.
          </p>
        </div>
      </div>

      {/* CANONICAL ALIGNMENT HERO: Automatic Prevention Telemetry Header (No Duplicate Freeze Control) */}
      <div className="relative overflow-hidden rounded-2xl bg-card border border-border p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-4 max-w-2xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full type-fine-print font-semibold border ${
                isCardFrozen
                  ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
              }`}>
                {isCardFrozen ? <Lock className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>CARD STATUS: {isCardFrozen ? 'FROZEN' : 'ACTIVE & SHIELDED'}</span>
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full type-fine-print font-semibold bg-secondary text-muted-foreground border border-border">
                <Activity className="w-3 h-3 text-emerald-500" />
                <span>Pre-Auth Gate: 0.70 Threshold</span>
              </span>
            </div>

            <div className="space-y-1.5">
              <h2 className="type-tagline text-foreground">
                {isCardFrozen ? 'Autonomous Protection Engaged' : 'Real-Time Interception Shield Active'}
              </h2>
              <p className="type-caption text-muted-foreground">
                {isCardFrozen
                  ? `Payment authorizations on card ending in •••• ${cardLast4 || '4821'} are currently paused (${freezeReason || 'Automated fraud prevention'}). Manage freeze status and card limits in Card Settings.`
                  : `Inbound authorizations on card ending in •••• ${cardLast4 || '4821'} undergo sub-second ML scoring. High-risk transactions are quarantined on hold before payment processing can complete.`}
              </p>
            </div>

            {/* Quick Security Telemetry Badges */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground font-mono">
                <Globe className="w-3.5 h-3.5 text-blue-500" />
                <span>{isGeoLocked ? `Geo-Locked (${homeRegion})` : 'Global Mode'}</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground font-mono">
                <ShieldBan className="w-3.5 h-3.5 text-amber-500" />
                <span>{blockedCategories.length} Categories Blocked</span>
              </div>
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary border border-border text-foreground font-mono">
                <Zap className="w-3.5 h-3.5 text-emerald-500" />
                <span>Autonomous Fraud Guard: Active</span>
              </div>
            </div>
          </div>

          {/* Canonical Navigation Button to Card Settings */}
          <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-center gap-3 shrink-0">
            {onNavigateToCardSettings && (
              <button
                type="button"
                onClick={onNavigateToCardSettings}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-black text-white dark:bg-primary dark:text-primary-foreground font-medium text-xs shadow-xs transition-all cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>Manage Card Settings & Freeze</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <span className="text-[11px] text-muted-foreground font-mono">
              Single canonical home for manual freeze & limits
            </span>
          </div>
        </div>
      </div>

      {/* Simulated Travel Notice Banner */}
      {!travelPromptResolved && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden p-4 sm:p-5 rounded-2xl bg-card border border-border flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary shrink-0 mt-0.5">
              <Compass className="w-4.5 h-4.5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-lg bg-secondary text-muted-foreground border border-border">
                  TRAVEL INTELLIGENCE
                </span>
                <span className="text-sm font-semibold text-foreground font-heading">
                  Traveling to Singapore?
                </span>
              </div>
              <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
                We noticed recent travel activity. Would you like to allow international transactions in Singapore, or keep your card locked strictly to {homeRegion}?
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={handleAllowTravel}
              className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-black text-white dark:bg-primary dark:text-primary-foreground font-semibold text-xs shadow-xs transition-all cursor-pointer min-h-[38px]"
            >
              Allow Travel in Singapore
            </button>
            <button
              type="button"
              onClick={handleDeclineTravel}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-zinc-100 text-zinc-700 hover:text-zinc-900 dark:bg-secondary dark:hover:bg-muted dark:text-muted-foreground dark:hover:text-foreground border border-border text-xs font-medium transition-colors cursor-pointer min-h-[38px]"
            >
              Keep Locked
            </button>
          </div>
        </motion.div>
      )}

      {/* SECTION 1: Geographic Security Controls */}
      <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
              <Globe className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold font-heading text-foreground">
                Geographic Security Controls
              </h2>
              <p className="text-xs text-muted-foreground">
                Prevent unauthorized foreign terminal charges by locking transactions to your registered region.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span
              className={`text-xs font-mono font-semibold px-2.5 py-1 rounded-lg border ${
                isGeoLocked
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                  : 'bg-secondary text-muted-foreground border-border'
              }`}
            >
              {isGeoLocked ? 'GEO-LOCK ACTIVE' : 'GLOBAL ACCESS'}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-muted/30 border border-border">
          <div className="space-y-1">
            <span className="text-xs sm:text-sm font-semibold text-foreground">
              Strict Home Region Lock ({homeRegion})
            </span>
            <p className="text-xs text-muted-foreground max-w-xl leading-relaxed">
              When active, transactions outside {homeRegion} are automatically declined before authorization.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isGeoLocked}
            onClick={handleToggleGeoLock}
            className={`relative w-12 h-6.5 rounded-full transition-colors duration-200 p-0.5 shrink-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 ${
              isGeoLocked ? 'bg-primary' : 'bg-muted border border-border'
            }`}
          >
            <motion.div
              layout
              transition={shouldReduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 700, damping: 35 }}
              className={`w-5.5 h-5.5 rounded-full shadow-md flex items-center justify-center ${
                isGeoLocked ? 'ml-auto bg-primary-foreground text-primary' : 'bg-background text-foreground'
              }`}
            >
              {isGeoLocked ? (
                <Lock className="w-3 h-3 stroke-[2.5]" />
              ) : (
                <Globe className="w-3 h-3" />
              )}
            </motion.div>
          </button>
        </div>
      </section>

      {/* SECTION 2: Merchant Category Restrictions */}
      <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
              <ShieldBan className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold font-heading text-foreground">
                Merchant Category Restrictions
              </h2>
              <p className="text-xs text-muted-foreground">
                Block payments at specific merchant industries to protect against high-risk categories.
              </p>
            </div>
          </div>

          <span className="text-xs font-mono text-muted-foreground bg-secondary px-2.5 py-1 rounded-lg border border-border">
            {blockedCategories.length} Categories Blocked
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {AVAILABLE_CATEGORIES.map((cat) => {
            const isBlocked = blockedCategories.includes(cat.name);

            return (
              <div
                key={cat.id}
                className={`p-4 rounded-xl border transition-all ${
                  isBlocked
                    ? 'bg-rose-500/[0.04] border-rose-500/25'
                    : 'bg-muted/20 border-border hover:border-border/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border bg-secondary border-border text-primary">
                      {cat.icon}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
                          {cat.name}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded-lg font-medium border ${
                            isBlocked
                              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                              : 'bg-secondary text-muted-foreground border-border'
                          }`}
                        >
                          {cat.riskNote}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-snug">
                        {cat.description}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isBlocked}
                    onClick={() => handleToggleCategory(cat.name)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer min-h-[36px] ${
                      isBlocked
                        ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-xs border border-rose-500'
                        : 'bg-white hover:bg-zinc-100 text-zinc-700 hover:text-zinc-900 dark:bg-secondary dark:hover:bg-muted dark:text-foreground border border-border'
                    }`}
                  >
                    {isBlocked ? 'Blocked' : 'Allow'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 3: Device & Login Security */}
      <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
              <Smartphone className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold font-heading text-foreground">
                Device & Login Security
              </h2>
              <p className="text-xs text-muted-foreground">
                Devices authorized to access your FraudShield security portal and receive 2-way verification prompts.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-muted-foreground bg-secondary px-2.5 py-1 rounded-lg border border-border">
              {trustedDevices.length} Trusted Devices
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {/* Current Device Card */}
          <div className="p-4 rounded-xl bg-muted/20 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-secondary border border-border flex items-center justify-center text-primary shrink-0">
                <Laptop className="w-4.5 h-4.5" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-foreground">
                    {currentDevice.label}
                  </span>
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    THIS BROWSER
                  </span>
                </div>
                <span className="text-xs text-muted-foreground block font-mono">
                  Token: {currentDevice.deviceId} • Active Session
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Authorized</span>
              </span>
            </div>
          </div>

          {/* Other Devices List (if any) */}
          {trustedDevices
            .filter((d) => d.deviceId !== currentDevice.deviceId)
            .map((dev) => (
              <div
                key={dev.deviceId}
                className="p-4 rounded-xl bg-muted/20 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-secondary border border-border flex items-center justify-center text-primary shrink-0">
                    <Smartphone className="w-4.5 h-4.5" />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-xs sm:text-sm font-semibold text-foreground">
                      {dev.label}
                    </span>
                    <span className="text-xs text-muted-foreground block font-mono">
                      First seen: {new Date(dev.firstSeen).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    logSecurityEvent({
                      type: 'device_revoked',
                      title: `Access Revoked: ${dev.label}`,
                      description: 'Device session token removed from authorized registry.',
                      severity: 'warning',
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-zinc-700 hover:text-rose-700 hover:border-rose-200 dark:bg-secondary dark:hover:bg-muted dark:text-foreground border border-border text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto min-h-[36px]"
                >
                  Revoke Access
                </button>
              </div>
            ))}
        </div>
      </section>

      {/* SECTION 4: Chronological Security Activity Log */}
      <section className="rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-secondary border border-border flex items-center justify-center text-primary">
              <Clock className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-semibold font-heading text-foreground">
                Security Activity History & Audit Trail
              </h2>
              <p className="text-xs text-muted-foreground">
                Chronological audit record of automated fraud intercepts, card freeze events, and security adjustments.
              </p>
            </div>
          </div>
        </div>

        <SecurityActivityTimeline activities={combinedActivities} />
      </section>
    </div>
  );
};
