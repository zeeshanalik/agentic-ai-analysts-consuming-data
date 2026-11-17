# Facilitator guide: Agentic AI for Analysts, Consuming Data

One hour, hands-on, part of the Agentic Data Engineering Winter Bootcamp. Participants build along, or follow the presenter and take the handout (`README.md`) home.

## Learning goals

1. AI builds and enriches a semantic model from a spec, and proves it with DAX.
2. AI builds an interactive report from an approved spec.
3. A Fabric app (Rayfin) turns insight into action with writeback, which answers "why can't Power BI write back?".
4. The governed semantic model feeds conversational AI: GitHub Copilot with FabricIQ, a Fabric data agent and Microsoft 365 Copilot.

## Environment checklist for organisers

| Item | Requirement | Why |
|---|---|---|
| Capacity | one paid F2 (or larger) per participant workspace | data agents need a paid capacity; Trial is not enough |
| Licence | Power BI Pro (or E5 or a Power BI trial) per participant | creating semantic models and reports outside My workspace needs Pro, on every capacity size |
| Tenant setting | Fabric App Items (preview) enabled | Rayfin app deployment (verified working in the test tenant) |
| Tenant settings | Copilot and Azure OpenAI features on; cross-geo processing on if the capacity region has no Azure OpenAI | data agent, Prep data for AI |
| Tenant settings | Power BI MCP server endpoints on; Semantic Model Execute Queries REST API on | FabricIQ questions, catch-up validation, the Rayfin connector |
| Region | not UK South, Poland Central, Spain Central, Switzerland West or other regions without Fabric Apps | Rayfin |
| Microsoft 365 Copilot | licences (for example Caldova tenants) for Challenge 4c | otherwise demo only |
| GitHub Copilot | Copilot CLI with credits | see AI credit use below |

## Run of show

Measured on F2 in the test tenant from a fresh clone (F64 timings were the same): bootstrap 2 minutes, semantic model 3.5 minutes, AI readiness 3.5 minutes, report 8 minutes, app deploy about 5 minutes plus sign-in, data question 1 minute, data agent 20 seconds, cleanup 25 seconds.

| Time | Block | Participants | Presenter |
|---|---|---|---|
| 0:00 | Welcome, start the bootstrap | run `00-setup/bootstrap` (2 min, runs during the intro) | 10-minute intro: see talk track |
| 0:10 | Challenge 1, semantic model | prompt 1 (3.5 min), prompt 2 (3.5 min), paste AI instructions | walk the room; show the model spec and constitution |
| 0:20 | Challenge 2, report | prompt 3 (8 min); **start `03-rayfin-app/deploy` in a second terminal** | demo the Rayfin app and its generation prompt while both run |
| 0:30 | Challenge 3, Rayfin | open the app, set a target, log an action | show the writeback rows in the app's SQL database |
| 0:40 | Challenge 4, talk to your data | data question, create the data agent, M365 Copilot if licensed | the US Open insight; demo the data agent in Microsoft 365 Copilot |
| 0:52 | Wrap-up | cleanup at home | key messages, links, survey |

Anyone more than one step behind runs the catch-up script for the step they missed and continues with the group.

## Talk track for the intro (10 minutes)

- **The analyst's job is changing.** From building every artefact by hand to describing intent and checking results. AI does the build work; the analyst owns the questions, the definitions and the verification.
- **The semantic model is the contract.** One governed model, with business names, descriptions and AI instructions, feeds reports, apps, Fabric IQ, data agents and Microsoft 365 Copilot. Investing in it pays off everywhere downstream.
- **Specs beat clever prompts.** The repository's constitution (`.github/copilot-instructions.md`) and specs make prompts short and results repeatable. Pinned names keep the report, the app and the scripts compatible.
- **"Why can't Power BI write back?"** It doesn't need to: a Rayfin app reads the same model and writes decisions to its own Fabric SQL database, governed by Fabric security.
- **Consumption is conversational.** The same model answers questions in GitHub Copilot, a Fabric data agent and Microsoft 365 Copilot.

## Presenter preparation

- A demo workspace with every item finished: run the bootstrap, both catch-up scripts, `03-rayfin-app/deploy` and `create_data_agent.py`.
- The data agent published to Microsoft 365 Copilot in a licensed tenant, with a tested question.
- Browser tabs: the report, the app, the data agent, Microsoft 365 Copilot.
- The participant handout, `handout/agentic-ai-for-analysts-handout.pdf`, to share before the session. It is printed from `README.md`, so after changing the README rebuild it with `uv run handout/build_handout.py` (needs Microsoft Edge or Google Chrome). Its QR code and links follow the git remote; pass `--repo-url URL` if participants get the lab files from another location.

## Known issues and fixes (found in testing)

| Issue | Fix |
|---|---|
| The report build takes about 7 minutes | expected: it validates and screenshots its own work; overlap it with the app demo |
| `powerbi-modeling-mcp` fails to start on macOS | harmless: the semantic-model skill falls back to editing TMDL and deploying through the REST API |
| FabricIQ ignores the lab account | the FabricIQ MCP server signs in silently with the device's main account (Enterprise SSO); `/mcp auth FabricIQ` re-authenticates without an account picker. The constitution therefore routes data questions to DAX through `az rest`, which uses the lab account |
| A FabricIQ search returns artefacts from another tenant | same cause: compare the `DirectLink` host with the lab tenant |
| npm refuses Rayfin 2.0 on Microsoft-managed devices (`min-release-age`) | the app's `.npmrc` allows the Rayfin packages; Rayfin 2.0.0 is older than 7 days from 19 November |
| Rayfin CLI 2.0 supports Node.js 20, 22 and 24 | ask for Node.js 22 or 24 LTS in the pre-flight |
| Old skill versions behave differently | the pre-flight warns when `fabric-skills` is older than the tested v0.3.22 |
| The archived `powerbi-agentic-plugins` bundle duplicates skills | remove it (the pre-flight flags it) |

## AI credit use (measured)

With the organisation-assigned model in the test tenant: Challenge 1 used about 67 AI credits (both prompts), Challenge 2 about 66 to 73, the Challenge 4 data question about 10. Budget about 160 credits per participant, plus a margin for retries. The take-home planning flow (plan, then build) used about 160 credits on its own; generating the Rayfin app from scratch took about 25 minutes and 170 credits, which is why the lab ships it pre-built.

## Dry run checklist (27 November)

- [ ] Every speaker runs the full handout on a fresh F2 workspace with a lab account.
- [ ] Time each challenge; update the run of show.
- [ ] Confirm tenant settings and licences in the bootcamp tenant (see the environment checklist).
- [ ] Confirm the Microsoft 365 Copilot plan (licensed hands-on or demo only).
- [ ] Assign a backup presenter and room moderators; share this guide.
- [ ] Rebuild the handout PDF after the last README change and share it with participants.
