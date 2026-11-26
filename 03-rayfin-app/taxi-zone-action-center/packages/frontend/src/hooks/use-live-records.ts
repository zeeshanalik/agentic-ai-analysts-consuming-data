import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { createLiveStore, type LiveStore } from '@/lib/live-store';
import { rayfinRecords } from '@/lib/records';

export const REFRESH_MS = 5_000;
/** Phones on /join only need the room's running count, so they poll less and skip targets. */
export const JOIN_REFRESH_MS = 30_000;
const MAX_FAILURES = 6;

let shared: LiveStore | null = null;
let joinShared: LiveStore | null = null;

export function liveStore() {
  shared ??= createLiveStore(rayfinRecords);
  return shared;
}

export function joinStore() {
  joinShared ??= createLiveStore({ ...rayfinRecords, loadTargets: async () => [] });
  return joinShared;
}

/**
 * Targets and actions, refreshed every 5 seconds (by default) while the page is visible so
 * actions added from other devices appear without a reload. Stops after a run of
 * failed refreshes and offers a manual resume instead of retrying forever.
 */
export function useLiveRecords(store: LiveStore = liveStore(), intervalMs = REFRESH_MS) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (stalled) return;
    let cancelled = false;
    let busy = false;
    let failures = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function run() {
      clearTimeout(timer);
      if (cancelled || busy) return;
      if (document.visibilityState === 'visible') {
        busy = true;
        try {
          await store.refresh();
          failures = 0;
        } catch {
          failures += 1;
          if (failures >= MAX_FAILURES) {
            if (!cancelled) setStalled(true);
            return;
          }
        } finally {
          busy = false;
        }
      }
      if (!cancelled) timer = setTimeout(() => void run(), intervalMs);
    }

    void run();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [store, stalled, intervalMs]);

  const resume = useCallback(() => setStalled(false), []);

  return useMemo(() => ({ ...snapshot, stalled, resume, store }), [snapshot, stalled, resume, store]);
}
