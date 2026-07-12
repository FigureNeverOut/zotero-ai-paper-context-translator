$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Plugin = Join-Path $Root "plugin"
$Dist = Join-Path $Root "dist"
$ManifestText = [IO.File]::ReadAllText((Join-Path $Plugin "manifest.json"), [Text.Encoding]::UTF8)
$Version = ($ManifestText | ConvertFrom-Json).version
$Xpi = Join-Path $Dist "ai-paper-context-translator-$Version.xpi"

New-Item -ItemType Directory -Path $Dist -Force | Out-Null
if (Test-Path $Xpi) { Remove-Item -LiteralPath $Xpi -Force }

$Jar = (Get-Command jar.exe -ErrorAction Stop).Source
& $Jar --create --file $Xpi --no-manifest -C $Plugin .
if ($LASTEXITCODE -ne 0) {
  throw "jar.exe failed with exit code $LASTEXITCODE"
}
Write-Host "Built: $Xpi"
