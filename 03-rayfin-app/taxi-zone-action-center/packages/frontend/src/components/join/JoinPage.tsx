import { actionTypes, type ActionType } from '@rayfin-app/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { CarTaxiFront, Check, CheckCircle2, Search, Users } from 'lucide-react';
import { useMemo, useState } from 'react';

import { actionIcons, defaultDueDate, templateTitle } from '@/components/action-meta';
import { Button, ErrorNote, Skeleton } from '@/components/ui';
import { useAuth } from '@/hooks/auth.context';
import { JOIN_REFRESH_MS, joinStore, useLiveRecords } from '@/hooks/use-live-records';
import { useModelData } from '@/hooks/use-model-data';
import { localIsoDay, moneyCompact } from '@/lib/format';
import { displayName } from '@/lib/user';
import { cn } from '@/lib/utils';
import { zoneDirectory } from '@/lib/zone-geo';

interface PickZone {
  zoneId: number;
  zone: string;
  borough: string;
  revenue?: number;
}

const TOP = 30;

export function JoinPage() {
  const { session } = useAuth();
  const live = useLiveRecords(joinStore(), JOIN_REFRESH_MS);
  const model = useModelData();
  const email = session?.user?.email ?? '';
  const name = displayName(email);

  const [search, setSearch] = useState('');
  const [zone, setZone] = useState<PickZone | null>(null);
  const [type, setType] = useState<ActionType | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ title: string; zone: string } | null>(null);

  const latest = model.months[model.months.length - 1];
  const ranked = useMemo<PickZone[]>(() => {
    const rows = latest ? [...(model.zones.get(latest)?.values() ?? [])] : [];
    if (rows.length) {
      return rows
        .filter((row) => row.trips > 0 && row.borough !== 'Unknown')
        .sort((a, b) => b.revenue - a.revenue)
        .map((row) => ({ zoneId: row.zoneId, zone: row.zone, borough: row.borough, revenue: row.revenue }));
    }
    return zoneDirectory()
      .map((item) => ({ zoneId: item.id, zone: item.zone, borough: item.borough }))
      .sort((a, b) => a.zone.localeCompare(b.zone));
  }, [model.zones, latest]);

  const query = search.trim().toLowerCase();
  const list = query
    ? ranked.filter((item) => item.zone.toLowerCase().includes(query) || item.borough.toLowerCase().startsWith(query)).slice(0, 40)
    : ranked.slice(0, TOP);

  const today = localIsoDay();
  const roomToday = live.actions.filter((action) => localIsoDay(new Date(action.created_at)) === today);
  const mine = roomToday.filter((action) => action.created_by_id === session?.user?.id).length;

  async function add() {
    if (!zone || !type) return;
    setSaving(true);
    setError(null);
    const title = templateTitle(type, zone.zone);
    try {
      await live.store.addAction({
        zone_id: zone.zoneId,
        zone: zone.zone,
        borough: zone.borough,
        title,
        action_type: type,
        priority: 'Medium',
        owner: name,
        due_date: new Date(`${defaultDueDate()}T00:00:00Z`),
        note,
      });
      setAdded({ title, zone: zone.zone });
      setNote('');
      setType(null);
      void live.store.refresh().catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not add the action.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-full bg-background">
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col">
        <header className="px-500 pt-600 pb-400">
          <div className="flex items-center gap-300">
            <span className="flex size-1000 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <CarTaxiFront className="icon-size-300" aria-hidden="true" />
            </span>
            <p className="flex items-center gap-200 text-250 text-muted-foreground">
              <span className="live-dot" aria-hidden="true" />
              Taxi Zone Action Center
            </p>
          </div>
          <h1 className="mt-400 font-heading text-hero-800 leading-hero-800 font-semibold tracking-tight">Join the Action Center</h1>
          <p className="mt-200 text-350 text-muted-foreground">Pick a zone and an action. It appears on the big screen in seconds.</p>
          <div className="mt-400 flex items-center gap-300 rounded-xl border border-primary/40 bg-primary/10 px-400 py-300">
            <Users className="icon-size-300 text-highlight" aria-hidden="true" />
            <p className="text-300">
              <span className="num font-heading text-500 font-semibold">{roomToday.length}</span>{' '}
              {roomToday.length === 1 ? 'action' : 'actions'} from the room today
              {mine ? <span className="text-muted-foreground">, {mine} from you</span> : null}
            </p>
          </div>
        </header>

        <AnimatePresence mode="wait" initial={false}>
          {added ? (
            <motion.section
              key="done"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              className="mx-500 flex flex-col items-center rounded-2xl border border-border bg-card px-600 py-800 text-center"
              aria-live="polite"
            >
              <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 18 }}>
                <CheckCircle2 className="icon-size-700 text-positive" aria-hidden="true" />
              </motion.span>
              <h2 className="mt-400 font-heading text-hero-700 leading-hero-700 font-semibold">Added to the board</h2>
              <p className="mt-200 text-350 text-muted-foreground">{added.title}</p>
              <p className="mt-400 text-300">
                <span className="num font-semibold">{roomToday.length}</span> actions from the room today. Watch the presenter&apos;s screen.
              </p>
              <Button variant="primary" size="lg" className="mt-600 w-full" onClick={() => setAdded(null)}>
                Add another
              </Button>
            </motion.section>
          ) : (
            <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col">
              <section aria-labelledby="pick-zone" className="px-500 pb-500">
                <h2 id="pick-zone" className="mb-200 flex items-baseline justify-between font-heading text-450 font-semibold">
                  <span>1. Pick a zone</span>
                  {zone ? <span className="truncate pl-300 text-250 font-normal text-highlight">{zone.zone}</span> : null}
                </h2>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-300 icon-size-200 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input
                    aria-label="Search zones"
                    className="field h-1200 pl-1000 text-400"
                    placeholder="Search all zones"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                {!query ? (
                  <p className="mt-200 text-200 text-muted-foreground">
                    {model.status === 'ready' ? `Top ${TOP} zones by revenue in the latest month` : model.status === 'error' ? 'All zones, A to Z' : 'Loading the busiest zones'}
                  </p>
                ) : null}
                <ul aria-label="Zones" className="scroll-thin mt-200 max-h-72 overflow-y-auto rounded-xl border border-border bg-card">
                  {model.status === 'loading' && !query
                    ? Array.from({ length: 5 }, (_, index) => (
                        <li key={index} className="px-400 py-300">
                          <Skeleton className="h-600 w-full" />
                        </li>
                      ))
                    : list.map((item) => {
                        const selected = zone?.zoneId === item.zoneId;
                        return (
                          <li key={item.zoneId}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setZone(item)}
                              className={cn(
                                'flex min-h-1200 w-full cursor-pointer items-center gap-300 border-b border-border px-400 py-200 text-left last:border-b-0',
                                selected ? 'bg-primary/12' : 'hover:bg-accent'
                              )}
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-350 font-medium">{item.zone}</span>
                                <span className="text-200 text-muted-foreground">{item.borough}</span>
                              </span>
                              {item.revenue !== undefined ? <span className="num shrink-0 text-250 text-muted-foreground">{moneyCompact(item.revenue)}</span> : null}
                              <span
                                className={cn(
                                  'flex size-600 shrink-0 items-center justify-center rounded-full border',
                                  selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                                )}
                                aria-hidden="true"
                              >
                                {selected ? <Check className="icon-size-150" /> : null}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                  {list.length === 0 && model.status !== 'loading' ? <li className="px-400 py-400 text-300 text-muted-foreground">No zone matches.</li> : null}
                </ul>
              </section>

              <section aria-labelledby="pick-action" className="px-500 pb-500">
                <h2 id="pick-action" className="mb-200 font-heading text-450 font-semibold">
                  2. Pick an action
                </h2>
                <div role="group" aria-label="Action template" className="grid grid-cols-2 gap-200">
                  {actionTypes.map((item) => {
                    const Icon = actionIcons[item];
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={type === item}
                        onClick={() => setType(item)}
                        className={cn(
                          'flex min-h-1200 cursor-pointer items-center gap-200 rounded-xl border px-300 py-200 text-left text-300 font-medium transition-colors',
                          type === item ? 'border-primary bg-primary/14' : 'border-border bg-card hover:bg-accent'
                        )}
                      >
                        <Icon className={cn('icon-size-200 shrink-0', type === item ? 'text-highlight' : 'text-muted-foreground')} aria-hidden="true" />
                        {item}
                      </button>
                    );
                  })}
                </div>
                {zone && type ? <p className="mt-300 text-250 text-muted-foreground">&ldquo;{templateTitle(type, zone.zone)}&rdquo;</p> : null}
              </section>

              <section className="px-500 pb-400">
                <label htmlFor="join-note" className="mb-200 block font-heading text-450 font-semibold">
                  3. Note <span className="text-300 font-normal text-muted-foreground">(optional)</span>
                </label>
                <textarea
                  id="join-note"
                  className="field text-400"
                  rows={2}
                  maxLength={400}
                  placeholder="What should happen?"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </section>

              {error ? <ErrorNote className="mx-500 mb-300">{error}</ErrorNote> : null}
              {live.status === 'error' ? <ErrorNote className="mx-500 mb-300">Could not reach the board: {live.error}</ErrorNote> : null}

              <div className="sticky bottom-0 mt-auto border-t border-border bg-background/95 px-500 pt-300 pb-500 backdrop-blur">
                <Button variant="primary" size="lg" className="w-full text-400" disabled={!zone || !type || saving} onClick={() => void add()}>
                  {saving ? 'Adding' : 'Add to the board'}
                </Button>
                <p className="mt-200 text-center text-200 text-muted-foreground">Added as {email || name}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
