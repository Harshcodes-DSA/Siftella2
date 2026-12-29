# Siftella | Phase 1 through 5.4 verification

**Decision — Hold unattended use for financial decisions.** The site builds reproducibly and the existing suite passed. Three additional checks failed. A guided question lost its filter, two distinct identifiers collapsed into one, and a custom answer passed comparison despite omitting the requested condition. No implementation changes were made.

[Feature matrix](feature_verification_matrix.json) · [Reproduction and security findings](bugs_and_security_audit.md) · [Next steps](recommended_next_steps.md)

## Scope and provenance

The reference deliverable was Siftella-Antigravity-5.4.zip, SHA-256 `bd40c2654e7200b4408ce14f2c43b467d8286c762d5677071a90b78a9a56e5e1`. All 118 extracted files matched the project workspace by SHA-256 before tests and at final comparison. Work ran in a temporary extraction with an existing dependency directory linked. Generated builds, test traces and temporary synthetic harnesses stayed outside the source tree. No dependency installation, source edits, Git operations, deployment, migration or Phase 6 work.

Review inputs included ANTIGRAVITY-HANDOFF.md, Siftella-Phases-1-to-6.md, ROADMAP.md, PROGRESS.md, README.md, WEBGPU.md and PHASE-5.1.md. Reviewed the web package tree, source and configuration, dependency manifests, test sources and six historical reports under reports/. The parent workspace also has engine/, src-tauri/ and a Python launcher. These were inspected for scope and integration context. Native builds, binary internals and a line-by-line review of third-party dependencies were outside the web audit.

The phase checklist defines intended scope. The handoff identifies the active product as the website. Older native runtime and Windows packaging work is historical. Future suggestions are tracked separately from original delivery obligations. No approved Phase 6 feature list was found.

## Architecture and phase disposition

| Phase | Status | Findings and principal evidence |
|---|---|---|
| 1 | PASS for web foundation | React, TypeScript, Vite and Tailwind. Brand image, Inter, Instrument Serif, Newsreader, motion and reusable components in src/main.tsx, src/components/ui.tsx, src/theme.css and public/siftella.svg. Exact #F3EEE3, #111111 and #D9541E tokens. 60/30/10 is a design target. No pixel-area tolerance or original vector hash supplied. |
| 2 | PARTIAL | src/Home.tsx, src/components/HomeNavigation.tsx and tests/home.spec.ts cover the compact homepage, headline, input, cards, modes, drop, settings, keyboard, desktop and mobile. Sticky navigation, tour and footer retained. Direct shortcuts work. Dashboard submission goes to ordinary chat. |
| 3 | PARTIAL | src/imports/reader.worker.ts uses Papa Parse, SheetJS and JSON processing. Browser profiling, missing values, duplicate detection, multi-sheet imports, comparison, cleaning and CSV export work on tested cases. B02 affects cleaned identifiers. Large CSV paging passed. Native Polars/DuckDB is outside the website bundle. |
| 4.1–4.3 | PARTIAL | src/ai/useLibrary.ts, src/ai/ollama.ts and src/components/ModelSettings.tsx implement model selection, context, search, progress, storage and preferences. Browser tests simulate the API. No live Ollama connection was available. |
| 4.4 | PARTIAL | src/ai/direct.ts and src/ai/model.ts provide managed downloads, hash checks, Wllama CPU inference and manual GGUF. Transfer behavior tested with doubles. Fresh compatible weights and full lifecycle unverified. |
| 4.5 | PARTIAL | SQL and Python selection retained. Catalog includes 7B and 14B. Desktop integration test uses a simulated bridge. It does not validate a native installation. |
| 4.6 | PARTIAL | src/ai/gpu.ts and gpu.worker.ts include device checks, caching and WebLLM generation. Worker request and cancellation tested. Simulated replies reached real SQL and Python engines. No live GPU result. |
| 5 | PARTIAL | Dynamic custom and guided calculation paths coexist. Logs, code view, pause, resume and stop exercised. Guided question interpretation failed B01. |
| 5.1 | PARTIAL | src/agent/relationships.ts and context.ts implement overlap, cardinality, missing keys, unique guided lookups, ordered steps and optional follow-up memory. Two-file and multi-step tests passed. Wider joins and full boundary coverage remain open. |
| 5.2 | PARTIAL | src/agent/run.ts and verification.ts handle malformed output, execution errors, two repair attempts per step, and selected independent checks. Shared semantic errors can pass B03. |
| 5.3 | PARTIAL | Selected grouped totals and averages, missing or repeated groups, unsafe joins and leading zeros covered. Arbitrary filters and complex joins fall outside independent verification. |
| 5.4 | PARTIAL | Prior Qwen CPU logs and independently recomputed answers agree. Current tests cover schema hints, omitted-table guards and scalar follow-ups. No fresh live inference. |

**Execution flow.** Browser workers parse and profile files. Guided analysis compiles a validated plan with fixed operations. Custom generation sends the question and a bounded schema to the selected provider, consumes JSON plans and separate primary and check programs, and runs the selected language in a worker. Changing the intercepted programs changed the results in both engines. This verifies dynamic execution. The audit did not independently witness fresh model authorship. The one-word interpreter in src/ai/model.ts is a separate constrained route.

Custom plans allow five steps, two repairs per step and up to 100 rows and 32 columns per calculation. Guided plans permit up to eight calculations. SQLite uses read-only queries. MicroPython is a restricted dialect with a 1.5-million-character serialized input ceiling. Worker steps have a 45-second deadline. Pause applies between operations. Optional memory tracks up to three questions and the previous verified result. A mistaken answer can influence follow-ups.

**Data limits.** Ten files, up to 150 MiB combined, 512 columns, ordinary 10 MiB files, 100,000 rows per ordinary sheet and one million editable cells shared. CSV inspection extends to 100 MiB per file, two million data rows and 20 million cells. Paged data requires a smaller extract for cleaning, export, charts and questions. Configured maxima are not benchmark guarantees.

## Fresh verification record

Linux, Node v24.22.3, Chromium 156.0.8078.79, Playwright 1.66.1, TypeScript 5.9.3 and Vite 7.3.8. Used CHROMIUM_PATH=/usr/bin/chromium and npm_config_offline=true. All commands ran from the isolated project unless described otherwise.

| Command | Outcome |
|---|---|
| npm ls --depth=0 | 26 direct dependencies and development tools listed. Lockfile contains 205 non-root entries. Six without separate integrity hashes are bundled entries. No online vulnerability database query or install. |
| npm run build | PASS. Strict tsc then Vite production build in 16.42 s for bundling. tsconfig.json covers src and vite.config.ts, excluding tests and scripts. Main chunk size warning. |
| npm test | PASS. 62 passed in 5.4 minutes, one worker. Includes offline flows, invalid inputs, retry, controls, uploads, responsive layouts and simulated model integrations. |
| node scripts/check-web.mjs | PASS on packaged HTML and again on rebuilt HTML. Offline content injection. OS double-click behavior unverified. |
| npm run build:web | PASS. tsc and standalone build. Vite reported 32.50 s. MicroPython node:module externalization warning in both builds. |
| sha256sum web/index.html | Rebuilt and delivered HTML matched f4916660f975799eb1b6cb82d4506d9d959fb5e66ebeda37a1074e2c2fc327c4. |
| Lint | MISSING. No configured lint command or lint configuration. No new tool installed. |
| node million.mjs | PASS. Isolated browser-only adaptation of scripts/check-engine.mjs without the Python server branch. One million rows, 54,000,041 bytes, import in 21,885 ms. Verified paging, duplicate source, missing value, mobile layout, Excel, JSON and original size and modification time. Single observation under concurrent load. |
| node guided.mjs | FAIL B01. Standalone page on loopback, then offline. Each engine returned 63 instead of 23. |
| node audit.mjs | Real browser engines with intercepted Ollama responses. Correct cases 23 each. Wrong-scope controls 63 each accepted, B03. Dashboard requested chat, B04. No unexpected routed destinations. |
| node_modules/.bin/esbuild unit.ts --bundle --platform=node --outfile=../unit.cjs followed by node ../unit.cjs | Direct cleaning and planner probe reproduced B02 and B01. The original input object was unchanged. |
| python -B -c 'import polars,duckdb' | Polars unavailable in the default Python environment. Combined native integration check skipped. |
| curl --max-time 2 -sS http://127.0.0.1:11434/api/version | Connection refused. Chromium navigator.gpu.requestAdapter returned no adapter. No model downloads attempted. |

The extra harness names identify temporary test artifacts, not shipped commands. The audit findings include the synthetic rows, prompts and controls needed to repeat the observations. The main suite and extra probes have separate outcomes. No assertion about the absence of all regressions follows from the suite passing.

## Historical versus current model evidence

- reports/Siftella-web-Qwen-tests.txt and reports/phase-5.1-qwen7b.txt contain earlier model and join runs. reports/phase-5.2-qwen7b.txt uses injected initial errors and real model corrections. reports/phase-5.3-tests.txt reports scripted generation. reports/phase-5.4-tests.txt records the previous suite.
- reports/phase-5.4-qwen7b.txt records live local Qwen 2.5 Coder 7B through Ollama CPU in separate sessions. The original model responses are historical evidence only.
- Fresh independent Python csv.DictReader computation on tests/fixtures/Invoices54.csv and Accounts54.csv matched text IDs exactly. Of 600 invoices and 40 accounts, 172 paid invoices matched Gold accounts. Gross less refunds summed to **25,159**, doubled **50,318**. Both match the logged SQL and Python results. Monthly_Sales.csv independently yielded a 30,000 sales range and 680 double peak order count.
- No live GPU, external service behavior, offline cached 7B load, real 14B inference, universal privacy or sandbox guarantee was established. See the security report for the observation boundary.

## Matrix interpretation

R entries map to the exact ROADMAP.md line number, including open items. X entries distinguish additional user requests, tests, cross-cutting risks and future proposals. They overlap deliberately. Missing capabilities outside approved scope are not automatically release blockers. DEFERRED denotes the explicitly paused next phase only. See the machine-readable legend and row-specific evidence.

## Fresh automated test transcript

~~~text
  ✓   1 tests/agent.spec.ts:11:1 › offline multi-sheet analysis pauses, resumes, verifies, and stops (7.4s)
  ✓   2 tests/agent.spec.ts:32:1 › ranking from a real CSV, correction and mobile layout (5.7s)
  ✓   3 tests/agent.spec.ts:47:1 › plan validation rejects raw code and invalid field references (65ms)
  ✓   4 tests/agent.spec.ts:55:1 › local model repairs an unsafe plan, respects privacy and never gets cell contents (8.0s)
  ✓   5 tests/agent.spec.ts:87:1 › mistyped dates trigger a bounded execution retry and leave cleaning settings intact (7.4s)
  ✓   6 tests/agent.spec.ts:99:1 › guided Python runs without SQL (7.2s)
  ✓   7 tests/analyst.spec.ts:17:1 › the sample question includes both cleaned sheets and respects date and field names (82ms)
  ✓   8 tests/analyst.spec.ts:32:1 › offline questions, monthly comparisons, filters, edits and invalidation (8.3s)
  ✓   9 tests/analyst.spec.ts:63:1 › answers reflect cleaning changes and grouped sums, and reject unsupported operations (7.0s)
  ✓  10 tests/analyst.spec.ts:79:1 › invalid GGUF leaves built-in available and JSON data can be queried (7.1s)
  ✓  11 tests/cleaning.spec.ts:11:1 › calendar, money, blanks and identifiers stay exact (46ms)
  ✓  12 tests/cleaning.spec.ts:37:1 › sample comparison reproduces the mockup and highlights three changes (4.2s)
  ✓  13 tests/cleaning.spec.ts:60:1 › local CSV cleaning, filters, removal, export and undo (4.8s)
  ✓  14 tests/cleaning.spec.ts:102:1 › sheet rules stay separate and JSON null differs from literal text (7.0s)
  ✓  15 tests/cleaning.spec.ts:129:1 › Find duplicates goes directly to matching pairs without editing the draft (6.7s)
  ✓  16 tests/context.spec.ts:13:1 › guided grouping looks up customer regions and keeps ranking context (9.2s)
  ✓  17 tests/context.spec.ts:23:2 › SQL joins files, feeds verified steps forward and keeps prior rows local (11.2s)
  ✓  18 tests/context.spec.ts:23:2 › Python joins files, feeds verified steps forward and keeps prior rows local (13.6s)
  ✓  19 tests/context.spec.ts:65:1 › guided joins reject repeated dimension keys (7.8s)
  ✓  20 tests/context.spec.ts:79:2 › SQL catches two matching inflated regional totals and repairs them (12.2s)
  ✓  21 tests/context.spec.ts:79:2 › Python catches two matching inflated regional totals and repairs them (11.8s)
  ✓  22 tests/custom.spec.ts:3:1 › rejects host access, attributes and SQL side effects (26ms)
  ✓  23 tests/custom.spec.ts:7:1 › custom question uses model code and retries on disagreement (9.6s)
  ✓  24 tests/custom.spec.ts:41:1 › accepts a verified one-number Python vector (8.8s)
  ✓  25 tests/custom.spec.ts:70:1 › rejects scalar aggregate before LIMIT and duplicate verification queries (7ms)
  ✓  26 tests/custom.spec.ts:77:1 › repairs a scalar loop observed with the offline coder before verification (7.0s)
  ✓  27 tests/direct.spec.ts:3:1 › direct library verifies file integrity without Ollama or credentials (9.1s)
  ✓  28 tests/direct.spec.ts:26:1 › direct transfers pause, resume and cancel from the library (6.6s)
  ✓  29 tests/direct.spec.ts:44:1 › the 16 GB recommendation uses the larger direct Coder model (5.0s)
  ✓  30 tests/engine.spec.ts:4:1 › inference covers common types and preserves original values (35ms)
  ✓  31 tests/engine.spec.ts:20:1 › CSV quoted fields survive streaming, type inspection and header changes offline (5.0s)
  ✓  32 tests/engine.spec.ts:37:1 › paged CSV matches across blocks, can jump and never feeds a sample to analysis (6.9s)
  ✓  33 tests/gpu.spec.ts:10:1 › no adapter blocks the large transfer (4.6s)
  ✓  34 tests/gpu.spec.ts:24:1 › real WebLLM worker requests the 7B config and cancels (4.7s)
  ✓  35 tests/gpu.spec.ts:39:3 › SQL executes alone with simulated WebGPU inference (8.2s)
  ✓  36 tests/gpu.spec.ts:39:3 › Python executes alone with simulated WebGPU inference (5.8s)
  ✓  37 tests/home.spec.ts:3:1 › homepage fits desktop, small windows and phones using only local assets (5.7s)
  ✓  38 tests/home.spec.ts:33:1 › mode, inline answer, reset and validation (4.0s)
  ✓  39 tests/home.spec.ts:58:1 › settings preserve drafts and change Enter behavior (4.4s)
  ✓  40 tests/home.spec.ts:77:1 › prompts and the workspace demo preserve the workspace across sections (4.2s)
  ✓  41 tests/home.spec.ts:116:1 › mobile menu works with keyboard and touch-sized controls (3.8s)
  ✓  42 tests/imports.spec.ts:36:1 › picker loads CSV locally with pagination and optional headers (4.5s)
  ✓  43 tests/imports.spec.ts:73:1 › mixed drop imports JSON and CSV, keeps good files, handles duplicates and re-adding (4.8s)
  ✓  44 tests/imports.spec.ts:107:3 › opens a real multi-sheet xlsx workbook with a mobile preview (3.3s)
  ✓  45 tests/imports.spec.ts:107:3 › opens a real multi-sheet xls workbook with a mobile preview (3.1s)
  ✓  46 tests/imports.spec.ts:131:1 › malformed, empty and oversized inputs do not replace the draft (3.5s)
  ✓  47 tests/models.spec.ts:3:1 › Ollama uses the saved model, scoped context and session history only (9.0s)
  ✓  48 tests/models.spec.ts:60:1 › library searches, filters, estimates memory and gates downloads (3.4s)
  ✓  49 tests/models.spec.ts:73:1 › model transfers can pause, resume, cancel and recover from errors (4.1s)
  ✓  50 tests/models.spec.ts:101:1 › offline connection failure is visible and a cancelled reply stays dismissed (3.6s)
  ✓  51 tests/models.spec.ts:130:1 › desktop starts bundled runtime and keeps the external connection separate (3.7s)
  ✓  52 tests/shell.spec.ts:3:1 › design preview uses local assets and supports keyboard interaction (2.9s)
  ✓  53 tests/shell.spec.ts:31:1 › minimum desktop width and narrow layouts fit (2.6s)
  ✓  54 tests/shortcuts.spec.ts:3:1 › local shortcuts work directly on uploaded data offline (4.8s)
  ✓  55 tests/verification.spec.ts:6:1 › rejects empty widths, large integer errors and aliases masquerading as checks (40ms)
  ✓  56 tests/verification.spec.ts:13:1 › source checks only cover complete unambiguous requests (10ms)
  ✓  57 tests/verification.spec.ts:25:3 › SQL retries invalid JSON and matching wrong calculations within a shared budget (5.9s)
  ✓  58 tests/verification.spec.ts:25:3 › Python retries invalid JSON and matching wrong calculations within a shared budget (7.8s)
  ✓  59 tests/verification.spec.ts:62:1 › cross-file checks preserve ID text, reject dropped or repeated groups and handle reversed file order (9ms)
  ✓  60 tests/verification.spec.ts:70:1 › reject ambiguous lookup rows and missing matches before analysis (1ms)
  ✓  61 tests/verification.spec.ts:78:1 › scalar follow-up checks use the prior answer and respect scope (15ms)
  ✓  62 tests/verification.spec.ts:89:1 › explicit two-file join cannot pass with a single source (2ms)
  62 passed (5.4m)
~~~
