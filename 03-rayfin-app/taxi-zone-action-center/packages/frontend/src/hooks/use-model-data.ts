import { useMemo } from 'react';

import { useSemanticModelQuery } from '@/hooks/use-semantic-model-query';
import {
  areaMonthsQuery,
  parseAreaMonths,
  parseZoneMonths,
  zoneMonthsQuery,
  type AreaMonth,
  type ZoneMonth,
} from '@/queries';

export interface ZoneInfo {
  zoneId: number;
  zone: string;
  borough: string;
  isAirport: boolean;
}

export interface ModelData {
  status: 'loading' | 'ready' | 'error';
  error: string | null;
  retry: () => void;
  months: string[];
  boroughs: string[];
  zoneInfo: Map<number, ZoneInfo>;
  /** month, then Zone ID */
  zones: Map<string, Map<number, ZoneMonth>>;
  /** month, then borough (`null` is the whole city) */
  areas: Map<string, Map<string | null, AreaMonth>>;
}

type QueryResult = ReturnType<typeof useSemanticModelQuery>;

const queryError = (data: QueryResult['data'], error: QueryResult['error']) =>
  error?.message || (data?.status === 'error' ? data.error.message : null);

/** The model data every view shares: two queries, loaded once. */
export function useModelData(): ModelData {
  const zoneQuery = useMemo(() => zoneMonthsQuery(), []);
  const areaQuery = useMemo(() => areaMonthsQuery(), []);
  const zonesResult = useSemanticModelQuery(zoneQuery);
  const areasResult = useSemanticModelQuery(areaQuery);
  const { refetch: refetchZones } = zonesResult;
  const { refetch: refetchAreas } = areasResult;

  const parsed = useMemo(() => {
    try {
      const zoneRows = zonesResult.data?.status === 'success' ? parseZoneMonths(zonesResult.data.table) : null;
      const areaRows = areasResult.data?.status === 'success' ? parseAreaMonths(areasResult.data.table) : null;
      return { zoneRows, areaRows, parseError: null as string | null };
    } catch (error) {
      return { zoneRows: null, areaRows: null, parseError: error instanceof Error ? error.message : String(error) };
    }
  }, [zonesResult.data, areasResult.data]);

  const zonesError = queryError(zonesResult.data, zonesResult.error);
  const areasError = queryError(areasResult.data, areasResult.error);

  return useMemo<ModelData>(() => {
    const error = zonesError || areasError || parsed.parseError;
    const retry = () => {
      void refetchZones();
      void refetchAreas();
    };
    const zones = new Map<string, Map<number, ZoneMonth>>();
    const zoneInfo = new Map<number, ZoneInfo>();
    for (const row of parsed.zoneRows ?? []) {
      if (!row.month || !Number.isFinite(row.zoneId)) continue;
      if (!zones.has(row.month)) zones.set(row.month, new Map());
      zones.get(row.month)!.set(row.zoneId, row);
      if (!zoneInfo.has(row.zoneId)) {
        zoneInfo.set(row.zoneId, { zoneId: row.zoneId, zone: row.zone, borough: row.borough, isAirport: row.isAirport });
      }
    }
    const areas = new Map<string, Map<string | null, AreaMonth>>();
    for (const row of parsed.areaRows ?? []) {
      if (!row.month) continue;
      if (!areas.has(row.month)) areas.set(row.month, new Map());
      areas.get(row.month)!.set(row.borough, row);
    }
    const months = [...areas.keys()].sort();
    const boroughs = [...new Set((parsed.areaRows ?? []).map((row) => row.borough).filter((b): b is string => !!b))].sort();
    const ready = !!parsed.zoneRows && !!parsed.areaRows;
    return {
      status: error ? 'error' : ready ? 'ready' : 'loading',
      error: error || null,
      retry,
      months,
      boroughs,
      zoneInfo,
      zones,
      areas,
    };
  }, [zonesError, areasError, parsed, refetchZones, refetchAreas]);
}
