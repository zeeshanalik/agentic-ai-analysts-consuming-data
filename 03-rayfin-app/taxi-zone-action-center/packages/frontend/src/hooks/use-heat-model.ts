import { useCallback, useState } from 'react';

import { executeSemanticModelQuery } from '@/hooks/use-semantic-model-query';
import { buildHeatModel, daysBetween, MIN_DAILY_AVERAGE, type HeatModel } from '@/lib/heat';
import { zoneGeometry } from '@/lib/zone-geo';
import { dailyTripsQuery, parseDailyTrips } from '@/queries';

export const QUARTER_START = '2026-07-01';
export const QUARTER_END = '2026-09-30';

let cache: Promise<HeatModel> | null = null;
let ready: HeatModel | null = null;

/** One query for every zone and day, run on the first time-lapse play and kept for the session. */
export function loadHeatModel() {
  cache ??= (async () => {
    const { connection, query } = dailyTripsQuery();
    const result = await executeSemanticModelQuery(connection, query);
    if (result.status !== 'success') throw new Error(result.error.message);
    const shapes = zoneGeometry().byId;
    const model = buildHeatModel(parseDailyTrips(result.table), daysBetween(QUARTER_START, QUARTER_END), MIN_DAILY_AVERAGE, (id) => shapes.has(id));
    ready = model;
    return model;
  })().catch((error: unknown) => {
    cache = null;
    throw error;
  });
  return cache;
}

export function cachedHeatModel() {
  return ready;
}

type HeatState =
  | { status: 'idle' | 'loading'; model: null; error: null }
  | { status: 'ready'; model: HeatModel; error: null }
  | { status: 'error'; model: null; error: string };

export function useHeatModel() {
  const [state, setState] = useState<HeatState>(() =>
    ready ? { status: 'ready', model: ready, error: null } : { status: 'idle', model: null, error: null }
  );

  const load = useCallback(async () => {
    if (ready) {
      setState({ status: 'ready', model: ready, error: null });
      return ready;
    }
    setState({ status: 'loading', model: null, error: null });
    try {
      const model = await loadHeatModel();
      setState({ status: 'ready', model, error: null });
      return model;
    } catch (error) {
      setState({ status: 'error', model: null, error: error instanceof Error ? error.message : String(error) });
      return null;
    }
  }, []);

  return { ...state, load };
}
