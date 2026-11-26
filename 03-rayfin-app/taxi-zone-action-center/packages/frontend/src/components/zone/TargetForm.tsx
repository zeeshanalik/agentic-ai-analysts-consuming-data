import { Check, Save } from 'lucide-react';
import { useState, type CSSProperties, type FormEvent } from 'react';

import { useActionCenter } from '@/components/app-context';
import { Button, Field } from '@/components/ui';
import { money, moneyCompact, monthLabel, shortDate } from '@/lib/format';
import { defaultTargetMonth, gapToCurrent, planningMonths, snapTarget, targetRange } from '@/lib/targets';
import { displayName } from '@/lib/user';
import { cn } from '@/lib/utils';

export function TargetForm({ zoneId, zone, borough, revenue }: { zoneId: number; zone: string; borough: string; revenue: number }) {
  const { model, live, month, notify } = useActionCenter();
  const months = planningMonths(model.months);
  const [targetMonth, setTargetMonth] = useState(() => defaultTargetMonth(month));
  const existing = live.targets.find((target) => target.zone_id === zoneId && target.month === targetMonth);
  const range = targetRange(revenue);
  const [draft, setDraft] = useState<{ month: string; value: number } | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const value = draft?.month === targetMonth ? draft.value : existing?.target_revenue ?? snapTarget(revenue);
  const sliderValue = Math.min(range.max, Math.max(range.min, value));
  const progress = ((sliderValue - range.min) / Math.max(1, range.max - range.min)) * 100;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!Number.isFinite(value) || value < 0) {
      setError('Enter a revenue target of zero or more.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await live.store.saveTarget({ zoneId, zone, borough, month: targetMonth, targetRevenue: value, note: note || existing?.note || undefined });
      setDraft(null);
      setNote('');
      notify(`Target saved: ${zone}, ${monthLabel(targetMonth)}, ${money(value)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the target.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="space-y-400" aria-label="Set target">
      <div className="flex items-baseline justify-between gap-300">
        <p className="num font-heading text-hero-800 leading-hero-800 font-semibold tracking-tight">{money(value)}</p>
        <p className={cn('num text-250 font-medium', value < revenue ? 'text-negative' : 'text-positive')}>{gapToCurrent(value, revenue)}</p>
      </div>

      <div>
        <input
          type="range"
          className="range"
          aria-label="Target revenue"
          min={range.min}
          max={range.max}
          step={range.step}
          value={sliderValue}
          onChange={(event) => setDraft({ month: targetMonth, value: Number(event.target.value) })}
          style={{ '--progress': `${progress}%` } as CSSProperties}
        />
        <div className="num flex justify-between text-200 text-muted-foreground">
          <span>{moneyCompact(range.min)} (50%)</span>
          <span>{monthLabel(month, 'short')} actual {moneyCompact(revenue)}</span>
          <span>{moneyCompact(range.max)} (150%)</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-300">
        <Field label="Target (USD)">
          {(id) => (
            <input
              id={id}
              className="field num"
              type="number"
              min={0}
              step={1000}
              inputMode="numeric"
              value={Number.isFinite(value) ? value : ''}
              onChange={(event) => setDraft({ month: targetMonth, value: event.target.value === '' ? Number.NaN : Number(event.target.value) })}
            />
          )}
        </Field>
        <Field label="Month">
          {(id) => (
            <select id={id} className="field" value={targetMonth} onChange={(event) => setTargetMonth(event.target.value)}>
              {months.map((item) => (
                <option key={item} value={item}>
                  {monthLabel(item)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <Field label="Note (optional)">
        {(id) => (
          <input
            id={id}
            className="field"
            maxLength={400}
            placeholder={existing?.note ?? 'Why this target?'}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>

      {error ? (
        <p role="alert" className="text-250 text-negative">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-300">
        <p className="min-w-0 text-200 text-muted-foreground">
          {existing ? (
            <span className="inline-flex items-center gap-100">
              <Check className="icon-size-150 text-positive" aria-hidden="true" />
              {monthLabel(targetMonth, 'short')} target {money(existing.target_revenue)}, set by {displayName(existing.set_by)} {shortDate(existing.set_at)}
            </span>
          ) : (
            `No target for ${monthLabel(targetMonth)} yet`
          )}
        </p>
        <Button type="submit" variant="primary" disabled={saving} className="shrink-0">
          <Save className="icon-size-200" aria-hidden="true" />
          {saving ? 'Saving' : existing ? 'Update target' : 'Save target'}
        </Button>
      </div>
    </form>
  );
}
