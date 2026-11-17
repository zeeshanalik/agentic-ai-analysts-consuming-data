import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/hooks/auth.context', () => ({ useAuth: () => ({ session: { user: { email: 'operator@example.com' } } }) }));
vi.mock('@/hooks/use-semantic-model-query', () => ({
  useSemanticModelQuery: ({ query }: { query: string }) => ({
    data: { status: 'success', table: query.includes('VALUES') ? { columns: [{ name: 'Pickup Zone[Borough]' }], rows: [['Manhattan']] }
      : query.includes('TOPN') ? { columns: ['Pickup Zone[Zone]', 'Pickup Zone[Borough]', '[Trips]', '[Revenue]', '[Avg Revenue per Trip]', '[Revenue per Hour]', '[Tip %]', '[App Booking %]'].map(name => ({ name })),
        rows: [['Midtown Center', 'Manhattan', 138424, 4009290.95, 28.96, 102.22, 0.15998, 0.16355]] }
        : query.includes('ORDER BY') ? { columns: [{ name: 'Date[Year Month]' }], rows: [['2026-09']] }
          : { columns: [], rows: [[3196961, 89001168.73, 27.84, 0.13]] } },
    isLoading: false, refetch: vi.fn(),
  }),
}));
vi.mock('@/lib/records', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/records')>(),
  loadTargets: vi.fn().mockResolvedValue([]), loadActions: vi.fn().mockResolvedValue([]),
  writer: vi.fn().mockRejectedValue(new Error('Write permission denied')),
}));
vi.mock('@microsoft/fabric-datagrid', () => ({
  DataGrid: ({ columns }: { columns: { id: string; cellRenderer?: (value: string, row: object) => React.ReactNode }[] }) =>
    <div>{columns.find(column => column.id === 'Zone')?.cellRenderer?.('Midtown Center', { Borough: 'Manhattan' })}</div>,
}));
vi.mock('@microsoft/fabric-visuals', () => ({ useCssTheme: () => ({}) }));
import App from '@/App';

describe('Action Center', () => {
  it('shows model totals and opens a zone panel', async () => {
    render(<App />);
    expect(screen.getByText('$89,001,169')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Midtown Center/ }));
    expect(await screen.findByRole('complementary', { name: /Midtown Center/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save target' })).toBeEnabled());
  });
  it('retains the input and reports a rejected save without a success message', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Midtown Center/ }));
    const input = screen.getByLabelText('Revenue target (USD)');
    fireEvent.change(input, { target: { value: '4200000' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save target' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Save target' }));
    expect(await screen.findByText('Write permission denied')).toBeInTheDocument();
    expect(input).toHaveValue(4200000);
    expect(screen.queryByText(/Target saved/)).not.toBeInTheDocument();
  });
});
