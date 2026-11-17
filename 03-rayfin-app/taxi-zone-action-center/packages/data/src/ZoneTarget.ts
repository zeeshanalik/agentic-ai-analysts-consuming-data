import { authenticated, date, decimal, entity, text, uuid } from '@microsoft/rayfin-core';

@entity()
@authenticated('*')
export class ZoneTarget {
  @uuid() id!: string;
  @text({ max: 200, unique: true }) target_key!: string;
  @text({ max: 100 }) zone!: string;
  @text({ max: 40 }) borough!: string;
  @text({ max: 7 }) month!: string;
  @decimal() target_revenue!: number;
  @text({ max: 400, optional: true }) note?: string;
  @text({ max: 200 }) set_by!: string;
  @text({ max: 400 }) set_by_id!: string;
  @date() set_at!: Date;
}
