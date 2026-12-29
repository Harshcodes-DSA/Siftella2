# Live benchmark and Windows reproduction

Use only synthetic inputs in a dedicated browser profile. The scripts require the project folder containing package.json, Node 24 and Chrome. Run in Windows PowerShell. Skip npm ci if locked dependencies are already installed. Installation may access npm. No model is installed by these commands.

```powershell
$env:CHROMIUM_PATH = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
if (!(Test-Path $env:CHROMIUM_PATH)) { throw "Set CHROMIUM_PATH to your Chrome executable" }
Get-CimInstance Win32_Processor | Select-Object Name,NumberOfLogicalProcessors
Get-CimInstance Win32_OperatingSystem | Select-Object Caption,FreePhysicalMemory
Get-CimInstance Win32_VideoController | Select-Object Name,DriverVersion
Get-PSDrive C
node -v
npm ci
npm run build
npm run build:web
node scripts/check-web.mjs
node scripts/live-benchmark.mjs inspect reports/inspect.json
$env:SCALE="1"
$env:MAX_ROWS="100000"
node scripts/live-benchmark.mjs guided reports/guided.json built-in
Remove-Item Env:SCALE
```

Check dedicated GPU memory in Task Manager and WebGPU in chrome://gpu. Record the display adapter, dedicated and shared usage, peak RAM, free disk, browser and driver versions alongside the JSON. Do not bypass browser security or GPU blocklists. Stop on memory pressure, overheating, repeated load failures or timeouts. Close other workloads for timing runs.

## Ollama option

Only use an already installed, trusted local model with cloud features disabled. Exit existing Ollama first. In a separate PowerShell window run

```powershell
$env:OLLAMA_NO_CLOUD="1"
$env:OLLAMA_HOST="127.0.0.1:11434"
$env:OLLAMA_ORIGINS="http://127.0.0.1:1437"
ollama serve
```

In the project terminal run

```powershell
ollama --version
ollama list
ollama ps
$model="qwen2.5-coder:1.5b"
ollama show $model
node scripts/live-load.mjs $model reports/load.json
node scripts/live-benchmark.mjs ollama reports/live.json $model
node scripts/score-live.mjs reports/live.json
$env:PRIVACY="1"
node scripts/live-benchmark.mjs ollama reports/privacy.json $model
Remove-Item Env:PRIVACY
$env:CANCEL="1"
node scripts/live-benchmark.mjs ollama reports/cancel.json $model
Remove-Item Env:CANCEL
$env:SCALE="1"
node scripts/live-benchmark.mjs ollama reports/scale.json $model
Remove-Item Env:SCALE
```

Start the load diagnostic with the model absent from ollama ps. The two streaming calls measure process cold and resident response latency. OS disk cache may be warm. Website requests use their own options. Repeat with a different installed coding tag and distinct output paths if available. For a cleaner privacy check, monitor the Ollama process separately using Windows Resource Monitor. Keep the server loopback-only. Stop it with Ctrl+C after testing.

## Direct CPU and WebGPU options

Use a fresh dedicated profile per model. Stage only assets you approve. Start the built site from the project directory in another terminal with `node node_modules/vite/bin/vite.js preview --outDir web --host 127.0.0.1 --port 1437 --strictPort`. In the original terminal run

```powershell
$env:BENCH_PROFILE="$env:LOCALAPPDATA\SiftellaTestCPU"
$env:HEADED="1"
Start-Process $env:CHROMIUM_PATH -ArgumentList @("--user-data-dir=`"$env:BENCH_PROFILE`"","http://127.0.0.1:1437")
```

In Settings → Add local model choose the managed CPU model, or repeat in a separate SiftellaTestGPU profile for WebGPU. Provision only if you authorize the download and have sufficient memory and disk. Disable further downloads, close the test browser completely and stop Vite with Ctrl+C. Use the corresponding command with that same profile. The runner serves the same origin, blocks remote downloads and switches the context offline after activation.

```powershell
node scripts/live-benchmark.mjs cpu reports/cpu.json 1.5B
node scripts/score-live.mjs reports/cpu.json
$env:BENCH_PROFILE="$env:LOCALAPPDATA\SiftellaTestGPU"
node scripts/live-benchmark.mjs gpu reports/gpu.json Qwen2.5-Coder-7B
node scripts/score-live.mjs reports/gpu.json
```

Use SCALE as above for each available path. For debugging set `$env:ONLY="category,multiple,join"` or `$env:LANG_ONLY="Python"` and use a new filename. Clear those variables before a full run. The default four-minute case deadline stops the suite. Preserve partial evidence and resume only after checking resources. A stop, missing model, absent adapter or missing case is never a pass.

## Reading evidence

The synthetic manifest and independent JavaScript reductions are in scripts/live-benchmark.mjs. Actual output comes from the website worker. The harness checks custom selection, observes messages, and does not supply answers to the app. Each language gets a new base before the follow-up. Inspect events.program, model responses, logs, error, retries, evidence, output and elapsed milliseconds. Review failed responses too. Compare ordered ranking exactly and other row sets without sorting columns. Multi requires both group totals and their range. Inspect ambiguous and unsupported cases manually for clarification or refusal. The repair question invites errors but never forces one. A recovery requires an observed failure followed by the correct final answer. Repeated base controls are excluded from scores. A verified mismatch sets scorer exit code 2 and blocks acceptance pending review. Inspect every intermediate card manually, especially on interrupted turns. Do not score guided outputs as AI.

## Observed core intelligence results

Real local Ollama 0.5.7 with qwen2.5-coder:1.5b Q4_K_M. The table includes repeat controls. A dash means no final answer. Unattempted cases have no observed value. All times include browser scheduling.

|Case|Expected|SQL actual, verdict, retries, seconds|Python actual, verdict, retries, seconds|
|---|---|---|---|
|Total Freight|147|147 source, 0, 55.27|— failed, 2, 215.23|
|Fresh follow-up base|147|147 source, 0, 63.34|— failed, 2, 197.23|
|Double that result|294|294 incomplete, 0, 62.84|— failed, 2, 223.78|
|Amber only|78|— deadline, 2 initiated, 240.81|NOT TESTED|

The cumulative CPU workload hit the first four-minute case deadline. The runner stopped without replacing the model, reducing the dataset or counting unattempted cases as failures. Later live core questions remain **NOT TESTED** for both languages. The synthetic oracle expects 66 for Amber over 20, 105 for Freight at least 24, 72 from April 10 inclusive, Amber 78 and Blue 69 by lane, 42 then 39 for ranking, two missing Crates, four distinct IDs, range 9 from the two group totals, 81 for the two largest combined, and Hill 78 and Port 69 after joining Docks. For the ambiguous and unsupported questions expect clarification or limitation disclosure. Actual clarification and multi-step completion rates are unavailable.

|Core metric excluding fresh bases|SQL|Python|
|---|---|---|
|First attempt correct|2/3|0/2|
|Final correct including deadlines as unsuccessful|2/3|0/2|
|At least one primary reached comparison|3/3|1/2|
|Retried turns recovered|0/1 interrupted|0/2|
|Incorrect answers marked verified observed|0|0|
|Correct answers marked incomplete|1|0|
|Follow-up end to end|1/1|0/1|

One primary execution can succeed even when the cross-check fails. These figures measure case outcomes, not per-token performance or statistically meaningful estimates. Only the SQL follow-up had a trusted base. Automated scoring uses the final worker evidence and strict output shape. Review unusual equivalent outputs manually. See the separate hardware report for direct CPU and scale observations. The JSON distinguishes unattempted cases, timeout flags, per-attempt responses, worker events and stage windows.

## Local run parameters

Executed from the app folder with CHROMIUM_PATH=/usr/bin/chromium. Benchmark files were written under /tmp and embedded in stabilization_batch_5_test_results.json. Recreate the equivalent runs with fresh filenames.

```sh
node scripts/live-benchmark.mjs ollama /tmp/live5.json
node scripts/live-load.mjs qwen2.5-coder:1.5b /tmp/load5.json
PRIVACY=1 node scripts/live-benchmark.mjs ollama /tmp/privacy5.json
CANCEL=1 node scripts/live-benchmark.mjs ollama /tmp/cancel5.json
BENCH_PORT=1438 node scripts/live-benchmark.mjs inspect /tmp/inspect5.json
BENCH_PORT=1440 SCALE=1 MAX_ROWS=100000 node scripts/live-benchmark.mjs guided /tmp/guided5.json built-in
STAGE_HALF=/workspace/scratch/qwen.gguf BENCH_PORT=1441 ONLY=basic CASE_TIMEOUT=150000 node scripts/live-benchmark.mjs cpu /tmp/direct5.json 0.5B
SCALE=1 CASE_TIMEOUT=120000 MAX_ROWS=100000 node scripts/live-benchmark.mjs ollama /tmp/scale5.json
node scripts/score-live.mjs /tmp/live5.json /tmp/direct5.json /tmp/scale5.json
```

STAGE_HALF is optional and writes an existing trusted 0.5B file to a fresh test profile only. Never use a personal browser profile. The test machine's cache is not bundled. Cases stop on deadline with nonzero status and partial JSON. The harness evolved during testing to support extra probes and save settings timing earlier. Stack line numbers in captures can differ from the final scripts.
