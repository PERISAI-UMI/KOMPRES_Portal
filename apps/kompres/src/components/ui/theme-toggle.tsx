'use client';

import { IconMoon, IconSun } from '@/components/icons';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';

export interface ThemeToggleProps {
  /** 'segmented' untuk sidebar desktop, 'icon' untuk header HP & layar masuk */
  variant?: 'segmented' | 'icon';
  className?: string;
}

/**
 * Pengalih mode Gelap / Terang dengan ikon matahari & bulan.
 */
export function ThemeToggle({ variant = 'icon', className }: ThemeToggleProps) {
  const { theme, setTheme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Pilih tema tampilan"
        className={cn(
          'grid grid-cols-2 gap-1 rounded-control border border-border bg-bg p-1',
          className,
        )}
      >
        <button
          type="button"
          aria-pressed={!isLight}
          onClick={() => setTheme('dark')}
          className={cn(
            'flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-control px-2 text-xs font-bold transition-colors duration-150',
            !isLight
              ? 'border border-border-strong bg-surface-2 text-text'
              : 'border border-bg text-muted hover:text-text',
          )}
        >
          <IconMoon size={14} />
          <span>Gelap</span>
        </button>

        <button
          type="button"
          aria-pressed={isLight}
          onClick={() => setTheme('light')}
          className={cn(
            'flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-control px-2 text-xs font-bold transition-colors duration-150',
            isLight
              ? 'border border-border-strong bg-surface-2 text-text'
              : 'border border-bg text-muted hover:text-text',
          )}
        >
          <IconSun size={14} />
          <span>Terang</span>
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? 'Ganti ke mode gelap' : 'Ganti ke mode terang'}
      title={isLight ? 'Mode gelap' : 'Mode terang'}
      className={cn(
        'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-control border border-border bg-surface-1 text-muted transition-[background-color,border-color,color,transform] duration-150 hover:border-border-strong hover:bg-surface-2 hover:text-text active:scale-95',
        className,
      )}
    >
      {isLight ? <IconMoon size={16} /> : <IconSun size={16} />}
    </button>
  );
}
