# Fabric notebook source

# METADATA ********************

# META {
# META   "kernel_info": {
# META     "name": "jupyter",
# META     "jupyter_kernel_name": "python3.11"
# META   },
# META   "dependencies": {
# META     "lakehouse": {
# META       "default_lakehouse": "{{LAKEHOUSE_ID}}",
# META       "default_lakehouse_name": "TaxiLakehouse",
# META       "default_lakehouse_workspace_id": "{{WORKSPACE_ID}}",
# META       "known_lakehouses": [
# META         {
# META           "id": "{{LAKEHOUSE_ID}}"
# META         }
# META       ]
# META     }
# META   }
# META }

# MARKDOWN ********************

# # 00 Bootstrap: NYC Taxi lakehouse
# 
# Loads **NYC TLC yellow taxi trips for Q3 2026 (July to September)** from the public TLC open data feed, cleans them,
# and writes an analytics-ready **star schema** as Delta tables into the default lakehouse (`TaxiLakehouse`).
# 
# | Table | Grain | Rows (approx.) |
# |---|---|---|
# | `fact_trip` | one row per completed taxi trip | 11 million |
# | `dim_date` | one row per calendar day (Q3 2026) | 92 |
# | `dim_hour` | one row per hour of the day | 24 |
# | `dim_zone` | one row per NYC TLC taxi zone | 265 |
# | `dim_payment_type` | one row per payment type | 7 |
# | `dim_vendor` | one row per technology vendor | 4 |
# | `dim_rate_code` | one row per rate code | 7 |
# | `dim_booking_channel` | one row per booking channel (street hail or app) | 7 |
# 
# Run it with **Run all**. It takes a few minutes on an F2 capacity. Re-running it is safe: every table is overwritten.
# 
# Source: [NYC Taxi & Limousine Commission trip record data](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page).

# CELL ********************

# Settings: change MONTHS to load a different period (format YYYY-MM)
MONTHS = ["2026-07", "2026-08", "2026-09"]
TRIP_URL = "https://d37ci6vzurychx.cloudfront.net/trip-data/yellow_tripdata_{month}.parquet"
ZONE_URL = "https://d37ci6vzurychx.cloudfront.net/misc/taxi_zone_lookup.csv"

# METADATA ********************

# META {
# META   "language": "python",
# META   "language_group": "jupyter_python"
# META }

# CELL ********************

import datetime as dt
import io
import json
import time
import urllib.request

import polars as pl
from deltalake import write_deltalake

try:
    import notebookutils  # available inside Fabric notebooks
    IN_FABRIC = True
except ImportError:
    IN_FABRIC = False


def resolve_target():
    """Return (tables_root, storage_options) for the default lakehouse, or a local folder outside Fabric."""
    if not IN_FABRIC:
        return "./_out/Tables/dbo", None
    ctx = notebookutils.runtime.context
    ws_id = ctx.get("defaultLakehouseWorkspaceId") or ctx.get("currentWorkspaceId")
    lh_id = ctx.get("defaultLakehouseId")
    lh_name = ctx.get("defaultLakehouseName")
    if not lh_id:
        raise RuntimeError("No default lakehouse attached. Attach 'TaxiLakehouse' in the Explorer pane and run again.")
    schemas_enabled = True
    try:
        props = notebookutils.lakehouse.getWithProperties(lh_name, ws_id).get("properties", {})
        schemas_enabled = bool(props.get("defaultSchema"))
    except Exception as exc:  # property lookup is best effort
        print(f"Could not read lakehouse properties ({exc}); assuming schemas are enabled.")
    root = f"abfss://{ws_id}@onelake.dfs.fabric.microsoft.com/{lh_id}/Tables"
    root = f"{root}/dbo" if schemas_enabled else root
    options = {"bearer_token": notebookutils.credentials.getToken("storage"), "use_fabric_endpoint": "true"}
    print(f"Target lakehouse: {lh_name} ({lh_id}), schemas enabled: {schemas_enabled}")
    return root, options


def download(url, retries=4):
    for attempt in range(1, retries + 1):
        try:
            with urllib.request.urlopen(url, timeout=120) as response:
                return response.read()
        except Exception as exc:
            if attempt == retries:
                raise
            wait = 5 * attempt
            print(f"  download failed ({exc}), retrying in {wait}s")
            time.sleep(wait)


TABLES_ROOT, STORAGE_OPTIONS = resolve_target()
started = time.time()

# METADATA ********************

# META {
# META   "language": "python",
# META   "language_group": "jupyter_python"
# META }

# MARKDOWN ********************

# ## Fact table: `fact_trip`
# 
# Cleaning rules (they keep about 94% of the raw records):
# - pickup inside the requested month, trip duration between 1 and 180 minutes
# - trip distance between 0.01 and 100 miles, non-negative fare, total amount between 0.01 and 1,000 USD
# - pickup and drop-off inside the 265 official taxi zones
# 
# `booking_channel_code` comes from the TLC `request_source` column: empty means a street hail,
# `HV0003` and `HV0005` are the Uber and Lyft licences that dispatch yellow cabs through their apps.

# CELL ********************

def load_month(month):
    year, mon = (int(part) for part in month.split("-"))
    start = dt.datetime(year, mon, 1)
    end = dt.datetime(year + (mon == 12), mon % 12 + 1, 1)
    raw = pl.read_parquet(io.BytesIO(download(TRIP_URL.format(month=month))))
    duration = (pl.col("tpep_dropoff_datetime") - pl.col("tpep_pickup_datetime")).dt.total_seconds() / 60
    clean = raw.filter(
        (pl.col("tpep_pickup_datetime") >= start)
        & (pl.col("tpep_pickup_datetime") < end)
        & duration.is_between(1, 180)
        & pl.col("trip_distance").is_between(0.01, 100)
        & (pl.col("fare_amount") >= 0)
        & pl.col("total_amount").is_between(0.01, 1000)
        & pl.col("PULocationID").is_between(1, 265)
        & pl.col("DOLocationID").is_between(1, 265)
    )
    money = ["fare_amount", "extra", "mta_tax", "tip_amount", "tolls_amount", "improvement_surcharge",
             "congestion_surcharge", "Airport_fee", "cbd_congestion_fee", "total_amount"]
    for col in money:  # older months may miss newer fee columns
        if col not in clean.columns:
            clean = clean.with_columns(pl.lit(0.0).alias(col))
    if "request_source" not in clean.columns:
        clean = clean.with_columns(pl.lit(None, dtype=pl.Utf8).alias("request_source"))
    fact = clean.select(
        pl.col("tpep_pickup_datetime").dt.date().alias("pickup_date"),
        pl.col("tpep_pickup_datetime").dt.hour().cast(pl.Int32).alias("pickup_hour"),
        pl.col("PULocationID").cast(pl.Int32).alias("pickup_zone_id"),
        pl.col("DOLocationID").cast(pl.Int32).alias("dropoff_zone_id"),
        pl.col("VendorID").cast(pl.Int32).alias("vendor_id"),
        pl.col("payment_type").fill_null(5).cast(pl.Int32).alias("payment_type_id"),
        pl.col("RatecodeID").fill_null(99).cast(pl.Int32).alias("rate_code_id"),
        pl.col("request_source").fill_null("STREET").alias("booking_channel_code"),
        pl.col("passenger_count").cast(pl.Int32).alias("passenger_count"),
        pl.col("trip_distance").round(2).alias("trip_distance_mi"),
        duration.round(2).alias("trip_duration_min"),
        *[pl.col(c).fill_null(0.0).cast(pl.Float64).round(2).alias(c.lower()) for c in money],
    )
    print(f"  {month}: {raw.height:,} raw rows -> {fact.height:,} clean trips")
    return fact


print("Loading trips ...")
fact_trip = pl.concat([load_month(m) for m in MONTHS], how="vertical_relaxed")
print(f"fact_trip: {fact_trip.height:,} rows")

# METADATA ********************

# META {
# META   "language": "python",
# META   "language_group": "jupyter_python"
# META }

# MARKDOWN ********************

# ## Dimension tables

# CELL ********************

first_day = fact_trip["pickup_date"].min()
last_day = fact_trip["pickup_date"].max()
holidays = {
    dt.date(2026, 7, 3): "Independence Day (observed)",
    dt.date(2026, 7, 4): "Independence Day",
    dt.date(2026, 9, 7): "Labor Day",
}
dim_date = (
    pl.DataFrame({"date": pl.date_range(first_day, last_day, interval="1d", eager=True)})
    .with_columns(
        (pl.col("date").dt.year() * 10000 + pl.col("date").dt.month() * 100 + pl.col("date").dt.day()).cast(pl.Int32).alias("date_key"),
        pl.col("date").dt.year().cast(pl.Int32).alias("year"),
        ("Q" + pl.col("date").dt.quarter().cast(pl.Utf8)).alias("quarter"),
        pl.col("date").dt.month().cast(pl.Int32).alias("month_number"),
        pl.col("date").dt.strftime("%B").alias("month_name"),
        pl.col("date").dt.strftime("%b").alias("month_short"),
        pl.col("date").dt.strftime("%Y-%m").alias("year_month"),
        pl.col("date").dt.week().cast(pl.Int32).alias("iso_week"),
        pl.col("date").dt.day().cast(pl.Int32).alias("day_of_month"),
        pl.col("date").dt.weekday().cast(pl.Int32).alias("day_of_week_number"),
        pl.col("date").dt.strftime("%A").alias("day_of_week_name"),
        pl.col("date").dt.strftime("%a").alias("day_of_week_short"),
        (pl.col("date").dt.weekday() >= 6).alias("is_weekend"),
        pl.col("date").replace_strict(holidays, default=None, return_dtype=pl.Utf8).alias("holiday_name"),
    )
)

day_parts = [(0, 5, "Late night", 1), (6, 9, "Morning rush", 2), (10, 15, "Midday", 3), (16, 19, "Evening rush", 4), (20, 23, "Evening", 5)]
dim_hour = pl.DataFrame(
    [
        {"hour": h, "hour_label": f"{h:02d}:00", "day_part": name, "day_part_sort": sort}
        for lo, hi, name, sort in day_parts
        for h in range(lo, hi + 1)
    ],
    schema={"hour": pl.Int32, "hour_label": pl.Utf8, "day_part": pl.Utf8, "day_part_sort": pl.Int32},
)

zones_raw = pl.read_csv(io.BytesIO(download(ZONE_URL)))
dim_zone = zones_raw.select(
    pl.col("LocationID").cast(pl.Int32).alias("zone_id"),
    pl.col("Borough").fill_null("Unknown").replace({"N/A": "Unknown"}).alias("borough"),
    pl.col("Zone").fill_null("Unknown").replace({"N/A": "Unknown"}).alias("zone"),
    pl.col("service_zone").fill_null("Unknown").replace({"N/A": "Unknown"}).alias("service_zone"),
).with_columns(pl.col("zone").is_in(["JFK Airport", "LaGuardia Airport", "Newark Airport"]).alias("is_airport"))

dim_payment_type = pl.DataFrame(
    {"payment_type_id": [0, 1, 2, 3, 4, 5, 6],
     "payment_type": ["Flex Fare (app)", "Credit card", "Cash", "No charge", "Dispute", "Unknown", "Voided trip"]},
    schema={"payment_type_id": pl.Int32, "payment_type": pl.Utf8},
)
dim_vendor = pl.DataFrame(
    {"vendor_id": [1, 2, 6, 7],
     "vendor_name": ["Creative Mobile Technologies", "Curb Mobility", "Myle Technologies", "Helix"]},
    schema={"vendor_id": pl.Int32, "vendor_name": pl.Utf8},
)
dim_rate_code = pl.DataFrame(
    {"rate_code_id": [1, 2, 3, 4, 5, 6, 99],
     "rate_code": ["Standard rate", "JFK flat fare", "Newark", "Nassau or Westchester", "Negotiated fare", "Group ride", "Unknown"]},
    schema={"rate_code_id": pl.Int32, "rate_code": pl.Utf8},
)
channels = {"STREET": ("Street hail", "Street hail"), "HV0003": ("Uber app", "App booking"), "HV0005": ("Lyft app", "App booking")}
codes = sorted(set(fact_trip["booking_channel_code"].unique().to_list()) | set(channels))
dim_booking_channel = pl.DataFrame(
    {
        "booking_channel_code": codes,
        "booking_channel": [channels.get(c, ("Other app", ""))[0] for c in codes],
        "booking_type": [channels.get(c, ("", "App booking"))[1] for c in codes],
    },
    schema={"booking_channel_code": pl.Utf8, "booking_channel": pl.Utf8, "booking_type": pl.Utf8},
)

# METADATA ********************

# META {
# META   "language": "python",
# META   "language_group": "jupyter_python"
# META }

# MARKDOWN ********************

# ## Write Delta tables and validate

# CELL ********************

tables = {
    "fact_trip": fact_trip,
    "dim_date": dim_date,
    "dim_hour": dim_hour,
    "dim_zone": dim_zone,
    "dim_payment_type": dim_payment_type,
    "dim_vendor": dim_vendor,
    "dim_rate_code": dim_rate_code,
    "dim_booking_channel": dim_booking_channel,
}


def write_table(name, frame):
    path = f"{TABLES_ROOT}/{name}"
    kwargs = {"mode": "overwrite", "storage_options": STORAGE_OPTIONS}
    try:
        write_deltalake(path, frame.to_arrow(), schema_mode="overwrite", **kwargs)
    except TypeError:  # older deltalake releases
        write_deltalake(path, frame.to_arrow(), overwrite_schema=True, **kwargs)


for name, frame in tables.items():
    t0 = time.time()
    write_table(name, frame)
    print(f"  wrote {name:<20} {frame.height:>12,} rows  ({time.time() - t0:.1f}s)")

orphans = fact_trip.join(dim_zone, left_on="pickup_zone_id", right_on="zone_id", how="anti").height
summary = {
    "tables": {name: frame.height for name, frame in tables.items()},
    "first_day": str(first_day),
    "last_day": str(last_day),
    "total_revenue_usd": round(float(fact_trip["total_amount"].sum()), 2),
    "orphan_pickup_zones": orphans,
    "seconds": round(time.time() - started, 1),
}
print(json.dumps(summary, indent=2))
assert fact_trip.height > 1_000_000, "fact_trip looks too small, check the source download"
assert orphans == 0, "fact_trip has pickup zones that are missing from dim_zone"

if IN_FABRIC:
    notebookutils.notebook.exit(json.dumps(summary))

# METADATA ********************

# META {
# META   "language": "python",
# META   "language_group": "jupyter_python"
# META }
