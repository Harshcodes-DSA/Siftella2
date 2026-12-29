# Siftella — final audit of advanced analytical reliability

**Decision: FAIL for analytical sign-off.** Two supplementary precision scenarios reproduced incorrect totals marked **Verified**. Hold approval for exact financial or high-precision use. A green regression suite covers its own fixtures and does not override a verified wrong answer. No remediation or Phase 6 work was authorized or performed.

## What was audited

The website before documentation edits matched all 167 members of `Siftella-Analytical-Robustness.zip` (archive SHA-256 `5849e62e65c28f3d10df7b99b193b79e20e2644c7c368934d56dffbaef190980`). The workspace also had `scripts/windows-runtime.ps1` outside the archive. This audit did not require the Windows script. I ran builds and tests in a temporary source copy with existing dependencies. The standalone rebuild and delivered `web/index.html` had identical SHA-256 `05aaf31781260e9f4620875ffe0638afd03a053347ea0272e8cabaeedd325b0e`. Only this report and PROGRESS.md were edited in the project.

PASS means the listed behavior worked in the stated scope. PARTIAL means useful functionality is present with gaps. FAIL means a direct counterexample or a failed acceptance test. NOT TESTED means the environment or evidence was insufficient. Scope is the Linux browser build, not Windows, a desktop installer or a general security assessment.

## Evidence classes

1. **Deterministic.** TypeScript unit checks and guided analysis with actual browser runtimes. The guided plan compiler can run without a model. The scale test uses this path only.
2. **Simulated model, real execution.** Playwright supplies model responses containing program text. The application parses, executes, checks and retries them. This proves orchestration under controlled inputs, not that a live model writes these programs. The supplementary precision probes used this method and actual guided executions.
3. **Real local inference attempts.** A checksum-matched CPU GGUF was loaded through the browser. See the separate outcomes below. No live Ollama service or GPU model was used. Historical Qwen runs under reports refer to earlier builds and are not counted here.

## Architecture and routing

**Autonomous program generation has not been replaced by fixed analytical templates.** Source tracing and scripted-response tests confirm a distinct custom path.

- The homepage and `src/agent/intent.ts` route engine and education requests. `src/ai/useAnalyst.ts` supplies session preferences and eligible history. `src/agent/engine.worker.ts` can pick a validated deterministic plan for supported explicit or automatically routed questions. That path compiles bounded SQL or Python. A model selection alone does not prove generation occurred.
- `src/ai/ollama.ts:124–146` constructs a request using the question, positional schema, engine, prior context and correction feedback. It calls a local inference callback or the loopback chat endpoint. A JSON structure constrains output fields and step count, not one fixed formula.
- `src/agent/run.ts:22–76` consumes the selected program and check. `src/agent/engine.worker.ts` prepares SQLite statements or passes restricted, renamed Python into MicroPython. It records the actual runtime source. Specific repeated checks may be replaced by bounded alternate arithmetic or an accumulator. These repairs are visible and do not establish the original model's competence.
- `tests/custom.spec.ts`, `tests/robustness.spec.ts` and `tests/workspace-viewer.spec.ts` test distinct submitted programs, failed proposals, retry, engine selection and runtime source. The custom path is implemented. End-to-end accuracy with a real 7B model is unestablished.

## Component assessment

| Component | Status | Evidence and limits |
|---|---|---|
| Advanced SQL execution | PARTIAL | The SQLite worker executed grouped filters, HAVING, a CTE, subqueries, window ranks, date comparisons and guarded division. The five advanced cases below matched. F1 still returned the wrong total. SQL withheld F2. |
| Advanced Python execution | PARTIAL | MicroPython executed loops, grouping, sorted pairs, slicing, variance and guarded ratios. All five advanced cases matched. F1 and F2 demonstrate incorrect totals outside that fixture. |
| Autonomous AI-generated code | PARTIAL | Custom code execution and repair are present. Model responses can change the runtime program. Browser fixtures exercise these paths. The real CPU attempts did not complete. |
| Live local CPU model, 300-second target | FAIL | Both custom runs timed out before any submitted program or answer. This is a deadline failure on this host. |
| Real Ollama and Qwen 7B | NOT TESTED | No Ollama executable on PATH. The loopback tags request refused connection. The historical 7B reports do not establish readiness on the current build. |
| WebGPU inference | NOT TESTED | Chromium exposed the API but returned no adapter. The WebGPU regression fixtures simulate generation. |
| Multi-table analysis | PASS | Within the tested two-file scope, `tests/context.spec.ts` returned North 150 and South 110, SQL range 40 then 80, and Python total 260 then 520. `tests/semantic.spec.ts` covers missing and duplicate keys, inflated joins and incorrect intermediates. `tests/identifiers.spec.ts` covers exact cross-file keys. No general many-to-many or live-model guarantee. |
| Schema validation | PARTIAL | `tests/reliability.spec.ts` and `tests/robustness.spec.ts` exercise nonexistent tables, bad indexes, ambiguous metrics, shadowing, mixed types, quoted missing fields, fractional predicates and wrong engines. Dynamic references are not statically proven. No safe-integer guarantee for measures. |
| Independent calculation verification | FAIL | Ordinary wrong filters, matching wrong results, wrong fields and superficial wrappers are caught in the covered tests. F1 and F2 demonstrate a shared precision failure despite multiple calculations. |
| Semantic verification | FAIL | Incomplete provenance is correctly disclosed in six of ten advanced cases. However, the full verified status is still assigned to incorrect numeric answers in F1–F2. The tested operation may match intent even when its value is wrong. |
| Conversation context isolation | PASS | For tested boundaries, `tests/context.spec.ts`, `tests/semantic.spec.ts`, `tests/reliability.spec.ts` and `tests/security.spec.ts` cover standalone requests, retained intentional context, unresolved answers, scope changes and dataset resets. F3 demonstrates a separate problem with the quality of trusted context. |
| Error correction and retry | PASS | In controlled cases, bad identifiers, Python zero division, invalid JSON and incorrect matching programs triggered bounded correction. Repeated omitted filters exhausted the budget without returning an answer. See `tests/verification.spec.ts`, `tests/semantic.spec.ts` and `tests/robustness.spec.ts`. Live correction was not reached. |
| Full-file guided performance | PASS | Six of six offline sums matched, with actual row counts through 100,000. This does not establish custom-program or model scalability. |
| Local-first privacy | PARTIAL | No HTTP(S) requests in the six offline measurements. Canary, context, failure redaction, reset, redirect and cache cases ran in Chromium. Neither the local provider network nor production hosting was audited. |
| Execution security | PARTIAL | `tests/security.spec.ts` and `tests/custom.spec.ts` exercised operation restrictions, CSP, cache integrity, cancellation, timeout and output bounds. The [existing threat model](privacy_and_security_threat_model.md) still applies. No comprehensive sandbox guarantee. |
| Live Workspace | PASS | `tests/workspace-results.spec.ts`, `tests/workspace-viewer.spec.ts` and `tests/agent.spec.ts` cover results-first selection, scoped KPIs, chronological events, technical logs, Overview, responsive width, executed source, copy, highlighting, line numbers, expansion, pause and stop. This covers UI behavior, not correctness of every displayed verdict. |
| Regression suite | PASS | 137/137 passed in 17.5 minutes, exit 0. Includes 129 prior tests and eight robustness additions. Supplementary probes and live model attempts are separate. |
| Production artifacts | PASS | TypeScript, Vite, standalone packaging, offline smoke and byte comparison passed. Warnings below. |

## What the advanced cases actually demonstrated

`tests/robustness.spec.ts` supplies separate SQL and Python program strings through a mock. In each language, the fixture uses Flux 2, 6, 2, 10 and Loss 3, 2, null, 0. The expected and actual results agreed for all ten runs.

| Requested result | Expected and actual in each engine | Model replies per engine | Verification |
|---|---|---:|---|
| Flux total | 20 | 2 | Verified after SQL identifier or Python zero-division correction |
| Population variance | 11 | 2 | Incomplete after the wrong value 20 was rejected |
| 2024 station ranking, Flux ≥ 2, total > 3 | B / 6 / 1 and A / 4 / 2 | 1 | Incomplete |
| Top two Flux values | 10, 6 | 1 | Verified with source ordering and bound rank forms |
| Sum of valid ratios | 3.66667 displayed | 1 | Incomplete |

Four source-verified outcomes and six incomplete outcomes in this controlled set do not measure model accuracy. The station-ranking test compares concatenated row text. Separate source tests exercise row width and key ordering. The monthly workspace test uses controlled inputs, too.

## Live inference evidence

The locally available Qwen2.5-0.5B-Instruct Q4_K_M file matched the 397,808,192-byte entry in `src/ai/direct.ts` with SHA-256 `6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653`. The website used Wllama single-threaded WASM on CPU. No model was downloaded. An initial attempt hit a Settings click timeout before inference. In a temporary copy of `scripts/live-benchmark.mjs` I increased only the browser default action wait from 30 to 120 seconds. The benchmark's configurable case deadline was set to 300 seconds. The model was staged in the temporary browser profile, the page switched offline after loading, and the harness observed no routed off-origin requests.

| Real CPU attempt | Selection ms | Expected | Observed | Elapsed to stop ms | Stop UI ms |
|---|---:|---:|---|---:|---:|
| SQL | 61,939 | 147 | No result, no submitted program | 301,664 | 1,056 |
| Python | 61,250 | 147 | No result, no submitted program | 300,483 | 286 |

Both runs reached the local generation stage for “Total Freight” on six rows (12 + 39 + 24 + 19 + 42 + 11). The harness stopped each turn. No first draft, program submission, correction, verified result or tokens-per-second statistic was recorded. These are real model-path attempts, not successful live execution. The timer includes cancellation. The website's own generation timeout is longer. Browser regressions ran concurrently on a two-CPU quota and the benchmark ran at reduced scheduling priority, so these figures should not be projected to a laptop.

To repeat, use the temporary wait adjustment above, set `STAGE_HALF` to a matching local GGUF, `ONLY=basic`, `CASE_TIMEOUT=300000`, and `LANG_ONLY=SQL` or `LANG_ONLY=Python` in separate runs. Invoke `node ui-wait.mjs cpu output.json 0.5B` with a different output file per run. For a separate live Ollama check on an authorized host, confirm the installed tag and run `node scripts/live-benchmark.mjs ollama reports/local-audit.json qwen2.5-coder:7b` with synthetic inputs only. That Ollama command was not executed here.

## Production, regression and performance record

Used Node v24.22.3 and Chromium 156.0.8078.79 on Linux, Intel Xeon Platinum 8573C, with CHROMIUM_PATH set to /usr/bin/chromium and npm configured offline. The original dependencies were reused. No packages were installed.

| Command | Actual outcome |
|---|---|
| `npm run build` | PASS, exit 0. TypeScript followed by Vite, 26.14 s Vite time |
| `npm run build:web` | PASS, exit 0. Standalone Vite time 26.06 s |
| `node scripts/check-web.mjs` | PASS, exit 0, Verified offline |
| `node scripts/engine-scale.mjs scale.json` | PASS, exit 0, six cases |
| `npm test` | 137/137 passed in 17.5 minutes, exit 0. Includes 129 prior tests and eight robustness additions. Supplementary probes and live model attempts are separate. |

The hosted build warned about chunks above 500 kB. Both builds reported Vite browser externalization of node:module in the MicroPython dependency. Neither warning blocked the covered browser workflows.

### Full-file offline measurements

Each run used a fresh Chromium instance and a two-column CSV with unique row sequence and repeated Flux cycles 0–99. Each cycle sums to 4,950. Expected totals were calculated from the number of cycles. Both language paths reported a cleaned-row check. Import time is file drop to preview readiness. Analysis is send to completion, including orchestration and rendering. Browser RSS is the sum of process-tree resident memory sampled every 250 ms, including browser overhead and potential shared-page double counting. It can miss spikes. It is not an isolated worker or VRAM measurement.

| Rows | Engine | Expected = actual | Import ms | Analysis ms | Baseline → peak MiB |
|---:|---|---:|---:|---:|---:|
| 1,000 | SQL | 49,500 | 712 | 2,853 | 717 → 812 |
| 1,000 | Python | 49,500 | 1,185 | 1,676 | 713 → 796 |
| 10,000 | SQL | 495,000 | 1,500 | 2,506 | 718 → 817 |
| 10,000 | Python | 495,000 | 822 | 2,069 | 715 → 805 |
| 100,000 | SQL | 4,950,000 | 1,451 | 2,696 | 719 → 874 |
| 100,000 | Python | 4,950,000 | 1,613 | 3,230 | 718 → 883 |

One observation per configuration. Some small runs overlapped supplementary probes. No latency threshold was supplied. PASS means completion with correct full-data values and the expected engine status, not a speed target. Previous measurements in [the implementation report](analytical_robustness.md) are separate runs.

## Blocking findings from supplementary checks

These browser probes used the standalone build, synthetic CSV inputs and **mocked model replies**. Playwright intercepted the Ollama-shaped API in an isolated page, blocked other external requests and supplied programs only. SQLite and MicroPython did the calculations. These probes are additional to the regression suite and do not change its count.

**F1 · High · An incorrect integer total received full verification in both languages.** Import the CSV below with default cleaning. In Analyze with custom code selected, ask “Sum Amount” separately in SQL and Python. Compare using exact integer arithmetic. The first operand is exactly representable but its successor cannot be represented as a binary64 number.

```csv
Site,Amount
A,9007199254740992
B,1
```

| Path | Expected | Displayed | Evidence shown by Siftella |
|---|---:|---:|---|
| Custom SQL | 9,007,199,254,740,993 | 9,007,199,254,740,992 | Verified · Checked against cleaned data |
| Custom Python | 9,007,199,254,740,993 | 9,007,199,254,740,992 | Verified · Checked against cleaned data |
| Guided SQL and guided Python | 9,007,199,254,740,993 | 9,007,199,254,740,992 | Checked against cleaned rows |

Use the explicit wording “Using SQL, sum Amount” or “Using Python, sum Amount” to reproduce the deterministic plan on this build. Both integer runs with explicit wording made zero model generation calls. The custom model fixtures for this and the two following cases were SQL `SELECT SUM(c1) FROM t0` and `SELECT TOTAL(c1) FROM t0`, or Python `result = [[sum(r[1] for r in rows)]]` and the following check.

```python
value = 0
for r in rows:
    value += r[1]
result = [[value]]
```

**F2 · High · Loss of financial precision can survive a second calculation.** Replace the amounts with 100000000000000, 0.01 and −100000000000000, one per row (use an ASCII minus sign in the CSV). Summing in integer cents gives exactly 0.01. Both custom and guided Python displayed **0.01563**. Custom Python explicitly said verified. Custom SQL withheld the result after three scripted model replies and guided SQL stopped on an aggregate cross-check failure. Neither SQL run produced a correct answer on this case, but neither certified the wrong number. This is a large-magnitude cancellation case, not a frequency estimate for ordinary data.

**F3 · Medium · Small floating residuals are displayed and passed to trusted follow-ups.** For 0.10, 0.20 and −0.30, the exact decimal sum is zero. Custom SQL displayed 2.7755575615628914e-17 and Python displayed 5.551115123125783e-17, both verified. “Double that” produced 5.551115123125783e-17 and 1.1102230246251565e-16 respectively, both checked against the previous result. The follow-up fixtures used multiplication versus addition on `prev.c0` or `prev[0][0]`. These tiny differences fit the floating tolerance. They expose an exact-decimal versus approximate-number distinction that is not surfaced to users. This is trust propagation within the relevant conversation, not evidence of unrelated conversation leakage.

**Cause and scope.** `src/cleaning/profile.ts` converts numeric text with JavaScript Number. `src/agent/engine.worker.ts` projects numbers into SQLite REAL or JSON for Python. Its guided reference and `src/agent/semantic.ts` scalar checks sum JavaScript numbers, sharing precision limits with execution. `src/agent/custom.ts` compares integers exactly only after conversion and otherwise applies an absolute plus relative tolerance. Separate code or a different execution runtime does not recover precision lost on that path. `src/agent/Results.tsx` rounds many displayed values to five fractional digits but retains tiny nonzero values. `src/ai/useAnalyst.ts` accepts successful guided and source/prior-verified outputs as eligible follow-up context. These findings concern measures, distinct from the earlier identifier-preservation fix.

**Recommended approval gate.** Before trusting financial results, add these cases to both worker paths, require safe range and precision checks on operands and intermediate totals, and independently compare against exact decimal or scaled-integer references where applicable. When precision cannot be established, withhold trusted status and prior-result reuse. Keep exact-decimal and approximate scientific tolerances distinct. No remediation was performed during this audit.

## Residual limitations and security posture

| Priority | Open issue | Impact and evidence |
|---|---|---|
| High | F1–F2, numerical trust | Real computations can be wrong while the independent check and displayed status agree. No false-certification rate can be inferred from these targeted examples. |
| High | Real-model reliability | A scripted repair is not live recovery. No live 7B SQL, Python, joins, follow-ups or error-recovery qualification on this build. Prior invalid programs, model timeouts and wrong-field choices in the [earlier benchmark](stabilization_batch_5_verification.md) remain historical concerns. |
| Medium | F3 and conversation boundaries | Explicit continuations use prior verified rows, and guided results are eligible without a separate custom evidence flag. A false positive therefore affects downstream analysis. Context recognition is grammar-based. Conversation isolation does not ensure the value being carried is correct. |
| Medium | Program and intent coverage | `custom.ts` uses lexical rules, static position matching, SQL preparation and canonicalization, not complete SQL or Python parsers. Indirection, equivalent rewrites, names and complex expressions may escape classification or be rejected conservatively. SQL SUM and TOTAL are related computations over the same inputs. `semantic.ts` checks both SQL group bindings in supported forms but relies on primary binding plus source groups for Python joins. `advanced.ts` can disprove supported statistics and ratios without establishing complete provenance. `reference.ts` and execution share profiling and planning. A checked result does not universally certify interpretation. |
| Medium | Bounded inputs and output | Mixed types, ambiguous dates and labels, multiple possible keys, missing lookups, ties, null policies and ranked multi-metric questions can require clarification. Model schema strings are length-limited. Custom results must be nonempty, rectangular, at most 100 rows and 32 columns. A legitimate empty answer may appear as an error. Guided grouping has a 5,000-group guard and a 100-row presentation limit. Paged imports are inspection-only for this workflow. The custom Python serialized payload cap is 1,500,000 characters with a 16 MiB interpreter heap. A small two-column guided sum is not a stress test of those paths. |
| Medium | Isolation and resources | `engine.worker.ts` restricts worker fetch to two embedded runtimes, sets SQLite query-only and trusted-schema controls and uses bounded WASM interpreters. `custom.ts` restricts SQL statements and Python tokens. `run.ts` uses worker termination and 45-second local-step deadlines. These do not bound every intermediate allocation, ensure immediate cancellation or establish OS-level isolation. All attached sheets share a request trust boundary. The production CSP allows local services and selected asset origins. No new penetration, resource exhaustion or host-level egress testing was conducted. |
| Medium | Model and data trust | Summary can expose labels, file names and statistics. Sample can expose cleaned rows. None does not redact user-entered text. Prompts, repair code, logs, visible screens and local provider history can carry private content. Browser observations cannot establish provider retention or forwarding, origin integrity or secure deletion. Managed digest pins do not authenticate arbitrary imported models. Cache recovery, corrupt assets, deployment headers, model-process egress and third-party code remain separate trust issues. See [Batch 4 threat model](privacy_and_security_threat_model.md). |
| Low / scope | Existing product gaps | Dashboard routing and provider-specific live generation visibility were earlier audit findings, not requalified here. No claim of full dashboard delivery, browser parity, mobile-device certification, Windows performance, or production readiness. The project archive discrepancy is noted above. |

## Approval boundary

The next decision is whether to authorize a precision and verification repair with permanent regression fixtures for F1–F3. Then requalify generated code and recovery on the intended machine with installed Ollama and synthetic inputs. Record actual model tag and quantization, generated and executed scripts, source-data expectations, attempts, timing and verdicts independently for SQL and Python. A separate security review is still needed before deployment with sensitive data. No product features, execution safeguards or tests were changed. Phase 6 remains paused.
