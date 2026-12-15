param([ValidateSet('start','doctor','setup','update','shell')][string]$Mode='doctor')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$env:AIRE_ROOT=$root
Set-Location -LiteralPath $root
if (-not [Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -notin @('AMD64','x86') -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { throw 'Windows x64 required.' }
$paths=Get-Content -LiteralPath (Join-Path $root 'config\tools.json') -Raw | ConvertFrom-Json
function Tool-Path($item) {
  $dir=Join-Path $root $item.folder
  if (Test-Path -LiteralPath $dir) {
    foreach($name in $item.names) {
      $f=Get-ChildItem -LiteralPath $dir -Recurse -File -Filter $name -ErrorAction SilentlyContinue | Select-Object -First 1
      if($f){return $f.FullName}
    }
  }
  return $null
}
$resolved=@{}
$pathDirs=@()
foreach($item in $paths){
  $p=Tool-Path $item
  if($p){$resolved[$item.id]=$p; $pathDirs+=Split-Path -Parent $p}
}
$env:Path=(@($pathDirs | Select-Object -Unique)+@($env:Path)) -join ';'
if($resolved.ContainsKey('java')){$env:JAVA_HOME=Split-Path -Parent (Split-Path -Parent $resolved['java'])}
# Keep tokens/session DB on this computer, not in the transferable folder.
$env:CODEX_HOME=Join-Path $env:LOCALAPPDATA 'AIRE-Toolkit\codex'
New-Item -ItemType Directory -Path $env:CODEX_HOME -Force | Out-Null
function Doctor {
  Write-Host "AIRE ROOT: $root"
  Write-Host "Local Codex state: $env:CODEX_HOME"
  foreach($item in $paths){
    if($resolved.ContainsKey($item.id)){Write-Host "FOUND $($item.id): $($resolved[$item.id])"}
    else{Write-Host "MISSING $($item.id): $($item.folder)"}
  }
  if($resolved.ContainsKey('codex')){& $resolved['codex'] --version; if($LASTEXITCODE -ne 0){Write-Warning 'Codex smoke test failed.'}}
  $count=@(Get-ChildItem -LiteralPath (Join-Path $root '.agents\skills') -Recurse -Filter SKILL.md -File).Count
  Write-Host "Local skill files: $count"
  Write-Host 'FOUND is not a compatibility test. See docs/VALIDATION.md.'
}
function Install-Codex {
  if($resolved.ContainsKey('codex')){Write-Host 'Codex already present; no overwrite.';return}
  $headers=@{'User-Agent'='AIRE-Toolkit';'Accept'='application/vnd.github+json'}
  $release=Invoke-RestMethod -Uri 'https://api.github.com/repos/openai/codex/releases/latest' -Headers $headers
  $asset=$release.assets | Where-Object {$_.name -eq 'codex-x86_64-pc-windows-msvc.exe.zip'} | Select-Object -First 1
  if(-not $asset){throw 'Expected Windows archive not found. Use official release page and manual import.'}
  Write-Host "Official source: $($asset.browser_download_url)"
  Write-Host "Release: $($release.tag_name); digest: $($asset.digest)"
  if((Read-Host 'Download and extract? Type YES') -cne 'YES'){return}
  $stage=Join-Path $root ('runtime\_stage_'+[Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $stage | Out-Null
  try{
    $archive=Join-Path $stage 'codex.zip'
    Invoke-WebRequest -UseBasicParsing -Uri $asset.browser_download_url -OutFile $archive
    $hash=(Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    if($asset.digest -and $asset.digest -ne "sha256:$hash"){throw 'SHA256 mismatch.'}
    if(-not $asset.digest){Write-Warning 'No upstream asset digest returned. Local hash only.';if((Read-Host 'Continue without upstream digest? Type YES') -cne 'YES'){return}}
    $dest=Join-Path $root 'runtime\codex'
    $extracted=Join-Path $stage 'extracted'
    Expand-Archive -LiteralPath $archive -DestinationPath $extracted
    $binary=Get-ChildItem -LiteralPath $extracted -Recurse -File | Where-Object {$_.Name -in @('codex.exe','codex-x86_64-pc-windows-msvc.exe')} | Select-Object -First 1
    if(-not $binary){throw 'Codex executable absent.'}
    if($binary.Name -ne 'codex.exe'){Rename-Item -LiteralPath $binary.FullName -NewName 'codex.exe'}
    if(Test-Path -LiteralPath $dest){if(@(Get-ChildItem -LiteralPath $dest -Force).Count -gt 0){throw 'Nonempty Codex destination; refusing overwrite.'};Remove-Item -LiteralPath $dest}
    Move-Item -LiteralPath $extracted -Destination $dest
    @{version=$release.tag_name;source=$asset.browser_download_url;sha256=$hash;upstream_digest=$asset.digest} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $root 'config\codex.lock.json') -Encoding UTF8
    Write-Host 'Codex extracted. Run Doctor.cmd and verify Windows sandbox requirements.'
  }finally{if(Test-Path -LiteralPath $stage){Remove-Item -LiteralPath $stage -Recurse -Force}}
}
switch($Mode){
 'doctor'{Doctor}
 'setup'{Doctor;Install-Codex;Write-Host 'Next: read docs/BOOTSTRAP.md or give it to your existing Codex. Other tools are not installed automatically.'}
 'update'{Write-Host 'No automatic updates. Read docs/UPDATE.md; stage new versions separately and validate before switching.';Doctor}
 'shell'{Write-Host 'AIRE portable PATH active in this shell only.';& cmd.exe /k}
 'start'{
   if(-not $resolved.ContainsKey('codex')){throw 'Portable Codex missing. Run Setup.cmd or import official Windows archive.'}
   # The project skills and AGENTS.md live at the toolkit root. No machine-wide edits.
   & $resolved['codex'];exit $LASTEXITCODE
 }
}
