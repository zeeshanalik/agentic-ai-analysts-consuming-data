# Taxi Zone Action Center (Rayfin)

A Fabric app that turns the analyst's insight into action. Operations managers see every NYC pickup zone **live from the `NYC Taxi Analytics` semantic model** on a map of the city, replay the quarter day by day, set monthly revenue targets and plan actions. Targets and actions are **written back** to the app's own SQL database in Fabric: the answer to "why can't Power BI write back?".

The presenter demos the app while the room builds its reports. People in the room can join from their own laptop or phone at `/join` and add actions that appear on the presenter's screen within seconds.

![City map: every taxi zone coloured by revenue per hour, live from the semantic model](screenshots/city-map.png)

| Time-lapse: the US Open lights up Flushing Meadows | Zone panel: compare, set a target, plan an action |
|---|---|
| ![Time-lapse on 31 August 2026](screenshots/time-lapse-us-open.png) | ![Zone panel for Flushing Meadows-Corona Park](screenshots/zone-panel.png) |

| Action board: drag cards, live from the room | Join page on a phone | Light theme |
|---|---|---|
| ![Action board](screenshots/action-board.png) | ![Join page at 390 x 844](screenshots/join-phone.png) | ![City map in the light theme](screenshots/city-map-light.png) |

## What the app shows

| Screen | What you see |
|---|---|
| **City** (default) | All 263 taxi zones coloured by revenue per hour, revenue, trips or gap to target for the chosen month, with airports marked and the top three zones numbered. Zones outside the borough filter dim and the map zooms to the borough. The right rail shows the month's trips, revenue, average revenue per trip and tip % with the change against the previous month, the five biggest movers and the zones below their target. |
| **Time-lapse** | Play 1 July to 30 September 2026 at 1x, 2x or 4x. The map switches to *demand heat*: each zone's trips that day divided by its own average day, so unusual days glow. The US Open (30 August to 13 September) turns Flushing Meadows-Corona Park white hot (7.8x a usual day on 31 August). The strip above the slider shows how unusual each day was (its highest zone heat), so the US Open stands out before you press play. |
| **Zone panel** | Opens from the map, the lists, the board, the table or *Find a zone*. KPIs against the borough average, daily trips for the quarter, an hour by weekday heatmap, a target slider (50% to 150% of the month, snapping to $10,000) and action templates. |
| **Action board** | Planned, In progress and Done. Drag a card or use its status menu; the change is saved at once (optimistic, rolled back if the save fails). Filter by owner and borough. *From the room* counts the actions other people added today. |
| **Zones table** | Every zone with trips in the month: trips, revenue, revenue per hour, tip %, app booking %, target and gap. Sortable and searchable. |
| **Join** (`/join`) | A phone page: pick a zone (top 30 by revenue first, or search), pick an action, add a note, done. Owner and attribution come from the signed-in user. |

Targets, actions and the board refresh every 5 seconds while the page is visible, so actions from other devices appear without a reload. Phones on `/join` only refresh the room's count, every 30 seconds, to keep the load on the capacity low. Model data is read once per page and the daily data once, on the first time-lapse play.

## How it works

```text
                         read: DAX via connector "taximodel"
NYC Taxi Analytics  ───────────────────────────────────────────►  Taxi Zone Action Center
(semantic model)         delegated: runs as the signed-in user    (React app hosted by Fabric)
                                                                          │  write: Rayfin data API (GraphQL)
TLC taxi zone shapes ──── bundled at build time (TopoJSON) ──────────────►│  as the signed-in user
                                                                          ▼
                                                                  SQL database in Fabric
                                                                  ZoneTarget, ZoneAction
```

- **Reads** go through the Rayfin semantic model connector `taximodel` (`executeQuery`, delegated auth). Each query runs with the signed-in user's own permissions on the model, so row-level security and access rules still apply. Five DAX queries cover the app: zones by month, borough and city totals by month (`ROLLUPADDISSUBTOTAL`), daily trips per zone for the time-lapse (about 22,000 rows, loaded once), and per-zone hours and days for the panel.
- **Writes** go to the app's own SQL database through the typed Rayfin data client. `ZoneTarget` is upserted on `target_key` = `<zone_id>|<month>` (a unique column), so saving the same zone and month twice updates one row, even if two people save at the same moment. Every write is stamped with the signed-in user's email and id, never a typed-in name.
- **The map** is plain SVG drawn from the TLC taxi zones shapefile, converted once with `scripts/build-zone-map.sh` (mapshaper) into `packages/frontend/src/assets/taxi-zones.topo.json` (216 KB). The app calls no map service, tile server, font CDN or other external service at runtime; the fonts are bundled too.
- **Live updates** poll the two tables every 5 seconds while the tab is visible and merge the result with changes still in flight, so a refresh never undoes a card you just moved.
- **Everything loads with the page**: one script and one stylesheet with the fonts inlined, no lazily loaded views. Hosted files are protected by the sign-in session, and when an embedding host makes the app sign in again, file requests after that get HTTP 401. A lazily loaded view would then fail to open.

| Part | Where |
|---|---|
| Services and the `taximodel` connector | `taxi-zone-action-center/rayfin/rayfin.yml` |
| DAX queries | `taxi-zone-action-center/packages/frontend/src/queries/*.dax` |
| Records (TypeScript decorators become SQL tables) | `taxi-zone-action-center/packages/data/src/ZoneTarget.ts`, `ZoneAction.ts` |
| Upsert, demand heat and live board logic (with tests) | `taxi-zone-action-center/packages/frontend/src/lib/targets.ts`, `heat.ts`, `live-store.ts` |
| Screens | `taxi-zone-action-center/packages/frontend/src/components/` |
| Map build note | `taxi-zone-action-center/scripts/build-zone-map.sh` |
| What it had to do | `app-brief.md` |

## Demo it

Before each session, restore the demo targets and actions: in `taxi-zone-action-center`, run `node scripts/demo-data.mjs --reset` (it deletes what the room added last time; add `--dry` to preview).

1. Open the app (from the `Taxi Zone Action Center` item in the presenter workspace, or its own URL). It opens dark on the **City** tab for the latest month.
2. Point at the map and the right rail: live numbers from the semantic model, for example JFK Airport at $11,691,699 in September 2026. Pick *Manhattan* to zoom in: the tiles show the borough's $89.0M.
3. Press **play** on the time-lapse (4x gets to late August in about 10 seconds) and watch Flushing Meadows-Corona Park light up from 30 August: the US Open.
4. Click Flushing Meadows to open the zone panel, set an October target and add an action.
5. Press the **QR code** button in the header and invite the room to `/join`. Switch to the **Action board**: their actions slide in, and you can drag cards to *In progress*.

## Let the room join

The join page is `<app URL>/join` (the QR code button in the header shows it). To use it, each participant needs:

| Need | Why |
|---|---|
| An account in the presenter's Microsoft Entra tenant (a member, or a B2B guest when the tenant setting *Guest users can access Microsoft Fabric* allows it) | Fabric apps sign people in with Fabric single sign-on, and app sharing works within the tenant. |
| **Run and interact** permission on the `Taxi Zone Action Center` item | Opens the app and lets it call the app's data API. Everyone with a workspace role has it by default; for anyone else, open the item in Fabric, select **Share**, add the people or a security group, and keep *Run and interact*. |
| A Fabric (Free) license | Enough to use a Fabric app item in a workspace on Fabric capacity. No Pro license is needed for the app item itself. |

That is all `/join` needs: adding an action writes only to the app's database. Optionally, to rank the zone list by revenue (and to use the City and Zones table views), participants also need **Read and Build** permission on the `NYC Taxi Analytics` semantic model (the **Share** dialog offers it as a related item, because the connector is delegated), the tenant setting *Dataset Execute Queries REST API*, and a Power BI Pro, PPU or trial license because the capacity is smaller than F64. Without that the join page falls back to an A to Z list of all zones bundled with the app, and participants can still add actions.

People who open the link without access see an access request prompt, and the app owner can approve the request from Fabric.

## How it was built

Honestly: by GitHub Copilot, in two passes.

- **v1** (November 2026) was generated from a single prompt in a freshly scaffolded Rayfin project, using the Rayfin agent skills that ship in `.agents/skills`.
- **v2** (this version) was implemented by GitHub Copilot from the v2 [`app-brief.md`](app-brief.md), again with the Rayfin skills (`rayfin`, `app-design`, `visuals`, `analytics`, `data-modeling`, `crud-ui`, `app-validation`, `app-deployment`) and the documentation installed in `node_modules/@microsoft/rayfin-*`. Copilot probed every DAX query with `rayfin connector invoke` before wiring it, deployed with `rayfin up`, verified the brief's "Done when" checks in the deployed app with Playwright (reading the app's SQL tables back with `rayfin connector inspect`), and iterated on the design from its own screenshots.

The main prompt for v2 (condensed):

```text
Implement version 2 of the Taxi Zone Action Center from 03-rayfin-app/app-brief.md in
03-rayfin-app/taxi-zone-action-center. Read the brief fully and follow the Rayfin skills in
.agents/skills. Deploy it with rayfin up as "Taxi Zone Action Center" to the presenter workspace,
verify every "Done when" item in the deployed app, save the screenshots and update the README.
```

## Security notes

- Sign-in is Fabric single sign-on (Microsoft Entra ID). Hosted files are protected (`assetAccess: protected`), so signed-out people see a sign-in page, never app content.
- Model reads are **delegated**: every DAX query runs as the signed-in user, so they only see what the semantic model allows them to see.
- For the workshop, every signed-in user can create, read and update targets and actions (`@authenticated('*')`). Writes are attributed to the signed-in user from the session, not to a typed-in name. Before using a pattern like this in production, tighten the rules, for example with row-level policies on `created_by_id`.
- No secrets, keys or tokens are in the source. The publishable key that Rayfin writes at deploy time is public by design and lives in ignored files.

## Capacity

The app's SQL database is billed as compute while it is online: Microsoft Learn states a minimum of 2 GB memory billed as compute, and the database stays online for 15 minutes after the last request ([SQL database billing](https://learn.microsoft.com/fabric/database/sql/usage-reporting)). The board polls every 5 seconds, so the database stays online while the app is open. On an F2 (2 capacity units, about 0.77 SQL vCores) that alone takes most of the capacity, and together with the semantic model, the report and other workspaces on the same capacity it pushed `fabricf2lab` into throttling while this version was built (20-second delays, then `CapacityLimitExceeded` errors on the app and the model). For the live session, give the presenter workspace an F8 or larger capacity, keep other workspaces off it, and open the app shortly before the demo.

## Try it at home

Participants watch and join in the session; deploying your own copy is optional homework:

```bash
./03-rayfin-app/deploy.sh        # Windows: ./03-rayfin-app/deploy.ps1
```

The script points the `taximodel` connector at the `NYC Taxi Analytics` model in your `lab.env` workspace, signs you in to Rayfin and runs `rayfin up`, which creates the `Taxi Zone Action Center` item with its SQL database and prints the app link. To build your own app the same way:

```bash
npm create @microsoft/rayfin@latest my-app      # choose the default template
cd my-app && copilot                            # then paste your own brief and prompt
```

## Close the loop

Targets saved in the app reach Power BI without a pipeline or an export: Fabric replicates the app's SQL database to OneLake, a shortcut brings `ZoneTargets` into `TaxiLakehouse`, and `NYC Taxi Analytics` can show **Actual vs Target**, with targets maintained in the app instead of in spreadsheets. See [close-the-loop/README.md](close-the-loop/README.md) for the script, the model changes and the `NYC Taxi Targets` report.
