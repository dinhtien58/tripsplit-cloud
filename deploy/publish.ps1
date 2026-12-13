param([string]$Dotnet = 'dotnet')
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$publishDir = Join-Path $repoRoot 'artifacts/linux-x64'
& $Dotnet publish (Join-Path $repoRoot 'src/TripSplit.Web/TripSplit.Web.csproj') -c Release -r linux-x64 --self-contained true -o $publishDir --nologo
if ($LASTEXITCODE -ne 0) { throw 'Publish failed' }
Copy-Item -LiteralPath $PSScriptRoot -Destination (Join-Path $publishDir 'deploy') -Recurse -Force
Push-Location $publishDir
try { tar -czf (Join-Path $repoRoot 'artifacts/tripsplit-linux-x64.tar.gz') . } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw 'Archive failed' }
Get-FileHash -LiteralPath (Join-Path $repoRoot 'artifacts/tripsplit-linux-x64.tar.gz') -Algorithm SHA256
