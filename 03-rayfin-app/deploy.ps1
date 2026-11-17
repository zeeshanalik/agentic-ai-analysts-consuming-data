<#
.SYNOPSIS
  Deploys the pre-built "Taxi Zone Action Center" Rayfin app to your workspace, connected to your
  "NYC Taxi Analytics" semantic model. Safe to re-run: a second run updates the same app.
.EXAMPLE
  ./03-rayfin-app/deploy.ps1
#>
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$App = Join-Path $Root "03-rayfin-app/taxi-zone-action-center"
$AppName = "Taxi Zone Action Center"; $Model = "NYC Taxi Analytics"
$env:RAYFIN_TELEMETRY_OPTOUT = "1"
$LabEnv = Join-Path $Root "lab.env"
if (-not (Test-Path $LabEnv)) { throw "lab.env not found: run ./00-setup/bootstrap.ps1 -Workspace '<workspace name>' first." }
$cfg = @{}
Get-Content $LabEnv | Where-Object { $_ -match '^\s*([A-Z_]+)="?(.*?)"?\s*$' } | ForEach-Object { $cfg[$Matches[1]] = $Matches[2] }
$wsId = $cfg.FABRIC_WORKSPACE_ID
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "Node.js is missing: install Node.js 22 or 24 LTS." }

Write-Host "==> Finding your semantic model '$Model'" -ForegroundColor Cyan
$modelId = ((& fab api -A powerbi "groups/$wsId/datasets" -q "text.value[?name=='$Model'].id | [0]") -join "").Trim().Trim('"')
if (-not $modelId -or $modelId -eq "null") { throw "'$Model' not found. Finish Challenge 1 or run ./scripts/catchup-semantic-model.ps1." }
$tenant = if (((& fab auth status 2>&1) -join "`n") -match 'Tenant ID: ([0-9a-f-]+)') { $Matches[1] } else { "" }
Write-Host "model $modelId in workspace $wsId"

Write-Host "==> Pointing the app's connector at your model" -ForegroundColor Cyan
$yml = Join-Path $App "rayfin/rayfin.yml"
$text = Get-Content -Raw $yml
$pattern = '(- name: taximodel\s+type: fabric-semanticmodel\s+config:\s+workspaceId: )\S+(\s+itemId: )\S+'
if (-not ([regex]::IsMatch($text, $pattern))) { throw "Could not find the taximodel connector in rayfin/rayfin.yml" }
$text = [regex]::Replace($text, $pattern, { param($m) $m.Groups[1].Value + $wsId + $m.Groups[2].Value + $modelId })
[System.IO.File]::WriteAllText($yml, $text)

Push-Location $App
try {
  Write-Host "==> Installing the app (first run takes a few minutes)" -ForegroundColor Cyan
  npm install --no-audit --no-fund --loglevel=error
  if ($LASTEXITCODE -ne 0) { throw "npm install failed" }

  Write-Host "==> Signing in to Rayfin (a browser window may open: use your lab account)" -ForegroundColor Cyan
  npx rayfin login -t $tenant
  if ($LASTEXITCODE -ne 0) { throw "Rayfin sign-in failed" }

  Write-Host "==> Deploying to '$($cfg.FABRIC_WORKSPACE)'" -ForegroundColor Cyan
  $raw = (npx rayfin up --workspace-id $wsId --item-name $AppName --yes --json) -join "`n"
  $json = $raw.Substring([Math]::Max(0, $raw.IndexOf("{"))) | ConvertFrom-Json -ErrorAction SilentlyContinue
  if (-not $json -or $json.status -ne "success") { Write-Host $raw; throw "Deployment failed (see above). Re-run this script; it continues where it stopped." }
  Write-Host ""
  Write-Host "Your app is live: $($json.deployment.hostingUrl)" -ForegroundColor Green
  Write-Host "Open it, pick September 2026, open a zone, set a target and add an action."
}
finally { Pop-Location }
