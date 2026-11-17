<#
.SYNOPSIS
  Removes the lab items from your workspace (the workspace itself stays).
.EXAMPLE
  ./scripts/cleanup.ps1                 # asks for confirmation
  ./scripts/cleanup.ps1 -KeepData -Yes  # keep TaxiLakehouse and its notebook, no prompt
#>
param([switch]$KeepData, [switch]$Yes)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$LabEnv = Join-Path $Root "lab.env"
if (-not (Test-Path $LabEnv)) { Write-Host "lab.env not found: nothing to clean up."; exit 0 }
$cfg = @{}
Get-Content $LabEnv | Where-Object { $_ -match '^\s*([A-Z_]+)="?(.*?)"?\s*$' } | ForEach-Object { $cfg[$Matches[1]] = $Matches[2] }
$ws = $cfg.FABRIC_WORKSPACE; $wsId = $cfg.FABRIC_WORKSPACE_ID

$items = @("NYC Taxi Operations.Report", "Taxi Zone Action Center.AppBackend", "NYC Taxi Analytics.SemanticModel")
if (-not $KeepData) { $items += @("00_Bootstrap_TaxiLakehouse.Notebook", "TaxiLakehouse.Lakehouse") }

Write-Host "Workspace: $ws"
Write-Host "Will delete: NYC Taxi Analyst (data agent), $($items -join ', ')"
if (-not $Yes) {
  $answer = Read-Host "Continue? [y/N]"
  if ($answer -notmatch '^[Yy]$') { Write-Host "Cancelled."; exit 0 }
}

$agentId = ((& fab api "workspaces/$wsId/items" -P "type=DataAgent" -q "text.value[?displayName=='NYC Taxi Analyst'].id | [0]") -join "").Trim().Trim('"')
if ($agentId -and $agentId -ne "null") {
  & fab api -X delete "workspaces/$wsId/items/$agentId" | Out-Null
  Write-Host "deleted NYC Taxi Analyst"
}
foreach ($item in $items) {
  if (((& fab exists "$ws.Workspace/$item" 2>$null) -join "") -match "true") {
    & fab rm "$ws.Workspace/$item" -f | Out-Null
    Write-Host "deleted $item"
  }
}
Write-Host "Done."
