import { cloneElement, useEffect, useId, useMemo, useState, type FormEvent, type ReactElement } from 'react';
import { DataGrid, type GridColumnDef } from '@microsoft/fabric-datagrid';
import { useCssTheme } from '@microsoft/fabric-visuals';
import type { DataTable, InteractionEvent } from '@microsoft/fabric-visuals-core';
import { actionStatuses, actionTypes, type ZoneActionRecord, type ZoneTargetRecord } from '@rayfin-app/shared';
import { ArrowUpRight, Check, Moon, Sun, Car, X } from 'lucide-react';
import { useAuth } from '@/hooks/auth.context';
import { useTheme } from '@/hooks/theme.context';
import { useSemanticModelQuery } from '@/hooks/use-semantic-model-query';
import { modelBoroughs, modelMonths, summaryPerformance, zonePerformance } from '@/queries';
import { toDataTable } from '@/lib/to-data-table';
import { dateOnly, loadActions, loadTargets, targetKey, writer } from '@/lib/records';
import { getRayfinClient } from '@/lib/rayfin-client';

const money = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value) : '--';
const decimalMoney = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
  ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value) : '--';
const integer = (value: unknown) => typeof value === 'number' ? value.toLocaleString('en-US') : '--';
const percent = (value: unknown) => typeof value === 'number'
  ? new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 }).format(value) : '--';
const message = (error: unknown) => error instanceof Error ? error.message : 'The operation failed. Please retry.';
type Zone = { zone: string; borough: string; values: DataTable['rows'][number] };

function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return <div className="flex flex-col gap-100 text-200 font-medium">
    <label htmlFor={id}>{label}</label>{cloneElement(children, { id })}
  </div>;
}
function ErrorNotice({ text, retry }: { text: string; retry?: () => void }) {
  return <div role="alert" className="rounded-lg border border-destructive bg-card p-400 text-300 text-destructive">
    {text} {retry && <button onClick={retry} className="underline">Retry</button>}
  </div>;
}
function Kpis({ values }: { values?: readonly unknown[] }) {
  const cards = [['Trips', integer(values?.[0])], ['Revenue', money(values?.[1])],
    ['Avg Revenue per Trip', decimalMoney(values?.[2])], ['Tip %', percent(values?.[3])]];
  return <div className="grid grid-cols-1 gap-400 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([label, value]) =>
    <div key={label} className="rounded-lg border bg-card p-500">
      <p className="mb-200 text-200 font-medium text-muted-foreground">{label}</p>
      <p className="font-heading text-hero-800 font-semibold tabular-nums">{value}</p>
    </div>)}</div>;
}

function App() {
  const { session } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const theme = useCssTheme();
  const [month, setMonth] = useState('2026-09');
  const [targetMonth, setTargetMonth] = useState('2026-09');
  const [borough, setBorough] = useState('All');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'zones' | 'actions'>('zones');
  const [ownerFilter, setOwnerFilter] = useState('All');
  const [selected, setSelected] = useState<Zone | null>(null);
  const [targets, setTargets] = useState<ZoneTargetRecord[]>([]);
  const [actions, setActions] = useState<ZoneActionRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [recordsError, setRecordsError] = useState('');
  const [pending, setPending] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (selected) document.getElementById('zone-details')?.focus();
  }, [selected]);
  const months = useSemanticModelQuery(modelMonths());
  const boroughs = useSemanticModelQuery(modelBoroughs());
  const zonesFactory = zonePerformance(month, borough);
  const zones = useSemanticModelQuery(zonesFactory);
  const kpis = useSemanticModelQuery(summaryPerformance(month, borough));
  const modelError = [months, boroughs, zones, kpis].map(result =>
    result.error?.message || (result.data?.status === 'error' ? result.data.error.message : '')).find(Boolean);
  const monthValues = months.data?.status === 'success'
    ? months.data.table.rows.map(row => String(row[0])).filter(Boolean) : [];
  const boroughValues = boroughs.data?.status === 'success'
    ? boroughs.data.table.rows.map(row => row[0]).filter((value): value is string => typeof value === 'string' && !!value) : [];

  async function refreshRecords() {
    setRecordsLoading(true);
    setRecordsError('');
    try {
      const [nextTargets, nextActions] = await Promise.all([loadTargets(), loadActions()]);
      setTargets(nextTargets);
      setActions(nextActions);
    } catch (error) { setRecordsError(message(error)); }
    finally { setRecordsLoading(false); }
  }
  useEffect(() => {
    let active = true;
    Promise.all([loadTargets(), loadActions()]).then(([nextTargets, nextActions]) => {
      if (active) { setTargets(nextTargets); setActions(nextActions); }
    }).catch(error => { if (active) setRecordsError(message(error)); })
      .finally(() => { if (active) setRecordsLoading(false); });
    return () => { active = false; };
  }, []);

  const zoneTable = useMemo<DataTable | undefined>(() => {
    if (zones.data?.status !== 'success') return undefined;
    const table = toDataTable(zones.data.table, zonesFactory.columnMetadata);
    return {
      columns: [...table.columns.filter(column => column.name !== 'Average'),
        { name: 'Target', displayName: 'Target', format: '$#,0' },
        { name: 'Gap', displayName: 'Gap', format: '$#,0' }],
      rows: table.rows.filter(row => String(row[0]).toLowerCase().includes(search.toLowerCase())).map(row => {
        const target = targets.find(item => item.zone === row[0] && item.borough === row[1] && item.month === month);
        const visible = row.filter((_, index) => index !== 4);
        return [...visible, target?.target_revenue ?? null,
          target && typeof row[3] === 'number' ? row[3] - target.target_revenue : null];
      }),
    };
  }, [zones.data, zonesFactory.columnMetadata, search, targets, month]);

  const gridColumns: GridColumnDef[] = (zoneTable?.columns ?? []).map(column => ({
    id: column.name, header: column.displayName || column.name,
    ...(column.name === 'Zone' ? { cellRenderer: (value, row) =>
      <button className="text-left font-semibold underline decoration-primary underline-offset-4" onClick={() => openZone(String(value), String(row.Borough))}>{String(value)} <ArrowUpRight className="inline icon-size-100" /></button> } : {}),
    ...(column.name === 'Gap' ? { cellRenderer: value =>
      <span className={typeof value === 'number' && value < 0 ? 'text-destructive' : ''}>{money(value)}</span> } : {}),
  }));
  function openZone(zone: string, zoneBorough: string) {
    const row = zones.data?.status === 'success'
      ? zones.data.table.rows.find(value => value[0] === zone && value[1] === zoneBorough) : undefined;
    setSelected({ zone, borough: zoneBorough, values: row ?? [] });
    setTargetMonth(month);
    setNotice(''); setSaveError('');
  }
  function onInteraction(events: InteractionEvent[]) {
    for (const event of events) {
      if (event.action !== 'select') continue;
      const predicates = event.selections.flatMap(selection => selection.predicates);
      const zone = predicates.find(predicate => predicate.name === 'Zone');
      const area = predicates.find(predicate => predicate.name === 'Borough');
      if (zone && 'values' in zone && area && 'values' in area) openZone(String(zone.values[0]), String(area.values[0]));
    }
  }
  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const targetMonth = String(form.get('month'));
    const amount = Number(form.get('amount'));
    setSaveError(''); setNotice('');
    if (!Number.isFinite(amount) || amount < 0) { setSaveError('Enter a non-negative revenue target.'); return; }
    const before = targets;
    setPending(true);
    try {
      const { client, id, name } = await writer();
      const key = targetKey(selected.zone, selected.borough, targetMonth);
      const existing = await client.data.ZoneTarget.select(['id']).where({ target_key: { eq: key } }).findFirst();
      const recordId = existing?.id ?? crypto.randomUUID();
      const changes: Omit<ZoneTargetRecord, 'id'> = { target_key: key, zone: selected.zone, borough: selected.borough, month: targetMonth,
        target_revenue: amount, note: String(form.get('note')).trim(), set_by: name, set_by_id: id, set_at: new Date() };
      const input = { id: recordId, ...changes };
      setTargets(rows => [...rows.filter(row => row.target_key !== key), input]);
      const saved = existing ? { ...input, ...await client.data.ZoneTarget.update({ id: recordId }, changes) }
        : await client.data.ZoneTarget.create(input);
      setTargets(rows => [...rows.filter(row => row.target_key !== key), saved]);
      setNotice(`Target saved for ${targetMonth}.`);
    } catch (error) { setTargets(before); setSaveError(message(error)); }
    finally { setPending(false); }
  }
  async function addAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const element = event.currentTarget;
    const form = new FormData(element);
    const type = actionTypes.find(value => value === form.get('type'));
    const title = String(form.get('title')).trim();
    const owner = String(form.get('owner')).trim();
    if (!title || !owner || !type) { setSaveError('Enter a title, owner, and action type.'); return; }
    setPending(true); setSaveError(''); setNotice('');
    const temporaryId = crypto.randomUUID();
    try {
      const { client, id, name } = await writer();
      const input: ZoneActionRecord = { id: temporaryId, zone: selected.zone, borough: selected.borough, title,
        owner, action_type: type, due_date: new Date(`${form.get('due')}T00:00:00Z`), status: 'Planned',
        note: String(form.get('note')).trim(), created_by: name, created_by_id: id, created_at: new Date() };
      setActions(rows => [...rows, input]);
      const saved = await client.data.ZoneAction.create(input);
      setActions(rows => rows.map(row => row.id === temporaryId ? saved : row));
      setOwnerFilter('All');
      element.reset();
      setNotice('Action saved.');
    } catch (error) { setActions(rows => rows.filter(row => row.id !== temporaryId)); setSaveError(message(error)); }
    finally { setPending(false); }
  }
  async function updateStatus(action: ZoneActionRecord, value: string) {
    const status = actionStatuses.find(item => item === value);
    if (!status) return;
    setPending(true); setSaveError(''); setNotice('');
    setActions(rows => rows.map(row => row.id === action.id ? { ...row, status } : row));
    try {
      const saved = await (await getRayfinClient()).data.ZoneAction.update({ id: action.id }, { status });
      setActions(rows => rows.map(row => row.id === action.id ? { ...row, ...saved } : row));
      setNotice('Action status saved.');
    } catch (error) {
      setActions(rows => rows.map(row => row.id === action.id ? action : row));
      setSaveError(message(error));
    } finally { setPending(false); }
  }
  const actionCard = (action: ZoneActionRecord) => <article key={action.id} className="space-y-200 rounded-lg border bg-card p-400">
    <p className="text-200 text-muted-foreground">{action.zone} / {action.borough}</p>
    <h3 className="font-semibold">{action.title}</h3>
    <p className="text-200">{action.action_type} · {action.owner} · Due {dateOnly(action.due_date)}</p>
    {action.note && <p className="text-300">{action.note}</p>}
    <Field label={`Status for ${action.title}`}><select value={action.status} disabled={pending} onChange={event => void updateStatus(action, event.target.value)}>
      {actionStatuses.map(status => <option key={status}>{status}</option>)}
    </select></Field>
    <p className="text-200 text-muted-foreground">Created by {action.created_by}</p>
  </article>;

  return <main className="mx-auto min-h-screen max-w-screen-2xl space-y-600 p-400 text-300 md:p-800">
    <header className="flex flex-wrap items-center justify-between gap-400 border-b-4 border-primary pb-600">
      <div className="flex items-center gap-400">
        <div className="rounded-xl bg-primary p-300 text-primary-foreground"><Car className="icon-size-600" /></div>
        <div><p className="mb-100 text-200 font-semibold uppercase tracking-widest text-muted-foreground">NYC / Operations workspace</p>
          <h1 className="font-heading text-hero-800 font-bold">Taxi Zone Action Center</h1>
          <p className="text-muted-foreground">Live from NYC Taxi Analytics</p></div>
      </div>
      <div className="flex items-center gap-300"><span className="text-200">{session?.user?.email}</span>
        <button aria-label="Toggle theme" onClick={toggleTheme} className="border bg-card">{isDark ? <Sun className="icon-size-200" /> : <Moon className="icon-size-200" />}</button></div>
    </header>
    <div className="flex flex-wrap items-end justify-between gap-400">
      <nav aria-label="Views" className="flex gap-200 rounded-lg border bg-card p-100">
        <button aria-pressed={tab === 'zones'} className={tab === 'zones' ? 'bg-primary text-primary-foreground' : ''} onClick={() => setTab('zones')}>Zone performance</button>
        <button aria-pressed={tab === 'actions'} className={tab === 'actions' ? 'bg-primary text-primary-foreground' : ''} onClick={() => setTab('actions')}>Action board <span className="ml-100">({actions.length})</span></button>
      </nav>
      <div className="flex gap-300">
        <Field label="Month"><select value={month} disabled={months.isLoading} onChange={event => { setMonth(event.target.value); setSelected(null); }}>
          {(monthValues.length ? monthValues : [month]).map(value => <option key={value}>{value}</option>)}</select></Field>
        <Field label="Borough"><select value={borough} onChange={event => { setBorough(event.target.value); setSelected(null); }}>
          <option>All</option>{boroughValues.map(value => <option key={value}>{value}</option>)}</select></Field>
      </div>
    </div>
    {modelError && <ErrorNotice text={`Live model: ${modelError}`} retry={() => { void months.refetch(); void boroughs.refetch(); void zones.refetch(); void kpis.refetch(); }} />}
    {recordsError && <ErrorNotice text={`Saved records: ${recordsError}`} retry={() => void refreshRecords()} />}
    {saveError && <ErrorNotice text={saveError} />}
    {notice && <p role="status" className="flex items-center gap-200 rounded-md border bg-card p-300"><Check className="icon-size-200" />{notice}</p>}
    {tab === 'zones' ? <>
      <Kpis values={kpis.data?.status === 'success' ? kpis.data.table.rows[0] : undefined} />
      <section className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-300 border-b p-500">
          <div><h2 className="font-heading text-500 font-semibold">Where insight becomes action</h2>
            <p className="mt-100 text-200 text-muted-foreground">Top 50 zones by revenue · Select a zone to set a target or plan an action</p></div>
          <Field label="Search zones"><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Find a pickup zone" /></Field>
        </div>
        {zones.isLoading ? <p role="status" className="p-800">Loading live zone performance...</p>
          : zoneTable?.rows.length ? <div className="max-h-zone-grid overflow-auto p-200"><DataGrid data={zoneTable} columns={gridColumns}
            defaultSort={[{ columnId: 'Revenue', direction: 'desc' }]} theme={theme} onInteraction={onInteraction} /></div>
            : !modelError && <p className="p-800">No zones match these filters.</p>}
        <p className="border-t p-300 text-200 text-muted-foreground">{recordsLoading ? 'Loading saved targets...' : 'Gap = revenue minus target. Negative gaps need attention. KPI totals include all zones, not just the top 50.'}</p>
      </section>
    </> : <section className="space-y-400">
      <div className="flex items-end justify-between"><div><h2 className="font-heading text-600 font-semibold">From plan to progress</h2>
        <p className="text-muted-foreground">All saved actions, across months and boroughs.</p></div>
        <Field label="Filter by owner"><select value={ownerFilter} onChange={event => setOwnerFilter(event.target.value)}><option>All</option>
          {[...new Set(actions.map(action => action.owner))].sort().map(owner => <option key={owner}>{owner}</option>)}</select></Field></div>
      {recordsLoading ? <p role="status">Loading actions...</p> : <div className="grid gap-500 md:grid-cols-3">
        {actionStatuses.map(status => <section key={status} className="space-y-300 rounded-xl bg-muted p-400">
          <h3 className="border-b-2 border-primary pb-300 font-heading text-500 font-semibold">{status}</h3>
          {actions.filter(action => action.status === status && (ownerFilter === 'All' || action.owner === ownerFilter)).map(actionCard)}
          {!actions.some(action => action.status === status && (ownerFilter === 'All' || action.owner === ownerFilter)) && <p className="p-400 text-muted-foreground">No actions here yet.</p>}
        </section>)}</div>}
    </section>}
    {selected && <aside id="zone-details" tabIndex={-1} aria-label={`Zone details: ${selected.zone}`} className="space-y-500 rounded-xl border-2 border-primary bg-card p-500">
      <div className="flex justify-between gap-300"><div><p className="text-200 text-muted-foreground">{selected.borough} / {month}</p><h2 className="font-heading text-600 font-bold">{selected.zone}</h2></div>
        <button aria-label="Close zone details" onClick={() => setSelected(null)}><X className="icon-size-300" /></button></div>
      <Kpis values={[selected.values[2], selected.values[3], selected.values[4], selected.values[6]]} />
      <p className="text-muted-foreground">Revenue per Hour {decimalMoney(selected.values[5])} · App Booking {percent(selected.values[7])}</p>
      <div className="grid gap-800 lg:grid-cols-2">
        <section className="space-y-400"><h3 className="font-heading text-500 font-semibold">Set target</h3>
          <form key={`${selected.zone}-${targetMonth}`} onSubmit={event => void saveTarget(event)} className="space-y-300">
            <Field label="Target month"><select name="month" value={targetMonth} onChange={event => setTargetMonth(event.target.value)}>{[...new Set([...monthValues, '2026-10'])].map(value => <option key={value}>{value}</option>)}</select></Field>
            <Field label="Revenue target (USD)"><input name="amount" type="number" min="0" step="0.01" required
              defaultValue={targets.find(target => target.zone === selected.zone && target.borough === selected.borough && target.month === targetMonth)?.target_revenue} /></Field>
            <Field label="Target note"><textarea name="note" maxLength={400} defaultValue={targets.find(target => target.zone === selected.zone && target.borough === selected.borough && target.month === targetMonth)?.note ?? ''} /></Field>
            <button type="submit" className="bg-primary text-primary-foreground" disabled={pending || recordsLoading || !!recordsError}>{pending ? 'Saving...' : 'Save target'}</button>
          </form>
          {targets.filter(target => target.zone === selected.zone && target.borough === selected.borough).map(target =>
            <p key={target.id} className="rounded-md bg-muted p-300 text-200">{target.month}: <strong>{money(target.target_revenue)}</strong> · {target.note} · Set by {target.set_by}</p>)}
        </section>
        <section className="space-y-400"><h3 className="font-heading text-500 font-semibold">Add action</h3>
          <form onSubmit={event => void addAction(event)} className="space-y-300">
            <Field label="Action title"><input name="title" required maxLength={120} /></Field>
            <div className="grid grid-cols-2 gap-300">
              <Field label="Action type"><select name="type">{actionTypes.map(type => <option key={type}>{type}</option>)}</select></Field>
              <Field label="Owner"><input name="owner" required maxLength={120} /></Field>
            </div>
            <Field label="Due date"><input name="due" type="date" required /></Field>
            <Field label="Action note"><textarea name="note" maxLength={400} /></Field>
            <button type="submit" className="bg-primary text-primary-foreground" disabled={pending || recordsLoading || !!recordsError}>{pending ? 'Saving...' : 'Save action'}</button>
          </form>
          {actions.filter(action => action.zone === selected.zone && action.borough === selected.borough).map(actionCard)}
        </section>
      </div>
    </aside>}
    <footer className="flex flex-wrap justify-between gap-200 border-t pt-400 text-200 text-muted-foreground"><span>NYC TAXI OPERATIONS / Q3 2026</span><span>Live insights. Shared accountability.</span></footer>
  </main>;
}
export default App;
