'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';

export interface StepWizardProps {
  currentStep: number;
  totalSteps: number;
  stepTitle: string;
  stepDescription?: string;
  canGoBack?: boolean;
  onBack?: () => void;
  nextLabel: string;
  onNext?: () => void;
  /** Gunakan 'submit' pada langkah terakhir jika berada di dalam elemen <form>. */
  nextType?: 'button' | 'submit';
  nextDisabled?: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Kerangka wizard multi-langkah untuk /lapor/baru:
 * indikator langkah teks ('Langkah 2 dari 5') + bar aksi lengket di bawah pada HP.
 */
export function StepWizard({
  currentStep,
  totalSteps,
  stepTitle,
  stepDescription,
  canGoBack = true,
  onBack,
  nextLabel,
  onNext,
  nextType = 'button',
  nextDisabled = false,
  children,
  className,
}: StepWizardProps) {
  const safeCurrent = Math.min(Math.max(1, currentStep), Math.max(1, totalSteps));
  const progressPct = Math.round((safeCurrent / Math.max(1, totalSteps)) * 100);

  return (
    <div className={cn('flex flex-col gap-6', className)}>
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm font-bold text-muted tabular-nums">
            Langkah {safeCurrent} dari {totalSteps}
          </p>
          <p className="text-xs text-muted tabular-nums">{progressPct}%</p>
        </div>

        <div
          role="progressbar"
          aria-valuenow={safeCurrent}
          aria-valuemin={1}
          aria-valuemax={totalSteps}
          aria-label={`Langkah ${safeCurrent} dari ${totalSteps}`}
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, totalSteps)}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: Math.max(1, totalSteps) }, (_, i) => {
            const stepNum = i + 1;
            const filled = stepNum <= safeCurrent;
            return (
              <div
                key={stepNum}
                className={cn(
                  'h-1.5 rounded-chip transition-colors duration-200',
                  filled ? 'bg-accent' : 'bg-surface-2',
                )}
              />
            );
          })}
        </div>

        <div className="space-y-1 pt-1">
          <h2 className="font-display text-xl font-extrabold text-text">{stepTitle}</h2>
          {stepDescription ? <p className="text-sm text-muted">{stepDescription}</p> : null}
        </div>
      </div>

      <div className="space-y-5">{children}</div>

      <div className="sticky bottom-16 z-10 -mx-4 flex items-center justify-end gap-2.5 border-t border-border bg-bg px-4 py-3 lg:static lg:mx-0 lg:justify-between lg:px-0 lg:pt-5 lg:pb-0">
        {canGoBack && safeCurrent > 1 && onBack ? (
          <Button type="button" variant="secondary" size="md" onClick={onBack} className="shrink-0">
            Kembali
          </Button>
        ) : (
          <span className="hidden lg:block" aria-hidden="true" />
        )}

        <Button
          type={nextType}
          variant="primary"
          size="md"
          disabled={nextDisabled}
          onClick={nextType === 'button' ? onNext : undefined}
          className="flex-1 lg:min-w-36 lg:flex-none"
        >
          {nextLabel}
        </Button>
      </div>
    </div>
  );
}
