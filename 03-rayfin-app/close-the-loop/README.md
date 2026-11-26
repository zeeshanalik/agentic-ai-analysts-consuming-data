# Close the loop: targets from the app in Power BI

The `Taxi Zone Action Center` app writes monthly revenue targets to its own SQL database in Fabric. Fabric replicates that database to OneLake as Delta tables, so Power BI can show every target next to the zone's actual revenue without a pipeline, an export or a copy. This folder wires that up in the presenter's workspace and publishes a small report, `NYC Taxi Targets`.

```text
Taxi Zone Action Center (app) ──save target──► SQL database in Fabric: dbo.ZoneTargets
        ──automatic replication──► OneLake: Taxi Zone Action Center/Tables/dbo/ZoneTargets (Delta)
        ──OneLake shortcut──► TaxiLakehouse/Tables/dbo/zone_target
        ──Direct Lake──► NYC Taxi Analytics: table 'Zone Target' and the Targets measures
        ──live connection──► report NYC Taxi Targets
```

## What the script does

`close-the-loop.sh` (Windows: `close-the-loop.ps1`) works on the workspace in the repository's `lab.env`:

1. **Shortcut.** Finds the SQL database of the app by its item name `Taxi Zone Action Center`, finds its replicated table `Tables/dbo/ZoneTargets` and creates the OneLake shortcut `TaxiLakehouse/Tables/dbo/zone_target` to it. If the app was redeployed with a new database, the shortcut is re-pointed.
2. **Model.** Adds the table `Zone Target` and four measures to the deployed `NYC Taxi Analytics` model (export, patch the TMDL, import, refresh) and proves that the existing totals are unchanged (Trips 10,146,220; Revenue $312,536,305). Only the copy in that workspace changes; the reference model in `01-semantic-model/reference/` stays as it is.
3. **Report.** Publishes `NYC Taxi Targets` from `report/`, bound live to the model, with the pinned theme of the `NYC Taxi Operations` report, validated with `powerbi-report-author validate`, and prints its link.

Every step first reads what is deployed and only changes what is missing or different, so a second run changes nothing.

## Run it

Prerequisites: `lab.env` points at the presenter workspace, the model is deployed (`./scripts/catchup-semantic-model.sh`), the app is deployed (`./03-rayfin-app/deploy.sh`), `az` and `fab` are signed in to the lab tenant, Python 3.10 or later. `powerbi-report-author` is optional (used to validate the report before publishing).

```bash
./03-rayfin-app/close-the-loop/close-the-loop.sh              # Windows: ./03-rayfin-app/close-the-loop/close-the-loop.ps1
./03-rayfin-app/close-the-loop/close-the-loop.sh --refresh    # also reframe the model now (shows targets saved a moment ago)
./03-rayfin-app/close-the-loop/close-the-loop.sh --force      # re-apply model and report even when they look up to date
```

The first run takes about 5 to 7 minutes on an F2 (exporting and importing the model definition is the slow part); a re-run that finds everything in place takes about 30 seconds.

Run it again after `./scripts/catchup-semantic-model.sh`, because the catch-up imports the reference model and drops the additions.

## During the demo

1. Before the session: run the script once (it prints the report link) and open `NYC Taxi Targets` in a browser tab next to the app. With no targets yet, the card shows 0 and the table is empty.
2. In the app, open a zone (for example JFK Airport), set a target and save it. Pick **September 2026** (or July or August) as the target month: the form defaults to the month after the selected one, and the planning month October 2026 has no trips yet, so it shows the target without actual revenue and without a gap.
3. Tell the room what happens now: the app wrote one row to its SQL database, Fabric replicates it to OneLake, the lakehouse sees it through a shortcut and the semantic model picks it up by itself.
4. After about 30 seconds, click **Refresh** in the report's action bar (top right). The target appears with the zone's actual revenue in that month and the gap, red when the zone is below target; `Targets Set` counts up.
5. If it is not there after 90 seconds, run `./03-rayfin-app/close-the-loop/close-the-loop.sh --refresh` (reframes the model in about 15 seconds) and click Refresh again.

Keep the F2 quiet before the session. The app's SQL database, its 5-second live polling, the app's model queries and Power BI all share 2 capacity units: while this was built, an afternoon of app testing and model deployments throttled the capacity for about two hours ("your organization's Fabric compute capacity has exceeded its limits"), and while it is throttled no query works, not even this one.

## Measured latency

Presenter workspace on F2, 26 November 2026. `measure-latency.py` upserted a target for JFK Airport, 2026-09, $12,500,000 with T-SQL (the same upsert on `target_key` that the app does), polled the Delta log and the model every 5 seconds, then deleted the row again. Three rounds, six changes:

| Change | SQL commit (UTC) | SQL commit to OneLake Delta commit | SQL commit to visible in the model (DAX) |
|---|---|---|---|
| insert | 15:24:28 | 30 s | 57 s (first query after the capacity recovered) |
| delete | 15:25:53 | 20 s | 28 s |
| insert | 15:27:26 | 17 s | 29 s |
| delete | 15:27:59 | 13 s | 29 s |
| insert | 15:28:47 | 25 s | 33 s |
| delete | 15:29:49 | 23 s | 28 s |

- **Write to OneLake:** 13 to 30 seconds (median 22 s), timed from the Delta commit file of `TaxiLakehouse/Tables/dbo/zone_target`.
- **Write to model:** 28 to 57 seconds (median 29 s), 5 to 27 seconds after the Delta commit, with 5-second polling.
- **Automatic updates are on** ("Keep your Direct Lake data up to date", the default): every change reached the model without a refresh call, and the refresh history shows no refresh during the test (automatic reframes are not listed there). So no reframe is needed for the demo; `--refresh` is only the fallback.

Measure it yourself (repository root; restores the data afterwards, and leaves the row alone if someone saved the same zone and month in the meantime):

```bash
uv run 03-rayfin-app/close-the-loop/measure-latency.py            # --reframe: also reframe as soon as the Delta log changes
```

It needs the Microsoft ODBC Driver 18 for SQL Server. On macOS with Homebrew's OpenSSL 4 as default, prefix it with `DYLD_LIBRARY_PATH=/opt/homebrew/opt/openssl@3/lib`.

## What it adds to the model

All in the deployed `NYC Taxi Analytics` of the `lab.env` workspace; no relationships, so every existing table, column, measure and relationship stays as it was.

- **Table `Zone Target`** ([model/Zone Target.tmdl](model/Zone%20Target.tmdl)): Direct Lake partition on `dbo.zone_target`, same expression as the other tables. Visible columns `Zone`, `Borough`, `Month`, `Target Revenue`, `Set By`, `Set At`; hidden `Zone ID`, `Target ID`, `Target Key`, `Note`, `Set By ID`.
- **Measures on `Trip`, display folder `Targets`** ([model/Trip.targets.tmdl](model/Trip.targets.tmdl)). They live on `Trip` like every other measure of the model, and because a measure cannot have the same name as a column of its own table (`'Zone Target'[Target Revenue]`).

| Measure | Definition | Format |
|---|---|---|
| `Target Revenue` | `SUM('Zone Target'[Target Revenue])` | `$#,0` |
| `Revenue in Target Month` | `[Revenue]` for each target's zone and month, with `TREATAS(VALUES('Zone Target'[Zone ID]), 'Pickup Zone'[Zone ID])` and `TREATAS(VALUES('Zone Target'[Month]), 'Date'[Year Month])`, added up per target (`SUMX` over zone and month), so totals are right too | `$#,0` |
| `Gap to Target` | `[Revenue in Target Month] - [Target Revenue]` per target; blank for a target in a month without trips (the planning month `2026-10`) instead of a misleading shortfall | `+$#,0;-$#,0;$0` |
| `Targets Set` | `COALESCE(COUNTROWS('Zone Target'), 0)`, so the card shows 0 before the first save | `#,0` |

## The report

`NYC Taxi Targets` ([report/](report/)): one 1920 x 1080 page (fit to page) with the title "Targets from the Action Center", the subtitle "Saved in the Taxi Zone Action Center app, live from its SQL database", a `Targets Set` card and a table with Zone, Borough, Month, Target Revenue, Revenue in Target Month and Gap to Target, sorted by Month then Zone, with negative gaps in red (`#C4262E`, AA contrast on white). It registers the pinned theme `02-report/theme/NYCTaxiOperations-7c3e91b2.json`; `definition.pbir` holds `{{WORKSPACE_NAME}}` and `{{SEMANTIC_MODEL_ID}}`, filled in at publish time like `02-report/reference`.

## Files

| File | Purpose |
|---|---|
| `close-the-loop.sh`, `close-the-loop.ps1` | The re-runnable setup (bash and PowerShell) |
| `close_the_loop.py` | Helper used by both scripts: model check and TMDL patch, refresh, DAX checks, report rendering and comparison (standard library only) |
| `model/` | The TMDL that is added to the deployed model |
| `report/NYC Taxi Targets.Report/` | PBIR template of the report |
| `measure-latency.py` | Measures write to OneLake and write to model latency with a test target, then restores the data |
