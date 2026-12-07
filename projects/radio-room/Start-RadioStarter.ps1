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
# (/web/radio/ on the server). It listens through a plain socket, NOT
# Windows' HTTP service, so it needs no administrator rights and no
# one-time port reservation - double-click RUN-RADIO.cmd and it runs.
# The station list is the table below - edit the links to taste. A slot
# left blank is honestly "not set": the room will say so.

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$relayScript = Join-Path $here "Start-RadioRelay.ps1"
$Port = 8921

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

function Send-Json($stream, $obj, $code) {
    $json = $obj | ConvertTo-Json -Compress
    $body = [System.Text.Encoding]::UTF8.GetBytes($json)
    $reason = $(if ($code -eq 200) { "OK" } elseif ($code -eq 404) { "Not Found" } else { "Internal Server Error" })
    $head = "HTTP/1.1 $code $reason`r`nContent-Type: application/json`r`nAccess-Control-Allow-Origin: *`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
    $headBytes = [System.Text.Encoding]::ASCII.GetBytes($head)
    $stream.Write($headBytes, 0, $headBytes.Length)
    $stream.Write($body, 0, $body.Length)
    $stream.Flush()
}

function Read-Request($stream) {
    # Read until the end of the headers (a blank line), cap the size, and
    # hand back the request line plus the query string as a table.
    $buf = New-Object byte[] 8192
    $ms = New-Object System.IO.MemoryStream
    $stream.ReadTimeout = 5000
    while ($ms.Length -lt 8192) {
        $n = $stream.Read($buf, 0, $buf.Length)
        if ($n -le 0) { break }
        $ms.Write($buf, 0, $n)
        $text = [System.Text.Encoding]::ASCII.GetString($ms.ToArray())
        if ($text.Contains("`r`n`r`n") -or $text.Contains("`n`n")) { break }
    }
    $raw = [System.Text.Encoding]::ASCII.GetString($ms.ToArray())
    $line = ($raw -split "`r`n")[0]
    $parts = $line -split ' '
    if ($parts.Length -lt 2) { return @{ Path = '/'; Query = @{} } }
    $target = $parts[1]
    $path = $target
    $query = @{}
    $qi = $target.IndexOf('?')
    if ($qi -ge 0) {
        $path = $target.Substring(0, $qi)
        foreach ($pair in ($target.Substring($qi + 1) -split '&')) {
            $kv = $pair -split '=', 2
            if ($kv.Length -eq 2) { $query[[System.Uri]::UnescapeDataString($kv[0])] = [System.Uri]::UnescapeDataString($kv[1]) }
        }
    }
    return @{ Path = $path; Query = $query }
}

$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port)
try {
    $listener.Start()
} catch {
    Write-Host "The starter could not take port $Port - is another copy already running?"
    Write-Host $_.Exception.Message
    exit 1
}

Write-Host "The Radio Room starter is listening on port $Port."
Write-Host "Leave this window open. Ctrl+C stops the starter (and the relay with it)."
Write-Host ""

try {
    while ($true) {
        if (-not $listener.Pending()) { Start-Sleep -Milliseconds 50; continue }
        $client = $listener.AcceptTcpClient()
        try {
            $stream = $client.GetStream()
            $req = Read-Request $stream
            $path = $req.Path.TrimEnd('/')
            if ($path -eq '') { $path = '/' }
            switch ($path) {
                '/status' {
                    $running = Test-RelayRunning
                    Send-Json $stream @{ running = $running; station = $(if ($running) { $script:Station } else { '' }) } 200
                }
                '/start' {
                    $id = $req.Query['station']
                    if (-not $id -or -not $Stations.ContainsKey($id)) {
                        Send-Json $stream @{ ok = $false; error = 'unknown station' } 200
                        break
                    }
                    $url = $Stations[$id]
                    if (-not $url) {
                        Send-Json $stream @{ ok = $false; error = 'station not set' } 200
                        break
                    }
                    if (-not (Test-Path $relayScript)) {
                        Send-Json $stream @{ ok = $false; error = 'relay script missing' } 200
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
                        Send-Json $stream @{ ok = $false; error = 'relay would not start' } 200
                        break
                    }
                    Write-Host ("[{0}] Relay started on station '{1}'." -f (Get-Date -Format "HH:mm:ss"), $id)
                    Send-Json $stream @{ ok = $true; running = $true; station = $id } 200
                }
                '/stop' {
                    Stop-Relay
                    Write-Host ("[{0}] Relay stopped." -f (Get-Date -Format "HH:mm:ss"))
                    Send-Json $stream @{ ok = $true; running = $false; station = '' } 200
                }
                default {
                    Send-Json $stream @{ ok = $false; error = 'no such path' } 404
                }
            }
        } catch {
            Write-Host ("A request went wrong (the starter keeps listening): " + $_.Exception.Message)
            try { Send-Json $stream @{ ok = $false; error = 'starter error' } 500 } catch { }
        } finally {
            try { $client.Close() } catch { }
        }
    }
} finally {
    Stop-Relay
    $listener.Stop()
}
