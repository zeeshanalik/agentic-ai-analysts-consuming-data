import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { isJoinRoute, tabFromLocation, tabUrl } from '@/lib/route';

const zoneColumns = [
  'Pickup Zone[Zone ID]', 'Pickup Zone[Zone]', 'Pickup Zone[Borough]', 'Pickup Zone[Is Airport]', 'Date[Year Month]',
  '[Trips]', '[Revenue]', '[Avg Revenue per Trip]', '[Revenue per Hour]', '[Tip %]', '[App Booking %]',
].map((name) => ({ name }));
const areaColumns = [
  'Date[Year Month]', 'Pickup Zone[Borough]', '[Is City Total]',
  '[Trips]', '[Revenue]', '[Avg Revenue per Trip]', '[Revenue per Hour]', '[Tip %]', '[App Booking %]',
].map((name) => ({ name }));

// Shapes and values as the live model returns them (see queries/*.dax).
const zoneRows = [
  [132, 'JFK Airport', 'Queens', true, '2026-08', 130000, 10500000, 80.1, 103.2, 0.17, 0.1],
  [132, 'JFK Airport', 'Queens', true, '2026-09', 144416, 11691699.2, 80.96, 105.65, 0.17, 0.1],
  [161, 'Midtown Center', 'Manhattan', false, '2026-08', 120000, 3300000, 27.5, 101.0, 0.16, 0.16],
  [161, 'Midtown Center', 'Manhattan', false, '2026-09', 138424, 4009290.95, 28.96, 102.22, 0.16, 0.164],
];
const areaRows = [
  ['2026-08', null, true, 3153421, 94815159.67, 30.07, 104.5, 0.132, 0.266],
  ['2026-08', 'Manhattan', false, 2744754, 70707934.39, 25.76, 101.3, 0.135, 0.257],
  ['2026-08', 'Queens', false, 300000, 20000000, 66.7, 120.0, 0.1, 0.2],
  ['2026-09', null, true, 3657671, 117489108.5, 32.12, 102.27, 0.1237, 0.295],
  ['2026-09', 'Manhattan', false, 3196961, 89001168.73, 27.84, 100.09, 0.1243, 0.285],
  ['2026-09', 'Queens', false, 326175, 22840507, 70.03, 121.0, 0.1, 0.2],
];

vi.mock('@/hooks/auth.context', () => ({
  useAuth: () => ({ session: { user: { id: 'user-1', email: 'presenter@contoso.com' } } }),
}));
vi.mock('@/hooks/use-semantic-model-query', () => ({
  executeSemanticModelQuery: vi.fn(),
  useSemanticModelQuery: ({ query }: { query: string }) => ({
    data: !query
      ? undefined
      : query.includes('ROLLUPADDISSUBTOTAL')
        ? { status: 'success', table: { columns: areaColumns, rows: areaRows } }
        : query.includes("'Pickup Zone'[Is Airport]")
          ? { status: 'success', table: { columns: zoneColumns, rows: zoneRows } }
          : { status: 'success', table: { columns: [{ name: 'Date[Date]' }, { name: '[Trips]' }, { name: 'Date[Day of Week Number]' }, { name: 'Date[Day of Week Short]' }, { name: 'Hour[Hour]' }], rows: [] } },
    isLoading: false,
    error: undefined,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/lib/records', () => ({
  rayfinRecords: {
    loadTargets: async () => [],
    loadActions: async () => [],
    createAction: async (record: unknown) => record,
    updateActionStatus: async () => ({}),
    targets: { findByKey: async () => null, create: async (record: unknown) => record, update: async () => ({}) },
    writer: async () => ({ id: 'user-1', email: 'presenter@contoso.com' }),
  },
}));
vi.mock('@microsoft/fabric-visuals', () => ({ VegaVisual: () => <div data-testid="chart" />, useCssTheme: () => ({}) }));
vi.mock('@microsoft/fabric-datagrid', () => ({ DataGrid: () => <div data-testid="grid" /> }));

import App from '@/App';

describe('Taxi Zone Action Center', () => {
  it('shows live model totals for the month and borough, and opens a zone from the rail', async () => {
    render(<App />);
    expect(await screen.findByLabelText('$117.5M')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Borough'), { target: { value: 'Manhattan' } });
    expect(await screen.findByLabelText('$89.0M')).toBeInTheDocument();

    const movers = screen.getByRole('region', { name: 'Biggest movers' });
    fireEvent.click(within(movers).getByRole('button', { name: /Midtown Center/ }));
    const panel = await screen.findByRole('complementary', { name: 'Zone details: Midtown Center' });
    expect(within(panel).getByText('$4,009,291')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /Save target/ })).toBeEnabled();
  });

  it('routes /join to the participant page', () => {
    expect(isJoinRoute({ pathname: '/join', search: '', hash: '' })).toBe(true);
    expect(isJoinRoute({ pathname: '/join/', search: '', hash: '' })).toBe(true);
    expect(isJoinRoute({ pathname: '/', search: '?join', hash: '' })).toBe(true);
    expect(isJoinRoute({ pathname: '/', search: '', hash: '#board' })).toBe(false);
  });

  it('keeps the open tab in the query string, never in a fragment', () => {
    expect(tabUrl('board', { pathname: '/', search: '' })).toBe('/?tab=board');
    expect(tabUrl('zones', { pathname: '/', search: '?tab=board&x=1' })).toBe('/?tab=zones&x=1');
    expect(tabUrl('city', { pathname: '/', search: '?tab=board' })).toBe('/');
    expect(tabFromLocation({ search: '?tab=zones', hash: '' })).toBe('zones');
    expect(tabFromLocation({ search: '', hash: '#board' })).toBe('board');
    expect(tabFromLocation({ search: '?tab=nope', hash: '' })).toBe('city');
  });
});
