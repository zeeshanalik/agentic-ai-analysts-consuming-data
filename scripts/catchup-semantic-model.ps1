<#
.SYNOPSIS
  Catch-up for Challenge 1: deploys the reference "NYC Taxi Analytics" semantic model into your workspace,
  refreshes it and checks the totals. Replaces your own model with the same name, so use it only when stuck.
.EXAMPLE
  ./scripts/catchup-semantic-model.ps1
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$LabEnv = Join-Path $Root "lab.env"
if (-not (Test-Path $LabEnv)) { throw "lab.env not found: run ./00-setup/bootstrap.ps1 -Workspace '<workspace name>' first." }
$cfg = @{}
Get-Content $LabEnv | Where-Object { $_ -match '^\s*([A-Z_]+)="?(.*?)"?\s*$' } | ForEach-Object { $cfg[$Matches[1]] = $Matches[2] }
$Model = "NYC Taxi Analytics"
$ws = $cfg.FABRIC_WORKSPACE; $wsId = $cfg.FABRIC_WORKSPACE_ID; $lhId = $cfg.TAXI_LAKEHOUSE_ID

function Invoke-Fab { $out = & fab @args; if ($LASTEXITCODE -ne 0) { throw "fab $($args -join ' ') failed" }; return $out }

Write-Host "==> Deploying reference model '$Model' to '$ws'" -ForegroundColor Cyan
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  Copy-Item -Recurse -Path (Join-Path $Root "01-semantic-model/reference/$Model.SemanticModel") -Destination $tmp
  $expr = Join-Path $tmp "$Model.SemanticModel/definition/expressions.tmdl"
  $text = (Get-Content -Raw $expr).Replace("{{WORKSPACE_ID}}", $wsId).Replace("{{LAKEHOUSE_ID}}", $lhId)
  [System.IO.File]::WriteAllText($expr, $text)
  Invoke-Fab import "$ws.Workspace/$Model.SemanticModel" -i (Join-Path $tmp "$Model.SemanticModel") -f | Out-Host
}
finally { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }

$ds = ((Invoke-Fab api -A powerbi "groups/$wsId/datasets" -q "text.value[?name=='$Model'].id | [0]") -join "").Trim().Trim('"')
Write-Host "==> Refreshing (Direct Lake framing), dataset $ds" -ForegroundColor Cyan
Invoke-Fab api -A powerbi -X post "groups/$wsId/datasets/$ds/refreshes" -i '{"notifyOption":"NoNotification"}' | Out-Null
$status = "Unknown"
for ($i = 0; $i -lt 40 -and $status -eq "Unknown"; $i++) {
  Start-Sleep -Seconds 6
  $status = ((Invoke-Fab api -A powerbi "groups/$wsId/datasets/$ds/refreshes" -P '$top=1' -q "text.value[0].status") -join "").Trim().Trim('"')
}
Write-Host "refresh status: $status"
if ($status -ne "Completed") { throw "Refresh did not complete. Open the model in Fabric to see the error." }

Write-Host "==> Validating" -ForegroundColor Cyan
$query = '{"queries":[{"query":"EVALUATE ROW(\"Trips\", [Trips], \"Revenue\", ROUND([Revenue], 0), \"Tip %\", ROUND([Tip %], 3))"}]}'
Invoke-Fab api -A powerbi -X post "groups/$wsId/datasets/$ds/executeQueries" -i $query -q "text.results[0].tables[0].rows[0]" | Out-Host
Write-Host "Expected: Trips 10146220, Revenue 312536305, Tip % 0.13. You can continue with Challenge 2." -ForegroundColor Green
