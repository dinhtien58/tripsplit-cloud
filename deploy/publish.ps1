param([string]$Dotnet = 'dotnet')
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$publishDir = Join-Path $repoRoot 'artifacts/linux-x64'
& $Dotnet publish (Join-Path $repoRoot 'src/TripSplit.Web/TripSplit.Web.csproj') -c Release -r linux-x64 --self-contained true -o $publishDir --nologo
if ($LASTEXITCODE -ne 0) { throw 'Publish failed' }
$deployOutput = Join-Path $publishDir 'deploy'
New-Item -ItemType Directory -Path $deployOutput -Force | Out-Null
# Copy the files into the existing directory; copying the directory itself nests
# deploy/deploy on the second invocation. Infrastructure files are flat by design.
Get-ChildItem -LiteralPath $PSScriptRoot -File | Copy-Item -Destination $deployOutput -Force
Push-Location $publishDir
try { tar -czf (Join-Path $repoRoot 'artifacts/tripsplit-linux-x64.tar.gz') . } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw 'Archive failed' }
Get-FileHash -LiteralPath (Join-Path $repoRoot 'artifacts/tripsplit-linux-x64.tar.gz') -Algorithm SHA256
