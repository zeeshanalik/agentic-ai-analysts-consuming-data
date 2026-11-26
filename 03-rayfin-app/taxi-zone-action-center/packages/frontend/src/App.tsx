import { AnimatePresence } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { ActionCenterContext, type ActionCenterContextValue } from '@/components/app-context';
import { ActionBoard } from '@/components/board/ActionBoard';
import { CityView } from '@/components/city/CityView';
import { Header } from '@/components/Header';
import { InviteDialog } from '@/components/InviteDialog';
import ZonesTable from '@/components/table/ZonesTable';
import type { Tab } from '@/components/tabs';
import { JoinPage } from '@/components/join/JoinPage';
import { Toasts } from '@/components/Toasts';
import { ZonePanel } from '@/components/zone/ZonePanel';
import { useAuth } from '@/hooks/auth.context';
import { useLiveRecords } from '@/hooks/use-live-records';
import { useToasts } from '@/hooks/use-toasts';
import { useModelData } from '@/hooks/use-model-data';
import { localIsoDay } from '@/lib/format';
import { fromTheRoom } from '@/lib/room';
import { isJoinRoute, tabFromLocation, tabUrl } from '@/lib/route';
import { displayName } from '@/lib/user';
import { zoneGeometry } from '@/lib/zone-geo';

function ActionCenter() {
  const { session } = useAuth();
  const model = useModelData();
  const live = useLiveRecords();
  const { toasts, notify, dismiss } = useToasts();
  const [tab, setTab] = useState<Tab>(() => tabFromLocation());
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const [borough, setBorough] = useState('All');
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);

  const month = chosenMonth ?? model.months[model.months.length - 1] ?? '2026-09';
  const email = session?.user?.email ?? '';
  const me = useMemo(() => ({ id: session?.user?.id ?? '', email, name: displayName(email) }), [session?.user?.id, email]);

  useEffect(() => {
    const onHash = () => setTab(tabFromLocation());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const changeTab = useCallback((next: Tab) => {
    setTab(next);
    window.history.replaceState(null, '', tabUrl(next));
  }, []);

  const openZone = useCallback((id: number) => setZoneId(id), []);
  const searchable = useMemo(
    () => zoneGeometry().zones.map((zone) => ({ zoneId: zone.id, zone: zone.zone, borough: zone.borough })),
    []
  );
  const closeZone = useCallback(() => setZoneId(null), []);

  const invite = useCallback(() => setInviteOpen(true), []);
  const closeInvite = useCallback(() => setInviteOpen(false), []);

  const value = useMemo<ActionCenterContextValue>(
    () => ({ model, live, me, month, borough, openZone, selectedZoneId: zoneId, notify, invite }),
    [model, live, me, month, borough, openZone, zoneId, notify, invite]
  );

  return (
    <ActionCenterContext.Provider value={value}>
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        <Header
          tab={tab}
          onTab={changeTab}
          months={model.months}
          month={month}
          onMonth={setChosenMonth}
          boroughs={model.boroughs}
          borough={borough}
          onBorough={setBorough}
          userName={me.name}
          userEmail={email}
          actionCount={live.actions.length}
          zones={searchable}
          onPickZone={openZone}
          onInvite={invite}
        />
        <main className="min-h-0 flex-1">
          {tab === 'city' ? <CityView /> : null}
          {tab === 'board' ? <ActionBoard /> : null}
          {tab === 'zones' ? <ZonesTable /> : null}
        </main>
        <AnimatePresence>{zoneId !== null ? <ZonePanel key="panel" zoneId={zoneId} onClose={closeZone} /> : null}</AnimatePresence>
        <InviteDialog open={inviteOpen} onClose={closeInvite} count={fromTheRoom(live.actions, me.id, localIsoDay()).length} />
        <Toasts toasts={toasts} dismiss={dismiss} />
      </div>
    </ActionCenterContext.Provider>
  );
}

export default function App() {
  return isJoinRoute() ? <JoinPage /> : <ActionCenter />;
}
