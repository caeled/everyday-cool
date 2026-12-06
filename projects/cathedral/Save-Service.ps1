# Save-Service.ps1
# Save a service to keep, for the Cathedral (Everyday Cool).
# The Cathedral room can play a Facebook service in Facebook's own little
# player, but that player is sealed — the room cannot record from it. This
# script walks around that the plain way: paste the service's link (the
# share link Facebook gives you is fine) and it fetches the service itself
# and saves it as a file on this computer, in a "saved-services" folder
# beside this script. Yours to keep, revisit, and carry into the room as a
# direct file the room plays itself.
#
# You need: a Windows computer, with yt-dlp and ffmpeg on it (put yt-dlp.exe
# and ffmpeg.exe beside this script, or install them with winget).
# Run it, paste the link, and wait — a full service can take a while.
# Add -Audio if you only want the sound, as an mp3.
#
# Built for St. Paul's in Defiance, Ohio. Take it, use it, pass it on.
param([string]$Url, [switch]$Audio)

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

if (-not $Url) { $Url = Read-Host "Paste the service link (the Facebook share link is fine)" }
if (-not $Url) { Write-Host "No link given."; exit 1 }

$saveDir = Join-Path $here "saved-services"
New-Item -ItemType Directory -Force -Path $saveDir | Out-Null

$outTemplate = Join-Path $saveDir "%(upload_date)s - %(title)s.%(ext)s"
$args = @("--no-playlist", "--windows-filenames", "-o", $outTemplate)
if ($Audio) {
    $args += @("-x", "--audio-format", "mp3")
} else {
    $args += @("-f", "bv*+ba/b", "--merge-output-format", "mp4")
}
$args += $Url

Write-Host "Saving the service into: $saveDir"
& $ytdlp @args
if ($LASTEXITCODE -ne 0) { Write-Host "The save did not finish — the message above from yt-dlp says why."; exit $LASTEXITCODE }
Write-Host "Done. The service is in the saved-services folder beside this script."
Write-Host "To watch it in the Cathedral, add its file to your services list, or serve the folder and paste its address at the entry."
