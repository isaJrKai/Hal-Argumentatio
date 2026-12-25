import React from 'react';

interface CardProps {
  variant?: 'default' | 'subtle' | 'raised' | 'accent' | 'error' | 'warning' | 'success';
  isHoverable?: boolean;
  children: React.ReactNode;
  className?: string;
  [key: string]: any;
}

export function Card({ variant = 'default', isHoverable = false, className = '', children, ...props }: CardProps) {
  const variantClasses = {
    default: 'bg-transparent text-text-primary',
    subtle: 'bg-bg-raised/40 text-text-primary',
    raised: 'bg-bg-overlay border border-border-default rounded-lg text-text-primary',
    accent: 'bg-accent/5 border-l-2 border-l-accent text-text-primary',
    error: 'bg-negative-dim/20 text-text-primary',
    warning: 'bg-warning-dim/20 text-text-primary',
    success: 'bg-positive-dim/20 text-text-primary'
  };
  const hoverClass = isHoverable
    ? 'hover:bg-bg-subtle/60 transition-colors duration-150 cursor-pointer'
    : 'transition-colors duration-150';
  return <div className={`p-4 md:p-5 ${variantClasses[variant]} ${hoverClass} ${className}`} {...props}>{children}</div>;
}

interface CardHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
  [key: string]: any;
}
export function CardHeader({ title, subtitle, action, className = '', ...props }: CardHeaderProps) {
  return (
    <div className={`flex items-start justify-between gap-4 mb-4 ${className}`} {...props}>
      <div className="space-y-1">
        <h3 className="font-sans font-medium text-sm md:text-base text-text-primary tracking-tight">{title}</h3>
        {subtitle && <p className="font-sans text-xs text-text-secondary">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
export function CardContent({ className = '', children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`text-sm text-text-secondary leading-relaxed ${className}`} {...props}>{children}</div>;
}
export function CardFooter({ className = '', children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`flex items-center justify-between gap-3 pt-3 mt-3 text-xs text-text-secondary ${className}`} {...props}>{children}</div>;
}
