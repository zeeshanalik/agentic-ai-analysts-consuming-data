import type { Legend } from '@/components/city/map-paint';
import { gradientCss } from '@/lib/color';
import { cn } from '@/lib/utils';

export function MapLegend({ legend, className }: { legend: Legend; className?: string }) {
  return (
    <div className={cn('w-64', className)}>
      <div
        className="h-200 rounded-full border border-border"
        style={{ background: gradientCss(legend.stops, legend.positions) }}
        aria-hidden="true"
      />
      <div className="num mt-150 flex justify-between text-200 font-medium text-foreground">
        <span>{legend.labels[0]}</span>
        <span>{legend.labels[1]}</span>
        <span>{legend.labels[2]}</span>
      </div>
      <p className="mt-100 text-200 text-muted-foreground">{legend.note}</p>
    </div>
  );
}
