import React from 'react';
import { SecurityActivityEvent } from '../types';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Lock,
  Unlock,
  Globe,
  Tag,
  Laptop,
  CheckCircle2,
  Clock,
} from 'lucide-react';

interface SecurityActivityTimelineProps {
  activities: SecurityActivityEvent[];
  maxItems?: number;
  className?: string;
}

export const SecurityActivityTimeline: React.FC<SecurityActivityTimelineProps> = ({
  activities,
  maxItems,
  className = '',
}) => {
  const displayedActivities = maxItems ? activities.slice(0, maxItems) : activities;

  const getEventIcon = (type: SecurityActivityEvent['type'], severity: SecurityActivityEvent['severity']) => {
    switch (type) {
      case 'card_freeze':
        return <Lock className="w-4 h-4 text-cyan-500" />;
      case 'card_unfreeze':
        return <Unlock className="w-4 h-4 text-emerald-500" />;
      case 'fraud_blocked':
        return <ShieldX className="w-4 h-4 text-rose-500" />;
      case 'alert_resolved':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'geo_locked':
      case 'geo_unlocked':
        return <Globe className="w-4 h-4 text-blue-500" />;
      case 'category_blocked':
      case 'category_unblocked':
        return <Tag className="w-4 h-4 text-amber-500" />;
      case 'device_revoked':
        return <ShieldAlert className="w-4 h-4 text-rose-500" />;
      case 'device_trusted':
        return <Laptop className="w-4 h-4 text-emerald-500" />;
      default:
        return <ShieldCheck className="w-4 h-4 text-primary" />;
    }
  };

  const getSeverityBadgeClass = (severity: SecurityActivityEvent['severity']) => {
    switch (severity) {
      case 'critical':
        return 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20';
      case 'warning':
        return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
      case 'success':
        return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
      default:
        return 'bg-secondary text-muted-foreground border-border';
    }
  };

  if (displayedActivities.length === 0) {
    return (
      <div className={`p-6 rounded-2xl bg-card border border-border text-center text-muted-foreground text-xs ${className}`}>
        No recent security activity recorded.
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {displayedActivities.map((act) => (
        <div
          key={act.id}
          className="flex items-start gap-3.5 p-3.5 rounded-xl bg-card hover:bg-muted/30 border border-border transition-colors"
        >
          {/* Icon Container */}
          <div className="w-8 h-8 rounded-xl bg-secondary border border-border flex items-center justify-center shrink-0 mt-0.5">
            {getEventIcon(act.type, act.severity)}
          </div>

          {/* Event Content */}
          <div className="flex-1 min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="type-caption-strong text-foreground truncate">
                {act.title}
              </span>
              <span className="type-fine-print font-mono text-muted-foreground shrink-0">
                {act.formattedTime}
              </span>
            </div>
            <p className="type-caption text-muted-foreground">
              {act.description}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
};
