import type { ActionPriority, ActionStatus, ActionType } from '@rayfin-app/shared';
import { CarTaxiFront, DatabaseZap, HandCoins, Megaphone, Tags, type LucideIcon } from 'lucide-react';

export const actionIcons: Record<ActionType, LucideIcon> = {
  'Add cabs': CarTaxiFront,
  'Driver incentive': HandCoins,
  Promotion: Megaphone,
  'Pricing review': Tags,
  'Data check': DatabaseZap,
};

const clip = (text: string, max = 120) => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}.`);

/** A sensible first title for each template; the user can edit it before saving. */
export function templateTitle(type: ActionType, zone: string) {
  switch (type) {
    case 'Add cabs':
      return clip(`Add cabs at ${zone} for the peak hours`);
    case 'Driver incentive':
      return clip(`Driver incentive for pickups at ${zone}`);
    case 'Promotion':
      return clip(`Promote rides from ${zone}`);
    case 'Pricing review':
      return clip(`Review pricing for ${zone}`);
    case 'Data check':
      return clip(`Check the trip data for ${zone}`);
  }
}

export const priorityStyles: Record<ActionPriority, string> = {
  High: 'bg-negative/14 text-negative',
  Medium: 'bg-primary/16 text-highlight',
  Low: 'bg-muted text-muted-foreground',
};

export const statusStyles: Record<ActionStatus, string> = {
  Planned: 'bg-muted text-muted-foreground',
  'In progress': 'bg-primary/16 text-highlight',
  Done: 'bg-positive/14 text-positive',
};

export function defaultDueDate(from = new Date(), days = 14) {
  const due = new Date(from);
  due.setDate(due.getDate() + days);
  return `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
}
