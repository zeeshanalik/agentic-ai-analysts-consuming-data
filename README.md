# Agentic AI for Analysts: Consuming Data

**From data to insights, apps and action.** In this hands-on challenge you let AI build a semantic model and an interactive Power BI report, turn the insight into a Fabric app (Rayfin) that writes data back, and talk to your governed data in natural language.

You work with real **NYC yellow taxi trips (July to September 2026, about 10 million trips)** as an analyst for a taxi fleet's operations team.

```text
NYC TLC open data ──► TaxiLakehouse ──► NYC Taxi Analytics ──► NYC Taxi Operations ──► Taxi Zone Action Center ──► NYC Taxi Analyst
  (bootstrap)          (star schema)     (semantic model, AI)    (report, AI)           (Rayfin app + writeback)    (data agent, Copilot)
```

| Challenge | You do | Time |
|---|---|---|
| 0. Bootstrap | one command loads the lakehouse | 2 min |
| 1. Semantic model | two prompts, one paste in Fabric | 10 min |
| 2. Report | one prompt; meanwhile start Challenge 3's deploy in a second terminal | 8 min |
| 3. Insight to action | open the app, set a target, log an action | 8 min |
| 4. Talk to your data | ask GitHub Copilot, create a data agent, try Microsoft 365 Copilot | 8 min |

Every challenge has a catch-up script, so you can always continue with the next one.

## Before you start

You need the tools from the **Agentic AI Foundations** session. Check them with:

```bash
./00-setup/preflight.sh          # macOS / Linux
./00-setup/preflight.ps1         # Windows (PowerShell 7)
```

| Need | How |
|---|---|
| Fabric workspace on a capacity (F2 or larger) | provided by the lab environment, or your own |
| Power BI Pro (or a Power BI trial) | creating semantic models and reports needs it, also on large capacities |
| GitHub Copilot CLI | `npm install -g @github/copilot`, then `copilot` and `/login` |
| Fabric skills for Copilot | in Copilot: `/plugin marketplace add microsoft/skills-for-fabric`, `/plugin install fabric-skills@fabric-collection`, `/plugin install powerbi-authoring@fabric-collection` |
| Azure CLI and Fabric CLI | `az login --tenant <lab tenant>` and `uv tool install ms-fabric-cli`, then `fab auth login` |
| Power BI report CLI | `npm install -g @microsoft/powerbi-report-authoring-cli` |
| Node.js 22 or 24 LTS, Python 3.10+ | for the app and the scripts |

Sign in to every tool with your **lab account**, not your company account.

Clone this repository and open a terminal in its folder.

## Challenge 0: Bootstrap your data

```bash
./00-setup/bootstrap.sh "<your workspace name>"
```

On Windows: `./00-setup/bootstrap.ps1 -Workspace "<your workspace name>"`.

The script creates the lakehouse **TaxiLakehouse**, imports and runs the notebook **00_Bootstrap_TaxiLakehouse**, and writes `lab.env` with your workspace details. After about two minutes you have a star schema: `fact_trip` (10,146,220 trips) and seven `dim_` tables.

> Prefer the portal? Create a lakehouse named `TaxiLakehouse` (keep "Lakehouse schemas" on), import `00-setup/notebooks/00_Bootstrap_TaxiLakehouse.Notebook/notebook-content.py` as a notebook, attach the lakehouse and select **Run all**. Then run the script once to write `lab.env`.

## Challenge 1: Let AI build your semantic model

Start GitHub Copilot in the repository folder:

```bash
copilot
```

Copilot reads `.github/copilot-instructions.md` (the lab's "constitution") and the specs it points to. Your prompts stay short because the specs carry the details.

**Prompt 1: build**

```text
Build the NYC Taxi Analytics semantic model described in model-spec.md on my TaxiLakehouse, deploy it to my workspace and run the validation query.
```

In about four minutes Copilot designs the Direct Lake star schema, writes 16 measures, deploys the model and proves it with a DAX query. Check its table against the spec: Manhattan, September 2026, **3,196,961 trips and $89,001,169**.

**Prompt 2: make it AI-ready**

```text
Now make NYC Taxi Analytics AI-ready for Copilot and data agents. Consumption mode: both reports and conversational BI. Use docs/business-context.md as the business context. Show the findings as one short table, then apply every agent-applicable fix (descriptions, synonyms, field hygiene). I approve those changes now. Finish by giving me the AI instructions text to paste into Prep data for AI.
```

**Your turn in Fabric:** open the **NYC Taxi Analytics** model in your workspace, select **Prep data for AI**, open **AI instructions**, paste the text Copilot gave you, and save. Your model now tells every AI that uses it what your business words mean.

> Stuck? `./scripts/catchup-semantic-model.sh` (or `.ps1`) deploys the reference model and checks it.

## Challenge 2: Let AI build your report

**Prompt 3**

```text
Build the NYC Taxi Operations report from the approved spec in 02-report/report-spec.md and publish it to my workspace.
```

Copilot writes the report as code (PBIR), validates it, renders a screenshot to check its own work, and publishes it. It takes about eight minutes, so **start Challenge 3's deploy in a second terminal now** (`./03-rayfin-app/deploy.sh`): it only needs your semantic model. Then open the report link Copilot gives you and click around: every visual filters the others.

> Stuck? `./scripts/catchup-report.sh` (or `.ps1`) publishes the reference report bound to your model.
>
> At home: plan your own report from a brief with `Plan the NYC Taxi Operations report from report-brief.md on my NYC Taxi Analytics model.` The skill writes a spec and waits for your approval before it builds anything.

## Challenge 3: From insight to action with Rayfin

Power BI shows you which zones underperform. The **Taxi Zone Action Center** lets you act on it: it reads zone performance live from your semantic model and **writes targets and actions back** to its own SQL database in Fabric. It is a pre-built Rayfin app; `03-rayfin-app/README.md` shows the prompt that generated it.

```bash
./03-rayfin-app/deploy.sh          # Windows: ./03-rayfin-app/deploy.ps1
```

The script points the app at your semantic model, installs it, asks you to sign in to Rayfin once, and deploys it to your workspace (about five minutes; the first install takes longer). If you started it during Challenge 2, it is probably done. Then, in the app:

1. Pick **September 2026** and a borough.
2. Open a zone, **set a target** for October and **add an action** (for example "Add cabs at JFK, evening rush").
3. Watch the **Gap** column and the **Action board** update, without reloading.

![Taxi Zone Action Center](03-rayfin-app/screenshots/zone-table.png)

> Stretch (at home): close the loop. The app's SQL database mirrors to OneLake, so you can add the `ZoneTarget` table to the semantic model and show Actual vs Target in the report.

## Challenge 4: Talk to your data

**Ask GitHub Copilot.** The constitution tells Copilot to answer from your own model with DAX:

```text
Among pickup zones with at least 10,000 trips, which five had the highest revenue per hour in September 2026, and how do they compare with the Manhattan average?
```

You should see Flushing Meadows-Corona Park ($166.69), LaGuardia Airport ($124.41), JFK Airport ($105.65), Battery Park City ($105.57) and Times Sq/Theatre District ($104.64), against a Manhattan average of $100.09. Curious why Flushing Meadows leads? Ask for its trips per day from 17 August to 20 September: the US Open tennis crowds jump out. That is an insight worth a target and an action in the app.

> At home, with your own tenant, just ask your question: Copilot uses the `fabriciq` skill and the FabricIQ server. In the lab that server signs in with your device's main (company) account, so it cannot see your lab workspace.

**Create your data agent**, a governed chat over your model that anyone in your organization can use:

```bash
python3 04-talk-to-your-data/create_data_agent.py
```

Open **NYC Taxi Analyst** in your workspace and ask: *"Which 3 pickup zones had the highest revenue in September 2026?"* (JFK Airport $11,691,699, LaGuardia Airport $6,973,565, Midtown Center $4,009,291).

**With a Microsoft 365 Copilot licence:** open the data agent, select **Publish** and tick **Publish to Agent Store**. In Microsoft 365 Copilot (or Teams), type `@NYC Taxi Analyst` and ask the same question. It can take a minute before the agent appears. No licence? Watch the presenter's demo.

## Wrap-up

You described intent; AI did the build work, and you checked every result against numbers you can trust. The same pattern scales: a constitution and specs for your own data, catch-up scripts as your safety net, and governed semantic models as the contract between data, reports, apps and AI.

When you are done: `./scripts/cleanup.sh` removes the lab items from your workspace.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `You are not signed in to Fabric` | `fab auth login` with your lab account |
| Copilot asks which workspace to use | check that `lab.env` exists (run the bootstrap) |
| Copilot reports `powerbi-modeling-mcp` failed to start | harmless: the skill falls back to editing the model as code |
| FabricIQ cannot find your model | expected in the lab: it signs in with your device's main account. Copilot answers with DAX instead (see Challenge 4) |
| A step fails twice | run the catch-up script for that challenge and continue |
| `npm` refuses Rayfin packages younger than 7 days | the app's `.npmrc` already allows them; run the install from the app folder |
