# Model spec: `NYC Taxi Analytics`

The semantic model for the lab. Every name in this file is **pinned**: the report, the Rayfin app and the catch-up scripts depend on it.

## Item

| Property | Value |
|---|---|
| Item name | `NYC Taxi Analytics` (semantic model) |
| Workspace | from `lab.env` (`FABRIC_WORKSPACE`, `FABRIC_WORKSPACE_ID`) |
| Storage mode | Direct Lake on OneLake |
| Source | lakehouse `TaxiLakehouse` (`TAXI_LAKEHOUSE_ID` in `lab.env`), schema `dbo` |

## Tables

| Table | Source table | Role |
|---|---|---|
| `Trip` | `dbo.fact_trip` | fact, one row per completed trip |
| `Date` | `dbo.dim_date` | date dimension, marked as date table on `Date` |
| `Hour` | `dbo.dim_hour` | hour of day |
| `Pickup Zone` | `dbo.dim_zone` | taxi zone where the trip started |
| `Dropoff Zone` | `dbo.dim_zone` | taxi zone where the trip ended |
| `Payment Type` | `dbo.dim_payment_type` | how the trip was paid |
| `Vendor` | `dbo.dim_vendor` | taxi technology vendor |
| `Rate Code` | `dbo.dim_rate_code` | fare rate |
| `Booking Channel` | `dbo.dim_booking_channel` | street hail or app booking (Uber, Lyft, other) |

## Columns

Rename source columns to Title Case with spaces, keeping units in brackets: `trip_distance_mi` becomes `Trip Distance (mi)`, `cbd_congestion_fee` becomes `CBD Congestion Fee`, `mta_tax` becomes `MTA Tax`. These names are pinned because the app queries them:

| Table | Visible columns |
|---|---|
| `Pickup Zone`, `Dropoff Zone` | `Borough`, `Zone`, `Service Zone`, `Is Airport` |
| `Date` | `Date`, `Year`, `Quarter`, `Month Name`, `Month Short`, `Year Month`, `ISO Week`, `Day of Month`, `Day of Week Name`, `Day of Week Short`, `Is Weekend`, `Holiday Name` |
| `Hour` | `Hour Label`, `Day Part` |
| `Payment Type` | `Payment Type` |
| `Vendor` | `Vendor Name` |
| `Rate Code` | `Rate Code` |
| `Booking Channel` | `Booking Channel`, `Booking Type` |

Hide every other column: keys and IDs, sort helpers (`Month Number`, `Day of Week Number`, `Day Part Sort`, `Hour`, `Date Key`), and all `Trip` columns (people use the measures instead). Set summarization to none on every column.

Sort `Month Name` and `Month Short` by `Month Number`, `Day of Week Name` and `Day of Week Short` by `Day of Week Number`, `Hour Label` by `Hour`, and `Day Part` by `Day Part Sort`.

## Relationships

All many-to-one, single direction, from `Trip` to the dimension:

| From `Trip` column | To |
|---|---|
| `Pickup Date` | `Date[Date]` |
| `Pickup Hour` | `Hour[Hour]` |
| `Pickup Zone ID` | `Pickup Zone[Zone ID]` |
| `Dropoff Zone ID` | `Dropoff Zone[Zone ID]` |
| `Vendor ID` | `Vendor[Vendor ID]` |
| `Payment Type ID` | `Payment Type[Payment Type ID]` |
| `Rate Code ID` | `Rate Code[Rate Code ID]` |
| `Booking Channel Code` | `Booking Channel[Booking Channel Code]` |

## Measures

Home table `Trip`. Expected values cover all data (Q3 2026) and let you check your DAX.

| Measure | Definition | Format | Display folder | Expected |
|---|---|---|---|---|
| `Trips` | number of trips | `#,0` | Volume | 10,146,220 |
| `Trips per Day` | trips divided by the number of days in context | `#,0` | Volume | 110,285 |
| `Airport Pickups` | trips whose pickup zone is an airport | `#,0` | Volume | 700,722 |
| `Revenue` | sum of total amount (fare, fees, tolls and tips) | `$#,0` | Revenue | $312,536,305 |
| `Fare Revenue` | sum of fare amount | `$#,0` | Revenue | $220,220,176 |
| `Tips` | sum of tip amount (only card tips are recorded) | `$#,0` | Revenue | $28,629,453 |
| `Tip %` | tips divided by fare revenue | `0.0%` | Revenue | 13.0% |
| `Avg Revenue per Trip` | revenue divided by trips | `$#,0.00` | Revenue | $30.80 |
| `Avg Fare` | fare revenue divided by trips | `$#,0.00` | Revenue | $21.70 |
| `CBD Congestion Fees` | sum of the Manhattan CBD congestion fee | `$#,0` | Revenue | $5,844,776 |
| `Revenue MoM %` | revenue change versus the previous month | `0.0%` | Revenue | September: 23.9% |
| `Avg Trip Distance (mi)` | average trip distance in miles | `#,0.00` | Efficiency | 3.67 |
| `Avg Trip Duration (min)` | average trip duration in minutes | `#,0.0` | Efficiency | 17.8 |
| `Revenue per Mile` | revenue divided by total miles | `$#,0.00` | Efficiency | $8.40 |
| `Revenue per Hour` | revenue divided by total trip hours | `$#,0.00` | Efficiency | $103.56 |
| `App Booking %` | share of trips with `Booking Type` = "App booking" | `0.0%` | Channels | 27.5% |

## Validation

The model is done when this query runs against the deployed model and matches:

```dax
EVALUATE
SUMMARIZECOLUMNS (
    'Pickup Zone'[Borough],
    TREATAS ( { "2026-09" }, 'Date'[Year Month] ),
    "Trips", [Trips],
    "Revenue", [Revenue]
)
ORDER BY [Revenue] DESC
```

| Borough | Trips | Revenue |
|---|---|---|
| Manhattan | 3,196,961 | $89,001,169 |
| Queens | 326,175 | $22,840,507 |
| Brooklyn | 112,299 | $4,670,082 |
| Bronx | 18,458 | $788,927 |
| Unknown | 3,380 | $163,817 |
| Staten Island | 383 | $22,062 |
| EWR | 15 | $2,546 |

Also check `EVALUATE ROW ( "Trips", [Trips], "Revenue", [Revenue], "Tip %", [Tip %], "App Booking %", [App Booking %] )` against the Expected column above.

## Done when

Report these checks in the checkpoint table (Check, Expected, Actual, Result):

| Check | Expected |
|---|---|
| Semantic model in the `lab.env` workspace | `NYC Taxi Analytics`, Direct Lake on `TaxiLakehouse`, refreshed |
| Structure | 9 tables, 8 relationships, 16 measures with the pinned names, formats and display folders |
| Totals | Trips 10,146,220; Revenue $312,536,305; Tip % 13.0%; App Booking % 27.5% |
| September, Manhattan | 3,196,961 trips and $89,001,169 (full borough table above) |
