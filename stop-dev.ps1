<#
.SYNOPSIS
Stops only process trees recorded by dev.ps1; unrelated port owners are untouched.
.EXAMPLE
.\stop-dev.ps1
#>
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$statePath = Join-Path $root '.dev-runtime\state.json'

if (-not (Test-Path -LiteralPath $statePath)) {
    Write-Host 'No managed development servers are recorded.'
    exit 0
}

try {
    $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    if ($state.version -ne 1) { throw "Unsupported state file: $statePath" }
    $remaining = @()
    foreach ($record in @($state.services)) {
        if (-not $record) { continue }
        $expectedDir = if ($record.name -eq 'backend' -and $record.variant -eq 'backend') {
            Join-Path $root 'backend\api_server'
        } elseif ($record.name -eq 'frontend' -and $record.variant -in @('frontend-local', 'frontend')) {
            Join-Path $root $record.variant
        } else { $null }
        if (-not $expectedDir -or $record.directory -ne $expectedDir) {
            Write-Warning "Skipping invalid state entry: $($record.name). No process was stopped."
            continue
        }
        $procId = [int]$record.pid
        $process = Get-Process -Id $procId -ErrorAction SilentlyContinue
        if (-not $process -or $process.ProcessName -ne 'powershell' -or
            $record.processName -ne 'powershell' -or
            $process.StartTime.ToUniversalTime().ToString('o') -ne $record.startTimeUtc) {
            Write-Host "Removing stale $($record.name) record; no matching managed process."
            continue
        }
        & taskkill.exe /F /T /PID $procId 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0 -and (Get-Process -Id $procId -ErrorAction SilentlyContinue)) {
            Write-Warning "Could not stop $($record.name) PID $procId. Its state was kept for retry."
            $remaining += $record
        } else {
            Write-Host "Stopped $($record.name) (PID $procId and child processes)." -ForegroundColor Green
        }
    }
    @{ version = 1; services = @($remaining) } | ConvertTo-Json -Depth 5 |
        Set-Content -LiteralPath $statePath -Encoding UTF8
    if ($remaining.Count -gt 0) { exit 1 }
    Write-Host 'All recorded development servers are stopped.'
} catch {
    Write-Error "Could not stop managed servers: $($_.Exception.Message)"
    exit 1
}
