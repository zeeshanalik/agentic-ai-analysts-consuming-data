import { DataGrid, type GridColumnDef } from '@microsoft/fabric-datagrid';
import { useCssTheme } from '@microsoft/fabric-visuals';
import type { DataTable } from '@microsoft/fabric-visuals-core';
import { ArrowUpRight, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useActionCenter } from '@/components/app-context';
import { EmptyState, ErrorNote, Skeleton } from '@/components/ui';
import { money, monthLabel, signedMoney } from '@/lib/format';
import { cn } from '@/lib/utils';

export default function ZonesTable() {
  const { model, live, month, borough, openZone } = useActionCenter();
  const theme = useCssTheme();
  const [search, setSearch] = useState('');

  const rows = useMemo(
    () =>
      [...(model.zones.get(month)?.values() ?? [])]
        .filter((row) => row.trips > 0 && (borough === 'All' || row.borough === borough))
        .sort((a, b) => b.revenue - a.revenue),
    [model.zones, month, borough]
  );
  const targets = useMemo(
    () => new Map(live.targets.filter((target) => target.month === month).map((target) => [target.zone_id, target.target_revenue])),
    [live.targets, month]
  );

  const query = search.trim().toLowerCase();
  const table = useMemo<DataTable>(() => {
    const visible = rows.filter((row) => !query || row.zone.toLowerCase().includes(query) || row.borough.toLowerCase().includes(query));
    return {
      columns: [
        { name: 'ZoneId', displayName: 'Zone ID' },
        { name: 'Zone', displayName: 'Zone' },
        { name: 'Borough', displayName: 'Borough' },
        { name: 'Trips', displayName: 'Trips', format: '#,0' },
        { name: 'Revenue', displayName: 'Revenue', format: '$#,0' },
        { name: 'RevenuePerHour', displayName: 'Revenue per Hour', format: '$#,0.00' },
        { name: 'TipPct', displayName: 'Tip %', format: '0.0%' },
        { name: 'AppBookingPct', displayName: 'App Booking %', format: '0.0%' },
        { name: 'Target', displayName: 'Target', format: '$#,0' },
        { name: 'Gap', displayName: 'Gap', format: '$#,0' },
      ],
      rows: visible.map((row) => {
        const target = targets.get(row.zoneId);
        return [
          row.zoneId,
          row.zone,
          row.borough,
          row.trips,
          row.revenue,
          Number.isFinite(row.revenuePerHour) ? row.revenuePerHour : null,
          Number.isFinite(row.tipPct) ? row.tipPct : null,
          Number.isFinite(row.appBookingPct) ? row.appBookingPct : null,
          target ?? null,
          target === undefined ? null : row.revenue - target,
        ];
      }),
    };
  }, [rows, targets, query]);

  const columns = useMemo<GridColumnDef[]>(
    () => [
      { id: 'ZoneId', header: 'Zone ID', hidden: true },
      {
        id: 'Zone',
        header: 'Zone',
        width: 280,
        cellRenderer: (value, row) => (
          <button
            type="button"
            onClick={() => openZone(Number(row.ZoneId))}
            className="inline-flex max-w-full cursor-pointer items-center gap-100 truncate text-left font-semibold text-foreground underline decoration-primary/60 underline-offset-4 hover:decoration-primary"
          >
            <span className="truncate">{String(value)}</span>
            <ArrowUpRight className="icon-size-150 shrink-0 text-highlight" aria-hidden="true" />
          </button>
        ),
      },
      { id: 'Borough', header: 'Borough', width: 130 },
      { id: 'Trips', header: 'Trips', width: 110 },
      { id: 'Revenue', header: 'Revenue', width: 140 },
      { id: 'RevenuePerHour', header: 'Revenue per Hour', width: 150 },
      { id: 'TipPct', header: 'Tip %', width: 90 },
      { id: 'AppBookingPct', header: 'App Booking %', width: 130 },
      {
        id: 'Target',
        header: 'Target',
        width: 130,
        cellRenderer: (value) => <span className="num">{typeof value === 'number' ? money(value) : ''}</span>,
      },
      {
        id: 'Gap',
        header: 'Gap',
        width: 130,
        cellRenderer: (value) =>
          typeof value === 'number' ? (
            <span className={cn('num font-semibold', value < 0 ? 'text-negative' : 'text-positive')}>{signedMoney(value)}</span>
          ) : (
            ''
          ),
      },
    ],
    [openZone]
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-400 p-400">
      <div className="flex flex-wrap items-end justify-between gap-400">
        <div>
          <h2 className="font-heading text-hero-800 leading-hero-800 font-semibold tracking-tight">Zones table</h2>
          <p className="text-300 text-muted-foreground">
            {monthLabel(month)} · {borough === 'All' ? 'All boroughs' : borough} · <span className="num">{table.rows.length}</span> zones with trips
          </p>
        </div>
        <div className="relative w-80">
          <Search className="pointer-events-none absolute top-1/2 left-300 icon-size-200 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            aria-label="Search zones"
            className="field pl-1000"
            placeholder="Search zones or boroughs"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>
      {model.status === 'error' ? <ErrorNote onRetry={model.retry}>Could not read the semantic model: {model.error}</ErrorNote> : null}
      <section aria-label="Zones" className="surface min-h-0 flex-1 overflow-auto p-200">
        {model.status === 'loading' ? (
          <div className="space-y-200 p-200">
            {Array.from({ length: 10 }, (_, index) => (
              <Skeleton key={index} className="h-800 w-full" />
            ))}
          </div>
        ) : table.rows.length === 0 ? (
          <EmptyState title="No zones match" hint="Try another search, month or borough." />
        ) : (
          <DataGrid data={table} columns={columns} defaultSort={[{ columnId: 'Revenue', direction: 'desc' }]} theme={theme} rowHeight={40} />
        )}
      </section>
    </div>
  );
}
