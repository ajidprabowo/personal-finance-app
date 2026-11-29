'use client';

import React, { useId } from 'react';
import { useBootstrap } from '@/hooks/use-bootstrap';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export function Input({
  label,
  helperText,
  error,
  id,
  className,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const { privacyModeEnabled } = useBootstrap();
  const maskValue = privacyModeEnabled && props.type === 'number';

  return (
    <div className="w-full">
      {label ? (
        <label htmlFor={inputId} className="mb-2 block text-xs font-semibold tracking-wide text-ink-muted">
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        className={cn(
          'h-11 w-full rounded-xl border bg-surface-muted/70 px-3.5 text-sm text-ink placeholder:text-ink-muted/65 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/35 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-60',
          error ? 'border-status-danger focus-visible:ring-status-danger/25' : 'border-line focus:border-brand-primary',
          className
        )}
        {...props}
        type={maskValue ? 'password' : props.type}
        inputMode={maskValue ? 'decimal' : props.inputMode}
      />
      {error ? (
        <p className="mt-1 text-xs text-status-danger">{error}</p>
      ) : helperText ? (
        <p className="mt-1 text-xs text-ink-muted">{helperText}</p>
      ) : null}
    </div>
  );
}
