export const actionTypes = ['Add cabs', 'Driver incentive', 'Promotion', 'Pricing review', 'Data check'] as const;
export const actionStatuses = ['Planned', 'In progress', 'Done'] as const;
export interface ZoneTargetRecord {
  id: string;
  target_key: string;
  zone: string;
  borough: string;
  month: string;
  target_revenue: number;
  note?: string | null;
  set_by: string;
  set_by_id: string;
  set_at: Date | string;
}
export interface ZoneActionRecord {
  id: string;
  zone: string;
  borough: string;
  title: string;
  action_type: typeof actionTypes[number];
  owner: string;
  due_date: Date | string;
  status: typeof actionStatuses[number];
  note?: string | null;
  created_by: string;
  created_by_id: string;
  created_at: Date | string;
}
export type UniversalAppSchema = { ZoneTarget: ZoneTargetRecord; ZoneAction: ZoneActionRecord };
