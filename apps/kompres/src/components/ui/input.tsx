import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

/** Kontrol input konsisten (14px seragam dengan Select dan Button). */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, hasError, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={hasError ? true : props['aria-invalid']}
      className={cn(
        'min-h-10 w-full rounded-control border bg-surface-2 px-3.5 py-2 text-sm text-text placeholder:text-muted transition-colors duration-150 focus:border-accent-border disabled:cursor-not-allowed disabled:opacity-50',
        hasError ? 'border-danger' : 'border-border hover:border-border-strong',
        className,
      )}
      {...props}
    />
  );
});
