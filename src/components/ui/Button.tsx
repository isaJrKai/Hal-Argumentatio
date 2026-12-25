import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps {
  variant?: 'primary' | 'ghost' | 'danger' | 'success' | 'outline' | 'secondary';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  type?: 'button' | 'submit' | 'reset';
  [key: string]: any;
}
export function Button({
  variant = 'primary', size = 'md', isLoading = false, leftIcon, rightIcon,
  className = '', children, disabled, ...props
}: ButtonProps) {
  const variantClasses = {
    primary: 'bg-accent text-accent-contrast hover:bg-accent/90 border border-transparent focus:ring-2 focus:ring-accent/30',
    secondary: 'bg-transparent text-text-secondary hover:text-text-primary hover:bg-bg-subtle border border-transparent focus:ring-2 focus:ring-accent/25',
    outline: 'bg-transparent text-text-primary border border-border-default hover:border-border-strong hover:bg-bg-subtle focus:ring-2 focus:ring-border-strong/30',
    ghost: 'bg-transparent text-text-secondary hover:text-text-primary hover:bg-bg-subtle border border-transparent focus:ring-2 focus:ring-border-strong/20',
    danger: 'bg-negative-dim text-negative border border-transparent hover:bg-negative-dim/80 focus:ring-2 focus:ring-negative/30',
    success: 'bg-positive-dim text-positive border border-transparent hover:bg-positive-dim/80 focus:ring-2 focus:ring-positive/30'
  };
  const sizeClasses = {
    sm: 'h-9 px-3 text-sm gap-1.5 font-medium font-sans rounded-md',
    md: 'h-10 px-4 text-sm gap-2 font-semibold font-sans rounded-md',
    lg: 'h-11 px-5 text-sm gap-2.5 font-semibold font-sans rounded-md'
  };
  const isDisabled = disabled || isLoading;
  return (
    <button
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-semibold text-center select-none cursor-pointer outline-none transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      id={props.id}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin text-inherit shrink-0" aria-hidden="true" />
      ) : leftIcon ? (
        <span className="inline-flex shrink-0 text-inherit">{leftIcon}</span>
      ) : null}
      <span className="truncate">{children}</span>
      {!isLoading && rightIcon && <span className="inline-flex shrink-0 text-inherit">{rightIcon}</span>}
    </button>
  );
}
