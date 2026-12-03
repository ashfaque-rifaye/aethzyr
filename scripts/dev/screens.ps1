# Screenshot built screens and their reference designs with headless Chrome, side by side.
# Usage: powershell -File scripts/dev/screens.ps1 "OS98|/?screen=OS98|1440|900" "PDAListen|/?screen=PDAListen|390|844"
# Each spec is "<design name>|<app path>|<width>|<height>". Builds must exist in dist/ (npm run build).
# Writes docs/screenshots/built/<name>.png and docs/screenshots/design/<name>.png.
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Specs)

$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
Set-Location $root
New-Item -ItemType Directory -Force .cache\tmp, .cache\chrome-shot, docs\screenshots\built, docs\screenshots\design | Out-Null
$env:TEMP = (Resolve-Path .cache\tmp).Path
$env:TMP = $env:TEMP
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
# A fresh profile every run: the app's service worker would otherwise serve the previous build.
Remove-Item -Recurse -Force .cache\chrome-shot -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force .cache\chrome-shot | Out-Null
$profileDir = (Resolve-Path .cache\chrome-shot).Path

# Never reuse a server left behind by an interrupted run: it would serve an old build.
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -match 'vite\.js.*preview --port 4173' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
# --bypass-lock: Vite refuses a second preview server per project, and you may be running one yourself.
$server = Start-Process -FilePath node -ArgumentList 'node_modules/vite/bin/vite.js', 'preview', '--port', '4173', '--strictPort', '--bypass-lock' -PassThru -WindowStyle Hidden
try {
  Start-Sleep -Seconds 3
  foreach ($spec in $Specs) {
    # "<name>|<path>|<w>|<h>[|<design w>|<design h>[|<built file name>]]". Headless Chrome will not go
    # below about 500 px wide, so phone screens are shot wider than their 390 px design.
    $parts = $spec.Split('|')
    $name, $path, $w, $h = $parts[0..3]
    $dw = if ($parts.Count -gt 4) { $parts[4] } else { $w }
    $dh = if ($parts.Count -gt 5) { $parts[5] } else { $h }
    $builtName = if ($parts.Count -gt 6) { $parts[6] } else { $name }
    $targets = @(
      @{ out = "docs\screenshots\built\$builtName.png"; url = "http://localhost:4173$path"; size = "$w,$h" },
      @{ out = "docs\screenshots\design\$name.png"; url = 'file:///' + ((Join-Path $root "designs\retro-os\$name.dc.html") -replace '\\', '/' -replace ' ', '%20'); size = "$dw,$dh" }
    )
    foreach ($t in $targets) {
      # Screens with no reference design (Poster Maker, QR Scanner) get the built shot only.
      if ($t.out -like '*design*' -and -not (Test-Path (Join-Path $root "designs\retro-os\$name.dc.html"))) { continue }
      $out = Join-Path $root $t.out
      $args = @('--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--autoplay-policy=no-user-gesture-required', "--user-data-dir=`"$profileDir`"", "--window-size=$($t.size)", '--virtual-time-budget=12000', "--screenshot=`"$out`"")
      # Extra flags for the built screen only, e.g. $env:GS_SHOT_FLAGS = '--force-prefers-reduced-motion'.
      if ($env:GS_SHOT_FLAGS -and $t.out -like '*built*') { $args += $env:GS_SHOT_FLAGS.Split(' ') }
      $args += $t.url
      $p = Start-Process -FilePath $chrome -ArgumentList $args -Wait -PassThru -WindowStyle Hidden
      '{0,-12} {1,-7} exit={2} {3}' -f $name, ($(if ($t.out -like '*built*') { 'built' } else { 'design' })), $p.ExitCode, $t.url
    }
  }
}
finally {
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
}
