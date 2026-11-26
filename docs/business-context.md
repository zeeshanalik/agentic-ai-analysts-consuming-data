# Business context: NYC taxi operations

Use this file for AI readiness (descriptions, synonyms, AI instructions), for the data agent, and when answering business questions.

## Who uses the data

The operations analytics team of a NYC yellow-cab fleet. Dispatch managers decide where and when to send cabs, pricing managers watch fares and fees, and the fleet manager tracks driver productivity. They want answers in plain business language, in USD, with one decimal for percentages.

## Questions they ask

- Which pickup zones and boroughs bring in the most revenue, and how is that changing month over month?
- When is demand highest (day of week, hour, rush hours, weekends, holidays)?
- How much of our business now comes through app bookings (Uber, Lyft) versus street hails?
- What does a typical trip look like (fare, distance, duration, tip rate), and where are drivers most productive (revenue per hour, revenue per mile)?
- How much do airport trips and the Manhattan congestion fee contribute?
- Which zones are underperforming, so we can set targets and plan actions?

## Vocabulary

| People say | Means in the model |
|---|---|
| rides, trips, journeys, fares (as a count) | `Trips` |
| takings, sales, turnover, money, revenue | `Revenue` (total amount incl. fees, tolls and tips) |
| meter revenue, base fare | `Fare Revenue` |
| tip rate, gratuity rate | `Tip %` |
| area, neighbourhood, location, pickup location | `Pickup Zone[Zone]` |
| destination, drop-off area | `Dropoff Zone[Zone]` |
| rush hour, peak | `Hour[Day Part]` in "Morning rush" or "Evening rush" |
| Uber trips, Lyft trips, app rides, e-hail | `Booking Channel[Booking Channel]` or `Booking Type` = "App booking" |
| street hail, hailed cab | `Booking Type` = "Street hail" |
| airport runs | `Pickup Zone[Is Airport]` = true (JFK, LaGuardia, Newark) |
| congestion charge, CBD fee | `CBD Congestion Fees` |
| driver productivity | `Revenue per Hour` |

## Data caveats

- The data covers **1 July to 30 September 2026**: NYC TLC yellow taxi records after cleaning (about 94% of raw records kept).
- Only card tips are recorded. Cash tips are missing, so `Tip %` is a lower bound. App bookings ("Flex Fare") rarely record tips.
- `Unknown` and `EWR` boroughs are TLC catch-all zones for trips outside the city or with unknown locations.
- Month-over-month figures for July have no previous month in the data.

## AI instructions (for "Prep data for AI")

This block is the single source for the semantic model's AI instructions and the data agent's instructions (`04-talk-to-your-data/create_data_agent.py` reads it). Paste it unchanged into the semantic model's AI instructions:

```text
This model describes NYC yellow taxi trips from 1 July to 30 September 2026 for a fleet operations team. Cleaned records keep about 94% of the raw data.
- "Trips", "rides" and "journeys" mean the Trips measure. "Revenue", "takings", "sales" and "turnover" mean the Revenue measure (fare, fees, tolls and recorded tips). Use Fare Revenue only for base fare or meter revenue.
- A zone, area, neighbourhood or location without more detail means Pickup Zone[Zone]. Use Pickup Zone[Borough] for boroughs and Dropoff Zone only for destinations.
- Date and Hour describe the pickup time. Rush hour or peak means Hour[Day Part] is "Morning rush" or "Evening rush".
- App bookings are Booking Channel[Booking Type] = "App booking" and street hails are "Street hail". For Uber or Lyft use Booking Channel[Booking Channel] = "Uber app" or "Lyft app".
- Airport runs mean Pickup Zone[Is Airport] is true: JFK, LaGuardia and Newark pickups.
- The congestion charge or CBD fee is the CBD Congestion Fees measure.
- Tip % divides recorded tips by fare revenue. Only card tips are recorded, so say that it understates the true tip rate.
- Driver productivity means Revenue per Hour. Use Revenue per Mile for distance-based productivity.
- For unusual days, spikes or events, compare a zone's Trips per Day on those days with its Trips per Day over the whole quarter, and name the dates.
- July has no previous month, so its month-over-month change is unavailable, not zero.
- Show currency in USD and percentages with one decimal. Rank top lists by Revenue unless the user asks otherwise.
```

## Verified answers (examples)

| Question | Answer from the model |
|---|---|
| What was our total revenue in Q3 2026? | $312.5M from 10.1M trips |
| Which borough generates the most revenue? | Manhattan |
| What share of trips is booked through apps? | 27.5% |
| What is the average revenue per trip? | $30.80 |
