<#
.SYNOPSIS
  Close the loop: revenue targets saved in the Taxi Zone Action Center app show up in Power BI next to actual revenue.
  1. OneLake shortcut TaxiLakehouse Tables/dbo/zone_target -> the app's SQL database table dbo.ZoneTargets (replicated to OneLake)
  2. Table 'Zone Target' and the Targets measures in the deployed "NYC Taxi Analytics" model (only that workspace's copy)
  3. Report "NYC Taxi Targets", live connected to that model
  Every step first reads what is deployed and changes only what is missing or different, so it is safe to re-run.
.PARAMETER Refresh
  Reframe the model at the end, so targets saved a moment ago show up right away.
.PARAMETER Force
  Re-apply the model definition and republish the report even when they look up to date.
.EXAMPLE
  ./03-rayfin-app/close-the-loop/close-the-loop.ps1
#>
param([switch]$Refresh, [switch]$Force)
$ErrorActionPreference = "Stop"
$Here = $PSScriptRoot
$Root = Split-Path -Parent (Split-Path -Parent $Here)
$LabEnv = Join-Path $Root "lab.env"
if (-not (Test-Path $LabEnv)) { throw "lab.env not found: run ./00-setup/bootstrap.ps1 -Workspace '<workspace name>' first." }
$cfg = @{}
Get-Content $LabEnv | Where-Object { $_ -match '^\s*([A-Z_]+)="?(.*?)"?\s*$' } | ForEach-Object { $cfg[$Matches[1]] = $Matches[2] }

$App = "Taxi Zone Action Center"; $Model = "NYC Taxi Analytics"; $Report = "NYC Taxi Targets"; $Shortcut = "zone_target"
$ws = $cfg.FABRIC_WORKSPACE; $wsId = $cfg.FABRIC_WORKSPACE_ID; $lh = $cfg.TAXI_LAKEHOUSE_ID
$py = if (Get-Command python -ErrorAction SilentlyContinue) { "python" } elseif (Get-Command python3 -ErrorAction SilentlyContinue) { "python3" } else { throw "Python 3.10 or later is required." }
$helper = Join-Path $Here "close_the_loop.py"
$work = Join-Path $Here ".work"

function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Invoke-Fab { $out = & fab @args; if ($LASTEXITCODE -ne 0) { throw "fab $($args -join ' ') failed" }; return $out }
function Get-Value { $v = ((Invoke-Fab @args) -join "").Trim().Trim('"'); if ($v -eq "null") { "" } else { $v } }
function Invoke-Helper { & $py $helper @args | Out-Host; return $LASTEXITCODE }

if (Test-Path $work) { Remove-Item -Recurse -Force $work }
New-Item -ItemType Directory -Path $work | Out-Null
try {
  Step "1/3 OneLake shortcut TaxiLakehouse/Tables/dbo/$Shortcut"
  $db = Get-Value api "workspaces/$wsId/items" -P "type=SQLDatabase" -q "text.value[?displayName=='$App'].id | [0]"
  if (-not $db) { throw "SQL database '$App' not found in '$ws'. Deploy the app first: ./03-rayfin-app/deploy.ps1" }
  $listing = (Invoke-Fab ls --json "$ws.Workspace/$App.SQLDatabase/Tables/dbo") -join "`n" | ConvertFrom-Json
  $sourceTable = $listing.result.data.name | Where-Object { $_ -in @("ZoneTargets", "ZoneTarget") } | Select-Object -First 1
  if (-not $sourceTable) { throw "table ZoneTargets not found in OneLake for the app's SQL database $db" }
  $targetPath = "Tables/dbo/$sourceTable"
  Write-Host "app SQL database $db, replicated table $targetPath"

  $scUrl = "workspaces/$wsId/items/$lh/shortcuts/Tables/dbo/$Shortcut"
  $current = (Invoke-Fab api $scUrl -q "{status: status_code, target: text.target.oneLake}") -join "`n" | ConvertFrom-Json
  $want = "$wsId|$db|$targetPath"
  $have = "$($current.target.workspaceId)|$($current.target.itemId)|$($current.target.path)"
  if ($current.status -eq 200 -and $have -eq $want) {
    Write-Host "unchanged: $Shortcut already points at $targetPath"
  } else {
    if ($current.status -eq 200) {
      Write-Host "re-pointing $Shortcut (was $have)"
      Invoke-Fab api -X delete $scUrl -q status_code | Out-Null
    }
    $body = @{ path = "Tables/dbo"; name = $Shortcut; target = @{ oneLake = @{ workspaceId = $wsId; itemId = $db; path = $targetPath } } } | ConvertTo-Json -Depth 5 -Compress
    $bodyFile = Join-Path $work "shortcut.json"
    [System.IO.File]::WriteAllText($bodyFile, $body)
    $status = Get-Value api -X post "workspaces/$wsId/items/$lh/shortcuts" -i $bodyFile -q status_code
    if ($status -notin @("200", "201")) { throw "creating the shortcut failed (HTTP $status)" }
    Write-Host "created: Tables/dbo/$Shortcut -> $App/$targetPath"
  }

  Step "2/3 Table 'Zone Target' and the Targets measures in '$Model'"
  $ds = Get-Value api -A powerbi "groups/$wsId/datasets" -q "text.value[?name=='$Model'].id | [0]"
  if (-not $ds) { throw "semantic model '$Model' not found. Run ./scripts/catchup-semantic-model.ps1 first." }
  $rc = 1
  if (-not $Force) { $rc = Invoke-Helper model-check $wsId $ds }
  if ($rc -eq 0) {
    Write-Host "unchanged: model $ds already has 'Zone Target' and the Targets measures"
  } elseif ($rc -eq 1) {
    Write-Host "exporting the model definition (1-2 minutes on F2)"
    Invoke-Fab export "$ws.Workspace/$Model.SemanticModel" -o $work -f | Out-Null
    $patch = (& $py $helper model-patch (Join-Path $work "$Model.SemanticModel")) -join ""
    if ($patch -eq "changed") {
      Write-Host "importing the extended definition (1-4 minutes on F2)"
      Invoke-Fab import "$ws.Workspace/$Model.SemanticModel" -i (Join-Path $work "$Model.SemanticModel") -f | Out-Null
    } else { Write-Host "the definition already has the additions" }
    Write-Host -NoNewline "refresh (reframe): "
    if ((Invoke-Helper refresh $wsId $ds) -ne 0) { throw "refresh failed: open the model's refresh history in Fabric" }
    if ((Invoke-Helper model-check $wsId $ds) -ne 0) { throw "the model still differs from ./model after the import" }
    Write-Host "existing totals:"
    if ((Invoke-Helper totals $wsId $ds) -ne 0) { throw "Trips or Revenue changed: compare the model with 01-semantic-model/model-spec.md" }
    $Refresh = $false
  } else { throw "could not read model $ds (see the message above)" }

  Step "3/3 Report '$Report'"
  & $py $helper report-render (Join-Path $work "rendered") $ws $ds | Out-Null
  $rendered = Join-Path $work "rendered/$Report.Report"
  if (Get-Command powerbi-report-author -ErrorAction SilentlyContinue) {
    $errors = ((powerbi-report-author validate $rendered) -join "" | ConvertFrom-Json).data.errorCount
    if ($errors -ne 0) { throw "powerbi-report-author validate found $errors errors in $rendered" }
    Write-Host "validated: 0 errors"
  }
  $rid = Get-Value api "workspaces/$wsId/reports" -q "text.value[?displayName=='$Report'].id | [0]"
  $publish = $true
  if ($rid -and -not $Force) {
    New-Item -ItemType Directory -Force (Join-Path $work "deployed") | Out-Null
    Invoke-Fab export "$ws.Workspace/$Report.Report" -o (Join-Path $work "deployed") -f | Out-Null
    if ((Invoke-Helper report-same (Join-Path $work "deployed/$Report.Report") $rendered) -eq 0) {
      Write-Host "unchanged: report $rid matches the template"
      $publish = $false
    }
  }
  if ($publish) {
    Invoke-Fab import "$ws.Workspace/$Report.Report" -i $rendered -f | Out-Null
    $rid = Get-Value api "workspaces/$wsId/reports" -q "text.value[?displayName=='$Report'].id | [0]"
    Write-Host "published: report $rid bound to model $ds"
  }

  if ($Refresh) {
    Step "Reframing '$Model' on the latest targets"
    if ((Invoke-Helper refresh $wsId $ds) -ne 0) { throw "refresh failed" }
  }
  $targets = (& $py $helper targets $wsId $ds) -join ""
  Write-Host "targets in the model now: $targets"
  Write-Host "Open the report: https://app.powerbi.com/groups/$wsId/reports/$rid" -ForegroundColor Green
}
finally { Remove-Item -Recurse -Force $work -ErrorAction SilentlyContinue }
