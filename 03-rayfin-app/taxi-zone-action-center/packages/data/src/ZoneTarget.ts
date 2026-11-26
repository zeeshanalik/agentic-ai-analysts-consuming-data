import { authenticated, date, decimal, entity, int, text, uuid } from '@microsoft/rayfin-core';

// One revenue target per zone and month. Saving again for the same zone and month
// updates the row: the app upserts on target_key = `<zone_id>|<month>`.
@entity()
@authenticated('*')
export class ZoneTarget {
  @uuid() id!: string;
  @text({ max: 200, unique: true }) target_key!: string;
  // The default only fills rows written before v2 added this column.
  @int({ default: 0 }) zone_id!: number;
  @text({ max: 100 }) zone!: string;
  @text({ max: 40 }) borough!: string;
  @text({ max: 7 }) month!: string;
  @decimal() target_revenue!: number;
  @text({ max: 400, optional: true }) note?: string;
  @text({ max: 200 }) set_by!: string;
  @text({ max: 400 }) set_by_id!: string;
  @date() set_at!: Date;
}
