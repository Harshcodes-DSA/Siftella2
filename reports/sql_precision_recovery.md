# Phase 5 — duplicate SQL precision recovery

**Pass for scripted regression and real SQLite execution. Live Ollama retest pending.** The supplied SQL was replayed via intercepted model responses in Chromium. No live Qwen inference was performed.

## Root cause

Before edits the new duplicate test failed with no rows, the repeated SQL activity entry and “Exact precision unavailable.” Both copies of SELECT SUM(c1) AS total_amount FROM t0 qualified for additive execution. Inside extract(), independentCheck correctly rejected the duplicate. The generic alternateArithmetic fallback then replaced the check with AVG times COUNT after the earlier recovery step had already run. This introduced floating division on the chunks, invalidating the additive binding on recheck. There was no evidence of lost raw digits in this reproduction. The worker stopped before returning a trusted scalar. The session consumes its previous snapshot and saves only successful trusted results, so the next request had no eligible prior. Retaining a stale answer would have been unsafe.

## Repair and files

- src/agent/engine.worker.ts keeps the submitted primary query. During a validated exact source projection only, a duplicate additive check is replaced with a read-only SUM or TOTAL on the same bound field and table. The replacement passes schema, independence and binding checks. SQL still executes each signed chunk. Neither duplicate text nor SUM/TOTAL agreement establishes correctness. Both recomposed integers must equal the separately accumulated BigInt coefficients from cleaned numeric text. The existing exact scalar memory and engine selection remain unchanged.
- src/agent/semantic.ts recognizes simple implicit as well as explicit aggregate aliases. src/agent/run.ts records rejected duplicate SQL separately from AVG recovery and announces deterministic source verification. Worker errors distinguish unsupported precision from missing or ambiguous scalar context.
- tests/acceptance.spec.ts adds two browser tests. web/index.html was rebuilt. PROGRESS.md and the linked evidence record this run.

## Results

All four positive variants returned exactly 9007199254740993 and then 18014398509481986 for “Double that” with memory enabled. Each turn used one scripted response. Variants were identical SUM, a different AS alias, AVG multiplied by COUNT, and TOTAL with the independent source calculation. Duplicate cases also checked the Activity notice and rejected query. A wrong check column, a wrong filter and two agreeing totals inflated by 100 each stopped after three responses with no rows or verified status. A subsequent double returned no rows and indicated missing trusted context.

- npm run build passed, bundling 46.32 s.
- npm run build:web passed, bundling 30.90 s.
- node scripts/check-web.mjs verified offline.
- npm test passed 160/160 in 19.0 minutes, including the previous 158. [Recorded results](sql_precision_evidence.json).

The exact path remains limited to supported bound expressions and existing digit and resource limits. This does not certify general filtered sums, joins, arbitrary derived expressions or live model behavior. To retest locally, start the website, enable memory and custom SQL with the installed Ollama model, import the two-row CSV from the regression test, ask “Sum Amount” and then “Double that” without changing files. Inspect Activity for recovery if the model repeats the query and Code for the executed statements. Phase 6 remains paused.
