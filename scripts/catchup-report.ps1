<#
.SYNOPSIS
  Catch-up for Challenge 2: publishes the reference "NYC Taxi Operations" report into your workspace,
  bound to your "NYC Taxi Analytics" model. Replaces your own report with the same name, so use it only when stuck.
.EXAMPLE
  ./scripts/catchup-report.ps1
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$LabEnv = Join-Path $Root "lab.env"
if (-not (Test-Path $LabEnv)) { throw "lab.env not found: run ./00-setup/bootstrap.ps1 -Workspace '<workspace name>' first." }
$cfg = @{}
Get-Content $LabEnv | Where-Object { $_ -match '^\s*([A-Z_]+)="?(.*?)"?\s*$' } | ForEach-Object { $cfg[$Matches[1]] = $Matches[2] }
$Model = "NYC Taxi Analytics"; $Report = "NYC Taxi Operations"
$ws = $cfg.FABRIC_WORKSPACE; $wsId = $cfg.FABRIC_WORKSPACE_ID

function Invoke-Fab { $out = & fab @args; if ($LASTEXITCODE -ne 0) { throw "fab $($args -join ' ') failed" }; return $out }

$ds = ((Invoke-Fab api -A powerbi "groups/$wsId/datasets" -q "text.value[?name=='$Model'].id | [0]") -join "").Trim().Trim('"')
if (-not $ds -or $ds -eq "null") { throw "Semantic model '$Model' not found. Run ./scripts/catchup-semantic-model.ps1 first." }

Write-Host "==> Publishing reference report '$Report' bound to model $ds" -ForegroundColor Cyan
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  Copy-Item -Recurse -Path (Join-Path $Root "02-report/reference/$Report.Report") -Destination $tmp
  $pbir = Join-Path $tmp "$Report.Report/definition.pbir"
  $text = (Get-Content -Raw $pbir).Replace("{{WORKSPACE_NAME}}", $ws).Replace("{{SEMANTIC_MODEL_ID}}", $ds)
  [System.IO.File]::WriteAllText($pbir, $text)
  Invoke-Fab import "$ws.Workspace/$Report.Report" -i (Join-Path $tmp "$Report.Report") -f | Out-Host
}
finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }

$rid = ((Invoke-Fab get "$ws.Workspace/$Report.Report" -q id) -join "").Trim().Trim('"')
Write-Host "Open your report: https://app.powerbi.com/groups/$wsId/reports/$rid" -ForegroundColor Green
