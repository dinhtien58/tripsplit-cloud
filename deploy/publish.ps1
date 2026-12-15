param([string]$Dotnet = 'dotnet')
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
# A fresh staging directory prevents stale files from earlier builds entering a release.
# Keep previous staging directories intact; only replace the final generated archive.
$publishDir = Join-Path $repoRoot ("artifacts/staging-" + [guid]::NewGuid().ToString('N') + '/linux-x64')
& $Dotnet publish (Join-Path $repoRoot 'src/TripSplit.Web/TripSplit.Web.csproj') -c Release -r linux-x64 --self-contained true -o $publishDir --nologo
if ($LASTEXITCODE -ne 0) { throw 'Publish failed' }
$deployOutput = Join-Path $publishDir 'deploy'
New-Item -ItemType Directory -Path $deployOutput -Force | Out-Null
# Copy the files into the existing directory; copying the directory itself nests
# deploy/deploy on the second invocation. Infrastructure files are flat by design.
Get-ChildItem -LiteralPath $PSScriptRoot -Recurse -File | ForEach-Object {
    $relative = $_.FullName.Substring($PSScriptRoot.Length).TrimStart([char[]]'\/')
    $target = Join-Path $deployOutput $relative
    New-Item -ItemType Directory -Path (Split-Path $target -Parent) -Force | Out-Null
    Copy-Item -LiteralPath $_.FullName -Destination $target -Force
}
Push-Location $publishDir
try { tar -czf (Join-Path $repoRoot 'artifacts/tripsplit-linux-x64.tar.gz') . } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw 'Archive failed' }
Get-FileHash -LiteralPath (Join-Path $repoRoot 'artifacts/tripsplit-linux-x64.tar.gz') -Algorithm SHA256
