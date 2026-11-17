import months from './months.dax?raw';
import boroughs from './boroughs.dax?raw';
import zones from './zones.dax?raw';
import kpis from './kpis.dax?raw';
import type { ColumnMetadataMap } from '@/lib/to-data-table';

const connection = 'taximodel';
export const daxString = (value: string) => `"${value.replaceAll('"', '""')}"`;
function filtered(query: string, month: string, borough: string) {
  return query.replace('__MONTH__', daxString(month)).replace('__BOROUGH_FILTER__',
    borough === 'All' ? '' : `TREATAS({${daxString(borough)}}, 'Pickup Zone'[Borough]),`);
}
export const columnMetadata: ColumnMetadataMap = {
  'Pickup Zone[Zone]': { name: 'Zone', displayName: 'Zone' },
  'Pickup Zone[Borough]': { name: 'Borough', displayName: 'Borough' },
  '[Trips]': { name: 'Trips', displayName: 'Trips', format: '#,0' },
  '[Revenue]': { name: 'Revenue', displayName: 'Revenue', format: '$#,0' },
  '[Avg Revenue per Trip]': { name: 'Average', displayName: 'Avg Revenue per Trip', format: '$#,0.00' },
  '[Revenue per Hour]': { name: 'Hourly', displayName: 'Revenue per Hour', format: '$#,0.00' },
  '[Tip %]': { name: 'Tips', displayName: 'Tip %', format: '0.0%' },
  '[App Booking %]': { name: 'Bookings', displayName: 'App Booking %', format: '0.0%' },
};
export const modelMonths = () => ({ connection, query: months });
export const modelBoroughs = () => ({ connection, query: boroughs });
export const zonePerformance = (month: string, borough: string) => ({
  connection, query: filtered(zones, month, borough), columnMetadata,
});
export const summaryPerformance = (month: string, borough: string) => ({
  connection, query: filtered(kpis, month, borough), columnMetadata,
});
