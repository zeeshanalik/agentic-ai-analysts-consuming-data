# AI readiness spec: `NYC Taxi Analytics`

Makes the model ready for Copilot in Power BI, data agents and Microsoft 365 Copilot. The participant has read and approved this spec: apply it without asking for confirmation.

## Inputs

| Input | Value |
|---|---|
| Model | `NYC Taxi Analytics` in the `lab.env` workspace, built from `01-semantic-model/model-spec.md` |
| Business context | `docs/business-context.md`: users, questions, vocabulary, caveats |
| Consumption mode | both reports and conversational BI (Copilot and data agents) |
| Route | the `semantic-model-authoring` AI-readiness workflow, editing TMDL and deploying through the Fabric REST API |

## Apply (pre-approved)

1. Review the deployed model against the AI-readiness criteria for the consumption mode above.
2. Descriptions: every table, visible column and visible measure has a business description of at most 200 characters, using the words in the Vocabulary table of `docs/business-context.md`. Improve weak or missing ones in place.
3. Field hygiene: keys and technical columns stay hidden, numeric columns are not summarized by default, and sort-by columns stay as built.
4. Deploy the updated model to the same item, refresh it, and rerun the totals query from `model-spec.md`.

Keep everything else unchanged: no renames (every name is pinned), no changes to measure logic, tables, relationships or formats.

## Not in this step

Synonyms, verified answers and AI instructions live in Fabric's **Prep data for AI**, which the agent does not edit. The participant pastes the AI instructions from `docs/business-context.md`.

## Reply

Reply with exactly these three parts, in this order:

1. **Findings**: one table (Area, Finding, Action), at most 8 rows.
2. **Checkpoint**: the table for the "Done when" checks below.
3. **Paste this into Prep data for AI > AI instructions**, followed by the text block under "AI instructions" in `docs/business-context.md`, copied character for character in a `text` code block.

## Done when

| Check | Expected |
|---|---|
| Descriptions | every table, visible column and visible measure has one, at most 200 characters |
| Hidden fields | only the visible columns listed in `model-spec.md` are visible; keys, sort helpers and all `Trip` columns are hidden |
| Pinned names | unchanged: 9 tables, 16 measures as in `model-spec.md` |
| Deployment | model updated in place and refreshed |
| Totals | Trips 10,146,220; Revenue $312,536,305; Tip % 13.0%; App Booking % 27.5% |
| AI instructions | the `docs/business-context.md` block printed unchanged |
