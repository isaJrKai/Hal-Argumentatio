import React from 'react';
import { HelpCircle } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  whyEmpty: string;
  whatNext: string;
  expectedOutcome: string;
  actionLabel?: string;
  onActionClick?: () => void;
  className?: string;
}

export function EmptyState({ icon = <HelpCircle className="w-5 h-5 text-text-tertiary" />, title, whyEmpty, whatNext, expectedOutcome, actionLabel, onActionClick, className = '' }: EmptyStateProps) {
  return (
    <div className={`w-full max-w-xl py-8 flex flex-col items-start justify-center gap-4 text-left ${className}`}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-text-tertiary shrink-0">{icon}</span>
        <div className="min-w-0 space-y-1">
          <h3 className="font-sans font-semibold text-base text-text-primary">{title}</h3>
          <p className="text-sm text-text-secondary leading-relaxed">{whyEmpty}</p>
        </div>
      </div>
      <div className="pl-8 space-y-1">
        <p className="text-sm text-text-primary">{whatNext}</p>
        <p className="text-xs text-text-tertiary leading-relaxed">{expectedOutcome}</p>
      </div>
      {actionLabel && onActionClick && <div className="pl-8"><Button variant="primary" size="sm" onClick={onActionClick}>{actionLabel}</Button></div>}
    </div>
  );
}
