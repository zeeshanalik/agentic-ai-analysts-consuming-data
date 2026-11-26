import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';

import topoText from '@/assets/taxi-zones.topo.json?raw';

export interface ZoneShape {
  id: number;
  zone: string;
  borough: string;
  /** SVG path in map units. */
  d: string;
  /** Label anchor: centroid of the largest polygon. */
  cx: number;
  cy: number;
  bbox: [number, number, number, number];
  area: number;
}

export interface BoroughLabel {
  name: string;
  x: number;
  y: number;
  bbox: [number, number, number, number];
}

export interface ZoneGeometry {
  width: number;
  height: number;
  zones: ZoneShape[];
  byId: Map<number, ZoneShape>;
  boroughs: BoroughLabel[];
}

interface ZoneProperties {
  LocationID: number;
  zone: string;
  borough: string;
}

export const MAP_WIDTH = 1000;

type Point = [number, number];

function ringArea(ring: Point[]) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return sum / 2;
}

function ringCentroid(ring: Point[]): Point {
  let x = 0;
  let y = 0;
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    sum += cross;
    x += (ring[j][0] + ring[i][0]) * cross;
    y += (ring[j][1] + ring[i][1]) * cross;
  }
  if (Math.abs(sum) < 1e-9) return ring[0] ?? [0, 0];
  return [x / (3 * sum), y / (3 * sum)];
}

const round = (value: number) => Math.round(value * 10) / 10;

function pathFor(polygons: Point[][][]) {
  let d = '';
  for (const polygon of polygons) {
    for (const ring of polygon) {
      ring.forEach(([x, y], index) => {
        d += `${index === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`;
      });
      d += 'Z';
    }
  }
  return d;
}

/**
 * Decodes the bundled TLC taxi-zone TopoJSON and projects it to SVG map units.
 * NYC is small enough for an equirectangular projection scaled by cos(latitude),
 * which is visually indistinguishable from Mercator at this extent.
 */
export function buildZoneGeometry(topology: Topology): ZoneGeometry {
  const object = topology.objects.zones as GeometryCollection<ZoneProperties>;
  const collection = feature(topology, object);
  const features = collection.features as Feature<Polygon | MultiPolygon, ZoneProperties>[];

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  const polygonsOf = (geometry: Polygon | MultiPolygon): Position[][][] =>
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const item of features) {
    for (const polygon of polygonsOf(item.geometry)) {
      for (const ring of polygon) {
        for (const [lon, lat] of ring) {
          minLon = Math.min(minLon, lon);
          maxLon = Math.max(maxLon, lon);
          minLat = Math.min(minLat, lat);
          maxLat = Math.max(maxLat, lat);
        }
      }
    }
  }

  const kx = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const scale = MAP_WIDTH / ((maxLon - minLon) * kx);
  const height = Math.round((maxLat - minLat) * scale);
  const project = ([lon, lat]: Position): Point => [(lon - minLon) * kx * scale, (maxLat - lat) * scale];

  const zones: ZoneShape[] = features.map((item) => {
    const polygons = polygonsOf(item.geometry).map((polygon) => polygon.map((ring) => ring.map(project)));
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let largest = polygons[0];
    let largestArea = -1;
    let area = 0;
    for (const polygon of polygons) {
      const outer = Math.abs(ringArea(polygon[0]));
      area += outer;
      if (outer > largestArea) {
        largestArea = outer;
        largest = polygon;
      }
      for (const [x, y] of polygon[0]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
    const [cx, cy] = ringCentroid(largest[0]);
    return {
      id: item.properties.LocationID,
      zone: item.properties.zone,
      borough: item.properties.borough,
      d: pathFor(polygons),
      cx,
      cy,
      bbox: [x0, y0, x1, y1],
      area,
    };
  });

  const boroughs = new Map<string, { x: number; y: number; weight: number; bbox: [number, number, number, number] }>();
  for (const zone of zones) {
    const entry = boroughs.get(zone.borough) ?? { x: 0, y: 0, weight: 0, bbox: [Infinity, Infinity, -Infinity, -Infinity] };
    entry.x += zone.cx * zone.area;
    entry.y += zone.cy * zone.area;
    entry.weight += zone.area;
    entry.bbox = [
      Math.min(entry.bbox[0], zone.bbox[0]),
      Math.min(entry.bbox[1], zone.bbox[1]),
      Math.max(entry.bbox[2], zone.bbox[2]),
      Math.max(entry.bbox[3], zone.bbox[3]),
    ];
    boroughs.set(zone.borough, entry);
  }

  return {
    width: MAP_WIDTH,
    height,
    zones,
    byId: new Map(zones.map((zone) => [zone.id, zone])),
    boroughs: [...boroughs].map(([name, entry]) => ({
      name,
      x: entry.x / entry.weight,
      y: entry.y / entry.weight,
      bbox: entry.bbox,
    })),
  };
}

let cached: ZoneGeometry | undefined;

export function zoneGeometry(): ZoneGeometry {
  cached ??= buildZoneGeometry(JSON.parse(topoText) as Topology);
  return cached;
}

/** Every zone that has a shape, for pickers that must work without the model. */
export function zoneDirectory() {
  return zoneGeometry().zones.map(({ id, zone, borough }) => ({ id, zone, borough }));
}
