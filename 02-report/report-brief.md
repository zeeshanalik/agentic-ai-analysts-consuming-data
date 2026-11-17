# Report brief: `NYC Taxi Operations`

The brief for the lab report. It answers the planning questions of the `powerbi-report-cli` skill. Names in this file are **pinned**.

## Item

| Property | Value |
|---|---|
| Report name | `NYC Taxi Operations` |
| Workspace | from `lab.env` (`FABRIC_WORKSPACE`) |
| Data | live connection to the semantic model `NYC Taxi Analytics` in the same workspace (no local model copy) |
| Audience | dispatch and operations managers of a NYC yellow-cab fleet, reading on a laptop |
| Tone | clean executive dashboard, light background, one accent colour (taxi yellow `#F7B500`) with dark grey text |

## Page 1: `Overview` (required)

Answers: how big is the business, when is demand highest, where is the money, and how much comes from apps?

| Visual | Fields (pinned model names) |
|---|---|
| Title text | "NYC Taxi Operations, Q3 2026" with subtitle "Yellow cab trips, 1 Jul to 30 Sep 2026" |
| 5 KPI cards | `Trips`, `Revenue`, `Avg Revenue per Trip`, `Tip %`, `App Booking %` |
| Line chart | `Revenue` by `Date[Date]` |
| Heatmap matrix | `Trips` by `Date[Day of Week Short]` (rows) and `Hour[Hour Label]` (columns), background colour scale |
| Bar chart | top 10 `Pickup Zone[Zone]` by `Revenue` |
| Bar or donut chart | `Trips` by `Booking Channel[Booking Channel]` |
| Slicers | `Date[Month Name]`, `Pickup Zone[Borough]`, `Booking Channel[Booking Type]` |

All visuals cross-filter each other. Slicers sit in one row under the title.

## Page 2: `Zones` (stretch, take-home)

A table of `Pickup Zone[Borough]` and `Pickup Zone[Zone]` with `Trips`, `Revenue`, `Avg Revenue per Trip`, `Revenue per Hour`, `Tip %` and `App Booking %`, sorted by `Revenue`, with data bars on `Revenue` and a colour scale on `Revenue per Hour`. A `Pickup Zone[Borough]` slicer on the side.

## Done when

The report is published to the workspace under the pinned name, bound to `NYC Taxi Analytics`, every visual renders data (no errors or blank visuals), and a service screenshot of `Overview` has been reviewed.
