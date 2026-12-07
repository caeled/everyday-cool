# Start-RadioRelay.ps1
# The listening relay for the Radio Room (Everyday Cool).
# A station's stream out on the internet cannot always be carried into a
# headset - the Radio Room's ON AIR desk plays one kind of stream, live HLS.
# The relay walks around that: give it a station's DIRECT stream link
# (an Icecast / MP3 / HLS address) and it republishes the sound as a small
# live HLS stream in a "live" subfolder beside this script, which the desk
# CAN carry.
#
# You need: a Windows computer that can stay on while you listen, with
# ffmpeg on it (put ffmpeg.exe beside this script, or install it with
# winget). Put this script in the folder your web server serves at
# /web/radio/ - on Steven's server that is the PowellServer folder behind
# https://caeled.geekgalaxy.com/web/radio/ - then run it, paste a station
# stream link, and leave the window open. The room listens at:
#   https://caeled.geekgalaxy.com/web/radio/live/stream.m3u8
# Press PLAY on the Radio Room's ON AIR desk and the station fills the room.
# Ctrl+C stops the relay; if the sound ever stalls, close the window and
# start it again.
#
# Tip: you rarely need to run this by hand. Start-RadioStarter.ps1 (same
# folder) starts and stops this relay for you when you press START RELAY
# on the Radio Room's entrance table.
#
# A KiwiSDR is not a stream link, so the starter hands those stations to
# this relay as one address of the form kiwi://host:port/freq/mode. The
# relay then runs the bridge in the sdr-bridge folder (kiwirecorder.py -
# see its CREDITS.txt): the recorder tunes the Kiwi and writes its sound
# as a WAV stream, which is piped into the same ffmpeg republishing as
# any other station. The bridge needs Python 3 with numpy on this
# computer (pip install numpy). If either is missing the relay says
# which, in one plain sentence, and writes the same sentence to
# bridge-error.txt beside this script.
param([string]$Url)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Find-Tool($name) {
    $local = Join-Path $here $name
    if (Test-Path $local) { return $local }
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    # WinGet installs are often invisible to windows opened before the
    # install (the PATH never refreshes in them). Look where winget
    # actually put it: the Links shim, then the package folder itself.
    $links = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\$name"
    if (Test-Path $links) { return $links }
    $pkgRoot = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages"
    if (Test-Path $pkgRoot) {
        $hit = Get-ChildItem $pkgRoot -Directory -Filter "Gyan.FFmpeg*" -ErrorAction SilentlyContinue |
            ForEach-Object { Get-ChildItem $_.FullName -Recurse -Filter $name -ErrorAction SilentlyContinue } |
            Select-Object -First 1
        if ($hit) { return $hit.FullName }
    }
    return $null
}

function Find-Python {
    # py.exe (the Python launcher) first, then python.exe, then
    # python3.exe: beside this script, then on the PATH. Last, the
    # standard per-user install folders under %LOCALAPPDATA%\Programs\Python.
    foreach ($name in @('py.exe', 'python.exe', 'python3.exe')) {
        $prefix = $(if ($name -eq 'py.exe') { @('-3') } else { @() })
        $local = Join-Path $here $name
        if (Test-Path $local) { return @{ Exe = $local; Prefix = $prefix } }
        $cmd = Get-Command $name -ErrorAction SilentlyContinue
        if ($cmd) { return @{ Exe = $cmd.Source; Prefix = $prefix } }
    }
    $root = Join-Path $env:LOCALAPPDATA "Programs\Python"
    if (Test-Path $root) {
        $hit = Get-ChildItem $root -Directory -ErrorAction SilentlyContinue |
            Sort-Object Name -Descending |
            ForEach-Object { Join-Path $_.FullName "python.exe" } |
            Where-Object { Test-Path $_ } | Select-Object -First 1
        if ($hit) { return @{ Exe = $hit; Prefix = @() } }
    }
    return $null
}

function ConvertFrom-KiwiUrl($u) {
    # kiwi://host[:port]/freq/mode -> a table, or $null when the address
    # is not a Kiwi address at all. Port defaults to the Kiwi's 8073.
    if (-not $u) { return $null }
    if ($u -notmatch '^kiwi://([^/:]+)(?::([0-9]+))?/([0-9]+(?:\.[0-9]+)?)/([a-z]+)$') { return $null }
    $p = 8073
    if ($Matches[2]) { $p = [int]$Matches[2] }
    return @{ Host = $Matches[1]; Port = $p; Freq = $Matches[3]; Mode = $Matches[4] }
}

function Stop-Bridge($reason) {
    # One plain sentence, said out loud AND left in bridge-error.txt
    # beside this script, so it can be found and quoted later.
    Set-Content -Path (Join-Path $here "bridge-error.txt") -Value $reason -Encoding ASCII
    Write-Host $reason
    exit 1
}

function Invoke-KiwiBridge($k, $b) {
    # kiwirecorder.py has no --stdout switch (checked against its source,
    # Dec 2026): --netcat is what writes the received audio to stdout,
    # and --nc-wav frames it as one continuous WAV stream. ffmpeg reads
    # that stream from its stdin and republishes it as the same HLS as
    # any direct station.
    $py = $b.Python
    $recArgs = @($py.Prefix) + @($b.Recorder, '-s', $k.Host, '-p', [string]$k.Port, '-f', $k.Freq, '-m', $k.Mode, '--netcat', '--nc-wav')
    $psiR = New-Object System.Diagnostics.ProcessStartInfo
    $psiR.FileName = $py.Exe
    $psiR.Arguments = ($recArgs | ForEach-Object { '"' + $_ + '"' }) -join ' '
    $psiR.UseShellExecute = $false
    $psiR.RedirectStandardOutput = $true
    $rec = [System.Diagnostics.Process]::Start($psiR)

    $segFile = Join-Path $liveDir "seg%05d.ts"
    $m3u8 = Join-Path $liveDir "stream.m3u8"
    $psiF = New-Object System.Diagnostics.ProcessStartInfo
    $psiF.FileName = $ffmpeg
    $psiF.Arguments = "-hide_banner -loglevel warning -i - -vn -c:a aac -b:a 96k -f hls -hls_time 4 -hls_list_size 6 -hls_flags delete_segments -hls_segment_filename `"$segFile`" `"$m3u8`""
    $psiF.UseShellExecute = $false
    $psiF.RedirectStandardInput = $true
    $ff = [System.Diagnostics.Process]::Start($psiF)

    # Pump the recorder's WAV stream into ffmpeg's stdin until either
    # process ends, then take the other down with it.
    $pump = $rec.StandardOutput.BaseStream.CopyToAsync($ff.StandardInput.BaseStream)
    while (-not $rec.HasExited -and -not $ff.HasExited) { Start-Sleep -Milliseconds 250 }
    try { if (-not $rec.HasExited) { $rec.Kill() } } catch { }
    try { $ff.StandardInput.Close() } catch { }
    try {
        if (-not $ff.HasExited) {
            $ff.WaitForExit(3000) | Out-Null
            if (-not $ff.HasExited) { $ff.Kill() }
        }
    } catch { }
}

$ffmpeg = Find-Tool "ffmpeg.exe"
if (-not $ffmpeg) { Write-Host "ffmpeg.exe not found. Put ffmpeg.exe beside this script, or install it with: winget install Gyan.FFmpeg"; exit 1 }

if (-not $Url) { $Url = Read-Host "Paste the station stream link (a direct Icecast, MP3 or HLS address)" }
if (-not $Url) { Write-Host "No link given."; exit 1 }

# A kiwi:// address means the bridge, not a direct fetch. Everything it
# needs is found ONCE, here, so a missing piece is reported before the
# relay loop starts - one plain sentence, never a stack of errors.
$kiwi = ConvertFrom-KiwiUrl $Url
$bridge = $null
if ($kiwi) {
    $recorder = Join-Path $here "sdr-bridge\kiwirecorder.py"
    $py = Find-Python
    if (-not $py) { Stop-Bridge "The SDR bridge needs Python 3, and none was found on this computer. Install it from python.org, then start the relay again." }
    if (-not (Test-Path $recorder)) { Stop-Bridge "The SDR bridge is missing: sdr-bridge\kiwirecorder.py was not found beside this script." }
    try { & $py.Exe $py.Prefix -c "import numpy" 2>$null } catch { }
    if ($LASTEXITCODE -ne 0) { Stop-Bridge "The SDR bridge needs numpy: pip install numpy" }
    $bridge = @{ Python = $py; Recorder = $recorder }
    Remove-Item (Join-Path $here "bridge-error.txt") -Force -ErrorAction SilentlyContinue
}

$liveDir = Join-Path $here "live"
New-Item -ItemType Directory -Force -Path $liveDir | Out-Null

# IIS needs to know .m3u8 and .ts, and the room needs CORS to carry the sound.
$webConfig = @"
<?xml version="1.0" encoding="UTF-8"?>
<configuration>
  <system.webServer>
    <staticContent>
      <remove fileExtension=".m3u8" />
      <mimeMap fileExtension=".m3u8" mimeType="application/vnd.apple.mpegurl" />
      <remove fileExtension=".ts" />
      <mimeMap fileExtension=".ts" mimeType="video/MP2T" />
    </staticContent>
    <httpProtocol>
      <customHeaders>
        <remove name="Access-Control-Allow-Origin" />
        <add name="Access-Control-Allow-Origin" value="*" />
      </customHeaders>
    </httpProtocol>
  </system.webServer>
</configuration>
"@
Set-Content -Path (Join-Path $liveDir "web.config") -Value $webConfig -Encoding ASCII

Write-Host ""
Write-Host "The relay is starting. The station is republished as:"
Write-Host "  live\stream.m3u8  (in the folder beside this script)"
Write-Host "The Radio Room listens at:"
Write-Host "  https://caeled.geekgalaxy.com/web/radio/live/stream.m3u8"
Write-Host "Press PLAY on the ON AIR desk. Leave this window open. Ctrl+C stops the relay."
Write-Host ""

while ($true) {
    Get-ChildItem $liveDir -Filter "seg*.ts" -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    Remove-Item (Join-Path $liveDir "stream.m3u8") -Force -ErrorAction SilentlyContinue
    if ($bridge) {
        Write-Host ("[{0}] Tuning the KiwiSDR at {1} to {2} kHz, {3}..." -f (Get-Date -Format "HH:mm:ss"), $kiwi.Host, $kiwi.Freq, $kiwi.Mode)
        Invoke-KiwiBridge $kiwi $bridge
    } else {
        Write-Host ("[{0}] Pulling the station stream..." -f (Get-Date -Format "HH:mm:ss"))
        & $ffmpeg -hide_banner -loglevel warning -i $Url -vn -c:a aac -b:a 96k -f hls -hls_time 4 -hls_list_size 6 -hls_flags delete_segments -hls_segment_filename (Join-Path $liveDir "seg%05d.ts") (Join-Path $liveDir "stream.m3u8")
    }
    Write-Host ("[{0}] The stream paused or ended. Reconnecting in 5 seconds..." -f (Get-Date -Format "HH:mm:ss"))
    Start-Sleep -Seconds 5
}
