# Siftella | Prioritized next steps

**Decision requested** — Approve a small Phase 5 correctness change for B01 first. Keep Phase 6 paused. This plan records recommendations only.

| Order | Scope | Evidence required for acceptance |
|---|---|---|
| 1 | B01 · Guided scope | Reproduce “Total East Sales” on the audit CSV in both languages. Return 23 with the East scope displayed or ask a clarifying question. Never mark 63 as answering the filtered question. Unqualified “Total Sales” must still return 63. Test an unknown region and ambiguous columns. |
| 2 | B02 · Identifier preservation | Centralize identifier recognition before date and amount transforms. Preserve all three audit IDs across clean, compare, export and reimport. Test CustomerID, CustomerId, Customer_ID, leading zeros and normal dates. Confirm original bytes stay unchanged. |
| 3 | B03 · Evidence behind answers | Distinguish matching programs, independently checked data and unresolved intent everywhere. Test two agreeing programs that both omit the filter. Detect the missing scope or withhold verification and seek clarification. Prevent uncertain results from becoming trusted follow-up inputs. Retain successful repair and session tests. |
| 4 | B05–B07 · Privacy and execution | Validate cached model integrity, deployed CSP, storage clearing and safe handling of cancellation and resource exhaustion. Use isolated synthetic files. Capture both browser and local service traffic with downloads disabled, then test asset downloads separately. Verify none, summary and sample preferences. Require no dataset bytes at third-party endpoints. |
| 5 | B08, B10 · Live models and performance | On compatible devices, record browser, GPU, memory, model digest, first load, cached load and time to answer. Verify SQL and Python separately, view drafts, stop, reload offline, delete cache and test unavailable hardware. Record failures and repeat across unfamiliar fixtures. |
| 6 | B04, B09 · Product clarity | Clarify Dashboard behavior against owner expectations, document which HTML file to open, distinguish web from desktop notes and specify build and lint policy. Obtain approval before any new dependency. |

## First change boundary

Start in `src/agent/plan.ts` and `tests/agent.spec.ts`. Establish a failing regression before implementation. Prefer a safe refusal or a short clarification when a requested constraint cannot be represented. Avoid hardcoding fixture names or totals. Preserve custom model generation, separate execution, original files, existing theme and controls.

## Release evidence still needed

- Repeat `npm run build`, `npm test`, `npm run build:web` and `node scripts/check-web.mjs` after approved changes. Keep new regressions alongside the baseline.
- Reproduce the CPU sample with a local model using `node scripts/check-qwen54.mjs qwen2.5-coder:7b`. Require 25,159 and 50,318 independently in SQL and Python. This is an Ollama test.
- On compatible WebGPU hardware use `node scripts/check-webgpu.mjs` with an approved model download. Confirm 30,000 and 680, then repeat the two-file scenario through the browser UI with Ollama disconnected. Verify cache reuse and removal separately.
- Add tests for three-file joins, duplicate lookup keys, unmatched facts, ambiguous filters and five-step plans. Benchmark low-memory devices. Scope large-file editing separately from inspection.
- Keep historical and current evidence distinct. Do not certify production privacy, universal correctness or a desktop migration from these checks. Phase 6 needs its own owner-approved checklist.
