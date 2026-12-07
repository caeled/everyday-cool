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

$ffmpeg = Find-Tool "ffmpeg.exe"
if (-not $ffmpeg) { Write-Host "ffmpeg.exe not found. Put ffmpeg.exe beside this script, or install it with: winget install Gyan.FFmpeg"; exit 1 }

if (-not $Url) { $Url = Read-Host "Paste the station stream link (a direct Icecast, MP3 or HLS address)" }
if (-not $Url) { Write-Host "No link given."; exit 1 }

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
    Write-Host ("[{0}] Pulling the station stream..." -f (Get-Date -Format "HH:mm:ss"))
    & $ffmpeg -hide_banner -loglevel warning -i $Url -vn -c:a aac -b:a 96k -f hls -hls_time 4 -hls_list_size 6 -hls_flags delete_segments -hls_segment_filename (Join-Path $liveDir "seg%05d.ts") (Join-Path $liveDir "stream.m3u8")
    Write-Host ("[{0}] The stream paused or ended. Reconnecting in 5 seconds..." -f (Get-Date -Format "HH:mm:ss"))
    Start-Sleep -Seconds 5
}
