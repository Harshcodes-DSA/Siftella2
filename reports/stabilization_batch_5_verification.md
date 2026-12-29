# Siftella stabilization batch 5

**PARTIAL.** The regression suite passed. Real inference exposed reliability and response-time limits. The evidence is insufficient to approve autonomous analysis across models or devices. No application files were intentionally changed. No execution controls were bypassed, no models downloaded and no subsequent phase started.

## Evidence and method

Reviewed the original audit, matrix and recommendations, B01–B04 reports and results, WEBGPU.md and the threat model. Tested the packaged website in Chromium with an isolated synthetic workspace. The new scripts are opt-in. The ordinary suite remains independent of hardware. See [the benchmark and Windows guide](live_ai_benchmark.md), [hardware measurements](hardware_performance_report.md) and [raw evidence](stabilization_batch_5_test_results.json).

|Command|Observed|
|---|---|
|npm test|112/112 passed in 14.9 min, including earlier stabilization coverage|
|npm run build|Exit 0, Vite build 14.82 s|
|npm run build:web|Exit 0, Vite build 12.93 s|
|node scripts/check-web.mjs|Exit 0, Verified offline|

The JSON includes test names and build output. Deterministic tests may simulate providers. None count as live accuracy. No simulated responses were used for the live cases. A browser observer recorded the actual generated plans and worker results without changing execution. The runner requires custom mode for model analysis. It separately exercises guided analysis as a non-AI control. SQL and Python run on separate turns. The two working SQL programs for the base and follow-up used different sources and expressions. Their generated code is preserved in live.runs[].events and raw Ollama content in responses.

## Findings

- **High reliability concern.** Real 1.5B Python produced invalid programs on the total and repeated control, including references to t0 instead of the Python row binding. Corrections did not yield a usable base. A subsequent double request also failed independent agreement. Treat this as an unsuccessful conversation, with no trusted Python base for measuring conditional follow-up accuracy. No conclusive engine defect follows from invalid model output.
- **High reliability concern.** The categorical SQL used c4 (Shipped) for Amber rather than c1 (Lane). With no matches, SUM and TOTAL disagreed. The model repeated the mistake. The third request was interrupted at the case deadline. Siftella withheld the answer. These failures do not demonstrate recurrence of the guided B01 bug.
- **Low, conservative verification.** The correct SQL follow-up used a nested SELECT and alias. The narrow prior-expression recognizer in src/agent/semantic.ts did not certify that form. The displayed incomplete status avoided overstating certainty. No wrong verified output was observed among scored cases. Any such output in future is a blocking defect.
- **Performance constraint.** src/ai/ollama.ts requests nonstreaming replies with keep_alive zero. Per-call loading and long generation dominated small calculations. A separate streaming diagnostic is not a measurement of UI first-token latency.

## Privacy

The real chat probes used a synthetic marker in Ledger.csv. Summary carried the filename without that cell, Sample included both, None included neither. After Clear workspace and replacement, the original filename, marker and earlier probe phrase were absent. All four responses were OK. No marker occurred in localStorage or sessionStorage snapshots. Each captured request had two messages, so this does not prove erasure of an established multi-turn history. These probes concern chat, not every custom code prompt or every storage layer.

The harness allowed the local site and loopback Ollama tags, show and chat only. No unexpected routed destination was observed. Browser request routing is preventive as well as observational. It does not capture all browser internals, local server egress or system telemetry. Offline site inspection and guided calculations used an offline browser context. Ollama requires loopback and was not tested under physical network disconnection.

[Batch 4](stabilization_batch_4_verification.md) remains PARTIAL. Same-origin worker isolation, runtime exhaustion, cache provenance and recovery, local provider trust, possible sensitive metadata and runtime retention remain subject to the [threat model](privacy_and_security_threat_model.md). No sandbox, comprehensive privacy or full model integrity certification is implied.

## Approval boundary

Repeat the incomplete matrix on a dedicated device with an already authorized local coding model. Inspect actual generated Python bindings, correction messages, filter field selection and verification evidence before considering implementation changes. Run the same cases sequentially with no competing workloads. Do not broaden verification labels to improve scores. No fixes or later batches are authorized by this report.

## Additional limits

The separate live scale check produced a source-verified SQL answer on 100 rows. Python summed the correct field but independently computed a maximum as its check and repeated that mismatch. No final result survived before timeout. Guided engines returned exact totals through 100,000 rows. One million rows were inspected only. The direct 0.5B CPU attempt reached generation and timed out. Hardware WebGPU, 7B, full multi-file intelligence, multi-step completion, clarification and larger live scale remain **NOT TESTED**. See the benchmark for per-language denominators. The 112 deterministic passes do not change this decision.
