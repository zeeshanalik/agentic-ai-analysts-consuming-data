# NYC Taxi Operations: report spec

Status: `approved`. The Overview page and its publication are approved for implementation. Zones remains deferred. This spec was produced with the `powerbi-report-cli` planning mode and approved by the lab author and the participant, so the build starts from it directly: do not ask for plan or implementation approval.

## Report identity

- Report name: `NYC Taxi Operations` (pinned).
- Semantic model: `NYC Taxi Analytics` (pinned), live connection; no local model copy.
- Audience: NYC yellow-cab fleet dispatch and operations managers using laptops.
- Primary purpose: understand business scale, peak demand, revenue-generating pickup zones, and app-booking share in Q3 2026.
- Delivery target after implementation approval: the existing participant workspace, published under the pinned report name; update in place if that report already exists.
- Sources: `02-report/report-brief.md`, `01-semantic-model/model-spec.md`, `lab.env`, and the deployed model's read-only TMDL definition.

## Semantic model binding

- Entry mode: Live Connected Model.
- Workspace: `FABRIC_WORKSPACE` and `FABRIC_WORKSPACE_ID` from `lab.env`.
- Model: `NYC Taxi Analytics` (pinned). Resolve its ID by listing the semantic models in that workspace and filtering on the exact name.
- connectionString pattern: `Data Source=powerbi://api.powerbi.com/v1.0/myorg/<workspace name>;Initial Catalog=NYC Taxi Analytics;Integrated Security=ClaimsToken;semanticModelId=<model id>`.

## User decisions and constraints

- Required first build: `Overview`, one page.
- Deferred stretch: `Zones`, planned below but excluded from the initial implementation unless separately requested. Do not let stretch work delay the required page.
- Design: clean executive dashboard; light background, dark grey text, one chromatic accent, taxi yellow `#F7B500`.
- Keep all pinned item, field, measure, page, title, and subtitle names.
- Overview slicers occupy one horizontal row below the title, as explicitly required by the brief. This overrides the default same-row top-right filter placement; data starts below the filter row.
- All selectable data visuals cross-filter all other data visuals on the page, using Filter rather than Highlight. Cards receive filters but have no categorical selection to send.
- Do not add measures, columns, tables, local model copies, bookmarks, drillthrough pages, or data sources.
- Publishing is the future delivery target, not an action performed during planning.
- Only the workspace above and the pinned report are in scope.

## Narrative

Start with five business KPIs, then explain revenue over time and the booking-channel mix. Finish with the weekday/hour demand pattern and the ten highest-revenue pickup zones. This is historical Q3 analysis, not a real-time dispatch monitor.

Questions answered: How large is the business? When is demand highest? Which pickup zones generate the most revenue? What share of trips comes through apps?

## Model inventory and requirements

Read-only inspection of the deployed definition confirmed:

- Fact: `Trip`, one row per completed trip, Direct Lake.
- Report dimensions: `Date`, `Hour`, `Pickup Zone`, and `Booking Channel`, all Direct Lake.
- Other model dimensions: `Dropoff Zone`, `Payment Type`, `Vendor`, `Rate Code`.
- Existing measures used: `Trip[Trips]`, `Trip[Revenue]`, `Trip[Avg Revenue per Trip]`, `Trip[Tip %]`, `Trip[App Booking %]`; stretch also uses `Trip[Revenue per Hour]`.
- Date, hour, pickup-zone and booking-channel relationship endpoints connect the corresponding Trip keys to dimension keys. Preserve the model-spec many-to-one, single-direction dimension-to-fact filtering.
- Confirmed sort metadata: Month Name by Month Number; Day of Week Short by Day of Week Number; Hour Label by Hour.
- New measures: none. New calculated columns: none. Relationship or sort changes: none.
- Revenue includes fare, fees, tolls and recorded tips. Tip % is Tips / Fare Revenue, not tips / total revenue; only card tips are recorded.
- App Booking % retains the current filter context. Selecting a single app or street-hail category can make the share 100% or 0%; do not change the measure to conceal this.
- Use a report-level inclusive date filter, 2026-07-01 through 2026-09-30, so future model growth does not invalidate the fixed title. Month selections narrow this period.
- Do not invent findings or treat expected model-spec totals as observed results. Live value and visual-render checks remain implementation gates.

## Dependency status

Check these at build time:

| Dependency | Expectation |
|---|---|
| Report author CLI | `powerbi-report-author` 0.5.0 or later (`npm install -g @microsoft/powerbi-report-authoring-cli`) |
| Preview host | Service preview (`powerbi-report-author preview --host service`) on every operating system, also on Windows when Power BI Desktop is installed, so every participant gets the same flow |
| Model | `NYC Taxi Analytics` deployed in the workspace and refreshed |
| Publishing | Write permission on the workspace from `lab.env` |

## Design identity and system

- Tone: Clean Executive Dashboard.
- Signature: taxi-yellow data marks and KPI accents on white, with a large, readable weekday/hour heatmap.
- Theme: the pinned file `02-report/theme/NYCTaxiOperations-7c3e91b2.json`. Copy it unchanged to `StaticResources/RegisteredResources/NYCTaxiOperations-7c3e91b2.json` and register that exact file name in `report.json` (`themeCollection.customTheme.name` and the `RegisteredResources` package item `name` and `path`, type `RegisteredResources`). Do not generate, adapt or rename a theme; set any remaining formatting per visual.
- Palette: canvas `#F5F5F5`, panels `#FFFFFF`, primary text `#262626`, secondary text `#595959`, accent `#F7B500`, borders `#D9D9D9`.
- Yellow is a graphical accent, not small text on white. Use dark text on yellow selections; never white text on yellow.
- Typography: Segoe UI display and body, tabular numbers where supported. FHD targets: page title 32 px, subtitle/body/axes 18 px minimum, KPI values 40 px, KPI labels 20 px. Review legibility at laptop fit-to-page scale.
- Grid: 1920 x 1080 canvas, 32 px margins, 24 px minimum visual gutters, 8 px snapping.
- Use model formats: Trips integer, Revenue currency, Avg Revenue per Trip two-decimal currency, percentages one decimal. Compact card units are acceptable with full formatted values in tooltips.
- Accessibility: WCAG AA text contrast, explicit visual titles and alt text, logical reading/tab order, values available independently of colour, searchable dropdown slicers.

## Page plan

### 1. Overview (required)

- Archetype: Executive Summary; variant A, compact KPI strip plus balanced analytical panels.
- Title: `NYC Taxi Operations, Q3 2026`.
- Subtitle: `Yellow cab trips, 1 Jul to 30 Sep 2026`.
- Under-title slicer row: `Date[Month Name]`, `Pickup Zone[Borough]`, `Booking Channel[Booking Type]`; multi-select dropdowns, all values selected initially, search enabled.
- Five cards, left to right: Trips, Revenue, Avg Revenue per Trip, Tip %, App Booking %.
- Revenue line: daily `Date[Date]` on a continuous chronological axis, Revenue on Y, no automatic date hierarchy.
- Booking-channel horizontal bar: Trips by `Booking Channel[Booking Channel]`, descending Trips. Bars are preferred over the permitted donut for easier comparison and selection.
- Demand heatmap matrix: weekday rows, 24 hourly columns, Trips in values, sequential pale-yellow-to-taxi-yellow cell backgrounds. Preserve weekday/hour model sorting; disable subtotals/grand totals to keep the 7 x 24 pattern readable.
- Top-zone horizontal bar: top 10 `Pickup Zone[Zone]` by Revenue within current report/slicer/selection context, descending Revenue.
- Every data visual filters its peers where it can emit a category selection. Slicers filter every data visual; clearing selections restores the current slicer state. No new custom reset or bookmark controls.
- Tooltips identify exact dates/categories and full formatted values. Heatmap tooltip includes weekday, hour and Trips.
- Page navigation: page navigator in the header, listing implemented pages only. Initially Overview only.

### 2. Zones (deferred stretch, not part of the initial build)

- Archetype: Analytical Canvas; variant B, detailed table with a dedicated left filter rail.
- Title: `NYC Taxi Operations, Zone Performance`.
- Table: `Pickup Zone[Borough]`, `Pickup Zone[Zone]`, Trips, Revenue, Avg Revenue per Trip, Revenue per Hour, Tip %, App Booking %.
- Sort by Revenue descending. Revenue data bars retain numeric labels; Revenue per Hour gets a sequential background scale with readable dark text.
- Searchable Borough dropdown in the left rail. If this page is later enabled, synchronize Borough with Overview; preserve Month and Booking Type selections from Overview as hidden synced slicers. Initial defaults remain all values.
- Page navigator links Overview and Zones. No drillthrough or bookmarks.

## Canonical design contract

The `scope` fields explicitly keep Zones deferred. Only entries with `scope: required` are authorized for the initial build after approval.

```yaml
Design Brief:
  generated_by: powerbi-report-cli
  contract_version: 1
  mode: greenfield
  design_identity:
    tone: Clean Executive Dashboard
    signature: Taxi-yellow data accents and a readable weekday/hour heatmap on white panels
  archetype: Executive Summary
  navigation_model: page_navigator
  color_map:
    - { measure: "Trip[Trips]", color: "#F7B500", tint: "#FFF4CC" }
    - { measure: "Trip[Revenue]", color: "#F7B500", tint: "#FFF4CC" }
    - { measure: "Trip[Avg Revenue per Trip]", color: "#F7B500", tint: "#FFF4CC" }
    - { measure: "Trip[Tip %]", color: "#F7B500", tint: "#FFF4CC" }
    - { measure: "Trip[App Booking %]", color: "#F7B500", tint: "#FFF4CC" }
    - { measure: "Trip[Revenue per Hour]", color: "#F7B500", tint: "#FFF4CC" }
  report_filters:
    - field: "Date[Date]"
      operator: inclusive_between
      values: ["2026-07-01", "2026-09-30"]
  pages:
    - name: Overview
      scope: required
      role: landing
      archetype: Executive Summary
      layout_variant: A
      variant_rationale: Five compact KPIs precede four explanatory visuals without an oversized single-value hero.
      navigation:
        - { element: page_navigator, action: PageNavigation, target: Overview, label: Overview }
      page_background: "#F5F5F5"
      layout_summary: Title and navigation, under-title filter row, KPI strip, then two rows of analytical panels.
      layout_contract:
        canvas: { width: 1920, height: 1080, margin: 32, gutter: 24, snap: 8 }
        grid:
          columns: 12
          rows: 12
          regions:
            header: [1, 1, 10, 2]
            navigation: [10, 1, 13, 2]
            filters: [1, 2, 13, 3]
            kpis: [1, 3, 13, 5]
            revenue_trend: [1, 5, 9, 9]
            channel_mix: [9, 5, 13, 9]
            demand_heatmap: [1, 9, 9, 13]
            zone_ranking: [9, 9, 13, 13]
        filter_placement_rationale: The pinned brief explicitly requires a single full-width slicer row below the title; all data regions start below it.
        placements:
          - id: page_title
            region: header
            kind: textbox
            text: "NYC Taxi Operations, Q3 2026\nYellow cab trips, 1 Jul to 30 Sep 2026"
            purpose: Establish the report subject and fixed reporting period.
          - id: page_navigation
            region: navigation
            kind: pageNavigator
            purpose: Navigate implemented pages only; exclude the deferred page until enabled.
          - id: month_slicer
            region: filters
            kind: slicer
            field_bindings: "Date[Month Name]"
            slicer_type: dropdown
            slot: 1
            of: 3
          - id: borough_slicer
            region: filters
            kind: slicer
            field_bindings: "Pickup Zone[Borough]"
            slicer_type: dropdown
            slot: 2
            of: 3
          - id: booking_type_slicer
            region: filters
            kind: slicer
            field_bindings: "Booking Channel[Booking Type]"
            slicer_type: dropdown
            slot: 3
            of: 3
          - id: trips_card
            region: kpis
            kind: cardVisual
            purpose: How many completed trips are in context?
            field_bindings: "Trip[Trips]"
            color_strategy: measure_match
            slot: 1
            of: 5
          - id: revenue_card
            region: kpis
            kind: cardVisual
            purpose: How much total revenue is in context?
            field_bindings: "Trip[Revenue]"
            color_strategy: measure_match
            slot: 2
            of: 5
          - id: average_revenue_card
            region: kpis
            kind: cardVisual
            purpose: What is the average revenue per completed trip?
            field_bindings: "Trip[Avg Revenue per Trip]"
            color_strategy: measure_match
            slot: 3
            of: 5
          - id: tip_share_card
            region: kpis
            kind: cardVisual
            purpose: What is recorded tip revenue as a percentage of fare revenue?
            field_bindings: "Trip[Tip %]"
            color_strategy: measure_match
            slot: 4
            of: 5
          - id: app_share_card
            region: kpis
            kind: cardVisual
            purpose: What share of selected trips are app bookings?
            field_bindings: "Trip[App Booking %]"
            color_strategy: measure_match
            slot: 5
            of: 5
          - id: daily_revenue
            region: revenue_trend
            kind: lineChart
            purpose: How does revenue vary by day across Q3?
            field_bindings: { Category: "Date[Date]", Y: "Trip[Revenue]" }
            sort_policy: category_asc
            color_strategy: measure_match
          - id: booking_channels
            region: channel_mix
            kind: barChart
            purpose: How are trips distributed across booking channels?
            field_bindings: { Category: "Booking Channel[Booking Channel]", Y: "Trip[Trips]" }
            sort_policy: value_desc
            color_strategy: measure_match
          - id: weekday_hour_demand
            region: demand_heatmap
            kind: pivotTable
            purpose: Which weekday and hour combinations have the most demand?
            field_bindings: { Rows: "Date[Day of Week Short]", Columns: "Hour[Hour Label]", Values: "Trip[Trips]" }
            sort_policy: natural_order
            color_strategy: gradient
            formatting:
              background_scale: ["#FFF4CC", "#F7B500"]
              show_values: true
              row_subtotals: false
              column_subtotals: false
              grand_totals: false
          - id: top_pickup_zones
            region: zone_ranking
            kind: barChart
            purpose: Which ten pickup zones generate the most revenue?
            field_bindings: { Category: "Pickup Zone[Zone]", Y: "Trip[Revenue]" }
            sort_policy: value_desc
            color_strategy: measure_match
            top_n: { count: 10, by: "Trip[Revenue]", within: current_filter_context }
        space_audit:
          content_cell_count: 120
          placed_cell_count: 120
          empty_cell_pct: 0
          unplaced_regions: []
          largest_region: { name: demand_heatmap, pct_of_content: 26.67 }
          balance_rationale: The heatmap and trend each occupy 32 cells; channel and zone charts each occupy 16, with 24 cells for five compact KPIs. Header/filter rows are excluded; pixel gutters provide whitespace.
    - name: Zones
      scope: deferred_stretch
      role: detail
      archetype: Analytical Canvas
      layout_variant: B
      variant_rationale: One detailed zone-performance table benefits from the remaining canvas beside a small filter rail.
      navigation:
        - { element: page_navigator, action: PageNavigation, target: Overview, label: Overview }
        - { element: page_navigator, action: PageNavigation, target: Zones, label: Zones }
      page_background: "#F5F5F5"
      layout_summary: Header navigation above a left Borough rail and full-height comparison table.
      layout_contract:
        canvas: { width: 1920, height: 1080, margin: 32, gutter: 24, snap: 8 }
        grid:
          columns: 12
          rows: 12
          regions:
            header: [1, 1, 10, 2]
            navigation: [10, 1, 13, 2]
            slicer_rail: [1, 2, 3, 13]
            zone_detail: [3, 2, 13, 13]
        filter_placement_rationale: The stretch-page brief explicitly calls for a Borough slicer on the side; the table begins to its right.
        placements:
          - id: page_title
            region: header
            kind: textbox
            text: NYC Taxi Operations, Zone Performance
            purpose: Identify the detailed zone-performance comparison.
          - id: page_navigation
            region: navigation
            kind: pageNavigator
            purpose: Navigate between Overview and Zones once stretch work is enabled.
          - id: borough_slicer
            region: slicer_rail
            kind: slicer
            field_bindings: "Pickup Zone[Borough]"
            slicer_type: dropdown
          - id: zone_performance
            region: zone_detail
            kind: tableEx
            purpose: Which pickup zones combine revenue scale with efficient trip earnings?
            field_bindings:
              - "Pickup Zone[Borough]"
              - "Pickup Zone[Zone]"
              - "Trip[Trips]"
              - "Trip[Revenue]"
              - "Trip[Avg Revenue per Trip]"
              - "Trip[Revenue per Hour]"
              - "Trip[Tip %]"
              - "Trip[App Booking %]"
            sort_policy: value_desc
            sort_by: "Trip[Revenue]"
            color_strategy: gradient
            formatting:
              revenue_data_bars: { color: "#F7B500", show_values: true }
              revenue_per_hour_background_scale: ["#FFF4CC", "#F7B500"]
        space_audit:
          content_cell_count: 110
          placed_cell_count: 110
          empty_cell_pct: 0
          unplaced_regions: []
          largest_region: { name: zone_detail, pct_of_content: 100 }
          balance_rationale: This single-table detail page intentionally devotes all content cells to eight-column comparison; the header and justified filter rail are excluded.
  interaction_pattern:
    drill_targets: []
    cross_filter_rules:
      - source: selectable_data_visuals
        target: all_other_data_visuals_on_same_page
        behavior: Filter
      - source: slicers
        target: all_data_visuals_on_same_page
        behavior: Filter
    bookmarks: []
    slicer_defaults: All available values within the report-level Q3 date filter
    deferred_page_sync: When Zones is enabled, sync Borough visibly and Month Name plus Booking Type as hidden slicers on Zones.
  accessibility:
    alt_text_strategy: Describe each chart's measure, categories, time scope and selection behavior without inventing results.
    contrast_notes: Dark grey text on white or pale/yellow fills; no yellow text on white and no white text on yellow. Keep numeric values and labels visible so colour is supplementary.
  theme:
    base: 02-report/theme/NYCTaxiOperations-7c3e91b2.json (pinned, register unchanged)
    user_overrides: Preserve taxi yellow, light surfaces, dark grey text, pinned names and exact Overview title/subtitle.
```

## Implementation and acceptance gates

1. Implementation approval is already given (see Status); begin immediately. Stay within the resolved workspace and reuse the pinned model unchanged.
2. Read the report-authoring mode and validate supported visual types, roles, formatting and enums through CLI metadata. Design-contract kinds describe visual intent; do not assume they are literal PBIR schema tokens.
3. Generate a thin live-connected report containing Overview only. Do not scaffold a local semantic model. Use the approved layout and read-only model binding.
4. Validate PBIR, field bindings, model formats, sorting, Top N, conditional formatting, date scope and all cross-filter interactions. Check the 24-hour matrix at laptop scale.
5. Run the overall KPI query from the model spec against the bound model and use the observed values in the checkpoint table (see "Done when"). Do not rewrite measures to force expected totals.
6. Take live-data screenshots of Overview with the service preview (`--host service`) on every operating system. Check that visuals render with data, no errors or blank baseline visuals, readable titles/labels, no overlaps, correct yellow contrast and functioning slicers. Filter combinations with genuinely no trips may legitimately show no data.
7. When the approved implementation includes publication, switch to management mode, list reports by exact name, update in place if present, otherwise create once. Poll operations and verify report binding and workspace readback.
8. Review a service screenshot of the published Overview before calling deployment complete. CLI host availability alone does not satisfy this gate.

## Known-good layout refinements

Learned while building the reference report; apply them to avoid rework:

- Chart rows start at y=360 and y=672; lower panels extend to y=1048.
- Matrix hourly headers use 10pt, values 11pt and row labels 14pt, so the complete 7 x 24 heatmap fits without scrollbars. Cells display thousands; tooltips keep full values. This is the deliberate dense-matrix exception to the 18px typography target.
- Overview has 14 visual containers: title, navigation, three slicers, five KPI cards, line chart, channel bar chart, matrix and zone bar chart.
- The service preview fits the page to its width, so in preview screenshots the page tabs hide roughly the bottom 90 px of the 1080 px page: the tenth zone bar and the heatmap's bottom edge. That is the preview window, not clipping; the published report shows the whole page. Do not move visuals to compensate.

## Approval boundary and caveats

- Approval covers Overview and publication. Zones remains deferred.
- The model and data stay unchanged. Percentage cards keep the measures' filter-context semantics.
- Cross-filter interactions are authored as `DataFilter`; screenshots prove rendering, not click-by-click interaction testing.
- Time box: if the same implementation step fails twice, stop and point the participant to `scripts/catchup-report.sh` (or `.ps1`).

## Done when

Report these checks in the checkpoint table (Check, Expected, Actual, Result):

| Check | Expected |
|---|---|
| Report in the `lab.env` workspace | `NYC Taxi Operations`, live-connected to `NYC Taxi Analytics` |
| PBIR validation | `powerbi-report-author validate` succeeds with 0 errors |
| Theme | `NYCTaxiOperations-7c3e91b2.json` registered as the custom theme |
| Overview page | 14 visual containers, as listed in "Known-good layout refinements" |
| KPI values (all data) | Trips 10,146,220; Revenue $312,536,305; Avg Revenue per Trip $30.80; Tip % 13.0%; App Booking % 27.5% |
| Service preview screenshot | every visual renders with data, no error or blank visual. If the preview times out twice, write `CHECK` in the Result column and ask the participant to open the report link and look |

End with the report link: `https://app.powerbi.com/groups/<workspace id>/reports/<report id>`.
