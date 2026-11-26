import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react';

import { useCountUp } from '@/hooks/use-count-up';
import { initials } from '@/lib/user';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'quiet';

const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:brightness-110 active:brightness-95 font-semibold shadow-[inset_0_-1px_0_rgb(0_0_0/0.15)]',
  secondary: 'border border-border bg-elevated text-foreground hover:bg-accent',
  ghost: 'text-muted-foreground hover:bg-accent hover:text-foreground',
  quiet: 'text-foreground hover:bg-accent',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md' | 'lg' | 'icon' }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'inline-flex cursor-pointer items-center justify-center gap-200 whitespace-nowrap rounded-lg transition-[background-color,filter,color,border-color] duration-150 disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' && 'h-800 px-300 text-250',
        size === 'md' && 'h-1000 px-400 text-300',
        size === 'lg' && 'h-1200 px-600 text-400',
        size === 'icon' && 'size-1000 shrink-0',
        buttonStyles[variant],
        className
      )}
    />
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  title?: string;
}

/** Single-choice toggle group. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  className,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex rounded-lg border border-border bg-card p-100', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.title}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'cursor-pointer rounded-md font-medium whitespace-nowrap transition-colors',
            size === 'sm' ? 'h-700 px-300 text-200' : 'h-800 px-300 text-250',
            option.value === value
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: (id: string) => ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('flex min-w-0 flex-col gap-150', className)}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {children(id)}
      {hint ? <p className="text-200 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function Avatar({ name, title, className }: { name: string; title?: string; className?: string }) {
  return (
    <span
      title={title ?? name}
      className={cn(
        'inline-flex size-800 shrink-0 items-center justify-center rounded-full border border-border bg-elevated text-200 font-semibold text-foreground',
        className
      )}
    >
      {initials(name)}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('skeleton', className)} />;
}

export function EmptyState({ icon, title, hint, className }: { icon?: ReactNode; title: string; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-200 px-600 py-800 text-center', className)}>
      {icon ? <div className="text-muted-foreground">{icon}</div> : null}
      <p className="text-300 font-medium text-foreground">{title}</p>
      {hint ? <p className="max-w-80 text-250 text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function ErrorNote({ children, onRetry, className }: { children: ReactNode; onRetry?: () => void; className?: string }) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-center justify-between gap-300 rounded-lg border border-negative/40 bg-negative/10 px-400 py-300 text-250 text-foreground',
        className
      )}
    >
      <span>{children}</span>
      {onRetry ? (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}

export function CountUp({ value, format, className }: { value: number; format: (value: number) => string; className?: string }) {
  const shown = useCountUp(value);
  return (
    <span className={cn('num', className)} aria-label={format(value)}>
      <span aria-hidden="true">{format(shown)}</span>
    </span>
  );
}

export function DeltaChip({ value, label, className }: { value: number | null; label: string; className?: string }) {
  if (value === null || !Number.isFinite(value)) {
    return <span className={cn('rounded-full bg-muted px-200 py-50 text-200 text-muted-foreground', className)}>No earlier month</span>;
  }
  const tone = value > 0 ? 'positive' : value < 0 ? 'negative' : 'flat';
  return (
    <span
      className={cn(
        'num inline-flex items-center gap-100 rounded-full px-200 py-50 text-200 font-semibold',
        tone === 'positive' && 'bg-positive/12 text-positive',
        tone === 'negative' && 'bg-negative/12 text-negative',
        tone === 'flat' && 'bg-muted text-muted-foreground',
        className
      )}
    >
      <span aria-hidden="true">{tone === 'positive' ? '\u25B2' : tone === 'negative' ? '\u25BC' : '\u25CF'}</span>
      {label}
    </span>
  );
}
