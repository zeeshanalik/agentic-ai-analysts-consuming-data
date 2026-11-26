<#
.SYNOPSIS
  Pre-flight check for the "Agentic AI for Analysts: Consuming Data" lab (read-only: it changes nothing).
.EXAMPLE
  ./00-setup/preflight.ps1
#>
$Root = Split-Path -Parent $PSScriptRoot
$script:fails = 0
function Ok($text) { Write-Host "  [ok] $text" -ForegroundColor Green }
function Warn($text, $fix) { Write-Host "  [!]  $text" -ForegroundColor Yellow; Write-Host "       $fix" }
function Bad($text, $fix) { Write-Host "  [x]  $text" -ForegroundColor Red; Write-Host "       $fix"; $script:fails++ }
function Has($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host "Tools"
if (Has copilot) { Ok "GitHub Copilot CLI $((copilot --version 2>$null | Select-Object -First 1))" } else { Bad "GitHub Copilot CLI missing" "npm install -g @github/copilot" }
if (Has node) {
  $major = [int]((node --version) -replace '^v(\d+).*', '$1')
  if ($major -ge 22) { Ok "Node.js $(node --version)" } else { Warn "Node.js $(node --version) is too old for the Copilot and report CLIs" "install Node.js 22 or 24 LTS" }
} else { Bad "Node.js missing" "install Node.js 22 or 24 LTS from https://nodejs.org" }
$py = if (Has python) { "python" } elseif (Has python3) { "python3" } else { $null }
if ($py -and (& $py -c "import sys; print(sys.version_info >= (3, 10))") -eq "True") { Ok "Python $((& $py --version) -replace 'Python ', '')" } else { Bad "Python 3.10 or later missing" "install Python 3.12 or later" }
if (Has az) { Ok "Azure CLI" } else { Bad "Azure CLI missing" "https://aka.ms/installazurecli" }
if (Has fab) { Ok "Fabric CLI" } else { Bad "Fabric CLI missing" "uv tool install ms-fabric-cli   (or: pip install ms-fabric-cli)" }
if (Has powerbi-report-author) { Ok "Power BI report CLI $(powerbi-report-author --version)" } else { Bad "Power BI report CLI missing" "npm install -g @microsoft/powerbi-report-authoring-cli" }

Write-Host "Sign-in"
$azTenant = (az account show --query tenantId -o tsv 2>$null)
$fabStatus = ((fab auth status 2>&1) -join "`n")
$fabTenant = if ($fabStatus -match 'Tenant ID: ([0-9a-f-]+)') { $Matches[1] } else { "" }
$fabUser = if ($fabStatus -match 'Account: (\S+)') { $Matches[1] } else { "" }
if ($azTenant) { Ok "az signed in (tenant $azTenant)" } else { Bad "az not signed in" "az login --tenant <lab tenant>" }
if ($fabStatus -match "Logged In: True") { Ok "fab signed in as $fabUser" } else { Bad "fab not signed in" "fab auth login" }
if ($azTenant -and $fabTenant -and ($azTenant -ne $fabTenant)) { Bad "az and fab use different tenants" "sign both in to the lab tenant: az login --tenant $fabTenant" }

Write-Host "Copilot skills (installed by .github/copilot/settings.json for this folder only)"
$settings = Get-Content (Join-Path $Root ".github/copilot/settings.json") -Raw | ConvertFrom-Json
$pinned = $settings.extraKnownMarketplaces.'fabric-lab'.source.ref.TrimStart('v')
Push-Location $Root
$plugins = ((copilot plugin list 2>$null) -join "`n")
Pop-Location
foreach ($p in "fabric-skills@fabric-lab", "powerbi-authoring@fabric-lab") {
  $line = ($plugins -split "`n" | Where-Object { $_ -like "*$p*" } | Select-Object -First 1)
  if (-not $line) { Warn "$p not installed yet" "start copilot in this folder and choose 'Yes, and remember this folder'" }
  elseif ($line -match 'disabled') { Warn "$p is installed, but this folder is not trusted yet" "start copilot in this folder and choose 'Yes, and remember this folder'" }
  elseif ($line -match '\(v([0-9.]+)\)' -and $Matches[1] -ne $pinned) { Warn "$p is v$($Matches[1]), the lab is tested with v$pinned" "copilot plugin uninstall $p, then start copilot in this folder again" }
  else { Ok "$p v$pinned" }
}

Write-Host "Lab"
$labEnv = Join-Path $Root "lab.env"
if (Test-Path $labEnv) {
  $ws = (Select-String -Path $labEnv -Pattern '^FABRIC_WORKSPACE="?(.*?)"?$').Matches[0].Groups[1].Value
  Ok "lab.env found (workspace $ws)"
} else { Warn "lab.env not found yet" "run ./00-setup/bootstrap.ps1 -Workspace '<your workspace name>'" }

Write-Host ""
if ($script:fails -eq 0) { Write-Host "All set. Start with Challenge 0." -ForegroundColor Green }
else { Write-Host "$($script:fails) item(s) need attention (see the fixes above)." -ForegroundColor Yellow; exit 1 }
