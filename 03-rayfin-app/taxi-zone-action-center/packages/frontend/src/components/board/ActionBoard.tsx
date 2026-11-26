import { actionStatuses, type ActionStatus, type ZoneActionRecord } from '@rayfin-app/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarClock, GripVertical, Inbox, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type DragEvent } from 'react';

import { actionIcons, priorityStyles } from '@/components/action-meta';
import { useActionCenter } from '@/components/app-context';
import { Avatar, ErrorNote, Skeleton } from '@/components/ui';
import { isoDay, localIsoDay, shortDate, timeAgo } from '@/lib/format';
import { fromTheRoom } from '@/lib/room';
import { displayName } from '@/lib/user';
import { cn } from '@/lib/utils';

const columnAccent: Record<ActionStatus, string> = {
  Planned: 'bg-muted-foreground',
  'In progress': 'bg-primary',
  Done: 'bg-positive',
};

const columnHint: Record<ActionStatus, string> = {
  Planned: 'Ready to start',
  'In progress': 'Someone is on it',
  Done: 'Finished',
};

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function ActionCard({
  action,
  today,
  now,
  fresh,
  onMove,
  onOpenZone,
  onDragState,
}: {
  action: ZoneActionRecord;
  today: string;
  now: number;
  fresh: boolean;
  onMove: (action: ZoneActionRecord, status: ActionStatus) => void;
  onOpenZone: (action: ZoneActionRecord) => void;
  onDragState: (id: string | null) => void;
}) {
  const Icon = actionIcons[action.action_type];
  const due = isoDay(action.due_date);
  const overdue = !!due && due < today && action.status !== 'Done';

  function onDragStart(event: DragEvent<HTMLElement>) {
    event.dataTransfer.setData('text/plain', action.id);
    event.dataTransfer.effectAllowed = 'move';
    onDragState(action.id);
  }

  return (
    <article
      draggable
      onDragStart={onDragStart}
      onDragEnd={() => onDragState(null)}
      aria-label={action.title}
      data-action-id={action.id}
      className={cn(
        'group relative cursor-grab rounded-xl border border-border bg-card p-400 transition-[border-color,box-shadow] hover:border-input active:cursor-grabbing',
        fresh && 'arrival'
      )}
    >
      <GripVertical className="absolute top-400 right-200 icon-size-150 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-60" aria-hidden="true" />
      <div className="flex items-start justify-between gap-300 pr-300">
        <button
          type="button"
          onClick={() => onOpenZone(action)}
          className="inline-flex min-w-0 cursor-pointer items-center gap-150 rounded-full border border-border bg-elevated px-200 py-50 text-200 font-medium text-foreground transition-colors hover:border-primary"
          title={`Open ${action.zone}`}
        >
          <span className="size-150 shrink-0 rounded-full bg-primary" aria-hidden="true" />
          <span className="truncate">{action.zone}</span>
          <span className="shrink-0 text-muted-foreground">{action.borough}</span>
        </button>
        <span className={cn('shrink-0 rounded-full px-200 py-50 text-200 font-semibold', priorityStyles[action.priority])}>{action.priority}</span>
      </div>

      <h3 className="mt-300 line-clamp-2 text-350 leading-400 font-semibold">{action.title}</h3>

      <p className="mt-200 flex flex-wrap items-center gap-x-300 gap-y-100 text-250 text-muted-foreground">
        <span className="inline-flex items-center gap-100">
          <Icon className="icon-size-150" aria-hidden="true" />
          {action.action_type}
        </span>
        <span className={cn('inline-flex items-center gap-100', overdue && 'font-semibold text-negative')}>
          <CalendarClock className="icon-size-150" aria-hidden="true" />
          {overdue ? 'Overdue ' : 'Due '}
          {shortDate(action.due_date)}
        </span>
      </p>

      {action.note ? <p className="mt-200 line-clamp-2 text-250 text-muted-foreground">{action.note}</p> : null}

      <div className="mt-300 flex items-center justify-between gap-300 border-t border-border pt-300">
        <div className="flex min-w-0 items-center gap-200">
          <Avatar name={action.owner} title={`Owner: ${action.owner}`} className="size-700 text-100" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-250 font-medium">{action.owner}</p>
            <p className="truncate text-200 text-muted-foreground">
              by {displayName(action.created_by)}, {timeAgo(action.created_at, now)}
            </p>
          </div>
        </div>
        <label className="sr-only" htmlFor={`status-${action.id}`}>
          Status for {action.title}
        </label>
        <select
          id={`status-${action.id}`}
          value={action.status}
          onChange={(event) => onMove(action, event.target.value as ActionStatus)}
          className="field h-800 w-auto shrink-0 pr-800 text-250"
        >
          {actionStatuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </div>
    </article>
  );
}

export function ActionBoard() {
  const { live, me, model, openZone, notify, invite } = useActionCenter();
  const now = useNow();
  const today = localIsoDay(new Date(now));
  const [owner, setOwner] = useState('All');
  const [borough, setBorough] = useState('All');
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<ActionStatus | null>(null);

  const owners = useMemo(() => [...new Set(live.actions.map((action) => action.owner).filter(Boolean))].sort(), [live.actions]);
  const boroughs = useMemo(() => [...new Set(live.actions.map((action) => action.borough).filter(Boolean))].sort(), [live.actions]);
  const visible = live.actions.filter((action) => (owner === 'All' || action.owner === owner) && (borough === 'All' || action.borough === borough));
  const fromRoom = fromTheRoom(live.actions, me.id, today);
  const contributors = new Set(fromRoom.map((action) => action.created_by_id)).size;

  async function move(action: ZoneActionRecord, status: ActionStatus) {
    if (action.status === status) return;
    try {
      await live.store.moveAction(action.id, status);
    } catch (cause) {
      notify(`Could not move "${action.title}": ${cause instanceof Error ? cause.message : 'unknown error'}. It is back in ${action.status}.`, 'error');
    }
  }

  function drop(event: DragEvent<HTMLElement>, status: ActionStatus) {
    event.preventDefault();
    setOver(null);
    setDragging(null);
    const id = event.dataTransfer.getData('text/plain');
    const action = live.actions.find((item) => item.id === id);
    if (action) void move(action, status);
  }

  function openActionZone(action: ZoneActionRecord) {
    const byName = [...model.zoneInfo.values()].find((zone) => zone.zone === action.zone && zone.borough === action.borough);
    const zoneId = action.zone_id || byName?.zoneId;
    if (zoneId) openZone(zoneId);
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-400 p-400">
      <div className="flex flex-wrap items-end justify-between gap-400">
        <div>
          <h2 className="font-heading text-hero-800 leading-hero-800 font-semibold tracking-tight">Action board</h2>
          <p className="text-300 text-muted-foreground">Drag a card to change its status. Saved for everyone at once.</p>
        </div>
        <div className="flex items-end gap-300">
          <button
            type="button"
            onClick={invite}
            title="Show the join QR code"
            className="flex cursor-pointer items-center gap-300 rounded-xl border border-primary/40 bg-primary/10 px-400 py-200 text-left transition-colors hover:bg-primary/16"
          >
            <Users className="icon-size-300 text-highlight" aria-hidden="true" />
            <span>
              <span className="num block font-heading text-hero-700 leading-hero-700 font-semibold">{fromRoom.length}</span>
              <span className="block text-200 text-muted-foreground">
                From the room today{contributors ? `, ${contributors} ${contributors === 1 ? 'person' : 'people'}` : ''}
              </span>
            </span>
          </button>
          <div className="flex flex-col gap-150">
            <label className="label" htmlFor="owner-filter">
              Owner
            </label>
            <select id="owner-filter" className="field w-auto min-w-44" value={owner} onChange={(event) => setOwner(event.target.value)}>
              <option value="All">All owners</option>
              {owners.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-150">
            <label className="label" htmlFor="board-borough-filter">
              Borough
            </label>
            <select id="board-borough-filter" className="field w-auto min-w-40" value={borough} onChange={(event) => setBorough(event.target.value)}>
              <option value="All">All boroughs</option>
              {boroughs.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {live.error && live.status !== 'loading' ? (
        <ErrorNote onRetry={live.stalled ? live.resume : undefined}>
          {live.stalled ? 'Live updates stopped' : 'Live update failed, retrying'}: {live.error}
        </ErrorNote>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-400">
        {actionStatuses.map((status) => {
          const cards = visible.filter((action) => action.status === status);
          return (
            <section
              key={status}
              aria-label={`${status}, ${cards.length} actions`}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                if (over !== status) setOver(status);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null);
              }}
              onDrop={(event) => drop(event, status)}
              className={cn(
                'flex min-h-0 flex-col rounded-2xl border bg-background/40 transition-colors',
                over === status && dragging ? 'border-primary bg-primary/6' : 'border-border'
              )}
            >
              <header className="flex items-center justify-between gap-300 px-400 pt-400 pb-300">
                <div className="flex items-center gap-200">
                  <span className={cn('h-400 w-100 rounded-full', columnAccent[status])} aria-hidden="true" />
                  <h3 className="font-heading text-450 font-semibold">{status}</h3>
                  <span className="num rounded-full bg-muted px-200 text-250 font-semibold text-muted-foreground">{cards.length}</span>
                </div>
                <span className="text-200 text-muted-foreground">{columnHint[status]}</span>
              </header>
              <div className="scroll-thin min-h-0 flex-1 space-y-300 overflow-y-auto px-300 pb-300">
                {live.status === 'loading' ? (
                  <>
                    <Skeleton className="h-36 w-full rounded-xl" />
                    <Skeleton className="h-36 w-full rounded-xl" />
                  </>
                ) : cards.length === 0 ? (
                  <div className="flex h-36 flex-col items-center justify-center gap-200 rounded-xl border border-dashed border-border text-250 text-muted-foreground">
                    <Inbox className="icon-size-300" aria-hidden="true" />
                    {dragging ? 'Drop here' : 'Nothing here yet'}
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {cards.map((action) => (
                      <motion.div
                        key={action.id}
                        layout
                        initial={{ opacity: 0, y: -14, scale: 0.97 }}
                        animate={{ opacity: dragging === action.id ? 0.45 : 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.97 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      >
                        <ActionCard
                          action={action}
                          today={today}
                          now={now}
                          fresh={live.arrivals.has(action.id)}
                          onMove={(item, next) => void move(item, next)}
                          onOpenZone={openActionZone}
                          onDragState={setDragging}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
