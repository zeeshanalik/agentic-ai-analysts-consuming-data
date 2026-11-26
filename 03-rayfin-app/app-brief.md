# App brief: `Taxi Zone Action Center`

A Fabric app (Rayfin) that turns the analyst's insight into action. Operations managers see every pickup zone **live from the semantic model** on a map of New York, watch demand move day by day, set monthly revenue targets and plan actions. Targets and actions are **written back** to the app's own SQL database in Fabric, and the targets flow on into Power BI: the answer to "why can't Power BI write back?".

The presenter demos the app to a room of customers while their reports build, so it has to make an impression in the first five seconds and tell the data's story without explanation. Participants can join from their laptop or phone and add actions that appear live on the presenter's screen.

## Sources

| Need | Source |
|---|---|
| Zone performance (read) | semantic model `NYC Taxi Analytics` in the workspace from `lab.env` (`FABRIC_WORKSPACE_ID`, two folders up from the app), connector alias `taximodel`, operation `executeQuery`, delegated auth |
| Targets and actions (write) | app-owned records in the app's SQL database (data-modeling pack) |
| Zone shapes (map) | NYC TLC taxi zones, bundled with the app at build time (see "Map data") |

Pinned model names (from `01-semantic-model/model-spec.md`):

- `'Pickup Zone'[Zone ID]` (TLC `LocationID`, 1 to 265; 264 and 265 are unknown zones without a shape), `'Pickup Zone'[Zone]`, `'Pickup Zone'[Borough]`, `'Pickup Zone'[Is Airport]`.
- `'Date'[Date]`, `'Date'[Year Month]` (`2026-07`, `2026-08`, `2026-09`), `'Date'[Day of Week Short]`, `'Hour'[Hour]`, `'Hour'[Hour Label]`.
- Measures `[Trips]`, `[Revenue]`, `[Avg Revenue per Trip]`, `[Revenue per Hour]`, `[Tip %]`, `[App Booking %]`, `[Revenue MoM %]`.

Zone names are not unique (for example two zones are called `Corona`): key everything on `Zone ID`.

## App-owned records

`ZoneTarget`: one revenue target per zone and month. Saving again for the same zone and month updates the row (upsert on `target_key` = `<zone_id>|<month>`).

| Field | Type | Notes |
|---|---|---|
| `target_key` | text, 200, unique | `<zone_id>|<month>` |
| `zone_id` | integer | `'Pickup Zone'[Zone ID]` |
| `zone`, `borough` | text 100, text 40 | display names from the model |
| `month` | text, 7 | `YYYY-MM`; the model months plus `2026-10` for planning |
| `target_revenue` | number | USD |
| `note` | text, 400, optional | |
| `set_by`, `set_by_id`, `set_at` | text 200, text 400, date | from the signed-in user |

`ZoneAction`: an action planned for a zone.

| Field | Type | Notes |
|---|---|---|
| `zone_id` | integer | |
| `zone`, `borough` | text 100, text 40 | |
| `title` | text, 120 | |
| `action_type` | one of `Add cabs`, `Driver incentive`, `Promotion`, `Pricing review`, `Data check` | |
| `priority` | one of `High`, `Medium`, `Low` | default `Medium` |
| `owner` | text, 120 | defaults to the signed-in user's name |
| `due_date` | date | |
| `status` | one of `Planned`, `In progress`, `Done` | |
| `note` | text, 400, optional | |
| `created_by`, `created_by_id`, `created_at` | text 200, text 400, date | from the signed-in user |

Every signed-in user can create, read and update both records (a lab simplification). Attribute writes to the signed-in user, never to a typed-in name.

## Look and feel

- **Tone:** "NYC at night": a dark, cinematic control room. Signature detail: the city map glowing taxi yellow where the money is.
- **Dark theme by default**, light theme on the toggle. Palette: background `#0B0F14`, surfaces `#121821` and `#18202B`, hairlines `#253041`, text `#E8EDF2`, muted text `#8B98A9`, accent taxi yellow `#F7B500` (same as the `NYC Taxi Operations` report), positive `#3DDC97`, negative `#FF5D5D`. The map uses a sequential scale from `#1B2430` through `#7A5A00` to `#F7B500` and `#FFF1C2`.
- Big tabular numerals for metrics, generous spacing, rounded 12 px surfaces, subtle borders instead of shadows.
- **Motion with purpose:** KPI values count up when they change, the zone panel slides in, new actions animate into the board. Respect `prefers-reduced-motion`.
- Loading skeletons instead of spinners; friendly empty states; no layout jumps.
- Accessibility: WCAG AA contrast in both themes, visible focus rings, every map interaction also reachable from the zone list.

## Screens

Desktop first (1440 x 900 and 1920 x 1080 projector), plus a phone layout for the join page.

1. **Header:** app name, a "Live from NYC Taxi Analytics" pill with a pulsing dot, month selector (model months), borough filter ("All" by default), theme toggle, signed-in user's initials. Tabs: **City**, **Action board**, **Zones table**.
2. **City (default tab):**
   - **Map** (about two thirds of the width): all taxi zones coloured by the selected metric for the selected month: `Revenue per Hour` (default), `Revenue`, `Trips` or `Gap to target`. Legend with the scale. Hover shows a tooltip card (zone, borough, the four metrics, target and gap when set). Click opens the zone panel. Airports get a small plane marker. Zones outside the borough filter are dimmed, not hidden.
   - **Right rail:** four KPI tiles for the month and borough (Trips, Revenue, Avg Revenue per Trip, Tip %) with the change against the previous month as a coloured chip; "Biggest movers" (top five zones by revenue change against the previous month); "Below target" (zones whose revenue is under their target, with the gap).
   - **Time-lapse bar** under the map: play and pause, a day slider from 1 July to 30 September 2026, and speed (1x, 2x, 4x). While it plays, the map switches to "demand heat": each zone's trips that day divided by its own daily average for the quarter, so unusual days glow. A callout shows the date and the three zones with the highest heat that day (for example Flushing Meadows-Corona Park during the US Open, 30 August to 13 September). Load the daily data lazily on first play with one query (zones by day, about 25,000 rows) and cache it.
3. **Zone panel** (slides in from the right over the map; also opens from the board and the table):
   - Zone name, borough, airport badge; KPI cards with the difference against the borough average.
   - Daily trips from July to September as an area sparkline, with the selected month highlighted.
   - "When demand happens": an hour by weekday heatmap (7 x 24) for the selected month.
   - **Set target:** a slider from 50% to 150% of the zone's revenue in the selected month (snapping to $10,000), a number field, the live gap ("$190,709 below the current month"), month (default: the month after the selected one, up to `2026-10`), note, Save.
   - **Plan an action:** template chips (`Add cabs`, `Driver incentive`, `Promotion`, `Pricing review`, `Data check`) that prefill a sensible title for the zone, owner (default the signed-in user), due date, priority, note, Save. Below it, the zone's actions with their status.
4. **Action board:** three columns (`Planned`, `In progress`, `Done`) with counts. Drag a card to another column to change its status (written back immediately, optimistic update with rollback on error); a status menu on each card does the same with the keyboard. Cards show the zone chip, title, action type, priority, owner initials, due date (red when overdue) and who created it. Filter by owner and borough. A "From the room" counter shows how many actions people other than the signed-in user created today.
5. **Zones table:** the accessible, precise view: Zone, Borough, Trips, Revenue, Revenue per Hour, Tip %, App Booking %, Target and Gap (red when negative); sortable, searchable, all zones with trips in the selected month.
6. **Join page** (`/join`, phone friendly): "Join the Action Center". Search or pick a zone (top 30 zones by revenue first), pick an action template, optional note, Add. Shows a confirmation and the room's running count. Owner and attribution come from the signed-in user.

**Live:** the board, the zone panel's action list and the targets refresh every 5 seconds while the page is visible, so actions added from other devices appear without reloading. Model data does not need polling.

## Map data

- Source: NYC TLC taxi zones shapefile, `https://d37ci6vzurychx.cloudfront.net/misc/taxi_zones.zip` (NYC Open Data, public).
- Convert once at development time (for example with `mapshaper`): reproject to WGS84, simplify, keep `LocationID`, `zone` and `borough`, write TopoJSON to `packages/frontend/src/assets/taxi-zones.topo.json` (at most 300 KB). Commit the file and a `scripts/build-zone-map` note with the exact command, so the app never calls a map service, tile server or CDN at runtime.
- Draw the map with the visuals pack (Vega-Lite `geoshape`) if it supports it cleanly; otherwise as plain SVG with a small projection helper. Use the same approach for the sparkline and heatmap.

## Done when

- `npm run build`, `npm run typecheck`, `npm run lint` and the tests pass.
- The app is deployed with `rayfin up` as `Taxi Zone Action Center` to the workspace from `lab.env`.
- In the deployed app:
  - the City tab shows live model numbers: JFK Airport's September revenue is $11,691,699, and the September Manhattan zones add up to about $89.0M;
  - the time-lapse lights up Flushing Meadows-Corona Park between 30 August and 13 September;
  - a target can be saved, saved again for the same zone and month (one row, updated), and reloaded;
  - an action can be created, dragged to `In progress`, and is still there after a reload;
  - an action inserted from another session appears on the board within 10 seconds without a reload;
  - the join page works at a 390 x 844 viewport.
- Screenshots in `03-rayfin-app/screenshots/` (1440 x 900, dark theme unless stated): `city-map.png`, `time-lapse-us-open.png`, `zone-panel.png`, `action-board.png`, `join-phone.png` (390 x 844), `city-map-light.png`.
