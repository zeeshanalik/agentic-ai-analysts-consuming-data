<#
.SYNOPSIS
  Bootstrap the NYC Taxi lakehouse for the "Agentic AI for Analysts: Consuming Data" challenge.

.EXAMPLE
  ./00-setup/bootstrap.ps1 -Workspace "My Workspace"
  ./00-setup/bootstrap.ps1 -Workspace "My Workspace" -Capacity "mycapacity"
  ./00-setup/bootstrap.ps1            # reuses the workspace stored in lab.env

.NOTES
  - Uses your existing workspace, or creates it on -Capacity when it does not exist yet.
  - Creates the lakehouse "TaxiLakehouse" (schemas enabled) when it is missing.
  - Imports the notebook "00_Bootstrap_TaxiLakehouse", binds it to the lakehouse and runs it.
  - Writes lab.env (workspace name and IDs) in the repository root for the AI agent and the other scripts.
  Safe to re-run: every step is idempotent and the notebook overwrites its tables.
#>
param(
  [string]$Workspace = "",
  [string]$Capacity = ""
)
$ErrorActionPreference = "Stop"
$Lakehouse = "TaxiLakehouse"
$Notebook = "00_Bootstrap_TaxiLakehouse"
$LabEnv = Join-Path $PSScriptRoot "../lab.env"
if (-not $Workspace -and (Test-Path $LabEnv)) {
  $line = Select-String -Path $LabEnv -Pattern '^FABRIC_WORKSPACE="?(.*?)"?$' | Select-Object -First 1
  if ($line) { $Workspace = $line.Matches[0].Groups[1].Value }
}
if (-not $Workspace) { throw "Usage: ./00-setup/bootstrap.ps1 -Workspace '<workspace name>' [-Capacity '<capacity name>']" }

function Step($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function Invoke-Fab {
  & fab @args
  if ($LASTEXITCODE -ne 0) { throw "fab $($args -join ' ') failed with exit code $LASTEXITCODE" }
}
function Test-FabPath($path) { return ((& fab exists $path 2>$null) -join "`n") -match "true" }

if (-not (Get-Command fab -ErrorAction SilentlyContinue)) { throw "The Fabric CLI (fab) is not installed. Install it with: uv tool install ms-fabric-cli" }
if (((& fab auth status 2>&1) -join "`n") -notmatch "Logged In: True") { throw "You are not signed in to Fabric. Run: fab auth login" }

$started = Get-Date

Step "Workspace '$Workspace'"
if (Test-FabPath "$Workspace.Workspace") { Write-Host "found" }
elseif ($Capacity) { Invoke-Fab create "$Workspace.Workspace" -P "capacityname=$Capacity" }
else { throw "Workspace '$Workspace' does not exist. Pass -Capacity to create it." }

Step "Lakehouse '$Lakehouse'"
if (Test-FabPath "$Workspace.Workspace/$Lakehouse.Lakehouse") { Write-Host "found" }
else { Invoke-Fab create "$Workspace.Workspace/$Lakehouse.Lakehouse" -P "enableSchemas=true" }

$wsId = ((& fab get "$Workspace.Workspace" -q id) -join "").Trim().Trim('"')
$lhId = ((& fab get "$Workspace.Workspace/$Lakehouse.Lakehouse" -q id) -join "").Trim().Trim('"')
Write-Host "workspace id: $wsId"
Write-Host "lakehouse id: $lhId"
@(
  "# Written by 00-setup/bootstrap. The AI agent and the scripts read this file.",
  "FABRIC_WORKSPACE=`"$Workspace`"",
  "FABRIC_WORKSPACE_ID=`"$wsId`"",
  "TAXI_LAKEHOUSE_ID=`"$lhId`""
) | Set-Content -Path $LabEnv -Encoding utf8
Write-Host "saved lab.env"

Step "Import notebook '$Notebook' (bound to $Lakehouse)"
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  Copy-Item -Recurse -Path (Join-Path $PSScriptRoot "notebooks/$Notebook.Notebook") -Destination $tmp
  $content = Join-Path $tmp "$Notebook.Notebook/notebook-content.py"
  $text = (Get-Content -Raw -Path $content).Replace("{{WORKSPACE_ID}}", $wsId).Replace("{{LAKEHOUSE_ID}}", $lhId)
  [System.IO.File]::WriteAllText($content, $text)
  Invoke-Fab import "$Workspace.Workspace/$Notebook.Notebook" -i (Join-Path $tmp "$Notebook.Notebook") --format .py -f
}
finally {
  Remove-Item -Recurse -Force -Path $tmp -ErrorAction SilentlyContinue
}

Step "Run notebook (this loads about 10 million trips; expect a few minutes)"
Invoke-Fab job run "$Workspace.Workspace/$Notebook.Notebook" --timeout 1800 --polling_interval 15

Step "Tables in $Lakehouse"
Invoke-Fab ls "$Workspace.Workspace/$Lakehouse.Lakehouse/Tables/dbo"

$seconds = [int]((Get-Date) - $started).TotalSeconds
Write-Host "`nDone in ${seconds}s. Your lakehouse is ready for the challenge." -ForegroundColor Green
