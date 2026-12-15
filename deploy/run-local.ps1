param([string]$DotnetExe = '', [string]$Url = 'http://127.0.0.1:5078')
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
if (!$DotnetExe) {
    $found = Get-Command dotnet -ErrorAction SilentlyContinue
    if ($found) { $DotnetExe = $found.Source }
    else { $DotnetExe = Join-Path (Split-Path $repo -Parent) '.tools\dotnet\dotnet.exe' }
}
if (!(Test-Path -LiteralPath $DotnetExe)) { throw 'Install .NET SDK 10 or provide -DotnetExe.' }
$env:DOTNET_ROOT = Split-Path $DotnetExe -Parent
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$local = Join-Path $repo '.env.local'
if (Test-Path -LiteralPath $local) {
    foreach ($line in Get-Content -LiteralPath $local -Encoding utf8) {
        if ($line -match '^\s*(#|$)') { continue }
        if ($line -notmatch '^([A-Za-z][A-Za-z0-9_]*)=(.*)$') { throw 'Invalid .env.local line; use NAME=value without shell commands.' }
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
}
if (!$env:DataDirectory) { $env:DataDirectory = Join-Path (Split-Path $repo -Parent) 'tmp\tripsplit-dev-data' }
Write-Host "TripSplit local: $Url (Ctrl+C to stop). Keys are loaded locally and never printed."
& $DotnetExe run --project (Join-Path $repo 'src\TripSplit.Web\TripSplit.Web.csproj') --no-launch-profile --urls $Url
exit $LASTEXITCODE
