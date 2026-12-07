# Start-RadioStarter.ps1
# The starter for the Radio Room (Everyday Cool).
# Run this ONCE on the server and leave it running. It listens on port 8921
# and answers the Radio Room's entrance table (START THE RADIO):
#   GET /status            -> is the relay running, and carrying what?
#   GET /stations          -> the station table below, as JSON, so the
#                             room's entrance table can show it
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
# The station list is the table below - the one updatable list, in the
# spirit of the Cathedral's services.txt. The room's entrance table asks
# this starter for the list and shows what is written here.

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$relayScript = Join-Path $here "Start-RadioRelay.ps1"
$Port = 8921

# THE STATION TABLE. Edit names, tunes and links to taste, then restart
# the starter - the room's table follows this list.
#   Kind 'stream': Url is a DIRECT stream link (Icecast / MP3 / HLS). A
#                  stream left with an empty Url is honestly "not set":
#                  the room will say so.
#   Kind 'kiwi':   a public KiwiSDR - Host, Port (usually 8073), Freq in
#                  kHz, Mode (am / lsb / usb / cw). The relay reaches it
#                  through the bridge in the sdr-bridge folder.
# Checked 2026-12-07: K8BMZ answered its /status probe as a live KiwiSDR.
# The other five Atlas receivers below did not answer that probe from
# Muse's sandbox (its network is restricted; Steven's is not), so they
# are included at Steven's word - if one is truly down, the relay says
# so when you pick it, in plain words. Same shape for any you add.
$Stations = @(
    # NOAA Weather Radio, via the GWES volunteer relays: WXJ93 is
    # Toledo, WXM99 is Fort Wayne - Steven's own corner of the map.
    # (The original pick, Sutton WV's WXM74, was 404 when his first
    # field test ran on 2026-12-07 - the volunteer relay was down,
    # and these two answered live the same evening.) Any transmitter
    # on weatherradio.org swaps in the same way.
    @{ Id = 'noaa';      Name = 'NOAA - TOLEDO, OH';         Kind = 'stream'; Url = 'https://wxr.gwes-cdn.net/WXJ93' }
    @{ Id = 'noaa-fw';   Name = 'NOAA - FORT WAYNE, IN';     Kind = 'stream'; Url = 'https://wxr.gwes-cdn.net/WXM99' }
    @{ Id = 'k8bmz';     Name = 'K8BMZ - TRAVERSE CITY, MI'; Kind = 'kiwi'; Host = 'kiwi.k8bmz.net';    Port = 8073; Freq = 7200; Mode = 'lsb' }
    @{ Id = 'raleigh';   Name = 'RALEIGH, NC';               Kind = 'kiwi'; Host = 'kiwisdr.openham.net'; Port = 8073; Freq = 7200; Mode = 'lsb' }
    @{ Id = 'reykjavik'; Name = 'REYKJAVIK, ICELAND';        Kind = 'kiwi'; Host = 'rvk.utvarp.com';      Port = 8073; Freq = 7200; Mode = 'lsb' }
    @{ Id = 'bjarred';   Name = 'BJARRED, SWEDEN';           Kind = 'kiwi'; Host = 'websdr.sm7iun.se';    Port = 8073; Freq = 7200; Mode = 'lsb' }
    @{ Id = 'niendorf';  Name = 'NIENDORF, GERMANY';         Kind = 'kiwi'; Host = 'kwsdr.db0nas.de';     Port = 8073; Freq = 7200; Mode = 'lsb' }
    @{ Id = 'southport'; Name = 'SOUTHPORT, ENGLAND';        Kind = 'kiwi'; Host = 'sdr.shortwave.am';    Port = 8073; Freq = 7200; Mode = 'lsb' }
)

function Find-Station($id) {
    foreach ($s in $Stations) { if ($s.Id -eq $id) { return $s } }
    return $null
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

function Send-RawJson($stream, $json, $code) {
    $body = [System.Text.Encoding]::UTF8.GetBytes($json)
    $reason = $(if ($code -eq 200) { "OK" } elseif ($code -eq 404) { "Not Found" } else { "Internal Server Error" })
    $head = "HTTP/1.1 $code $reason`r`nContent-Type: application/json`r`nAccess-Control-Allow-Origin: *`r`nContent-Length: $($body.Length)`r`nConnection: close`r`n`r`n"
    $headBytes = [System.Text.Encoding]::ASCII.GetBytes($head)
    $stream.Write($headBytes, 0, $headBytes.Length)
    $stream.Write($body, 0, $body.Length)
    $stream.Flush()
}

function Send-Json($stream, $obj, $code) {
    Send-RawJson $stream ($obj | ConvertTo-Json -Compress) $code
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
                '/stations' {
                    $list = @($Stations | ForEach-Object { @{ id = $_.Id; name = $_.Name; kind = $_.Kind } })
                    Send-RawJson $stream (ConvertTo-Json -InputObject $list -Compress -Depth 4) 200
                }
                '/start' {
                    $id = $req.Query['station']
                    $st = $(if ($id) { Find-Station $id } else { $null })
                    if (-not $st) {
                        Send-Json $stream @{ ok = $false; error = 'unknown station' } 200
                        break
                    }
                    if ($st.Kind -eq 'kiwi') {
                        # A KiwiSDR is handed to the relay as one address;
                        # the relay's bridge (sdr-bridge folder) does the
                        # tuning and the carrying from there.
                        $kport = $(if ($st.Port) { [int]$st.Port } else { 8073 })
                        $kfreq = ([double]$st.Freq).ToString([System.Globalization.CultureInfo]::InvariantCulture)
                        $arg = "kiwi://$($st.Host):$kport/$kfreq/$($st.Mode)"
                    } else {
                        $arg = $st.Url
                        if (-not $arg) {
                            Send-Json $stream @{ ok = $false; error = 'station not set' } 200
                            break
                        }
                    }
                    if (-not (Test-Path $relayScript)) {
                        Send-Json $stream @{ ok = $false; error = 'relay script missing' } 200
                        break
                    }
                    if (Test-RelayRunning) { Stop-Relay }
                    $proc = Start-Process powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $relayScript, $arg) -PassThru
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
