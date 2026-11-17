# App brief: `Taxi Zone Action Center`

A Fabric app (Rayfin) that turns the analyst's insight into action. Operations managers see each pickup zone's performance **live from the semantic model**, set a monthly revenue target per zone, and log actions the team follows up. Targets and actions are **written back** to the app's own SQL database in Fabric: the answer to "why can't Power BI write back?".

## Sources

| Need | Source |
|---|---|
| Zone performance (read) | semantic model `NYC Taxi Analytics` in the workspace from `lab.env` (`FABRIC_WORKSPACE_ID`, two folders up from the app), connector alias `taxiModel`, operation `executeQuery`, delegated auth |
| Targets and actions (write) | app-owned records in the app's SQL database (data-modeling pack) |

Use the pinned model names from `01-semantic-model/model-spec.md`: `'Pickup Zone'[Borough]`, `'Pickup Zone'[Zone]`, `'Date'[Year Month]`, and the measures `[Trips]`, `[Revenue]`, `[Avg Revenue per Trip]`, `[Revenue per Hour]`, `[Tip %]`, `[App Booking %]`. The model holds July, August and September 2026 (`Year Month` values `2026-07`, `2026-08`, `2026-09`).

## App-owned records

`ZoneTarget`: one revenue target per zone and month.

| Field | Type | Notes |
|---|---|---|
| `zone` | text, 100 | pickup zone name from the model |
| `borough` | text, 40 | |
| `month` | text, 7 | `YYYY-MM`; the model months plus `2026-10` for planning |
| `target_revenue` | number | USD |
| `note` | text, 400, optional | |
| `set_by`, `set_by_id`, `set_at` | text 200, text 400, date | from the signed-in user |

`ZoneAction`: an action planned for a zone.

| Field | Type | Notes |
|---|---|---|
| `zone`, `borough` | text 100, text 40 | |
| `title` | text, 120 | |
| `action_type` | one of `Add cabs`, `Driver incentive`, `Promotion`, `Pricing review`, `Data check` | |
| `owner` | text, 120 | |
| `due_date` | date | |
| `status` | one of `Planned`, `In progress`, `Done` | |
| `note` | text, 400, optional | |
| `created_by`, `created_by_id`, `created_at` | text 200, text 400, date | from the signed-in user |

Every signed-in user can create, read and update both records (a lab simplification). Attribute writes to the signed-in user, never to a typed-in name.

## Screens

One desktop page, light theme, taxi yellow `#F7B500` accent with dark grey text, matching the `NYC Taxi Operations` report.

1. **Header**: "Taxi Zone Action Center", subtitle "Live from NYC Taxi Analytics", signed-in user.
2. **Filters**: month (from the model), borough (from the model, "All" by default).
3. **KPI strip** for the selected month and borough: Trips, Revenue, Avg Revenue per Trip, Tip %.
4. **Zone table**: Zone, Borough, Trips, Revenue, Revenue per Hour, Tip %, App Booking %, Target (from `ZoneTarget` for the selected month) and Gap (Revenue minus Target, red when negative). Sorted by Revenue, searchable, top 50 zones.
5. **Zone panel** (opens on row click): the zone's KPIs, a "Set target" form (month and amount, upsert per zone and month) and the zone's actions with an "Add action" form and status changes.
6. **Action board** tab: all actions in three columns by status, filterable by owner.

Saved targets and actions appear immediately, without reloading the model data.

## Done when

- `npm run build`, `npm run typecheck` and `npm run lint` pass.
- The app is deployed with `rayfin up` to the workspace from `lab.env`.
- In the deployed app, the zone table shows live model numbers (September Manhattan revenue is about $89.0M in total across its zones), and a target and an action can be saved, reloaded and seen in the app's SQL database.
