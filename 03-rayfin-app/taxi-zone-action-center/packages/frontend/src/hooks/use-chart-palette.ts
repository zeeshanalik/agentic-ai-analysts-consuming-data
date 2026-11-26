import { useEffect, useState } from 'react';

import type { MapPalette } from '@/components/city/map-paint';
import { readCssColor } from '@/lib/color';

export interface ChartPalette extends MapPalette {
  primary: string;
  foreground: string;
  muted: string;
  border: string;
  card: string;
}

function read(): ChartPalette {
  return {
    ramp: [
      readCssColor('--map-0', '#1b2430'),
      readCssColor('--map-1', '#7a5a00'),
      readCssColor('--map-2', '#f7b500'),
      readCssColor('--map-3', '#fff1c2'),
    ],
    empty: readCssColor('--map-empty', '#111821'),
    negative: readCssColor('--color-negative', '#ff5d5d'),
    positive: readCssColor('--color-positive', '#3ddc97'),
    primary: readCssColor('--color-primary', '#f7b500'),
    foreground: readCssColor('--color-foreground', '#e8edf2'),
    muted: readCssColor('--color-muted-foreground', '#8b98a9'),
    border: readCssColor('--color-border', '#253041'),
    card: readCssColor('--color-card', '#121821'),
  };
}

/**
 * Data-visualisation colours resolved from the theme tokens in global.css. SVG fills
 * and Vega scales need concrete colours, so this re-reads them whenever the theme
 * class on <html> changes.
 */
export function useChartPalette() {
  const [palette, setPalette] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setPalette(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-appearance'] });
    return () => observer.disconnect();
  }, []);
  return palette;
}
