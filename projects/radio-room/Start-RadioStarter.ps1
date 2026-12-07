# Start-RadioStarter.ps1
# The starter for the Radio Room (Everyday Cool).
# Run this ONCE on the server and leave it running. It listens on port 8921
# and answers the Radio Room's entrance table (START THE RADIO):
#   GET /status            -> is the relay running, and carrying what?
#   GET /start?station=ID  -> start the relay on that station (or restart
#                             it on the new one if it is already running)
#   GET /stop              -> stop the relay
# The starter does no audio work itself. Starting means launching
# Start-RadioRelay.ps1 (same folder) with the station's stream link; the
# relay's ffmpeg republishes the station as live HLS into the "live"
# folder, and the Radio Room's ON AIR desk plays that. Stopping stops the
# relay process this starter launched, ffmpeg and all.
#
# Put this script in the same served folder as Start-RadioRelay.ps1
# (/web/radio/ on the server). If Windows refuses the listener, run this
# once from an administrator prompt so the port is reserved:
#   netsh http add urlacl url=http://+:8921/ user=Everyone
# The station list is the table below - edit the links to taste. A slot
# left blank is honestly "not set": the room will say so.

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$relayScript = Join-Path $here "Start-RadioRelay.ps1"

# Station id -> DIRECT stream link (Icecast / MP3 / HLS). The room's table
# sends the id; the link stays here, on the server, where it belongs.
$Stations = @{
    # NOAA Weather Radio, via the GWES volunteer relay (this one is
    # Sutton, WV). Swap in your own transmitter's stream - Ohio's are
    # listed at noaaweatherradio.org.
    'noaa'  = 'https://wxr.gwes-cdn.net/WXM74'
    'slot2' = ''
    'slot3' = ''
    'slot4' = ''
}

$script:RelayProc = $null
$script:Station = ''

function Test-RelayRunning {
    if ($script:RelayProc -and -not $script:RelayProc.HasExited) { return $true }
    return $false
}

function Stop-Relay {
    if (Test-RelayRunning) {
        # /T takes the relay's ffmpeg child down with it.
        & taskkill.exe /PID $script:RelayProc.Id /T /F 2>$null | Out-Null
        try { $script:RelayProc.WaitForExit(3000) } catch { }
    }
    $script:RelayProc = $null
    $script:Station = ''
}

function Send-Json($ctx, $obj, $code) {
    $json = $obj | ConvertTo-Json -Compress
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $ctx.Response.StatusCode = $code
    $ctx.Response.ContentType = "application/json"
    $ctx.Response.Headers.Add("Access-Control-Allow-Origin", "*")
    $ctx.Response.ContentLength64 = $bytes.Length
    $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $ctx.Response.OutputStream.Close()
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://+:8921/")
try {
    $listener.Start()
} catch {
    Write-Host "The listener would not start. Reserve the port once, from an administrator prompt:"
    Write-Host "  netsh http add urlacl url=http://+:8921/ user=Everyone"
    Write-Host "then run this script again."
    exit 1
}

Write-Host "The Radio Room starter is listening on port 8921."
Write-Host "Leave this window open. Ctrl+C stops the starter (and the relay with it)."
Write-Host ""

while ($listener.IsListening) {
    $ctx = $null
    try {
        $ctx = $listener.GetContext()
        $path = $ctx.Request.Url.AbsolutePath.TrimEnd('/')
        if ($path -eq '') { $path = '/' }
        switch ($path) {
            '/status' {
                $running = Test-RelayRunning
                Send-Json $ctx @{ running = $running; station = $(if ($running) { $script:Station } else { '' }) } 200
            }
            '/start' {
                $id = $ctx.Request.QueryString['station']
                if (-not $id -or -not $Stations.ContainsKey($id)) {
                    Send-Json $ctx @{ ok = $false; error = 'unknown station' } 200
                    break
                }
                $url = $Stations[$id]
                if (-not $url) {
                    Send-Json $ctx @{ ok = $false; error = 'station not set' } 200
                    break
                }
                if (-not (Test-Path $relayScript)) {
                    Send-Json $ctx @{ ok = $false; error = 'relay script missing' } 200
                    break
                }
                if (Test-RelayRunning) { Stop-Relay }
                $proc = Start-Process powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $relayScript, $url) -PassThru
                $script:RelayProc = $proc
                $script:Station = $id
                Start-Sleep -Milliseconds 800
                if (-not (Test-RelayRunning)) {
                    $script:RelayProc = $null
                    $script:Station = ''
                    Send-Json $ctx @{ ok = $false; error = 'relay would not start' } 200
                    break
                }
                Write-Host ("[{0}] Relay started on station '{1}'." -f (Get-Date -Format "HH:mm:ss"), $id)
                Send-Json $ctx @{ ok = $true; running = $true; station = $id } 200
            }
            '/stop' {
                Stop-Relay
                Write-Host ("[{0}] Relay stopped." -f (Get-Date -Format "HH:mm:ss"))
                Send-Json $ctx @{ ok = $true; running = $false; station = '' } 200
            }
            default {
                Send-Json $ctx @{ ok = $false; error = 'no such path' } 404
            }
        }
    } catch {
        Write-Host ("A request went wrong (the starter keeps listening): " + $_.Exception.Message)
        if ($ctx) {
            try { Send-Json $ctx @{ ok = $false; error = 'starter error' } 500 } catch { }
        }
    }
}
