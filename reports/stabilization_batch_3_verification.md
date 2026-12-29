# Stabilization Batch 3 · Semantic result verification

**PASS for B03 within the documented verification boundary.** All 79 baseline cases and 21 additional tests passed. Matching calculations alone cannot grant a custom result verified status. No live model inference was used.

## Original failure

The custom worker compared rectangular output values with verifyRows. A false return from the optional source check meant unsupported intent, yet the worker stored every agreeing output in a list called verified. The runner unconditionally logged Verified. The result card could simultaneously say Review both for intent. The session remembered any successfully completed answer and described it to the next model as verified.

Before editing application code, both negative tests failed under `node_modules/.bin/playwright test semantic.spec.ts`. With the following CSV, the question was “Sum Sales for East only”. The source calculation is 17 + 6 = 23.

```csv
Zone,Sales
East,17
West,40
East,6
```

The SQL pair used SUM and TOTAL over all of t0. Python used a generator and a list comprehension over every row. Both simulated replies omitted the required filter. The original activity log said Verified after one model call in each engine.

| Engine | Before | Same incorrect pair after fix | Correct pair | Wrong then corrected |
|---|---|---|---|---|
| SQL | 63 accepted | No result after 3 calls | 23 on first call | 23 on second call |
| Python | 63 accepted | No result after 3 calls | 23 on first call | 23 on second call |

Each step retains the existing two-repair budget. A demonstrated mismatch requests a regenerated program and check. Tests asserted the cleaned-data diagnostic on repair, successful corrected results and no published answer on exhaustion. Unsafe duplicate or missing lookup matches stopped before any model call.

## Evidence states

- **Execution successful** — Both programs ran. No claim about their agreement or the question.
- **Calculations agree** — Dimensions, order and values match within the existing numerical tolerance. Scope remains unchecked.
- **Verified** — The independent reference matches the result and the supported program structure binds it to the requested inputs or a trusted scalar. All preceding steps must qualify.
- **Semantic verification incomplete** — Execution and comparison succeeded, but some intent or program evidence could not be established. The answer remains visible for review and is excluded from follow-up memory.
- **Verification failed** — A mismatch, unsafe input relationship or other blocking error prevented successful verification. The error detail identifies the cause. Failed attempts do not enter the result list.

## Architecture and memory

- The existing local model still supplies plans and two dynamic programs. SQLite and MicroPython run independently. No model statement about intent or correctness grants trust.
- The worker checks execution, then numerical agreement. semantic.ts resolves supported complete questions from the cleaned schemas and rows. For simple scalar aggregates it selects the unique measure, parses supported equality and comparison conditions and computes the expected number locally. It independently reads each supported whole program, compares source, measure, operation, ordered row indices and predicates. Different memberships fail even at equal sums. Equivalent populations with unproven conditions remain incomplete.
- For grouped questions the existing reference computes every group locally, checking lookup uniqueness, coverage and exact keys. The new verifier additionally requires a supported primary grouping expression and matching field and join indices for full status. Group order is immaterial unless explicitly requested. Recognized top/bottom value lists are checked for count, direction and contents. A matching ranked output alone stays incomplete.
- Supported two-step questions check a grouped first step followed by a range or total. Other intermediate outputs can remain available as provisional inputs within the same run. Incomplete evidence propagates through that run. A failed step never advances the queue. Only complete chains can populate the next request. Prior scalar operations use the trusted local value and require a recognizable reference to prev.
- The runner reports execution and agreement separately, then uses the same verdict function for cards and activity. Incomplete runs use an explicit summary and no checkmark. The previous memory snapshot is consumed at launch to avoid stale fallback after failure, cancellation or an unresolved answer. Repair prompts describe intermediate evidence and use fixed diagnostic guidance without attaching source rows.

## Regression evidence

- `npm test` — 100 passed (8.6m)
- `npm run build` — built in 20.11s
- `npm run build:web` — built in 23.55s
- `node scripts/check-web.mjs` — Verified offline

The production and standalone builds used existing dependencies. Vite reported browser externalization of node:module for MicroPython and a bundle-size advisory. The offline smoke test passed.

Both languages used the audit CSV and unfamiliar load, depth, date and parcel fixtures. The two Pier rows total 18, exactly the same as the single Hill row. The wrong row selection failed. Wrong metrics, a second source with the same total, wrong aggregation, an incomplete top-two list, incorrect grouping, a failed intermediate and cross-join inflation also failed safely. Numeric, date and combined conditions recovered to 24, 18 and 6. Ambiguous or unsupported requests and a correct sum of products of 210 remained incomplete. Follow-up prompts contained no trusted prior answer from those runs.

The browser evidence and full test list are in the companion JSON. Ten additional direct verifier probes used supplied outputs in Node, separate from the 100 Playwright tests. They included wrong aggregation at equal values and coincident row membership under different predicates.

### Existing test adjustment

The previous Python positive memory test asked for customers but returned region labels including two South rows. The unchanged original program and question now have a dedicated negative test in tests/semantic.spec.ts. It asserts the same intermediate values and final 260, with both cards incomplete. The positive context test now requests actual region groups, asserts North 150 and South 110, and checks both verdicts before the existing trusted doubling assertion of 520. The SQL scenario retains its range and doubling checks. No baseline assertions were removed.

## Modified and new files

- `src/agent/LiveAnalysis.tsx`
- `src/agent/engine.worker.ts`
- `src/agent/run.ts`
- `src/agent/verification.ts`
- `src/ai/ollama.ts`
- `src/ai/useAnalyst.ts`
- `tests/context.spec.ts`
- `web/index.html`
- `src/agent/semantic.ts`
- `tests/semantic.spec.ts`
- `reports/stabilization_batch_3_verification.md`
- `reports/stabilization_batch_3_test_results.json`

## Limits

- An unresolved follow-up can still run against the original sheets. In the simulated Double that case the model returned 36. It was displayed as incomplete, with no trusted previous result and no saved follow-up context.
- This is a conservative verifier for specific request and code forms. It does not prove arbitrary natural language or arbitrary SQL or Python semantics. Unsupported syntax, loops, complex joins and unfamiliar calculations can produce a useful answer with incomplete verification.
- Scalar scope support includes an unambiguous measure, categorical equality, safe integer comparisons, ISO date comparisons and conjunctions. It does not establish locale-specific dates, identifier filters, missing-measure semantics or arbitrary Boolean logic. Row membership is reconstructed for recognized expressions, not instrumented inside arbitrary programs.
- Full grouping, two-step and prior-scalar checks cover specific primary expression shapes. The alternate program supplies agreement, not an independent proof of its lineage. Rank checks can reject wrong values or limits without certifying arbitrary ranking code. Source resolution uses cleaned sheets and relationship candidates, not external business rules.
- Model replies were simulated locally. The browser executed actual generated-program fixtures in SQLite and MicroPython. No live Qwen, WebGPU or Ollama inference, cloud service or production deployment was tested.

No Batch 4 or Phase 6 changes. No commit or push. Further work awaits approval.
