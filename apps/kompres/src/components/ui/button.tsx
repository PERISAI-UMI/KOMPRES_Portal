import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

export const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-control font-body font-bold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-press',
        secondary:
          'border border-border bg-surface-2 text-text hover:border-border-strong hover:bg-surface-3',
        ghost: 'text-muted hover:bg-surface-2 hover:text-text',
        danger: 'border border-danger bg-surface-2 text-danger hover:bg-surface-3',
      },
      size: {
        sm: 'min-h-9 px-3 py-1.5 text-xs',
        md: 'min-h-11 px-3.5 py-2 text-sm lg:min-h-9 lg:px-3.5 lg:py-1.5',
        lg: 'min-h-11 px-4 py-2 text-sm lg:min-h-10 lg:px-4 lg:py-2',
        icon: 'h-10 w-10 shrink-0 p-0 lg:h-9 lg:w-9',
      },
      fullWidth: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
      fullWidth: false,
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, fullWidth, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      {...props}
    />
  );
});
