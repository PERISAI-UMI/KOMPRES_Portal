import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, hasError, rows = 4, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={hasError ? true : props['aria-invalid']}
      className={cn(
        'min-h-24 w-full rounded-control border bg-surface-2 px-3.5 py-2.5 text-sm text-text placeholder:text-muted transition-colors duration-150 focus:border-accent-border disabled:cursor-not-allowed disabled:opacity-50',
        hasError ? 'border-danger' : 'border-border hover:border-border-strong',
        className,
      )}
      {...props}
    />
  );
});
