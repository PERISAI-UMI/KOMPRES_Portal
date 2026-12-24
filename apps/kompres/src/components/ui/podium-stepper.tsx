import { IconCheck, IconCircleX, IconClock } from '@/components/icons';
import { cn } from '@/lib/cn';
import type { VerificationStatus } from './status-badge';

export type StageKey = 'submit' | 'finalis' | 'pemenang';
export type PodiumStepStatus = VerificationStatus | 'belum';

export interface PodiumStageInput {
  tahap: StageKey;
  status_verifikasi: VerificationStatus;
  label_peringkat?: string | null;
}

export interface PodiumStep {
  key: StageKey;
  label: string;
  status: PodiumStepStatus;
  statusText: string;
  detail?: string;
}

const STAGE_ORDER: Array<{ key: StageKey; label: string }> = [
  { key: 'submit', label: 'Submit' },
  { key: 'finalis', label: 'Finalis' },
  { key: 'pemenang', label: 'Pemenang' },
];

const STATUS_LABELS: Record<PodiumStepStatus, string> = {
  terverifikasi: 'Terverifikasi',
  menunggu: 'Menunggu',
  ditolak: 'Ditolak',
  belum: 'Belum dilaporkan',
};

export function resolvePodiumStages(stages: readonly PodiumStageInput[]): PodiumStep[] {
  const byStage = new Map<StageKey, PodiumStageInput>();
  for (const s of stages) {
    byStage.set(s.tahap, s);
  }

  return STAGE_ORDER.map(({ key, label }) => {
    const found = byStage.get(key);
    const status: PodiumStepStatus = found ? found.status_verifikasi : 'belum';
    return {
      key,
      label,
      status,
      statusText: STATUS_LABELS[status],
      detail: key === 'pemenang' && found?.label_peringkat ? found.label_peringkat : undefined,
    };
  });
}

export interface PodiumStepperProps {
  stages: readonly PodiumStageInput[];
  /** Aktifkan hanya untuk momen animasi terarah saat Beranda dimuat. */
  animate?: boolean;
  className?: string;
}

const STEP_HEIGHTS: Record<StageKey, string> = {
  submit: 'min-h-14',
  finalis: 'min-h-20',
  pemenang: 'min-h-26',
};

const STEP_ANIMATION_DELAY: Record<StageKey, string> = {
  submit: 'podium-step-1',
  finalis: 'podium-step-2',
  pemenang: 'podium-step-3',
};

/**
 * Komponen penanda (signature element): tiga anak tangga naik (Submit, Finalis, Pemenang).
 * Terisi kuning saat terverifikasi, outline netral saat menunggu, strip merah saat ditolak.
 * Setiap anak tangga selalu memuat teks status, bukan hanya warna.
 */
export function PodiumStepper({ stages, animate = false, className }: PodiumStepperProps) {
  const steps = resolvePodiumStages(stages);

  return (
    <ol
      aria-label="Tahap pencapaian lomba"
      className={cn('grid grid-cols-3 items-end gap-2 sm:gap-3', className)}
    >
      {steps.map((step) => {
        const isVerified = step.status === 'terverifikasi';
        const isPending = step.status === 'menunggu';
        const isRejected = step.status === 'ditolak';

        return (
          <li key={step.key} className="flex flex-col gap-2">
            <div className="space-y-0.5 px-0.5">
              <p className="font-display text-sm font-bold text-text">{step.label}</p>
              <p
                className={cn(
                  'text-xs',
                  isVerified
                    ? 'font-bold text-accent-text'
                    : isRejected
                      ? 'font-bold text-danger'
                      : 'text-muted',
                )}
              >
                {step.detail && isVerified ? step.detail : step.statusText}
              </p>
            </div>

            <div
              className={cn(
                'relative flex flex-col justify-between rounded-t-control border px-2.5 py-2',
                STEP_HEIGHTS[step.key],
                animate && 'podium-step-animated',
                animate && STEP_ANIMATION_DELAY[step.key],
                isVerified && 'border-accent bg-accent text-on-accent',
                isPending && 'border-border-strong bg-surface-2 text-text',
                isRejected && 'border-dashed border-danger bg-surface-1 text-danger',
                step.status === 'belum' && 'border-border bg-bg text-muted',
              )}
            >
              <div className="flex items-center justify-between gap-1">
                {isVerified ? <IconCheck size={16} /> : null}
                {isPending ? <IconClock size={16} /> : null}
                {isRejected ? <IconCircleX size={16} /> : null}
                {step.status === 'belum' ? (
                  <span className="h-0.5 w-4 rounded-chip bg-border" aria-hidden="true" />
                ) : null}
              </div>

              {isRejected ? (
                <div className="h-1 w-full rounded-chip bg-danger" aria-hidden="true" />
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
