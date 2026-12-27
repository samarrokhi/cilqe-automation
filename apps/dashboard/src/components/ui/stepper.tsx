'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepperItem {
  readonly num: number;
  readonly title: string;
  readonly summary?: string;
}

export interface StepperProps {
  readonly steps: readonly StepperItem[];
  readonly currentStep: number;
  readonly ariaLabel: string;
  readonly testId?: string;
  readonly onStepSelect: (stepNum: number) => void;
  readonly className?: string;
}

/**
 * Accessible Dice-style sequential stepper supporting non-linear jump-back,
 * per-step status summaries, and >= 24x24px interactive targets (WCAG 2.5.8).
 */
export function Stepper({
  steps,
  currentStep,
  ariaLabel,
  testId = 'wizard-stepper',
  onStepSelect,
  className,
}: StepperProps) {
  return (
    <nav aria-label={ariaLabel} data-testid={testId} className={cn('w-full', className)}>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {steps.map((s) => {
          const isCurrent = currentStep === s.num;
          const isCompleted = currentStep > s.num;
          return (
            <li key={s.num} className="min-w-0">
              <button
                type="button"
                data-testid={`wizard-step-${s.num}`}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onStepSelect(s.num)}
                className={cn(
                  'flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isCurrent
                    ? 'border-primary bg-primary/15 text-foreground ring-1 ring-primary/40'
                    : isCompleted
                      ? 'border-primary/50 bg-accent/40 text-foreground hover:border-primary'
                      : 'border-border bg-card/60 text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : isCompleted
                        ? 'bg-primary/20 text-primary'
                        : 'bg-muted text-muted-foreground',
                  )}
                >
                  {isCompleted ? <Check className="size-3.5 stroke-[2.5]" /> : s.num}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold leading-tight">
                    {s.title}
                  </span>
                  {s.summary ? (
                    <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                      {s.summary}
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
