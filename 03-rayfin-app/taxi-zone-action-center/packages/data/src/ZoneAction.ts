import { authenticated, date, entity, int, set, text, uuid } from '@microsoft/rayfin-core';

@entity()
@authenticated('*')
export class ZoneAction {
  @uuid() id!: string;
  // The default only fills rows written before v2 added this column.
  @int({ default: 0 }) zone_id!: number;
  @text({ max: 100 }) zone!: string;
  @text({ max: 40 }) borough!: string;
  @text({ max: 120 }) title!: string;
  @set('Add cabs', 'Driver incentive', 'Promotion', 'Pricing review', 'Data check')
  action_type!: 'Add cabs' | 'Driver incentive' | 'Promotion' | 'Pricing review' | 'Data check';
  @set({ default: 'Medium' }, 'High', 'Medium', 'Low') priority!: 'High' | 'Medium' | 'Low';
  @text({ max: 120 }) owner!: string;
  @date() due_date!: Date;
  @set('Planned', 'In progress', 'Done') status!: 'Planned' | 'In progress' | 'Done';
  @text({ max: 400, optional: true }) note?: string;
  @text({ max: 200 }) created_by!: string;
  @text({ max: 400 }) created_by_id!: string;
  @date() created_at!: Date;
}
