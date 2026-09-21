$projectRoot = Split-Path -Parent $PSScriptRoot
$nodeDir = Join-Path $projectRoot '.tools\node-v24.21.0-win-x64'
if (Test-Path $nodeDir) { $env:PATH = "$nodeDir;$env:PATH" }
if (Test-Path "$projectRoot\.tools\cargo") {
  $env:CARGO_HOME = "$projectRoot\.tools\cargo"
  $env:RUSTUP_HOME = "$projectRoot\.tools\rustup"
  $env:PATH = "$env:CARGO_HOME\bin;$env:PATH"
}
$env:npm_config_cache = "$projectRoot\.tools\npm-cache"
