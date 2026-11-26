import { Search } from 'lucide-react';
import { useId, useMemo, useState, type KeyboardEvent } from 'react';

import { cn } from '@/lib/utils';

export interface SearchableZone {
  zoneId: number;
  zone: string;
  borough: string;
}

/** Keyboard route to every zone on the map: type, arrow, Enter. */
export function ZoneSearch({
  zones,
  onPick,
  className,
  placeholder = 'Find a zone',
}: {
  zones: readonly SearchableZone[];
  onPick: (zoneId: number) => void;
  className?: string;
  placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const matches = useMemo(() => {
    const query = text.trim().toLowerCase();
    if (!query) return [];
    return zones
      .filter((zone) => zone.zone.toLowerCase().includes(query) || zone.borough.toLowerCase().startsWith(query))
      .sort((a, b) => Number(!a.zone.toLowerCase().startsWith(query)) - Number(!b.zone.toLowerCase().startsWith(query)) || a.zone.localeCompare(b.zone))
      .slice(0, 8);
  }, [text, zones]);

  function pick(zoneId: number) {
    onPick(zoneId);
    setText('');
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive((value) => Math.min(value + 1, matches.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((value) => Math.max(value - 1, 0));
    } else if (event.key === 'Enter' && matches[active]) {
      event.preventDefault();
      pick(matches[active].zoneId);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  const showList = open && matches.length > 0;
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-300 z-10 icon-size-200 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        role="combobox"
        aria-label="Find a zone"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList ? `${id}-${active}` : undefined}
        className="field bg-card/90 pl-1000 backdrop-blur"
        placeholder={placeholder}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
      />
      {showList ? (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-30 mt-100 overflow-hidden rounded-lg border border-border bg-popover py-100 shadow-[0_12px_32px_rgb(0_0_0/0.35)]">
          {matches.map((zone, index) => (
            <li
              key={zone.zoneId}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(zone.zoneId);
              }}
              onMouseEnter={() => setActive(index)}
              className={cn('flex cursor-pointer items-baseline justify-between gap-300 px-300 py-200 text-300', index === active && 'bg-accent')}
            >
              <span className="truncate font-medium">{zone.zone}</span>
              <span className="shrink-0 text-200 text-muted-foreground">{zone.borough}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
