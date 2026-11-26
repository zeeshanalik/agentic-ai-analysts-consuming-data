import type { ZoneActionRecord } from '@rayfin-app/shared';

import { localIsoDay } from './format';

/** Actions people other than `meId` created on `today` (a local YYYY-MM-DD date). */
export function fromTheRoom(actions: readonly ZoneActionRecord[], meId: string, today: string) {
  return actions.filter((action) => action.created_by_id !== meId && localIsoDay(new Date(action.created_at)) === today);
}
