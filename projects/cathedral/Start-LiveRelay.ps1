# Start-LiveRelay.ps1
# The live relay for the Cathedral (Everyday Cool).
# A Facebook live stream cannot be carried into the room - its player will
# not travel. The relay walks around that: paste the live stream's link and
# this pulls the sound out of it and republishes it as a small live HLS
# stream in a "live" subfolder beside this script, which the room CAN carry.
# The picture stays behind; the sound fills the dome.
#
# You need: a Windows computer that can stay on during the service, with
# yt-dlp and ffmpeg on it (put yt-dlp.exe and ffmpeg.exe beside this script,
# or install them with winget). Put this script in a folder your web server
# serves over https. Run it, paste the link, leave the window open.
# Your stream is then at:  https://your-server/.../live/stream.m3u8
# Add one line to your Cathedral services list for that address, pick it in
# the room, and press PLAY on the console. Ctrl+C stops the relay; if the
# sound ever stalls, close the window and start it again.
# Built for St. Paul's in Defiance, Ohio. Take it, use it, pass it on.
param([string]$Url)

$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

function Find-Tool($name) {
    $local = Join-Path $here $name
    if (Test-Path $local) { return $local }
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

$ytdlp = Find-Tool "yt-dlp.exe"
$ffmpeg = Find-Tool "ffmpeg.exe"
if (-not $ytdlp) { Write-Host "yt-dlp.exe not found. Put yt-dlp.exe beside this script, or install it with: winget install yt-dlp.yt-dlp"; exit 1 }
if (-not $ffmpeg) { Write-Host "ffmpeg.exe not found. Put ffmpeg.exe beside this script, or install it with: winget install Gyan.FFmpeg"; exit 1 }

if (-not $Url) { $Url = Read-Host "Paste the live stream link" }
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
Write-Host "The relay is starting. The sound is republished as:"
Write-Host "  live\stream.m3u8  (in the folder beside this script)"
Write-Host "If that folder is on your web server, the address is:"
Write-Host "  https://your-server/.../live/stream.m3u8"
Write-Host "Add that address to your Cathedral services list, pick it in the room, press PLAY."
Write-Host "Leave this window open. Ctrl+C stops the relay."
Write-Host ""

while ($true) {
    Get-ChildItem $liveDir -Filter "seg*.ts" -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    Remove-Item (Join-Path $liveDir "stream.m3u8") -Force -ErrorAction SilentlyContinue
    Write-Host ("[{0}] Resolving the stream link..." -f (Get-Date -Format "HH:mm:ss"))
    $src = & $ytdlp -g -f "bestaudio/best" $Url 2>$null | Select-Object -First 1
    if (-not $src) {
        Write-Host "That link did not resolve. Waiting 15 seconds, then trying again (Ctrl+C to stop)."
        Start-Sleep -Seconds 15
        continue
    }
    Write-Host ("[{0}] Sound is flowing. Relay is live." -f (Get-Date -Format "HH:mm:ss"))
    & $ffmpeg -hide_banner -loglevel warning -i $src -vn -c:a aac -b:a 96k -f hls -hls_time 4 -hls_list_size 6 -hls_flags delete_segments -hls_segment_filename (Join-Path $liveDir "seg%05d.ts") (Join-Path $liveDir "stream.m3u8")
    Write-Host ("[{0}] The stream paused or ended. Reconnecting in 5 seconds..." -f (Get-Date -Format "HH:mm:ss"))
    Start-Sleep -Seconds 5
}
