import { VegaVisual, useCssTheme, type VisualizationSpec } from '@microsoft/fabric-visuals';
import { useMemo } from 'react';

import type { ChartPalette } from '@/hooks/use-chart-palette';
import type { DayTrips, HourCell } from '@/queries';

const hourLabel = (hour: number) => (hour === 0 ? '12a' : hour < 12 ? `${hour}a` : hour === 12 ? '12p' : `${hour - 12}p`);
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Daily trips for July to September with the selected month highlighted. */
export function DailySparkline({ days, month, palette }: { days: DayTrips[]; month: string; palette: ChartPalette }) {
  const theme = useCssTheme();
  const spec = useMemo<VisualizationSpec>(() => {
    const values = days.map((item) => ({ day: item.day, trips: item.trips, inMonth: item.day.startsWith(month) }));
    const monthDays = values.filter((item) => item.inMonth);
    const start = monthDays[0]?.day;
    const end = monthDays[monthDays.length - 1]?.day;
    return {
      width: 'container',
      height: 'container',
      autosize: { type: 'fit', contains: 'padding' },
      padding: { left: 2, right: 6, top: 6, bottom: 2 },
      data: { values },
      config: { view: { stroke: null }, axis: { domain: false, ticks: false, labelFontSize: 11, labelColor: palette.muted } },
      encoding: {
        x: {
          field: 'day',
          type: 'temporal',
          title: null,
          axis: { format: '%b', tickCount: 'month', labelAlign: 'left', labelPadding: 6, grid: false },
        },
      },
      layer: [
        ...(start && end
          ? [
              {
                data: { values: [{ start, end }] },
                mark: { type: 'rect' as const, color: palette.primary, opacity: 0.1, cornerRadius: 3 },
                encoding: { x: { field: 'start', type: 'temporal' as const }, x2: { field: 'end' } },
              },
            ]
          : []),
        {
          mark: {
            type: 'area',
            interpolate: 'monotone',
            color: palette.muted,
            opacity: 0.18,
            line: { color: palette.muted, strokeWidth: 1.25, opacity: 0.8 },
          },
          encoding: { y: { field: 'trips', type: 'quantitative', axis: null, title: null } },
        },
        {
          transform: [{ filter: 'datum.inMonth' }],
          mark: {
            type: 'area',
            interpolate: 'monotone',
            line: { color: palette.primary, strokeWidth: 2 },
            color: {
              x1: 1,
              y1: 1,
              x2: 1,
              y2: 0,
              gradient: 'linear',
              stops: [
                { offset: 0, color: palette.card },
                { offset: 1, color: palette.primary },
              ],
            },
            opacity: 0.85,
          },
          encoding: { y: { field: 'trips', type: 'quantitative', axis: null } },
        },
        {
          params: [{ name: 'hover', select: { type: 'point', encodings: ['x'], on: 'pointerover', nearest: true, clear: 'pointerout' } }],
          mark: { type: 'rule', color: palette.foreground, strokeWidth: 1 },
          encoding: {
            opacity: { condition: { param: 'hover', empty: false, value: 0.5 }, value: 0 },
            tooltip: [
              { field: 'day', type: 'temporal', title: 'Day', format: '%a %d %b' },
              { field: 'trips', type: 'quantitative', title: 'Trips', format: ',' },
            ],
          },
        },
      ],
    };
  }, [days, month, palette]);

  return <VegaVisual spec={spec} theme={theme} style={{ height: 112, width: '100%' }} />;
}

/** Trips by weekday and hour for one zone and month. */
export function HourHeatmap({ cells, palette }: { cells: HourCell[]; palette: ChartPalette }) {
  const theme = useCssTheme();
  const spec = useMemo<VisualizationSpec>(() => {
    const byKey = new Map(cells.map((cell) => [`${cell.weekday}|${cell.hour}`, cell.trips]));
    const values = weekdays.flatMap((label, index) =>
      Array.from({ length: 24 }, (_, hour) => ({
        weekday: label,
        order: index + 1,
        hour,
        hourLabel: hourLabel(hour),
        trips: byKey.get(`${index + 1}|${hour}`) ?? 0,
      }))
    );
    return {
      width: 'container',
      height: 'container',
      autosize: { type: 'fit', contains: 'padding' },
      padding: { left: 0, right: 0, top: 0, bottom: 0 },
      data: { values },
      config: { view: { stroke: null }, axis: { domain: false, ticks: false, labelFontSize: 11, labelColor: palette.muted } },
      mark: { type: 'rect', cornerRadius: 2.5, stroke: palette.card, strokeWidth: 1.5 },
      encoding: {
        x: {
          field: 'hour',
          type: 'ordinal',
          title: null,
          axis: { labelExpr: "datum.value % 3 === 0 ? (datum.value === 0 ? '12a' : datum.value < 12 ? datum.value + 'a' : datum.value === 12 ? '12p' : (datum.value - 12) + 'p') : ''", labelAngle: 0, labelPadding: 4 },
        },
        y: { field: 'weekday', type: 'ordinal', title: null, sort: weekdays, axis: { labelPadding: 6 } },
        color: {
          field: 'trips',
          type: 'quantitative',
          legend: null,
          scale: { range: [...palette.ramp], type: 'sqrt', interpolate: 'rgb' },
        },
        tooltip: [
          { field: 'weekday', title: 'Day' },
          { field: 'hourLabel', title: 'Hour' },
          { field: 'trips', type: 'quantitative', title: 'Trips', format: ',' },
        ],
      },
    };
  }, [cells, palette]);

  return <VegaVisual spec={spec} theme={theme} style={{ height: 178, width: '100%' }} />;
}

