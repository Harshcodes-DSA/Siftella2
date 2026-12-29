# Siftella numerical precision repair — final verification

**PASS for the reproduced F1, F2 and F3 defects. PARTIAL for general numerical assurance.** Both selected engines produced the exact totals and exact follow-up doubles in the tested paths. All 152 regressions and both builds passed. Unsupported precision remains explicitly untrusted. Neither real CPU attempt completed code generation. This is not financial certification or a live-model sign-off. Phase 6 remains paused.

## Scope and diagnosis

This repair covers F1–F3 in the [preceding audit](advanced_analytical_reliability_final_verification.md). The guided compiler, model generation, separate SQLite and MicroPython runtimes, source validation, bounded correction, network restrictions and workspace layout remain in place. No new dependencies, cloud inference or Phase 6 work.

The previous worker converted decimal strings to binary64 before execution. Its supposedly independent arithmetic used the same converted values. Matching code outputs and a floating-point tolerance could agree on a wrong answer. A display formatter could hide more digits, and a successful status made the answer eligible for later questions. F1 loses a unit across the safe-integer boundary. F2 loses low digits in an intermediate sum despite a small final result. F3 creates a tiny residual and carries it into the next calculation.

| Case | Exact source values | Before | Required total | Required double |
|---|---|---|---|---|
| F1 | 9007199254740992, 1 | Both custom engines verified 9007199254740992 | 9007199254740993 | 18014398509481986 |
| F2 | 100000000000000, 0.01, −100000000000000 | Python showed 0.01563. SQL stopped | 0.01 | 0.02 |
| F3 | 0.10, 0.20, −0.30 | SQL verified 2.7755575615628914e−17 and Python 5.551115123125783e−17 | 0 | 0 |
| Mixed ledger | −3.145, 5, −1.01 | New control | 0.845 | 1.69 |
| Intermediate carry | 9007199254740991, 2, −9007199254740991 | New control | 2 | 4 |

Before application edits the new browser tests failed for SQL F1 and Python F2, including incorrect doubles of 18014398509481984 and 0.03125. The other historical observations above come from the preceding audit.

## Implementation and trust boundary

- **Input and profiling.** CSV values remain text through the existing string-based cleaning steps. The JSON reviver reads the original token, including exponent notation, before relying on any rounded conversion. Browsers without token access need quoted numbers. Formatted workbook cells retain their existing text. Detected disagreement with numeric workbook storage or an unsafe stored integer flags the column. Neither lost spreadsheet digits nor an upstream rounded export can be recovered. A numeric column is risky when it has a nonzero fractional part in its text or the running sum of absolute magnitudes escapes the safe integer range. This bounds every additive subtotal even when signs cancel. Summary statistics use full coefficients on risky columns or disclose unavailable precision. Nonterminating summary means may be displayed as a quotient. Charts remain approximate.
- **Representation.** BigInt alone has no fractional scale. A general decimal library would not change the native types inside the two WASM engines. Instead the worker uses bounded, base-ten fixed point. It aligns decimal positions and slices the text into signed six-digit chunks. For 100,000 rows each subtotal has absolute value below 10¹¹, well inside the exact integer range. Up to 120 aligned positions allow at most 20 passes. An unsupported width, unsafe chunk result or failed source check stops certification. No business-specific rounding rule, new tolerance or currency assumption was introduced.
- **Guided execution.** Sums that need precision rerun the selected engine on each chunk. The worker combines the engine subtotals by place value using BigInt. It rechecks membership, reconstructs the groups independently from cleaned source rows and compares every full coefficient exactly. Ranking and limits use the reconstructed whole values. Percentages are approximate display values. Structured numeric predicates retain the input text and compare scaled integers in both population passes.
- **Generated execution.** A narrow whole-program check binds the question and both programs to the same unfiltered scalar sum, table and measure. When applicable, the submitted SQL or Python runs on each projected input, under the existing validation and sandbox. Both actual outputs have to agree on shape, integer chunks and the independently accumulated value. The reference removes decimal points from source tokens and rescales whole BigInt coefficients directly. It never sums the projected chunks. Supported scalar doubles and triples are bound to the previous verified text and checked against an integer factor. The code viewer retains the executed program. The verdict describes chunked arithmetic since running that code once against ordinary REAL values is not equivalent. Arbitrary programs still execute dynamically and do not inherit this proof.
- **Trust and presentation.** Execution, program agreement, numerical evidence and intent evidence are separate decisions. Ordinary bounded integer work keeps its existing checks. Exact results travel as decimal text through rendering and scalar memory. Unsupported risky calculations can stop or display an approximate result with an incomplete verdict, no trusted KPI and no reusable result. An incomplete step taints the chain. Exact grouped outputs are excluded from prior tables to avoid trusting rounded shares. Existing memory settings still apply.

### Changed files

- Source representation and summaries — `src/imports/{data.ts,reader.worker.ts}`, `src/cleaning/profile.ts`, `src/ai/{answer.ts,analyst.worker.ts}`, `src/components/QuickResults.tsx`.
- Arithmetic, predicate checks, scope binding and workers — `src/agent/{precision.ts,intent.ts,semantic.ts,engine.worker.ts}`.
- Verdicts, display and follow-up state — `src/agent/{run.ts,Results.tsx,context.ts}`, `src/ai/useAnalyst.ts`.
- Permanent tests — `tests/precision.spec.ts`. Rebuilt standalone artifact — `web/index.html`. Documentation and evidence — this report, linked evidence files and `PROGRESS.md`.

## Validation

Environment: Linux x86_64, Node 24.22.3, Chromium 156.0.8078.79, two-CPU quota and 8 GiB cgroup limit. Used existing dependencies with `CHROMIUM_PATH=/usr/bin/chromium` and `npm_config_offline=true`.

| Command | Result |
|---|---|
| `npm run build` | PASS. TypeScript and Vite. Bundler time 27.28 s. |
| `npm run build:web` | PASS. TypeScript and standalone web build. Bundler time 22.92 s. |
| `node scripts/check-web.mjs` | PASS. Verified offline. |
| `npm test` | PASS. 152/152, one worker, 20.5 min. 137 pre-existing plus 15 new, no old assertions edited. |

Standalone SHA-256 `b45eedb714b0a4d2c8a75275b6b1813110e9f7acfc28683f838e6804120735f5`. Existing bundle size and MicroPython browser externalization warnings remain. [Evidence](precision_evidence.json) includes the test list, probe observations and separate real model attempt records.

### Deterministic and scripted tests

To reproduce the new permanent browser coverage, build and run `npm test -- tests/precision.spec.ts`. A scripted Ollama endpoint supplies programs. It never supplies computed answers. The browser runs the actual analysis and check in the selected engine. Each of the five cases above produced exactly the required total in both guided modes and both custom modes, then the required double in both custom modes. The guided turns made zero generation requests. Custom turns made one each. Exact strings were checked in the rendered result cells.

| Additional case | Expected | SQL and Python observed | Trust |
|---|---|---|---|
| Guided two-file lookup, Fee by Area | Coast 0.05, Hill 0.2 | 0.05 and 0.2, shares 20.00% and 80.00% | Exact grouped sums. Shares approximate |
| Generated join over the same keys | 0.05, 0.2 | 0.05, 0.2 | Incomplete, excluded from memory |
| Sum of products | 0.95 | 0.95 | Approximate, excluded |
| Sum of valid ratios | 0.05 | 0.05 | Approximate, excluded |
| Population variance | 19/1800 | 0.01056 displayed | Approximate, excluded |
| JSON grouped cancellation and exponent | 0.01, 0.000000125 | 0.01, 0.000000125 | Exact guided sums |

Additional direct tests exercised nulls, signed values, crossing 2⁶³, formatted currency, exact comparisons on opposite sides of 9007199254740992.01, oversize input, unsafe intermediate rejection and the memory guard. The JSON case uses the real importer. The workbook precision flag has no dedicated numeric rounding fixture. Existing workbook and identifier regressions passed.

### Real inference — no successful generated answer

Ollama/Qwen 7B **NOT TESTED**. No Ollama executable or service on loopback port 11434 and no WebGPU adapter. The available Qwen2.5-0.5B-Instruct Q4_K_M GGUF had SHA-256 `6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653`. No model download. For each engine the real browser CPU path loaded the file. An isolated copy of `scripts/live-benchmark.mjs` used the F3 CSV and “Sum Amount” with expected 0, a 120 s action timeout, `ONLY=basic`, `CASE_TIMEOUT=240000`, `LANG_ONLY` set per engine, and `STAGE_HALF` pointing to the local file. These reduced-priority runs overlapped the regression suite.

| Engine | Selection ms | Elapsed including stop ms | Stop ms | Outcome |
|---|---:|---:|---:|---|
| SQL | 84447 | 243143 | 2190 | Timeout before first recorded draft |
| Python | 98012 | 242119 | 1435 | Timeout before first recorded draft |

Both reached code generation. Neither submitted a program, returned a value or earned verification. No routed external requests appeared in those browser records. These are benchmark deadline failures, with no evidence of real-model numerical accuracy. They do not measure performance on a Windows GPU. Requalify on the intended machine using only synthetic inputs. Check that the selected model actually generates a program, inspect both executed scripts, compare the table and follow-up against the exact controls above, and record any incomplete or stopped run separately.

### Supplementary standalone probes

Reran the original temporary audit scripts `node probes.mjs`, `node decimal.mjs` and `node small.mjs` against the rebuilt `web/index.html`. Each used actual browser workers and intercepted model endpoints. All 12 recorded values matched their independently stated targets. F1 and F2 ran guided and custom in both languages. F3 ran custom and “Double that” in each language. The permanent suite also covered guided F3.

### Performance impact

All 12 offline, full-input guided measurements passed with no observed HTTP(S) requests. [Integer results](precision_scale.json) used `node scripts/engine-scale.mjs reports/precision_scale.json`. The [decimal stress run](precision_decimal_scale.json) used a temporary copy of that script with the Flux series replaced by the repeating four strings 100000000000000, 0.01, -100000000000000, 0. The expected total was one cent per four rows. This forces three signed-chunk passes. Each browser started fresh. Times are send-to-result (including UI scheduling), with import measured separately. RSS is the sampled peak for the browser process tree, not the memory of the calculation alone.

| Engine | Rows | Integer expected = observed | Previous integer ms | Current integer ms | Decimal expected = observed | Decimal ms | Peak MiB integer / decimal |
|---|---:|---:|---:|---:|---:|---:|---:|
| SQL | 1,000 | 49,500 | 2853 | 2210 | 2.5 | 2104 | 804 / 802 |
| Python | 1,000 | 49,500 | 1676 | 1578 | 2.5 | 1703 | 797 / 806 |
| SQL | 10,000 | 495,000 | 2506 | 2167 | 25 | 2225 | 826 / 831 |
| Python | 10,000 | 495,000 | 2069 | 1965 | 25 | 2116 | 803 / 818 |
| SQL | 100,000 | 4,950,000 | 2696 | 2815 | 250 | 4122 | 883 / 920 |
| Python | 100,000 | 4,950,000 | 3230 | 3437 | 250 | 4189 | 884 / 933 |

At 100,000 rows the integer path took 119 ms more in SQL and 207 ms more in Python than the previous audit. The cancellation workload took 1,307 ms more in SQL and 752 ms more in Python than this build's integer control, with peak RSS higher by 37 and 49 MiB. These are single observations with different input lengths and runtime noise. They cannot isolate the cost of arithmetic alone or predict custom-model latency.

## Remaining limitations and disposition

- The supported exact contract is additive. Generated filters, arbitrary joins, statistics, products, quotients and multi-step scripts can still run in floating point. Unsupported risky results are unverified or rejected. Agreement between programs never establishes the user's meaning. A conservative check may also withhold trust when an unrelated measure has precision risk.
- The independent reference starts from cleaned source tokens. It cannot detect upstream rounding, incorrect units, or unwanted cleaning choices. Workbook display/storage mismatch detection is a safeguard, not reconstruction of original values. Custom code still sees its normal numeric projection outside the narrow exact bindings. The existing approximate tolerance is unchanged.
- Exact prior reuse requires a trusted scalar and recognized programs. Other operations on exact prior text are refused. Non-integral guided averages may be marked incomplete. Approximate tables retain their normal display formatting. Charts and percentages are unsuitable as calculation inputs.
- The number of execution passes increases with aligned width. The existing worker time, heap, payload, row and result limits still apply. The 100,000-row runs do not establish capacity for arbitrary joins, wider files, custom Python or model inference.
- No external APIs, telemetry, model downloads or security relaxations were added. Browser request observation does not certify the host or sandbox. Existing [security limitations](privacy_and_security_threat_model.md) remain. Real 7B and GPU inference, live-model generation quality, and universal exact semantics remain unverified.

**Disposition:** retain the precision gates and reproduce on the target hardware before relying on live generated financial analysis. No further phase authorized.
