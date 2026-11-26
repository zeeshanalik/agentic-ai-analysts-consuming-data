import { actionPriorities, actionTypes, type ActionPriority, type ActionType } from '@rayfin-app/shared';
import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { actionIcons, defaultDueDate, templateTitle } from '@/components/action-meta';
import { useActionCenter } from '@/components/app-context';
import { Button, Field, Segmented } from '@/components/ui';
import { cn } from '@/lib/utils';

export function ActionForm({ zoneId, zone, borough }: { zoneId: number; zone: string; borough: string }) {
  const { live, me, notify } = useActionCenter();
  const [type, setType] = useState<ActionType>('Add cabs');
  const [title, setTitle] = useState(() => templateTitle('Add cabs', zone));
  const [owner, setOwner] = useState(me.name);
  const [due, setDue] = useState(() => defaultDueDate());
  const [priority, setPriority] = useState<ActionPriority>('Medium');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pickTemplate(next: ActionType) {
    setType(next);
    setTitle(templateTitle(next, zone));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || !owner.trim() || !due) {
      setError('Add a title, an owner and a due date.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await live.store.addAction({
        zone_id: zoneId,
        zone,
        borough,
        title: title.trim(),
        action_type: type,
        priority,
        owner: owner.trim(),
        due_date: new Date(`${due}T00:00:00Z`),
        note,
      });
      notify(`Action added to the board: ${title.trim()}`);
      setNote('');
      setTitle(templateTitle(type, zone));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the action.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)} className="space-y-400" aria-label="Plan an action">
      <div role="group" aria-label="Action template" className="flex flex-wrap gap-200">
        {actionTypes.map((item) => {
          const Icon = actionIcons[item];
          return (
            <button
              key={item}
              type="button"
              aria-pressed={item === type}
              onClick={() => pickTemplate(item)}
              className={cn(
                'inline-flex h-800 cursor-pointer items-center gap-150 rounded-full border px-300 text-250 font-medium transition-colors',
                item === type
                  ? 'border-primary bg-primary/14 text-foreground'
                  : 'border-border text-muted-foreground hover:border-input hover:text-foreground'
              )}
            >
              <Icon className={cn('icon-size-150', item === type && 'text-highlight')} aria-hidden="true" />
              {item}
            </button>
          );
        })}
      </div>

      <Field label="Title">
        {(id) => <input id={id} className="field" maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} required />}
      </Field>

      <div className="grid grid-cols-[1fr_1fr] gap-300">
        <Field label="Owner">
          {(id) => <input id={id} className="field" maxLength={120} value={owner} onChange={(event) => setOwner(event.target.value)} required />}
        </Field>
        <Field label="Due date">
          {(id) => <input id={id} className="field" type="date" value={due} onChange={(event) => setDue(event.target.value)} required />}
        </Field>
      </div>

      <div className="grid grid-cols-[auto_1fr] items-end gap-300">
        <div className="flex flex-col gap-150">
          <span className="label">Priority</span>
          <Segmented
            label="Priority"
            options={actionPriorities.map((value) => ({ value, label: value }))}
            value={priority}
            onChange={setPriority}
          />
        </div>
        <Field label="Note (optional)">
          {(id) => (
            <input id={id} className="field" maxLength={400} placeholder="Anything the owner should know" value={note} onChange={(event) => setNote(event.target.value)} />
          )}
        </Field>
      </div>

      {error ? (
        <p role="alert" className="text-250 text-negative">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={saving}>
          <Plus className="icon-size-200" aria-hidden="true" />
          {saving ? 'Saving' : 'Add to the board'}
        </Button>
      </div>
    </form>
  );
}
