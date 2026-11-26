import { motion, useReducedMotion } from 'framer-motion';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';

import type { ZoneGeometry } from '@/lib/zone-geo';

export interface MapMarker {
  zoneId: number;
  rank: number;
}

export interface HoverPoint {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ZoneMapProps {
  geometry: ZoneGeometry;
  fills: ReadonlyMap<number, string>;
  /** 0..1 bloom per zone; zones missing from the map do not glow. */
  glow: ReadonlyMap<number, number>;
  emptyFill: string;
  dimmed: (zoneId: number) => boolean;
  focusBorough: string;
  selectedId: number | null;
  hoverId: number | null;
  airports: readonly number[];
  markers: readonly MapMarker[];
  ariaLabel: string;
  onHover: (zoneId: number | null, point?: HoverPoint) => void;
  onSelect: (zoneId: number) => void;
}

const PAD = 0.06;
const MIN_SPAN = 0.22;

function viewBoxFor(geometry: ZoneGeometry, focusBorough: string): [number, number, number, number] {
  const full: [number, number, number, number] = [0, 0, geometry.width, geometry.height];
  if (focusBorough === 'All') return full;
  const borough = geometry.boroughs.find((item) => item.name === focusBorough);
  if (!borough) return full;
  const [x0, y0, x1, y1] = borough.bbox;
  const span = Math.max(x1 - x0, y1 - y0, geometry.width * MIN_SPAN);
  const size = span * (1 + PAD * 2);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return [Math.round(cx - size / 2), Math.round(cy - size / 2), Math.round(size), Math.round(size)];
}

const boroughLabelText: Record<string, string> = {
  Manhattan: 'MANHATTAN',
  Brooklyn: 'BROOKLYN',
  Queens: 'QUEENS',
  Bronx: 'THE BRONX',
  'Staten Island': 'STATEN ISLAND',
};

/** Borough names sit in quiet spots (water or the edge of the borough), offsets in map units. */
const boroughLabelOffset: Record<string, [number, number]> = {
  Manhattan: [-88, 52],
  Brooklyn: [-30, 62],
  Queens: [118, 10],
  Bronx: [-10, -78],
  'Staten Island': [-8, 96],
};

const PLANE =
  'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z';

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

function ZoneMapImpl({
  geometry,
  fills,
  glow,
  emptyFill,
  dimmed,
  focusBorough,
  selectedId,
  hoverId,
  airports,
  markers,
  ariaLabel,
  onHover,
  onSelect,
}: ZoneMapProps) {
  const reduced = useReducedMotion();
  const [container, size] = useSize<HTMLDivElement>();
  const box = useMemo(() => viewBoxFor(geometry, focusBorough), [geometry, focusBorough]);
  const viewBox = box.join(' ');
  // Map units per screen pixel, so markers and labels keep a fixed on-screen size.
  const px = size.width && size.height ? 1 / Math.min(size.width / box[2], size.height / box[3]) : box[2] / 700;

  const handleMove = useCallback(
    (event: PointerEvent<SVGPathElement>) => {
      const id = Number(event.currentTarget.dataset.zone);
      const rect = container.current?.getBoundingClientRect();
      if (!rect) return;
      onHover(id, { x: event.clientX - rect.left, y: event.clientY - rect.top, width: rect.width, height: rect.height });
    },
    [onHover, container]
  );

  const selected = selectedId !== null ? geometry.byId.get(selectedId) : undefined;
  const hovered = hoverId !== null ? geometry.byId.get(hoverId) : undefined;
  const glowing = geometry.zones.filter((zone) => (glow.get(zone.id) ?? 0) > 0.02);
  const fade = reduced ? undefined : 'fill 420ms ease, opacity 420ms ease';

  return (
    <div ref={container} className="absolute inset-0" onPointerLeave={() => onHover(null)}>
      <motion.svg
        role="img"
        aria-label={ariaLabel}
        className="size-full"
        initial={false}
        animate={{ viewBox }}
        transition={{ duration: reduced ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <filter id="zone-bloom" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation={7 * px} />
          </filter>
          <radialGradient id="map-vignette" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.07} />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
          </radialGradient>
        </defs>

        <rect
          x={-geometry.width}
          y={-geometry.height}
          width={geometry.width * 3}
          height={geometry.height * 3}
          fill="url(#map-vignette)"
          style={{ opacity: 'var(--map-glow)' }}
          pointerEvents="none"
        />

        <g>
          {geometry.zones.map((zone) => (
            <path
              key={zone.id}
              d={zone.d}
              data-zone={zone.id}
              fill={fills.get(zone.id) ?? emptyFill}
              stroke="var(--map-edge)"
              strokeWidth={0.7}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              opacity={dimmed(zone.id) ? 0.16 : 1}
              style={{ transition: fade, cursor: 'pointer' }}
              onPointerMove={handleMove}
              onClick={() => onSelect(zone.id)}
            />
          ))}
        </g>

        <g pointerEvents="none" style={{ mixBlendMode: 'screen', opacity: 'var(--map-glow)' }}>
          {glowing.map((zone) => (
            <path
              key={zone.id}
              d={zone.d}
              fill={fills.get(zone.id) ?? emptyFill}
              filter="url(#zone-bloom)"
              opacity={(dimmed(zone.id) ? 0.1 : 0.75) * (glow.get(zone.id) ?? 0)}
              style={{ transition: fade }}
            />
          ))}
        </g>

        <g pointerEvents="none" aria-hidden="true">
          {geometry.boroughs
            .filter((borough) => boroughLabelText[borough.name])
            .map((borough) => {
              const [dx, dy] = boroughLabelOffset[borough.name] ?? [0, 0];
              const active = focusBorough === 'All' || focusBorough === borough.name;
              return (
                <text
                  key={borough.name}
                  x={borough.x + dx}
                  y={borough.y + dy}
                  textAnchor="middle"
                  fontSize={11 * px}
                  letterSpacing={2.6 * px}
                  fontWeight={600}
                  fill="var(--map-label)"
                  stroke="var(--color-card)"
                  strokeWidth={3 * px}
                  paintOrder="stroke"
                  opacity={active ? 1 : 0.35}
                  style={{ fontFamily: 'var(--font-heading)' }}
                >
                  {boroughLabelText[borough.name]}
                </text>
              );
            })}
        </g>

        {hovered && hovered.id !== selected?.id ? (
          <path d={hovered.d} fill="none" stroke="var(--color-primary)" strokeWidth={2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        ) : null}
        {selected ? (
          <path d={selected.d} fill="none" stroke="var(--color-foreground)" strokeWidth={2.6} vectorEffect="non-scaling-stroke" pointerEvents="none" />
        ) : null}

        <g pointerEvents="none" aria-hidden="true">
          {airports.map((id) => {
            const zone = geometry.byId.get(id);
            if (!zone) return null;
            return (
              <g key={id} transform={`translate(${zone.cx} ${zone.cy})`}>
                <circle r={10 * px} fill="var(--color-background)" stroke="var(--color-primary)" strokeWidth={1.3} vectorEffect="non-scaling-stroke" />
                <g transform={`scale(${(0.55 * px).toFixed(4)}) translate(-12 -12)`}>
                  <path d={PLANE} fill="var(--color-primary)" />
                </g>
              </g>
            );
          })}
        </g>

        <g pointerEvents="none" aria-hidden="true">
          {markers.map((marker) => {
            const zone = geometry.byId.get(marker.zoneId);
            if (!zone) return null;
            const isAirport = airports.includes(marker.zoneId);
            const x = zone.cx + (isAirport ? 15 * px : 0);
            const y = zone.cy - (isAirport ? 15 * px : 0);
            return (
              <g key={marker.zoneId} transform={`translate(${x} ${y})`}>
                <circle r={17 * px} fill="none" stroke="var(--color-primary)" strokeWidth={1.6} vectorEffect="non-scaling-stroke" className="zone-pulse" />
                <circle r={10.5 * px} fill="var(--color-primary)" stroke="var(--color-background)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={12 * px}
                  fontWeight={700}
                  fill="var(--color-primary-foreground)"
                  style={{ fontFamily: 'var(--font-heading)' }}
                >
                  {marker.rank}
                </text>
              </g>
            );
          })}
        </g>
      </motion.svg>
    </div>
  );
}

export const ZoneMap = memo(ZoneMapImpl);
