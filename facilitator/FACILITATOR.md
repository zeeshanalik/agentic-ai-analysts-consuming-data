# Facilitator guide: Agentic AI for Analysts, Consuming Data

One hour, hands-on, part of the Agentic Data Engineering Winter Bootcamp for customers. Participants build along; the handout (`README.md`, also as `handout/agentic-ai-for-analysts-handout.pdf`) works at home too.

## Learning goals

1. AI builds and enriches a semantic model from a spec, and proves it with numbers.
2. AI builds an interactive report from an approved spec.
3. A Fabric app (Rayfin) turns insight into action with writeback, which answers "why can't Power BI write back?". The presenter demos it; participants join it from their own device.
4. The governed semantic model feeds conversational AI: GitHub Copilot, a Fabric data agent and Microsoft 365 Copilot, and good questions find real stories in the data.

## Environment checklist for organisers

| Item | Requirement | Why |
|---|---|---|
| Capacity | one paid F2 (or larger) per participant workspace | data agents need a paid capacity; Trial is not enough |
| Licence | Power BI Pro (or E5 or a Power BI trial) per participant | creating semantic models and reports outside My workspace needs Pro, on every capacity size |
| Workspace role | Contributor or higher on the participant's workspace | creates the lakehouse, notebook, model, report and data agent |
| Tenant settings | Copilot and Azure OpenAI features on; cross-geo processing on if the capacity region has no Azure OpenAI | data agent, Prep data for AI |
| Tenant settings | Semantic Model Execute Queries REST API on; Power BI MCP server endpoints on | validation, data questions, FabricIQ at home |
| Microsoft 365 Copilot | licences (for example Caldova tenants) for the agent in Teams | otherwise demo only |
| GitHub Copilot | Copilot CLI with AI credits | see "AI credits and models" |
| Presenter only | Fabric App Items (preview) on, a region with Fabric Apps (not UK South, Poland Central, Spain Central, Switzerland West), F8 or larger for the demo workspace during the session | the Rayfin app, with the room joining it |

## Run of show

| Time | Block | Participants | Presenter |
|---|---|---|---|
| 0:00 | Hook | start the bootstrap (2 min) | show the end result in two minutes: the report, the app's map and time-lapse, an answer in Teams. "You'll build most of this in the next 50 minutes." |
| 0:05 | Why agentic | | talk track below (5 minutes) |
| 0:10 | Challenge 1, semantic model | prompt 1 (about 4 min), prompt 2 (about 3 min), paste the AI instructions | while prompt 1 runs: the constitution and the model spec side by side ("one sentence plus a spec"). While prompt 2 runs: Prep data for AI and why AI instructions matter |
| 0:22 | Challenge 2, report | prompt 3 (2 to 8 min, depending on the model) | the Rayfin demo (below); the room joins via the QR code |
| 0:32 | Close the loop | open the report | set a target in the app and show it in Power BI |
| 0:35 | Challenge 3, talk to your data | Copilot question, create the data agent, insight hunt | reveal the hunt answers one by one; the agent in Microsoft 365 Copilot |
| 0:50 | Wrap-up | buffer for stragglers | key messages, links, survey |

Anyone more than one step behind runs the catch-up script for the step they missed and continues with the group.

## Talk track (5 minutes)

- **The analyst's job is changing.** From building every artefact by hand to describing intent and checking results. AI does the build work; the analyst owns the questions, the definitions and the verification.
- **The semantic model is the contract.** One governed model with business names, descriptions and AI instructions feeds reports, apps, data agents and Microsoft 365 Copilot. Investing in it pays off everywhere downstream.
- **Specs beat clever prompts.** The constitution (`.github/copilot-instructions.md`) and the specs make every prompt one sentence and every result the same. The checkpoint table at the end of each step is how you trust the AI's work.
- **"Why can't Power BI write back?"** It doesn't need to: a Rayfin app reads the same model and writes decisions to its own Fabric SQL database, governed by Fabric security.
- **Consumption is conversational.** The same model answers questions in GitHub Copilot, a Fabric data agent and Microsoft 365 Copilot.

## The Rayfin demo (during the report build, about 8 minutes)

1. City tab, dark theme: the map of New York's 263 taxi zones, coloured by revenue per hour. "Live from the semantic model you just built."
2. Press play on the time-lapse. Flushing Meadows-Corona Park lights up from 30 August: "What happens there?" (keep the answer for the hunt).
3. Open JFK Airport: daily trend and the hour-by-weekday heatmap. Set an October target with the slider; save. "That's a write, to a SQL database in Fabric."
4. Plan an action from a template, then drag it to In progress on the Action board.
5. Show the QR code: participants open `/join` with their lab account and add actions. Watch them arrive on the board.
6. One minute on how it was built: a brief (`03-rayfin-app/app-brief.md`) and GitHub Copilot with the Rayfin skills.

Backup: the screenshots in `03-rayfin-app/screenshots/` and the demo video (see "Presenter preparation").

## Insight hunt answers

Reveal them one by one. Each was verified five times against the data agent.

| Mystery | What the data shows | What happened |
|---|---|---|
| 1. The 8x day | Flushing Meadows-Corona Park: 1,305 trips on Sunday 6 September against 161 on an average day (8.1x); 31 August 7.8x, 1 September 6.6x | the US Open tennis tournament (30 August to 13 September) |
| 2. The quiet city | 4 July 32% below an average Saturday, 3 July 26% below an average Friday, 5 July 24% below an average Sunday | Independence Day weekend: New Yorkers leave town |
| 3. The airport rush | 8 September (10,497 airport pickups) and Labor Day 7 September (10,356) | the end-of-summer return from the Labor Day weekend |
| 4. After dark | Bushwick North has 5.1x as many trips per weekend day as per weekday, East Williamsburg 4.8x | Brooklyn nightlife |

The lesson behind mystery 1: a vague question ("which zone had the most unusual day?") gets a zone with one trip or a different measure of "unusual". Precise questions get precise answers; the business context and AI instructions do the rest.

## Presenter preparation

- Build the demo workspace with `./facilitator/setup-presenter.sh "<workspace>" <capacity>`: data, model, report, data agent, the Rayfin app and the Targets link to Power BI. Use F8 or larger while the room uses the app.
- Share the app with the participants (see `03-rayfin-app/README.md`, "Let the room join") and print the QR code the script writes to `_out/join-qr.png`.
- Before each session, reset the app to its demo targets and actions: in `03-rayfin-app/taxi-zone-action-center`, run `node scripts/demo-data.mjs --reset`. This deletes what the room added last time and moves the demo cards back to Planned; add `--dry` to see the changes first.
- Publish the data agent to Microsoft 365 Copilot in a licensed tenant and test a question.
- Browser tabs: the report, the app (City tab), the Targets report page, the data agent, Microsoft 365 Copilot.
- Keep the backup demo video at hand in case the network fails.

## Moderators' cheat sheet

| What you see | Do this |
|---|---|
| Copilot doesn't use the Fabric skills | start `copilot --allow-all` in the lab folder, choose "Yes, and remember this folder"; `./00-setup/preflight.sh` confirms |
| Copilot asks before every command | type `/allow-all` (the handout explains why that is fine in the lab) |
| A checkpoint row says FAIL twice | run the catch-up script for that challenge and continue |
| `lab.env` missing | run the bootstrap again; it is safe to re-run |
| Signed in with the company account | `az login --tenant <lab tenant>` and `fab auth login` with the lab account |
| The data agent "cannot get the data" | ask again; the first question after creating it can time out |

## Known issues and fixes (found in testing)

| Issue | Fix |
|---|---|
| The report build takes 2 to 8 minutes | expected: it validates and screenshots its own work; the Rayfin demo fills the time |
| FabricIQ ignores the lab account | the FabricIQ MCP server signs in silently with the device's main account (Enterprise SSO). The constitution routes data questions to DAX through `az rest`, which uses the lab account |
| Skills change every week | the lab folder pins skills-for-fabric (`.github/copilot/settings.json`); bump the `ref` only after a test run |
| `powerbi-modeling-mcp` behaves differently per operating system | the lab folder turns it off, so every participant takes the same TMDL and REST route |

## AI credits and models

Measured on 26 November in full participant runs from a fresh clone, each on its own F2, with a fresh conversation per prompt (`/new`), the flow the handout uses:

| Copilot model | Model build | AI readiness | Report | Data question | AI credits (all four) |
|---|---|---|---|---|---|
| GPT-6.1 Sol | 3.7 min | 3.3 min | 7.2 min | 1.1 min | 152 |
| Claude Sonnet 5.5 | 4.1 min | 2.2 min | 1.9 min | 0.4 min | 117 |
| Auto (it picked GPT-6 Luna) | 3.3 min | 4.1 min | 5.1 min | 1.0 min | 10 |

Add about 2 minutes for the bootstrap, 20 seconds for the data agent and 20 seconds for the cleanup. Every checkpoint passed with all three models. Keeping one conversation for all four prompts cost 227 to 230 credits with GPT-6.1 Sol and Sonnet, which is why the handout says `/new`.

Budget about 160 AI credits per participant. Customers can use any of the tested models; Auto was by far the cheapest.

## Repeatability

- Same skills for everyone: the lab folder pins skills-for-fabric v0.3.23 under its own marketplace name and turns off other copies in this folder only (`.github/copilot/settings.json`).
- Same route for everyone: the modeling MCP server is off; previews use the service host on every operating system.
- Same result for everyone: specs are pre-approved, every step ends with a PASS/FAIL checkpoint table, and the AI instructions are one canonical text.
- Fresh conversation per prompt (`/new`): the specs carry all the context, so each step behaves the same and uses fewer AI credits.
- Approvals: participants start `copilot --allow-all`. A build runs about 40 shell commands, most of them compound `az` calls that only offer "Yes" or "No", so approving each one would take longer than the build. The lab account, lab workspace and pre-approved specs keep this safe; the handout tells participants to work without it at their job.
- Before each session date, run `./facilitator/smoke-test.sh "<test workspace>" <capacity> [model]`: it runs the handout's prompts unattended in a fresh clone with the pinned skills and prints time, credits and checkpoint results per step. Bump the pinned `ref` in `.github/copilot/settings.json` only after a green smoke test.

## Dry run checklist

- [ ] Every speaker runs the full handout on a fresh F2 workspace with a lab account.
- [ ] At least one run on a Windows laptop in PowerShell 7 (`bootstrap.ps1`, `copilot --allow-all`, all four prompts); every earlier test ran on macOS.
- [ ] At least one run with a participant account from Nathan's console (Contributor on its workspace, not owner).
- [ ] Time each challenge; update the run of show.
- [ ] Confirm tenant settings and licences in the bootcamp tenant (see the environment checklist).
- [ ] Build the presenter workspace in the bootcamp tenant and test `/join` with a participant account.
- [ ] Confirm the Microsoft 365 Copilot plan (licensed hands-on or demo only).
- [ ] Assign a backup presenter and room moderators; share this guide and the cheat sheet.
- [ ] Rebuild the handout PDF after the last README change and share it with participants.
