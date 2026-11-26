import { createContext, useContext } from 'react';

import type { ModelData } from '@/hooks/use-model-data';
import type { useLiveRecords } from '@/hooks/use-live-records';

export type ToastTone = 'success' | 'error' | 'info';

export interface Me {
  id: string;
  email: string;
  name: string;
}

export interface ActionCenterContextValue {
  model: ModelData;
  live: ReturnType<typeof useLiveRecords>;
  me: Me;
  month: string;
  borough: string;
  openZone: (zoneId: number) => void;
  selectedZoneId: number | null;
  notify: (message: string, tone?: ToastTone) => void;
  invite: () => void;
}

export const ActionCenterContext = createContext<ActionCenterContextValue | null>(null);

export function useActionCenter() {
  const value = useContext(ActionCenterContext);
  if (!value) throw new Error('useActionCenter must be used inside the Action Center.');
  return value;
}
