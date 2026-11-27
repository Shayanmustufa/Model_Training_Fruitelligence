<#
.SYNOPSIS
Starts the FYP frontend and backend in hidden, tracked process trees.
.EXAMPLE
.\dev.ps1
.EXAMPLE
.\dev.ps1 -FrontendPort 3100 -BackendPort 8100
#>
[CmdletBinding()]
param(
    [ValidateSet('frontend')][string]$Frontend = 'frontend',
    [ValidateRange(1024, 65535)][int]$FrontendPort = 3000,
    [ValidateRange(1024, 65535)][int]$BackendPort = 8000
)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$runtimeDir = Join-Path $root '.dev-runtime'
$statePath = Join-Path $runtimeDir 'state.json'
$records = @()
$newRecords = @()

function Save-State {
    $state = @{ version = 1; services = @($script:records) }
    $state | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $statePath -Encoding UTF8
}
function Get-ManagedProcess($Record) {
    $process = Get-Process -Id $Record.pid -ErrorAction SilentlyContinue
    if ($process -and $process.ProcessName -eq 'powershell' -and
        $Record.processName -eq 'powershell' -and
        $process.StartTime.ToUniversalTime().ToString('o') -eq $Record.startTimeUtc) {
        return $process
    }
    return $null
}
function Get-Listeners([int]$Port) {
    # netstat also works on Windows installations without Get-NetTCPConnection.
    $owners = @(& netstat.exe -ano -p TCP | ForEach-Object {
        $parts = $_.Trim() -split '\s+'
        if ($parts.Count -ge 5 -and $parts[3] -eq 'LISTENING' -and
            $parts[1] -match (':' + $Port + '$')) { [int]$parts[4] }
    })
    return @($owners | Sort-Object -Unique)
}
function Test-Descendant([int]$ProcessId, [int]$AncestorId) {
    for ($depth = 0; $depth -lt 32 -and $ProcessId -gt 0; $depth++) {
        if ($ProcessId -eq $AncestorId) { return $true }
        $child = Get-CimInstance Win32_Process -Filter "ProcessId = $ProcessId" -ErrorAction SilentlyContinue
        if (-not $child) { return $false }
        $ProcessId = [int]$child.ParentProcessId
    }
    return $false
}
function Assert-PortOwner($Record) {
    foreach ($ownerId in @(Get-Listeners $Record.port)) {
        if (-not (Test-Descendant $ownerId $Record.pid)) {
            throw "Port $($Record.port) belongs to an unmanaged process (PID $ownerId). Stop it yourself or choose another port."
        }
    }
}
function Stop-NewProcess($Record) {
    if (Get-ManagedProcess $Record) {
        & taskkill.exe /F /T /PID $Record.pid 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0 -and (Get-ManagedProcess $Record)) {
            throw "Could not stop $($Record.name) PID $($Record.pid). Run .\stop-dev.ps1."
        }
    }
}
function Start-ServiceTree($Service) {
    $quotedDir = "'" + $Service.directory.Replace("'", "''") + "'"
    if ($Service.name -eq 'backend') {
        $quotedExe = "'" + $pythonPath.Replace("'", "''") + "'"
        $command = "& $quotedExe -m uvicorn main:app --reload --host 127.0.0.1 --port $BackendPort"
        $environment = ''
    } else {
        $quotedExe = "'" + $npmPath.Replace("'", "''") + "'"
        $command = "& $quotedExe run dev -- --hostname 127.0.0.1 --port $FrontendPort"
        $nodeDir = Split-Path $npmPath -Parent
        $environment = "`$env:PATH = '$($nodeDir.Replace("'", "''"));' + `$env:PATH; `$env:CLASSIFY_API_URL = 'http://127.0.0.1:$BackendPort'; "
    }
    $childScript = "`$ErrorActionPreference = 'Stop'; Set-Location -LiteralPath $quotedDir; $environment$command; exit `$LASTEXITCODE"
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($childScript))
    $logPrefix = Join-Path $runtimeDir $Service.name
    $process = Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -WindowStyle Hidden -PassThru `
        -WorkingDirectory $Service.directory -ArgumentList @('-NoProfile', '-NonInteractive', '-OutputFormat', 'Text', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', $encoded) `
        -RedirectStandardOutput "$logPrefix.stdout.log" -RedirectStandardError "$logPrefix.stderr.log"
    return [pscustomobject]@{
        name = $Service.name; pid = $process.Id; processName = $process.ProcessName
        startTimeUtc = $process.StartTime.ToUniversalTime().ToString('o')
        directory = $Service.directory; port = $Service.port; variant = $Service.variant
    }
}
function Wait-Service($Record) {
    $url = if ($Record.name -eq 'backend') { "http://127.0.0.1:$($Record.port)/health" } else { "http://127.0.0.1:$($Record.port)" }
    $deadline = [DateTime]::UtcNow.AddSeconds(120)
    while ([DateTime]::UtcNow -lt $deadline) {
        if (-not (Get-ManagedProcess $Record)) { throw "$($Record.name) exited. See $runtimeDir\$($Record.name).stderr.log" }
        Assert-PortOwner $Record
        try {
            $reply = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5
            if ($reply.StatusCode -eq 200) {
                if ($Record.name -eq 'backend' -and ($reply.Content | ConvertFrom-Json).status -ne 'ok') {
                    throw 'Backend health response was not ready.'
                }
                Assert-PortOwner $Record
                Write-Host "$($Record.name) ready: $url" -ForegroundColor Green
                return
            }
        } catch { }
        Start-Sleep -Milliseconds 750
    }
    throw "$($Record.name) was not ready within 120 seconds. See $runtimeDir\$($Record.name).stdout.log and .stderr.log."
}

try {
    if ($FrontendPort -eq $BackendPort) { throw 'FrontendPort and BackendPort must differ.' }
    $services = @(
        [pscustomobject]@{ name = 'backend'; directory = (Join-Path $root 'backend\api_server'); port = $BackendPort; variant = 'backend' },
        [pscustomobject]@{ name = 'frontend'; directory = (Join-Path $root $Frontend); port = $FrontendPort; variant = $Frontend }
    )
    foreach ($service in $services) {
        if (-not (Test-Path -LiteralPath $service.directory -PathType Container)) { throw "Missing directory: $($service.directory)" }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $services[1].directory 'node_modules\next\package.json'))) {
        throw "Install dependencies first: cd '$($services[1].directory)'; npm.cmd install"
    }
    $workspaceTools = Join-Path (Split-Path $root -Parent) '.tools'
    $venvPython = Join-Path $services[0].directory '.venv\Scripts\python.exe'
    $localPython = Join-Path $workspaceTools 'Python313\python.exe'
    $localNpm = Join-Path $workspaceTools 'node-v26.13.1-win-x64\npm.cmd'
    $pythonPath = if (Test-Path $venvPython) { $venvPython } elseif (Test-Path $localPython) { $localPython } else { (Get-Command python.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source }
    $npmPath = if (Test-Path $localNpm) { $localNpm } else { (Get-Command npm.cmd -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source }
    New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
    if (Test-Path -LiteralPath $statePath) {
        $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        if ($state.version -ne 1) { throw "Unsupported state file: $statePath" }
        $records = @($state.services | Where-Object { $_ -and (Get-ManagedProcess $_) })
    }
    # Check every service before launching either. Existing managed trees are reused.
    foreach ($service in $services) {
        $existing = @($records | Where-Object { $_.name -eq $service.name })
        if ($existing.Count -gt 1) { throw "Duplicate managed $($service.name) entries. Run .\stop-dev.ps1." }
        if ($existing.Count -eq 1) {
            if ($existing[0].directory -ne $service.directory -or $existing[0].port -ne $service.port -or $existing[0].variant -ne $service.variant) {
                throw "A different managed $($service.name) is running. Run .\stop-dev.ps1 before changing frontend or ports."
            }
            Assert-PortOwner $existing[0]
        } else {
            $owners = @(Get-Listeners $service.port)
            if ($owners.Count -gt 0) { throw "Port $($service.port) is occupied by unmanaged PID(s) $($owners -join ', '). Stop them yourself or choose another port." }
        }
    }
    foreach ($service in $services) {
        $record = $records | Where-Object { $_.name -eq $service.name } | Select-Object -First 1
        if ($record) { Write-Host "Reusing managed $($service.name) PID $($record.pid)." }
        else {
            $record = Start-ServiceTree $service
            $newRecords += $record
            $records += $record
            Save-State
            Write-Host "Started $($service.name) PID $($record.pid). Logs: $runtimeDir"
        }
        Wait-Service $record
    }
    Save-State
    Write-Host "Review: http://localhost:$FrontendPort   API docs: http://localhost:$BackendPort/docs"
    Write-Host 'Stop both managed servers: .\stop-dev.ps1'
} catch {
    $failure = $_.Exception.Message
    foreach ($record in $newRecords) {
        try {
            Stop-NewProcess $record
            $records = @($records | Where-Object { $_.pid -ne $record.pid })
        } catch { Write-Warning $_.Exception.Message }
    }
    if ($newRecords.Count -gt 0) { try { Save-State } catch { Write-Warning "Cannot update $statePath" } }
    Write-Error $failure
    exit 1
}
