export type Tab = 'city' | 'board' | 'zones';

export const tabs: { id: Tab; label: string }[] = [
  { id: 'city', label: 'City' },
  { id: 'board', label: 'Action board' },
  { id: 'zones', label: 'Zones table' },
];
