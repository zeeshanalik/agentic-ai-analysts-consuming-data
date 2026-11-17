<#
.SYNOPSIS
  Pre-flight check for the "Agentic AI for Analysts: Consuming Data" lab (read-only: it changes nothing).
.EXAMPLE
  ./00-setup/preflight.ps1
#>
$Root = Split-Path -Parent $PSScriptRoot
$TestedSkills = [version]"0.3.22"   # skills-for-fabric version this lab was tested with
$script:fails = 0
function Ok($text) { Write-Host "  [ok] $text" -ForegroundColor Green }
function Warn($text, $fix) { Write-Host "  [!]  $text" -ForegroundColor Yellow; Write-Host "       $fix" }
function Bad($text, $fix) { Write-Host "  [x]  $text" -ForegroundColor Red; Write-Host "       $fix"; $script:fails++ }
function Has($cmd) { return [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

Write-Host "Tools"
if (Has copilot) { Ok "GitHub Copilot CLI $((copilot --version 2>$null | Select-Object -First 1))" } else { Bad "GitHub Copilot CLI missing" "npm install -g @github/copilot" }
if (Has node) {
  $major = [int]((node --version) -replace '^v(\d+).*', '$1')
  if ($major -in 22, 24) { Ok "Node.js $(node --version)" } else { Warn "Node.js $(node --version) is not an LTS version Rayfin supports" "install Node.js 22 or 24 LTS" }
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

Write-Host "Copilot skills"
$plugins = ((copilot plugin list 2>$null) -join "`n")
foreach ($p in "fabric-skills@fabric-collection", "powerbi-authoring@fabric-collection") {
  if ($plugins -match [regex]::Escape($p) + ' \(v([0-9.]+)\)') {
    $v = [version]$Matches[1]
    Ok "$p v$v"
    if ($p -like "fabric-skills*" -and $v -lt $TestedSkills) { Warn "fabric-skills v$v is older than the tested v$TestedSkills" "in Copilot: /plugin update fabric-skills@fabric-collection" }
  } else { Bad "$p missing" "in Copilot: /plugin marketplace add microsoft/skills-for-fabric, then /plugin install $p" }
}
if ($plugins -match "@powerbi-agentic-plugins") { Warn "the archived powerbi-agentic-plugins bundle is installed" "it duplicates skills-for-fabric; remove it: copilot plugin uninstall powerbi@powerbi-agentic-plugins" }

Write-Host "Lab"
$labEnv = Join-Path $Root "lab.env"
if (Test-Path $labEnv) {
  $ws = (Select-String -Path $labEnv -Pattern '^FABRIC_WORKSPACE="?(.*?)"?$').Matches[0].Groups[1].Value
  Ok "lab.env found (workspace $ws)"
} else { Warn "lab.env not found yet" "run ./00-setup/bootstrap.ps1 -Workspace '<your workspace name>'" }

Write-Host ""
if ($script:fails -eq 0) { Write-Host "All set. Start with Challenge 0." -ForegroundColor Green }
else { Write-Host "$($script:fails) item(s) need attention (see the fixes above)." -ForegroundColor Yellow; exit 1 }
