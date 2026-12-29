# Hardware and performance observations

These measurements describe one shared Linux environment, not the user's Windows laptop. Regressions, browser processes and some inference runs overlapped on a CPU-limited host. Treat the timings as operational observations, not controlled product latency or comparative model rankings.

- Debian 13 x86-64, Intel Xeon Platinum 8573C. Three visible logical processors with a two-core quota. Initially 9,968 MiB visible RAM and 9,257 MiB available, cgroup cap 8 GiB with roughly 451 MiB charged, no swap. Overlay disk 7.9 GiB with 984 MiB initially free.
- Chromium 156.0.8078.79 headless. The browser exposed navigator.gpu but returned no high-performance adapter. No /dev/dri or NVIDIA devices visible. GPU model, dedicated VRAM, GPU memory usage and hardware acceleration unknown. WebGPU/WebLLM inference and Qwen 7B/14B **NOT TESTED**. No browser security flags changed to force acceleration.
- Node 24.22.3. Ollama was initially offline and absent from PATH. A cached 0.5.7 binary was started on 127.0.0.1:11434 with local weights and cloud disabling requested. Installed tags qwen2.5-coder:1.5b, qwen2.5:0.5b and sift-test:latest. Only the first tag was benchmarked through Ollama. CPU AVX2, Q4_K_M. Installation metadata in the JSON. The cached direct 0.5B and 1.5B GGUF hashes matched the app pins. The attempt to reuse the direct 1.5B profile failed during origin/UI setup, before inference. This is a harness limitation.
- No multi-GB transfer or external inference. Direct CPU uses Wllama 2.3.7 in the browser. A local 397,808,192-byte Qwen2.5-0.5B-Instruct Q4_K_M file was staged into isolated OPFS for the direct probe. Normal app integrity and activation controls remained enabled.

## Latency

Across 14 completed Ollama core responses, reported model load ranged from 2.60 to 9.42 seconds, decoding about 0.7–5.9 tokens/s, model request duration 44.13–136.10 seconds. Nonstreaming website TTFT **NOT TESTED**. The real SQL total took 55.27 s. Fields to custom submission took 54.58 s including generation and scheduling. Submission to comparison-ready took 167 ms, including SQL work. Crosscheck to result took about 6 ms after a further 241 ms scheduling delay. These are event boundaries, not isolated engine CPU times. The worker may perform part of the checking during execution.

A separate two-token streaming loopback probe measured 7,611 ms load, 21,492 ms first content and 21,761 ms total on the first request. Resident repeat measured 29 ms load, 299 ms first content and 698 ms total. This comparison changes residency and reuses the prompt. It does not isolate disk cache or establish sustained throughput.

An explicit Stop about one second into an Ollama request restored Close analysis in 362 ms. No result card appeared after two seconds. Server logged HTTP 499 after 1.47 s. The core deadline cancellation took 390 ms in the UI. Neither proves immediate resource release.

## Full-data controls

Offline guided analysis without AI. No sampling. Independent expected sum is the sum of 1 + (i modulo 37) for every i from 1 to N. Import measures file selection to preview availability. Turn times include browser and scheduling overhead.

|Rows|CSV bytes|Import ms|Expected and returned by both|SQL ms|Python ms|
|---:|---:|---:|---:|---:|---:|
|100|672|1287|1783|2991|2495|
|1000|7655|1197|18983|2952|2410|
|10000|86462|1425|189875|2971|3367|
|100000|964575|2455|1899883|5805|6588|

The separate one-million-row CSV (10,645,658 bytes) reached inspection in 15,999 ms. The profile reported 1,000,000 rows, two columns and zero missing/duplicate counts. Send explicitly refused read-only files. No million-row autonomous execution occurred. Guided rows in the JSON use the guided cross-check, so the custom semantic verification flag is inapplicable.

## Direct CPU

With STAGE_HALF set to the existing local GGUF, ONLY=basic and CASE_TIMEOUT=150000, the settings-to-selection interval was 71.62 s including integrity checks and UI overhead. The offline browser entered SQL generation but returned no observable draft or submitted program within 150 s. The runner stopped the turn in 247 ms. Expected 147, no answer, zero retries, no verification. This tests activation and an attempted generation only. Token throughput, completed direct inference, Python and all further direct questions are **NOT TESTED**. The profile setup attempts on port 3000 for 1.5B included a bind conflict and a settings timeout. The final reusable script uses a normal dedicated loopback port.

## Live scaling and memory

Ollama Qwen2.5 Coder 1.5B imported the full 100-row fixture in 305 ms. SQL returned 1,783 with source evidence in 98.43 s on the first attempt. Python generated a valid sum but checked the maximum (37) instead. Both submitted pairs disagreed. The second retry was interrupted at the 120 s turn limit, with 326 ms cancellation latency and 120.51 s total. No final Python answer was presented. Live scale totals scored 1/1 SQL and 0/1 Python, both reached comparison. The larger live sizes are **NOT TESTED** following that stop. They cannot be inferred from guided controls.

Peak observed charge over 720 samples at approximately two-second intervals was 5,642.4 MiB for the whole cgroup including caches. Peak summed RSS was 2,406.4 MiB for Chromium and 1,723.1 MiB for Ollama processes. Monitoring started during the core run. Concurrent work, shared memory double counting and missed transient peaks prevent per-model attribution. No cgroup OOM kill recorded. GPU measurements unavailable.
