import React from 'react';

interface NetworkMeshBackgroundProps {
  reducedMotion?: boolean;
  className?: string;
}

/**
 * Quiet neutral background with subtle hairline dot matrix.
 * Lightweight, zero CPU/GPU overhead, non-distracting for focused financial operations.
 */
export const NetworkMeshBackground: React.FC<NetworkMeshBackgroundProps> = ({
  className = '',
}) => {
  return (
    <div
      className={`absolute inset-0 pointer-events-none overflow-hidden ${className}`}
      aria-hidden="true"
    >
      {/* Subtle quiet micro-grid surface */}
      <div className="absolute inset-0 bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#1f1f28_1px,transparent_1px)] [background-size:24px_24px] opacity-70" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-white/60 dark:to-[#0A0A0B]/80" />
    </div>
  );
};
