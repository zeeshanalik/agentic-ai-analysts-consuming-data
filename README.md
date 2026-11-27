# Agentic AI for Analysts: Consuming Data

**From data to insights, apps and action.** In this one-hour hands-on challenge you let AI build a semantic model, make it ready for AI and build an interactive Power BI report. Then you talk to your governed data in plain language and hunt for the stories hidden in it. Along the way, your presenter shows how the same model powers a Fabric app (Rayfin) that writes decisions back, and you join in from your own device.

You work with real **NYC yellow taxi trips (July to September 2026, about 10 million trips)** as an analyst for a taxi fleet's operations team.

```text
NYC TLC open data ──► TaxiLakehouse ──► NYC Taxi Analytics ──► NYC Taxi Operations ──► NYC Taxi Analyst ──► Taxi Zone Action Center
  (bootstrap)          (star schema)     (semantic model, AI)    (report, AI)           (data agent)          (app demo, writeback)
```

| Time | Part | You do |
|---|---|---|
| 0:00 | Welcome and Challenge 0: bootstrap (5 min) | start one command; it loads your lakehouse in about 2 minutes while your presenter shows where you'll end up |
| 0:05 | Why agentic AI for analysts (5 min) | a short talk on how AI changes the analyst's job |
| 0:10 | Challenge 1: semantic model (12 min) | two prompts, one paste in Fabric |
| 0:22 | Challenge 2: report (10 min) | one prompt; while it builds, watch the app demo and join it from your own device |
| 0:32 | From insight to action (3 min) | open your finished report; watch a target set in the app appear in Power BI |
| 0:35 | Challenge 3: talk to your data (15 min) | ask Copilot, create a data agent, solve the insight hunt |
| 0:50 | Wrap-up (10 min) | key takeaways and questions; catch up on anything you missed |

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
| Azure CLI and Fabric CLI | `az login --tenant <lab tenant>` and `uv tool install ms-fabric-cli`, then `fab auth login` |
| Power BI report CLI | `npm install -g @microsoft/powerbi-report-authoring-cli` |
| Node.js 22 or 24 LTS, Python 3.10+ | for the CLIs and the scripts |

Sign in to every tool with your **lab account**, not your company account.

Clone this repository and open a terminal in its folder. You don't install any Copilot plugins yourself: the lab folder tells Copilot to use the tested version of the Fabric skills here (`.github/copilot/settings.json`), without changing your other projects.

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
copilot --allow-all
```

The first time, Copilot asks whether you trust the folder: choose **2. Yes, and remember this folder**. It shows the lab's welcome message and loads the Fabric skills.

> **Why `--allow-all`?** Building the model, the AI readiness and the report takes Copilot about 40 commands (`az`, `fab`, the report CLI) on your laptop, and approving each one takes longer than the build. In this lab that is safe: you use a lab account, a lab workspace and specs you approved. At work, start Copilot without it and review what it asks to run. Forgot it? Type `/allow-all`.

Type `/new` before each prompt in this lab: every step then starts with a fresh conversation. The specs carry everything Copilot needs, so the result is the same and it uses fewer AI credits.

Copilot also reads `.github/copilot-instructions.md`, the lab's "constitution", and the specs it points to. That is why every prompt in this lab is one sentence: the specs carry the details, so everyone gets the same result.

**Prompt 1: build**

```text
Build the NYC Taxi Analytics semantic model from 01-semantic-model/model-spec.md and verify it.
```

While Copilot works (about 4 minutes), it designs the Direct Lake star schema, writes 16 measures as code (TMDL), deploys the model to your workspace and runs the validation query.

**Done when** Copilot's checkpoint table shows `PASS` on every row, including September in Manhattan: **3,196,961 trips and $89,001,169**. Open the model in Fabric to see the star schema it built.

**Prompt 2: make it AI-ready**

```text
Make NYC Taxi Analytics AI-ready from 01-semantic-model/ai-readiness.md and verify it.
```

While Copilot works (about 4 minutes), it reviews the model against AI-readiness criteria, improves descriptions in your business vocabulary, checks which fields are hidden, and redeploys.

**Done when** the checkpoint table shows `PASS` on every row and Copilot prints the AI instructions.

**Your turn in Fabric:** open the **NYC Taxi Analytics** model in your workspace, select **Prep data for AI**, open **AI instructions**, paste the text Copilot gave you, and save. Your model now tells every AI that uses it what your business words mean.

> Stuck? `./scripts/catchup-semantic-model.sh` (or `.ps1`) deploys the reference model and checks it.

## Challenge 2: Let AI build your report

**Prompt 3**

```text
Build the NYC Taxi Operations report from 02-report/report-spec.md and verify it.
```

While Copilot works (2 to 8 minutes, depending on the model), it writes the report as code (PBIR) with the lab's theme, validates it, renders a screenshot to check its own work, and publishes it. Meanwhile, watch the app demo below and join in.

**Done when** the checkpoint table shows `PASS` on every row. Open the report link Copilot gives you and click around: every visual filters the others.

> Stuck? `./scripts/catchup-report.sh` (or `.ps1`) publishes the reference report bound to your model.
>
> At home: plan your own report from a brief with `Plan the NYC Taxi Operations report from 02-report/report-brief.md on my NYC Taxi Analytics model.` The skill writes a spec and waits for your approval before it builds anything.

## Watch and join: from insight to action

Power BI shows you which zones underperform. Your presenter's **Taxi Zone Action Center** lets the team act on it. It is a Fabric app built with Rayfin that reads zone performance live from the same semantic model and **writes targets and actions back** to its own SQL database in Fabric. Look out for:

- the map of New York and the time-lapse of July to September: which zone lights up, and when?
- a target and an action written back, and the targets showing up in Power BI;
- your own actions arriving on the board.

**Join in:** open the link (or scan the QR code) your presenter shows, sign in with your lab account, pick a zone and add an action. It appears on the presenter's action board within seconds.

![Taxi Zone Action Center](03-rayfin-app/screenshots/city-map.png)

> At home: `03-rayfin-app/README.md` shows how GitHub Copilot built the app from a brief, and `./03-rayfin-app/deploy.sh` deploys your own copy.

## Challenge 3: Talk to your data

**Ask GitHub Copilot.** The constitution tells Copilot to answer from your own model with DAX:

```text
Among pickup zones with at least 10,000 trips, which five had the highest revenue per hour in September 2026, and how do they compare with the Manhattan average?
```

You should see Flushing Meadows-Corona Park ($166.69), LaGuardia Airport ($124.41), JFK Airport ($105.65), Battery Park City ($105.57) and Times Sq/Theatre District ($104.64), against a Manhattan average of $100.09.

> At home, with your own tenant, just ask your question: Copilot uses the `fabriciq` skill and the FabricIQ server. In the lab that server signs in with your device's main (company) account, so it cannot see your lab workspace.

**Create your data agent**, a governed chat over your model that anyone in your organization can use:

```bash
python3 04-talk-to-your-data/create_data_agent.py
```

Open **NYC Taxi Analyst** in your workspace and ask: *"Which 3 pickup zones had the highest revenue in September 2026?"* (JFK Airport $11,691,699, LaGuardia Airport $6,973,565, Midtown Center $4,009,291).

**The insight hunt.** Four mysteries are hidden in the data. Ask your data agent the question, then work out what happened in New York. Your presenter reveals the answers.

| Mystery | Ask your data agent |
|---|---|
| 1. The 8x day | *Among pickup zones that average at least 100 trips per day, which zone had the biggest single-day jump in Q3 2026 as a multiple of its own average trips per day? Show its top 3 days.* |
| 2. The quiet city | *Which dates in Q3 2026 had the fewest trips compared with the average for the same day of the week?* |
| 3. The airport rush | *Which dates in Q3 2026 had the most airport pickups?* |
| 4. Bonus: after dark | *Which Brooklyn pickup zones have the highest ratio of trips per day at weekends to trips per day on weekdays?* |

Precise questions get precise answers. Try a vague version too, such as *"Which zone had the most unusual day?"*, and see how the answer changes.

**With a Microsoft 365 Copilot licence:** open the data agent, select **Publish** and tick **Publish to Agent Store**. In Microsoft 365 Copilot (or Teams), type `@NYC Taxi Analyst` and ask the same questions. It can take a minute before the agent appears. No licence? Watch the presenter's demo.

## Wrap-up

You described intent; AI did the build work, and you checked every result against numbers you can trust. The same pattern scales: a constitution and specs for your own data, catch-up scripts as your safety net, and governed semantic models as the contract between data, reports, apps and AI.

When you are done: `./scripts/cleanup.sh` removes the lab items from your workspace.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `You are not signed in to Fabric` | `fab auth login` with your lab account |
| Copilot doesn't use the Fabric skills | start `copilot --allow-all` in the lab folder and choose **Yes, and remember this folder**; `./00-setup/preflight.sh` checks it |
| Copilot asks before every command | type `/allow-all` (see Challenge 1) |
| Copilot asks which workspace to use | check that `lab.env` exists (run the bootstrap) |
| A checkpoint row shows `FAIL` | ask Copilot to fix that row; if it fails twice, run the catch-up script for that challenge |
| FabricIQ cannot find your model | expected in the lab: it signs in with your device's main account. Copilot answers with DAX instead (see Challenge 3) |
| The data agent says it cannot get the data | ask again; the first question after creating the agent can time out |
