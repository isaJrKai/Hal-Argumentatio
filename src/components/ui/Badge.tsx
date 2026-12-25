import React from 'react';

export interface BadgeProps {
  variant?: 'new' | 'active' | 'warning' | 'danger' | 'neutral' | 'info' | 'ai';
  size?: 'sm' | 'md';
  className?: string;
  children: React.ReactNode;
}

export function Badge({ variant = 'neutral', size = 'sm', className = '', children }: BadgeProps) {
  const variantClasses = {
    neutral: 'text-text-secondary',
    new: 'text-accent',
    active: 'text-positive',
    warning: 'text-warning',
    danger: 'text-negative',
    info: 'text-info',
    ai: 'text-accent'
  };
  const sizeClasses = { sm: 'text-xs py-0.5', md: 'text-sm py-1' };
  return (
    <span className={`inline-flex items-center gap-1.5 bg-transparent border-0 rounded-none px-0 font-medium ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}>
      {(variant === 'active' || variant === 'warning' || variant === 'danger') && (
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full shrink-0 ${variant === 'active' ? 'bg-positive' : variant === 'warning' ? 'bg-warning' : 'bg-negative'}`} />
      )}
      {children}
    </span>
  );
}
