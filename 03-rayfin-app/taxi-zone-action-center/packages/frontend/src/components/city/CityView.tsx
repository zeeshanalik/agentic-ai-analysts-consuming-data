import { motion } from 'framer-motion';
import { Flame } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useActionCenter } from '@/components/app-context';
import { MapLegend } from '@/components/city/MapLegend';
import { formatMetric, metricLabels, paintHeat, paintMetric, topZones, type MapMetric } from '@/components/city/map-paint';
import { RightRail } from '@/components/city/RightRail';
import { TimeLapseBar, type Speed } from '@/components/city/TimeLapseBar';
import { ZoneMap, type HoverPoint, type MapMarker } from '@/components/city/ZoneMap';
import { ZoneTooltip, type TooltipZone } from '@/components/city/ZoneTooltip';
import { ErrorNote, Segmented } from '@/components/ui';
import { useChartPalette } from '@/hooks/use-chart-palette';
import { QUARTER_END, QUARTER_START, useHeatModel } from '@/hooks/use-heat-model';
import { daysBetween } from '@/lib/heat';
import { count, dayLabel, monthLabel, multiplier } from '@/lib/format';
import { zoneGeometry } from '@/lib/zone-geo';

/** Milliseconds per day at 1x: the full quarter plays in about a minute. */
const STEP_MS = 650;

const metricOptions: { value: MapMetric; label: string }[] = [
  { value: 'revenuePerHour', label: 'Revenue / hour' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'trips', label: 'Trips' },
  { value: 'gap', label: 'Gap to target' },
];

export function CityView() {
  const { model, live, month, borough, openZone, selectedZoneId } = useActionCenter();
  const geometry = useMemo(() => zoneGeometry(), []);
  const palette = useChartPalette();
  const heat = useHeatModel();
  const days = useMemo(() => daysBetween(QUARTER_START, QUARTER_END), []);
  const last = days.length - 1;

  const [metric, setMetric] = useState<MapMetric>('revenuePerHour');
  const [heatMode, setHeatMode] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>('1');
  const [hover, setHover] = useState<{ id: number; point: HoverPoint } | null>(null);

  const dayRef = useRef(dayIndex);
  useEffect(() => {
    dayRef.current = dayIndex;
  }, [dayIndex]);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (dayRef.current >= last) {
        setPlaying(false);
        return;
      }
      setDayIndex((day) => Math.min(day + 1, last));
    }, STEP_MS / Number(speed));
    return () => clearInterval(timer);
  }, [playing, speed, last]);

  const heatModel = heat.status === 'ready' ? heat.model : null;
  const showHeat = heatMode && !!heatModel;

  async function play() {
    const loaded = heatModel ?? (await heat.load());
    if (!loaded) return;
    setHeatMode(true);
    if (dayRef.current >= last) setDayIndex(0);
    setPlaying(true);
  }

  async function seek(day: number) {
    setDayIndex(day);
    setHeatMode(true);
    if (!heatModel) await heat.load();
  }

  function exitHeat() {
    setPlaying(false);
    setHeatMode(false);
  }

  const rows = model.zones.get(month);
  const monthTargets = useMemo(
    () => new Map(live.targets.filter((target) => target.month === month).map((target) => [target.zone_id, target.target_revenue])),
    [live.targets, month]
  );

  const inBorough = useCallback(
    (zoneId: number) => borough === 'All' || geometry.byId.get(zoneId)?.borough === borough,
    [borough, geometry]
  );
  const dimmed = useCallback((zoneId: number) => !inBorough(zoneId), [inBorough]);
  const drawable = useCallback((zoneId: number) => geometry.byId.has(zoneId), [geometry]);
  const onMap = useCallback((zoneId: number) => drawable(zoneId) && inBorough(zoneId), [drawable, inBorough]);

  const paint = useMemo(
    () => (showHeat && heatModel ? paintHeat(heatModel, dayIndex, palette) : paintMetric(metric, rows, monthTargets, palette, drawable)),
    [showHeat, heatModel, dayIndex, palette, metric, rows, monthTargets, drawable]
  );

  const leaders = useMemo(
    () => (showHeat && heatModel ? heatModel.top(dayIndex, 400).filter((leader) => onMap(leader.zoneId)).slice(0, 3) : []),
    [showHeat, heatModel, dayIndex, onMap]
  );

  const leadersByMetric = useMemo(() => topZones(metric, rows, onMap), [metric, rows, onMap]);

  const markers = useMemo<MapMarker[]>(
    () =>
      (showHeat ? leaders : leadersByMetric).map((item, index) => ({
        zoneId: item.zoneId,
        rank: index + 1,
      })),
    [showHeat, leaders, leadersByMetric]
  );

  const airports = useMemo(
    () => [...model.zoneInfo.values()].filter((zone) => zone.isAirport && geometry.byId.has(zone.zoneId)).map((zone) => zone.zoneId),
    [model.zoneInfo, geometry]
  );

  const onHover = useCallback((id: number | null, point?: HoverPoint) => {
    setHover(id === null || !point ? null : { id, point });
  }, []);

  const tooltip: TooltipZone | null = useMemo(() => {
    if (!hover) return null;
    const shape = geometry.byId.get(hover.id);
    if (!shape) return null;
    const zoneHeat = showHeat ? heatModel?.zones.get(hover.id) : undefined;
    return {
      zoneId: hover.id,
      zone: shape.zone,
      borough: shape.borough,
      isAirport: model.zoneInfo.get(hover.id)?.isAirport ?? false,
      row: rows?.get(hover.id),
      target: monthTargets.get(hover.id),
      monthName: monthLabel(month),
      heat: showHeat
        ? {
            day: days[dayIndex],
            trips: zoneHeat?.trips[dayIndex] ?? 0,
            heat: zoneHeat?.heat[dayIndex] ?? 0,
            eligible: zoneHeat?.eligible ?? false,
          }
        : undefined,
    };
  }, [hover, geometry, showHeat, heatModel, model.zoneInfo, rows, monthTargets, month, days, dayIndex]);

  const title = showHeat ? 'Demand heat' : metricLabels[metric];
  const ariaLabel = showHeat
    ? `Map of NYC taxi zones coloured by demand heat on ${dayLabel(days[dayIndex], true)}`
    : `Map of NYC taxi zones coloured by ${metricLabels[metric].toLowerCase()} for ${monthLabel(month)}`;

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_var(--spacing-rail)] gap-400 p-400">
      <section aria-label="City map" className="surface relative flex min-h-0 flex-col overflow-hidden">
        <div className="relative min-h-0 flex-1">
          <ZoneMap
            geometry={geometry}
            fills={paint.fills}
            glow={paint.glow}
            emptyFill={palette.empty}
            dimmed={dimmed}
            focusBorough={borough}
            selectedId={selectedZoneId}
            hoverId={hover?.id ?? null}
            airports={airports}
            markers={markers}
            ariaLabel={ariaLabel}
            onHover={onHover}
            onSelect={openZone}
          />

          <div className="pointer-events-none absolute top-500 left-500 z-10 flex flex-col gap-300">
            <div>
              <p className="eyebrow">
                {showHeat ? 'Time-lapse' : monthLabel(month)} · {borough === 'All' ? 'All boroughs' : borough}
              </p>
              <h2 className="flex items-center gap-200 font-heading text-hero-700 leading-hero-700 font-semibold tracking-tight">
                {showHeat ? <Flame className="icon-size-400 text-highlight" aria-hidden="true" /> : null}
                {title}
              </h2>
            </div>
            {showHeat ? null : (
              <Segmented label="Map metric" options={metricOptions} value={metric} onChange={setMetric} className="pointer-events-auto self-start" />
            )}
            <MapLegend legend={paint.legend} className="w-80" />
            {showHeat ? (
              <div className="pointer-events-auto w-80 rounded-xl border border-border bg-card/85 p-300 backdrop-blur">
                <p className="eyebrow">Hottest on {dayLabel(days[dayIndex])}</p>
                <ol className="mt-200 space-y-200" aria-live="off">
                  {leaders.map((leader, index) => {
                    const shape = geometry.byId.get(leader.zoneId);
                    return (
                      <motion.li layout key={leader.zoneId} className="flex items-center gap-200">
                        <span className="num flex size-600 shrink-0 items-center justify-center rounded-full bg-primary text-200 font-bold text-primary-foreground">
                          {index + 1}
                        </span>
                        <button type="button" onClick={() => openZone(leader.zoneId)} className="min-w-0 flex-1 cursor-pointer text-left">
                          <span className="block truncate text-250 font-medium">{shape?.zone ?? leader.zoneId}</span>
                          <span className="block text-200 text-muted-foreground">
                            {shape?.borough} · <span className="num">{count(leader.trips)}</span> trips
                          </span>
                        </button>
                        <span className="num shrink-0 text-400 font-semibold text-highlight">{multiplier(leader.heat)}</span>
                      </motion.li>
                    );
                  })}
                </ol>
              </div>
            ) : leadersByMetric.length ? (
              <ol aria-label={`Top zones by ${metricLabels[metric].toLowerCase()}`} className="pointer-events-auto w-80 space-y-100">
                {leadersByMetric.map((row, index) => (
                  <li key={row.zoneId}>
                    <button
                      type="button"
                      onClick={() => openZone(row.zoneId)}
                      className="flex w-full cursor-pointer items-center gap-200 rounded-lg px-100 py-100 text-left transition-colors hover:bg-accent"
                    >
                      <span className="num flex size-600 shrink-0 items-center justify-center rounded-full bg-primary text-200 font-bold text-primary-foreground">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-250 font-medium">{row.zone}</span>
                      <span className="num shrink-0 text-250 font-semibold text-highlight">{formatMetric(metric, row)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>

          {model.status === 'loading' ? (
            <div className="absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center">
              <p role="status" className="flex items-center gap-300 rounded-full border border-border bg-card/90 px-500 py-300 text-300 backdrop-blur">
                <span className="live-dot" aria-hidden="true" />
                Reading live zone data from NYC Taxi Analytics
              </p>
            </div>
          ) : null}
          {model.status === 'error' ? (
            <div className="absolute inset-x-0 top-1/2 z-10 mx-auto w-full max-w-xl -translate-y-1/2 px-600">
              <ErrorNote onRetry={model.retry}>Could not read the semantic model: {model.error}</ErrorNote>
            </div>
          ) : null}
          {heat.status === 'error' ? (
            <div className="absolute bottom-500 left-500 z-10 w-full max-w-md">
              <ErrorNote onRetry={() => void play()}>Could not load the daily trips: {heat.error}</ErrorNote>
            </div>
          ) : null}

          {tooltip && hover ? <ZoneTooltip data={tooltip} point={hover.point} /> : null}
        </div>

        <TimeLapseBar
          days={days}
          dayIndex={dayIndex}
          playing={playing}
          loading={heat.status === 'loading'}
          active={showHeat}
          speed={speed}
          peaks={heatModel?.peaks ?? null}
          ramp={palette.ramp}
          error={heat.error}
          onPlay={() => void play()}
          onPause={() => setPlaying(false)}
          onSeek={(day) => void seek(day)}
          onSpeed={setSpeed}
          onExit={exitHeat}
        />
      </section>

      <RightRail />
    </div>
  );
}
