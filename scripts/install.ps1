# Bootstrap: installs the pinned portable Node.js, then hands over to scripts/install.js.
# Keep this file ASCII: Windows PowerShell 5.1 reads scripts without BOM as ANSI.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$pt = $PSUICulture -like 'pt*'
try {
  $arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
  if ($arch -ne 'AMD64') { throw 'Windows x64 required.' }
  $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
  if (-not (Test-Path -LiteralPath $tar)) { throw 'tar.exe not found. Windows 10 1809 or later is required.' }

  $base = Join-Path $root 'runtime\node'
  $node = Get-ChildItem -Path (Join-Path $base 'node-*\node.exe') -ErrorAction SilentlyContinue | Select-Object -Last 1 -ExpandProperty FullName
  if (-not $node) {
    $item = (Get-Content -LiteralPath (Join-Path $root 'config\observed-versions.json') -Raw | ConvertFrom-Json).node
    if ($pt) { Write-Host "Baixando Node.js $($item.version) (oficial, portatil)..." }
    else { Write-Host "Downloading Node.js $($item.version) (official, portable)..." }
    $stage = Join-Path $root 'runtime\.stage-node'
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    New-Item -ItemType Directory -Path $stage -Force | Out-Null
    try {
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
      $zip = Join-Path $stage 'node.zip'
      Invoke-WebRequest -UseBasicParsing -Uri $item.url -OutFile $zip
      $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
      if ($hash -ne $item.sha256) { throw "Node.js SHA-256 mismatch: expected $($item.sha256), got $hash" }
      & $tar -xf $zip -C $stage
      if ($LASTEXITCODE -ne 0) { throw 'Node.js extraction failed.' }
      $inner = Get-ChildItem -LiteralPath $stage -Directory -Filter 'node-*' | Select-Object -First 1
      if (-not $inner) { throw 'Unexpected Node.js archive layout.' }
      New-Item -ItemType Directory -Path $base -Force | Out-Null
      $target = Join-Path $base $inner.Name
      if (Test-Path -LiteralPath $target) { throw "Incomplete folder found, remove it and try again: $target" }
      # Antivirus scans can hold fresh files for a moment.
      for ($i = 1; ; $i++) {
        try { Move-Item -LiteralPath $inner.FullName -Destination $target; break }
        catch { if ($i -ge 10) { throw }; Start-Sleep -Milliseconds (500 * $i) }
      }
      $node = Join-Path $target 'node.exe'
    } finally { Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue }
  }
  $env:NODE_USE_ENV_PROXY = '1'
  & $node (Join-Path $PSScriptRoot 'install.js') @args
  exit $LASTEXITCODE
} catch {
  [Console]::Error.WriteLine("AIRE: $($_.Exception.Message)")
  exit 1
}
