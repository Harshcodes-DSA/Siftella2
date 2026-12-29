# Run on a Windows x64 build machine before packaging.
$ErrorActionPreference = "Stop"
$root = Join-Path $PSScriptRoot "../src-tauri/runtime"
$zip = Join-Path $env:TEMP "siftella-ollama-0.40.25.zip"
Invoke-WebRequest "https://github.com/ollama/ollama/releases/download/v0.40.25/ollama-windows-amd64.zip" -OutFile $zip
if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne "200af8fb0c11526e1f35fff6302edd18908e571da77d30a228eeed49a73b0ec1") { throw "Ollama checksum failed" }
if (Test-Path "$root/bin/ollama") { Move-Item $root "${root}-linux" }
Expand-Archive -LiteralPath $zip -DestinationPath $root -Force
if (!(Test-Path "$root/ollama.exe")) { throw "Unexpected Ollama layout" }
if (Test-Path "${root}-linux/LICENSE") { Copy-Item "${root}-linux/LICENSE" "$root/LICENSE" }
