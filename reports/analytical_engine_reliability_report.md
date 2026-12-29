# Analytical engine reliability repair

## Scope and audit

Reviewed Home, useAnalyst, the offline answer path, Ollama prompts, plan and guidedScope, the worker, run coordinator, relationship detection, semantic and arithmetic verification, session context and runtime restrictions. Existing fixtures and prior stabilization results were inspected. The supplied laptop and its Qwen2.5-Coder 7B installation were unavailable here. Prior 7B results are historical.

|Finding before repair|Change and intended effect|
|---|---|
|Only Analyze activated the execution worker. A calculation in chat could receive narrative model output. Text did not override the selected engine.|An explicit SQL, SQLite or Python instruction selects the matching engine. Mixed engine requests prompt for one. Recognized calculations with an active model enter analysis. Explanatory and code-writing requests can remain in chat. Basic offline shortcuts retain the built-in answer path.|
|All prior trusted analysis could be sent to the next model request.|Only recognized continuations get prior context. New turns consume and clear old state. Disabled memory, failure, incomplete verification and resets cannot seed a trusted continuation. A replacement operation can reuse the previous scoped question.|
|A single-sheet Python prompt used SQLite-style t0 labels. Nonexistent references could reach the interpreter and bad checks could fail after the primary ran.|Python gets table and row indexes. Both scripts undergo lexical and static reference checks before execution. Both SQL statements are prepared inside SQLite before either is stepped. SQLite resolves real column names, ambiguity and aliases. Schema IDs, unavailable prior inputs and non-SQLite date functions get targeted errors.|
|The guided predicate supported one category. A model proposal could disagree with a resolvable request.|A closed grammar binds cleaned headings, category values, explicit comparisons, ISO dates and year constraints, grouping, sorting, limits and multiple metrics. A per-step contract validates engine, source, fields, operation and expected output. Ambiguity in recognized predicates stops the calculation.|
|Model output agreement cannot rule out a shared mistake. Equivalent wrappers could appear to be independent checks.|Additional wrapper and nested aggregate checks, direct source recalculation, row identity comparison, group/key/shape checks and rank validation. Agreement alone never adds source evidence. Existing provenance checks still control custom verification and memory.|
|Equivalent failed proposals could run repeatedly.|At most two repairs per custom step. A per-step fingerprint skips repeated execution while allowing a different final proposal. Feedback distinguishes wrong engine, malformed structure, unsupported functions, identifiers, syntax and semantic failures. Raw runtime diagnostics stay local to the worker.|

## How to interpret results

Automatic and guided requests prefer deterministic compilation when the grammar resolves them. Explicit Analyze with custom generation enabled still exercises the real model unless an engine instruction requests automatic routing. Unsupported requests can use custom generation or receive a limitation. The selected primary language runs in its own WASM runtime. Source comparisons are TypeScript checks, never a switch to the other primary language. Guided predicates select source rows before SQL or Python receives them. Check the scope label as well as the displayed aggregate code. Multiple guided metrics produce separate cards.

The guided verifier rebuilds membership using a separate comparator and checks aggregate values, group identity, ranked values, limit and share shape. The source reference for generated code uses cleaned inputs and does not use the model's explanation. It can reject a wrong value even if both programs agree. An incomplete verdict means the independently supported proof was insufficient. A result marked checked covers the resolved operation and scope only. It does not establish the intended meaning of arbitrary language.

## Files

- src/Home.tsx and src/ai/useAnalyst.ts — dispatch and conversation boundaries.
- src/agent/intent.ts and src/agent/reference.ts — new request parsing, contracts, independent membership and result comparison.
- src/agent/plan.ts and src/agent/guidedScope.ts — predicate representation, visible scope and population checks.
- src/agent/engine.worker.ts, src/agent/custom.ts, src/agent/run.ts and src/agent/verification.ts — execution checks, schema validation, feedback and retry control.
- src/ai/ollama.ts — language-specific instructions and metadata handling.
- tests/reliability.spec.ts — new synthetic and mocked-provider tests. No previous assertion changed.
- web/index.html — rebuilt standalone website. PROGRESS.md and this report document the repair.

## Manual checks

Use a current Chrome browser, the project directory and an installed local coding model. Start the Ollama application on the laptop. Check the exact tag with `ollama list`. From PowerShell with project dependencies installed run

```powershell
$env:CHROMIUM_PATH="$env:ProgramFiles\Google\Chrome\Application\chrome.exe"
npm run build
npm run build:web
node scripts/check-web.mjs
$env:ONLY="basic,category,multiple,date,group,join,follow"
$env:LANG_ONLY="SQL"
node scripts/live-benchmark.mjs ollama reports/laptop-sql.json qwen2.5-coder:7b
$env:LANG_ONLY="Python"
node scripts/live-benchmark.mjs ollama reports/laptop-python.json qwen2.5-coder:7b
node scripts/score-live.mjs reports/laptop-sql.json reports/laptop-python.json
npm run dev
```

Use the local URL printed by Vite. For the browser checks select the model in Settings with Summary context. Save the following synthetic data as ledger.csv and attach it. This is a reconstruction, not the original sales file.

```csv
OrderID,Region,Status,Order Date,Sales
01,East,Delivered,2025-02-01,1200
02,East,Delivered,2025-05-05,2800
03,East,Cancelled,2025-04-01,400
04,East,Delivered,2024-10-01,600
05,East,Delivered,invalid,300
06,East,Pending,,300
07,West,Delivered,2025-03-01,3800
```

1. Without selecting Analyze, ask “Using Python, total East Sales for delivered orders in 2025”. Expect 4,000 and Python code only.
2. Ask “Total East Sales”. Expect 5,600. Ask “Average instead”. Expect about 933.33333. Ask “East order count”. Expect 6. Ask “Total Sales”. The independent fixture reduction is 5,600 + 3,800 = 9,400. This establishes no total for an unavailable original file.
3. Repeat with SQL. Check the activity log, filter label, language and Code tab. Disable memory and confirm “Average instead” cannot use the earlier filter. Try a nonexistent column and verify no substituted total is presented as checked.
4. For unrestricted local model testing start a fresh workspace, attach the file, explicitly click Analyze, select the language and enable custom generation. Ask without a language prefix. Examine the model's actual programs, result, retries and verification status. Compare numbers to the source. Treat any incorrect verified result as blocking. Review generated code in the benchmark JSON too. Never count incomplete cases or timeouts as verified.

## Security and remaining limits

No new network destination, model download dependency, telemetry, browser permission, storage or execution capability was introduced. The existing read-only SQLite policy, restricted MicroPython dialect, memory/output limits, worker deadlines and cancellation remain. Uploaded strings are data and are not interpolated into compiled programs. The model can still see the user's question and permitted metadata. Keep untrusted labels and content in mind. The Batch 4 threat model remains applicable.

The grammar is deliberately bounded. It uses explicit conjunctions, simple ISO dates, one group key and one unambiguous sheet or supported lookup. Invalid dates and nulls are excluded from date comparisons. Empty filtered row counts are zero. Empty numeric aggregates can report no matching numeric rows. Opaque identifiers are excluded from inferred filters. Disjunction, arbitrary date formats, nonunique entity counts, join grain, ambiguous references, derived metrics and novel follow-ups can require clarification. The parser and verifier share the resolved interpretation. Static Python checks cover common direct indexes and loop variables, not a full proof of dynamic data flow. Repetition detection is heuristic. Arbitrary equivalent programs can evade it. Source verification is intentionally conservative. This is neither a general security certification nor a production readiness determination.

## Execution evidence and decision

**PARTIAL for live-model reliability.** The deterministic repair and browser checks passed. Do not treat this as a live 7B pass.

- The initial synthetic control passed. Both explicit-routing browser tests failed before product changes. The first repaired subset then passed 3/3.
- A development run was interrupted for a rebuild. A subsequent full run had 118 passes and two failures. Both failures were caused by interpreting “Sum the products of Load and Depth” as multiple metrics. Metric-list recognition now checks all operands before binding category filters. The unchanged SQL and Python cases each returned 210 with incomplete provenance and no trusted memory.
- After repairing the parser and prompts, `npm run build`, `npm run build:web` and `node scripts/check-web.mjs` exited successfully. `npm test` passed 121/121 in 10.8 minutes including all 112 baseline tests. This count predates the final restricted-Python feedback change below. Browser tests with scripted providers exercised real worker execution but are not live inference.
- SQL and Python independently matched the synthetic 4,000, 5,600, 933.33333 and 6 controls. The 9,400 total is independently reduced in the fixture test. Mocked model tests recovered from a nonexistent second table and excluded the prior Closed filter from the West question. Adversarial regressions cover matching wrong answers, schema violations, ambiguity, join errors, incorrect rankings and trust isolation.

### Real inference, separate from the suite

Local Ollama 0.5.7 on the Linux CPU with cached qwen2.5-coder:1.5b Q4_K_M. No model download. The website runner selected custom mode with `ONLY=basic CASE_TIMEOUT=240000 LANG_ONLY=SQL node scripts/live-benchmark.mjs ollama /tmp/finalInferenceSQL.json qwen2.5-coder:1.5b` and separately Python with a separate filename. Independent sum for Freight was 12 + 39 + 24 + 19 + 42 + 11 = 147.

|Run|SQL|Python|
|---|---|---|
|Initial, overlapping regressions|A correct sum came with prose as the check. Rejected, timed out during correction.|Timed out without a submitted program.|
|Intermediate, before removing prompt examples|The model copied a count check for a sum. Repeated failed programs were skipped and no result was issued.|Repeated the primary as the check. Rejected, then timed out. This run overlapped a later build.|
|Isolated after prompt cleanup|147 in 59.29 s. Repeated SELECT detected. The existing alternate arithmetic path used AVG times COUNT. Semantic verification remained incomplete and the result was excluded from trusted memory.|No final result. Two submitted scripts used forbidden imports and file access. Both were blocked. The second retry was interrupted by the four-minute deadline, total 240.98 s.|

No incorrect verified answer was observed in this small live sample. The timeout is unsuccessful even if the score utility exits normally. There is no evidence of general model accuracy or reliable automatic recovery. The worker's generic feedback for restricted Python operations was subsequently changed to request in-memory rows, result assignment and an executable check without disclosing runtime text. That last feedback wording has no live inference result. See [the accompanying evidence](analytical_engine_reliability_results.json) for run logs, generated proposals, per-test names and timing.

### Final targeted rerun

After updating the restricted-Python diagnostic, both npm builds and the offline check passed again. `node_modules/.bin/playwright test reliability.spec.ts security.spec.ts verification.spec.ts` completed with 30 passed (2.6m). The new case checks rejection, actionable instructions and absence of the synthetic filename. No complete suite or live model rerun after this last diagnostic change.
