# Stabilization Batch 1 · B01 verification

**PASS for guided scope handling within the supported grammar.** The original East-only total is 23 in SQL and Python. No live model was used. This decision covers B01 only.

## Root cause and scope

The guided planner recognized measures and operations but had no predicate in its typed plan. Unconsumed words could disappear. Both calculation engines and the JavaScript reference then processed the whole sheet. Matching arithmetic therefore confirmed a different population. The existing audits in this folder remain historical records.

## Changes

- `src/agent/guidedScope.ts` adds local scope resolution. A supported phrase names one numeric measure and one exact text category, such as “Total East Sales” or “Average Weight for Ferry”. Matching ignores case and normalizes whitespace. Missing, ambiguous and unsupported conditions stop the guided calculation.
- `src/agent/plan.ts` carries the bound column index and value in the plan and shows the actual scope in the existing title. Whole-sheet results identify all rows.
- `src/agent/engine.worker.ts` keeps the bound value local and prioritizes the resolved filter over a model proposal. Only matching cleaned rows enter SQLite or the separate MicroPython payload. Filtered results show the field, value and matching row count before omission of blank measures. The rest of the interface, styles and logo are unchanged.
- Verification re-resolves the requested scope from the question, compares the predicate and ordered source row identities against those supplied to the engine, then recomputes aggregates, rankings and shares. This detects wrong membership even with equal totals. Both passes share the interpretation rules, so an unsupported linguistic interpretation is still a risk.
- `tests/guided-scope.spec.ts` adds five tests. `web/index.html` is the regenerated standalone artifact. No existing test files, packages, custom generation logic, identifier cleaning or B03 verification logic were changed. The shared worker only computes a guided candidate in guided mode. No new service, persistence or outbound data path was introduced.

## Regression evidence

The two browser matrices ran before application edits using the existing production preview. Both failed. A later targeted run passed 15 of 16 tests and exposed a change to the existing “different plan” message. The wording was restored in the implementation. All original assertions remained intact.

| Fixture | Question | Expected | SQL before | Python before | SQL after | Python after |
|---|---|---|---|---|---|---|
| audit | Total East Sales | 23 | 63 | 63 | 23 | 23 |
| audit | Total West Sales | 40 | 63 | 63 | 40 | 40 |
| audit | Total Sales | 63 | 63 | 63 | 63 | 63 |
| audit | Average East Sales | 11.5 | 21 | 21 | 11.5 | 11.5 |
| audit | tOtAl eAsT sALeS | 23 | 63 | 63 | 23 | 23 |
| audit | Total North Sales | Clarify | 63 | 63 | Clarify | Clarify |
| audit | Total East and West Sales | Clarify | 63 | 63 | Clarify | Clarify |
| audit | Total Sales excluding West | Clarify | Clarify | Clarify | Clarify | Clarify |
| audit | Total Sales > 10 | Clarify | Clarify | Clarify | Clarify | Clarify |
| audit | Total Sales by Zone | East23, West40 | East23, West40 | East23, West40 | East23, West40 | East23, West40 |
| freight | Total Red Bay Weight | 20 | 49 | 49 | 20 | 20 |
| freight | Average Weight for Ferry | 18.5 | Clarify | Clarify | 18.5 | 18.5 |
| freight | Total Weight after 2025-04-01 | Clarify | 49 | 49 | Clarify | Clarify |
| freight | Total Weight before April | Clarify | 49 | 49 | Clarify | Clarify |
| freight | Total Oak Ferry Weight | Clarify | 49 | 49 | Clarify | Clarify |
| ambiguous category | Total Lake Cost | Clarify | 16 | 16 | Clarify | Clarify |
| duplicate measure | Total Lake Cost | Clarify | All rows16, All rows7 | All rows16, All rows7 | Clarify | Clarify |

“Clarify” means no numeric result and a visible limitation or clarification. The grouped row labels are concatenated with their values in the browser capture. The freight fixture uses mixed-case Red Bay, Oak, Ferry and Rail with weights 8, 29 and 12. Lake occurs in two category columns in one fixture and a duplicated Cost column in another.

Two additional tests provided a simulated guided model proposal that omitted filtering. Both engines still returned 23 and displayed Zone = East. A direct verification test rejected altered row membership, repeated indices and removed or inserted predicates.

## Final commands

| Command | Result |
|---|---|
| npm run build | PASS, strict TypeScript and Vite production build |
| npm test | 67 passed (4.8m), 62 existing and 5 added |
| npm run build:web | PASS, standalone build |
| node scripts/check-web.mjs | PASS, offline smoke test |

Build diagnostics include the MicroPython Node module externalization and Vite bundle-size warnings. Browser runs used system Chromium. See [machine-readable results](stabilization_batch_1_test_results.json) for every test name, captured messages and before/after data.

## Limits and approval boundary

Guided equality supports simple sum, average, minimum and maximum requests. Numeric comparisons, dates, multiple conditions, unknown values and ambiguous phrases may require clarification or custom mode. The grammar is intentionally conservative and may decline unusual paraphrases. The filter runs before the language-specific aggregate, so inspect the scope title alongside the displayed code. No live Qwen or WebGPU validation is claimed. B02 and B03 remain open. Phase 6 has not started.
