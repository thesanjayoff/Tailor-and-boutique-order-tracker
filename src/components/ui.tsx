import React from 'react';
import { X } from 'lucide-react';

export function Card({
  children,
  className = '',
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full text-left bg-card border border-hairline rounded-card p-4 shadow-soft hover:border-zari/40 active:scale-[0.995] transition ${className}`}
      >
        {children}
      </button>
    );
  }
  return (
    <div className={`bg-card border border-hairline rounded-card p-4 shadow-soft ${className}`}>
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'sage';
  size?: 'sm' | 'md' | 'lg';
}) {
  const variants = {
    primary: 'bg-zari text-white hover:bg-zari-dark shadow-soft disabled:opacity-50',
    secondary: 'bg-card text-ink border border-hairline hover:bg-parchment disabled:opacity-50',
    ghost: 'bg-transparent text-ink hover:bg-hairline/40 disabled:opacity-50',
    danger: 'bg-red-700 text-white hover:bg-red-800 disabled:opacity-50',
    sage: 'bg-sage text-white hover:bg-sage/90 disabled:opacity-50',
  };
  const sizes = {
    sm: 'px-3 py-2 text-sm min-h-[40px]',
    md: 'px-4 py-2.5 text-sm font-medium min-h-[48px]',
    lg: 'px-5 py-3 text-base font-semibold min-h-[52px]',
  };
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition active:scale-[0.98] whitespace-nowrap ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  color,
  className = '',
}: {
  children: React.ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <span
      style={color ? { backgroundColor: `${color}1A`, color, borderColor: `${color}40` } : undefined}
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        color ? '' : 'bg-parchment text-ink border-hairline'
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/45 backdrop-blur-[2px] p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'} bg-parchment rounded-t-3xl sm:rounded-2xl shadow-raised border border-hairline max-h-[92vh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-center justify-between px-5 py-3.5 bg-card border-b border-hairline shrink-0">
          <h2 className="text-lg font-bold text-ink truncate pr-2">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="touch-target flex items-center justify-center rounded-full hover:bg-parchment text-muted"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink block">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted block">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-card border border-hairline text-ink placeholder:text-muted/70 text-base focus:border-zari transition';
