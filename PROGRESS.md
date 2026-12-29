# Siftella progress

## Phase 5 duplicate SQL precision recovery

[Report](reports/sql_precision_recovery.md) · 160/160 passed, both builds and offline smoke passed. Scripted duplicate SUM and exact follow-up passed in SQLite. Live Ollama retest pending. Phase 6 paused.

The [original roadmap](ROADMAP.md) controls the phase numbers. Older archive names reflect the sequence in which work was done. They do not establish completion of later phases.

## Phase 5 acceptance repairs — scripted PASS, live retest pending

[Report](reports/phase5_live_acceptance_repairs.md) · 158/158 regressions, both builds and offline smoke passed. Exact SUM recovery and scalar retries passed with scripted responses. Multi-metric source comparisons preserve incomplete semantic status. Ollama unavailable here. Phase 6 paused.

## Numerical precision repair — F1–F3 pass within tested scope

[Final verification](reports/numerical_precision_repair_final_verification.md) · [Evidence](reports/precision_evidence.json)

- Both guided and scripted custom SQL and Python produced 9007199254740993, 0.01 and 0. Exact doubles survived scalar follow-up. Unsupported precision stays untrusted. General numerical assurance remains **PARTIAL**.
- **152/152** browser-suite tests passed, including 137 unchanged regressions and 15 new tests. Production builds, standalone offline smoke, 12 supplementary probe observations and 12 guided scale measurements passed through 100,000 rows.
- Both live Qwen 0.5B CPU attempts timed out before a program was submitted. Ollama 7B and WebGPU inference were unavailable. No live-model accuracy claim. Phase 6 remains paused.

## Historical analytical reliability audit — FAIL before precision repair

[Final verification report](reports/advanced_analytical_reliability_final_verification.md) · Historical baseline. The repair above supersedes the F1–F3 findings within its tested scope.

- Both production builds and the offline smoke test passed. The isolated Chromium rerun passed **137/137** tests in 17.5 minutes. All six guided sums at 1,000, 10,000 and 100,000 rows matched in SQL and Python.
- **Blocking precision defects.** Both custom engines marked 9,007,199,254,740,992 + 1 as verified without adding the unit. In a cancellation case Python displayed 0.01563 for an exact 0.01 and marked it verified. Guided checks also accepted incorrect totals. Small residuals can enter follow-up memory. See F1–F3. No repairs were made.
- The custom model-code path remains distinct from guided compilation. Mocked model replies exercised actual SQL and Python workers. Real offline Qwen 2.5 0.5B CPU attempts in both languages timed out at the audit's 300-second limit before program submission. Live Ollama, Qwen 7B and WebGPU inference were **NOT TESTED** on this build.
- Privacy and execution isolation remain **PARTIAL**. Existing controls passed covered tests, with the prior threat-model limits still open. Phase 6 remains paused.

| Phase | Status | Evidence |
|---|---|---|
| 1 · Project setup and design system | Complete for the supplied checklist | Tauri + React, project layout, logo, shared UI, colours, fonts and transitions. Linux debug build verified. |
| 2 · Homepage and user interface | Complete for the sample frontend | Responsive homepage, attachments, controls, drag and drop, settings navigation and transitions. Analyze and Dashboard are still UI selectors. |
| 3 · Local file handling | Import and inspection delivered within the limits below | Browser test suite, offline checks, Python integration test and Rust subprocess test. |
| 4 · Local AI and model management | Implemented | Local Ollama conversations, optional GGUF interpreter, model library and saved preferences. See validation below. |
| 5 · Autonomous analyst | Model code and guided mode | Local Ollama generates SQL, Python and a second verification query. The guided compiler remains available. |
| 5.2 · Repair and verification | Web recovery tested in SQL and Python | [Qwen 7B live test](reports/phase-5.2-qwen7b.txt) with controlled initial failures on CPU. Browser WebGPU inference remains unverified here. |
| 5.3 · Grouped verification | 60 automated tests passed | SQL and Python browser execution with scripted responses, offline and hosted checks. No live inference rerun. |
| 5.4 · Live multi-file checks | 62 automated tests passed | [Real Qwen CPU run](reports/phase-5.4-qwen7b.txt) with SQL and Python in separate sessions. WebGPU pending. |
| 6 onward | Not started | Await the original checklist and user approval. |

## Phase 3 checks

- [x] Import multiple CSV, XLS, XLSX and JSON files, switch files and workbook sheets, preserve Unicode, blank cells, quoted CSV fields and leading-zero text IDs.
- [x] Identify headers and infer field types without rewriting the original values. The Columns view reports missing and repeated records. For ambiguous first rows, ordinary sheets allow changing the header setting.
- [x] Process selected data locally. The standalone HTML uses a browser worker. Tauri can use an embedded Python subprocess. The local Python launcher serves a loopback-only browser app with per-tab sessions. Polars profiles batches and DuckDB indexes duplicates and serves large-file pages.
- [x] Exercise large CSV inspection in both browser and Python modes. A 54,000,041-byte synthetic CSV with 1,000,000 records and seven fields had one missing cell and one duplicate at row 1,000,000 matching row 1. Both engines reported the expected values. Last-page navigation, duplicate lookup and mobile page layout passed.
- [x] Verify source file size and modification time remained unchanged. The cleaning export writes a separate CSV. Check changing files, removing files and resetting the workspace.
- [x] Preserve the compact homepage, direct shortcuts, cleaning and comparison, inline question interface, optional model settings and original palette.

## Phase 3 validation record

- 25 Playwright tests passed. The separate offline and served checks in scripts/check-web.mjs also passed.
- scripts/check-engine.mjs passed against the browser worker and the Python launcher with Polars 2.2.0 and DuckDB 2.0.1. The launcher was smoke-tested using Python 3.12 on Linux.
- Linux Tauri debug build succeeded. The Rust test started the embedded Python worker and verified import, duplicate detection and page retrieval. Native GUI interaction, Windows and macOS builds were not tested in this revision.
- The optional example file Siftella-Large-Sample.csv has 120,001 rows, 7 columns, 120 missing Region cells and one repeat of row 1. Verified in the standalone page.

## Boundaries

Large-file support is read-only CSV inspection. CSV limits are 100 MiB per file, two million data rows per file, 512 columns and 20 million cells across the workspace. The million-row test covers a representative file below the maximum. Actual capacity depends on available memory and disk space. Excel and JSON retain the ordinary 10 MiB and 100,000-row limits. Ordinary sheets share an editable budget of one million cells. Large sheets require a smaller extract for cleaning, export, charts and questions. The Python runtime and libraries are installed separately. The browser-only preview never forwards files to the Python service.

## Phase 4 validation record

- All 29 Playwright tests passed. Simulated Ollama API tests covered privacy scopes, chat history and clearing, cloud rejection, preferences, library filters, RAM estimates, download controls, failures and cancellation. The offline and served web checks passed. Browser and Polars + DuckDB inspection tests passed with 120,001 CSV rows, mobile layout, Excel and JSON.

- A test-only Ollama 0.5.7 daemon on Linux exposed two local models. In Chromium, Siftella removed the test copy of qwen2.5:0.5b after confirmation, downloaded it from the registry with progress, selected it, reloaded, and sent a question about Monthly_Sales.csv. The model answered 320,000. It retained the amount for a follow-up but repeated the numeral when asked to spell it out. A response can take minutes on CPU.
- The separate offline Wllama test loaded a single GGUF from disk. The legacy calculations still returned June with 70,000 and total sales of 320,000.
- The settings and model library fit a 390-pixel viewport without horizontal overflow. The Linux Tauri debug build compiled. Native runtime chat and Windows and macOS builds remain untested.
- Model fit is a RAM estimate. The catalog is curated, while the installed list comes from local Ollama. Browser preferences persist per origin when storage is available. File-based GGUF selection and conversations are session-only. Model downloads require internet access. No models or Ollama binaries are bundled.
- Ollama receives bounded context for ordinary files. The built-in and disk GGUF paths retain the original calculation limits. Large paged CSVs retain their inspection-only limits.

## Phase 5 validation record
 
- All 34 Playwright tests passed before adding custom generation. The Linux Tauri debug build compiled. Native UI interaction, Windows and macOS builds were not tested.

- Analyze is an opt-in workflow. Standard Send, chat and direct shortcuts remain available. The activity view shows the plan, generated code, execution checkpoints, verified results and retries. Pausing suspends advancement at the next checkpoint. Stop terminates the worker and aborts pending requests.
- Chromium with local Ollama 0.5.7 and qwen2.5:0.5b returned a valid ranking plan for Monthly_Sales.csv after the planner was updated to include a candidate. The actual SQLite and MicroPython run produced June at 70,000 (21.88%), May at 60,000 (18.75%) and April at 55,000 (17.19%). The sample two-sheet comparison produced January sales of 4,830 and expenses of 425.
- The browser tests cover pause, resume, stop, multi-sheet verification, mobile display, alias correction, invalid plans, an execution retry on non-ISO dates, and privacy. A simulated Ollama response exercised rejection and repair of an unsafe operation. The standalone offline test and served HTML test cover import, cleaning, export and ranked analysis. Chromium policy prevented a direct file URL test. Offline verification loaded the HTML contents into a disconnected browser.
- Guided mode uses a restricted analysis compiler with a fixed operation set. Only code built by the application is eligible for execution. It does not accept arbitrary scripts. Model planning may choose the wrong fields. Arithmetic verification applies to the selected plan, not to the interpretation of the question. See README.md for workload and hardware limits.

Phase 6 remains paused pending approval.

## Phase 5 custom generation update

With local Ollama and summary context, Analyze enables model-authored SQL and Python by default. Disable the checkbox to use guided plans. The generated scripts are constrained to read-only SQLite and an isolated MicroPython subset. Verification checks agreement with a separately generated query from the same model. This cannot establish that the model understood the question.

A real Qwen2.5-Coder 1.5B run computed the Monthly_Sales.csv range as 30,000 after explicit instructions to extract raw Sales before calculating the range in Python. On the shorter request it aggregated twice, failed verification and stopped after one unsuccessful correction. The smaller Qwen 0.5B also produced invalid SQL. Stronger coding models are recommended. See README.md for limits and setup.
The 36-test regression suite passed before final prompt and output-shape adjustments. All eight analyst and custom generation tests passed after those changes. The Linux desktop build compiled.

## Phase 4.4 · Siftella model engine

- Settings → Add local model now offers two direct Hugging Face downloads before the optional Ollama catalog. Browser-private files are verified against the catalog size and SHA-256 digest before activation. The existing manual GGUF path is preserved.
- The direct runtime uses CPU Wllama, supports offline conversational inference, and passes Phase 5 custom generation requests to the selected engine. GPU acceleration, large native models and cross-browser storage are not included. Browser storage requires a compatible secure origin. Pause and resume operate within the current transfer only.
- The 39-test regression suite passed before the final download write batching change. Tested a real 398 MB Qwen 2.5 0.5B download without Ollama. Offline chat answered “Hello!”, then reload restored the selected model and deletion succeeded. The cloud test browser used a test-only certificate exception for its network proxy. Production TLS and pinned file integrity checks remain enabled. The larger Coder model and Phase 5 code generation with these direct weights were not verified. Native UI behavior was not tested.
- The repeatable optional network check is scripts/check-direct.mjs. Run against the served app. It downloads a model into an isolated browser profile and deletes it after testing.

Phase 6 remains paused.
After batching, the full real download, offline reply, restore and delete cycle passed again, alongside both direct tests, offline and served HTML checks and the Linux Tauri debug build.

### Direct Qwen coder verification

- Downloaded Qwen2.5 Coder 1.5B in the app, restored it in Chromium, disabled networking and ran the custom Sales range question on Monthly_Sales.csv without Ollama. After a model retry and a logged scalar loop repair, Python and SQL both returned 30,000 in about five minutes on the test CPU.
- The earlier top-two Orders run incorrectly returned 1,577. Regression tests now block that SQL pattern and repeated check queries. A separate triple-maximum question stopped with an invalid column index. Neither Orders question has a confirmed successful live rerun.
- Added an experimental 3B catalog option for 16 GB laptops. Checked file metadata and the catalog UI only. Model inference remains unverified on this machine.
- 42 browser tests passed. Linux desktop debug build and standalone web checks passed. Phase 6 remains paused.

### Phase 4.5

Built a Linux x86-64 Debian debug package with the CPU files and licenses from Ollama v0.40.25. Verified the upstream archive SHA-256 48dae470e2cf4a5d42d36dcf8a9364facef4bd277bf2a7a5e7518a9991d4ef99. The runtime served requests on loopback, pulled smollm2:135m and returned generated text with cloud features disabled. Desktop routing uses a simulated native command in browser tests. Full installed desktop UI, Windows and Qwen 7B/14B inference remain unverified. SQL and Python run separately, including their checks and retries. Phase 6 remains paused.

### Phase 4.6 website

The current build is web/index.html. All 88 weight files passed batch checksum checks. Live WebGPU inference remains unverified. See WEBGPU.md. Earlier Ollama test logs are in reports/. Phase 6 remains paused.

### Phase 5.1 checkpoint

Added relationship detection, safe guided lookups, multi-step custom programs and follow-up context. Three focused tests passed with guided and simulated model outputs. Live Qwen 7B via Ollama first repeated a verification query. Added alternative arithmetic checks for selected numeric expressions. Rerun and full regression verification pending. Rebuild web/index.html from source after testing. Phase 6 paused.

### Phase 5.1 follow-up verification

The initial Qwen 2.5 Coder 7B follow-up referred to an invalid field. Arithmetic references to one verified number now use the previous result schema directly. The live website rerun via Ollama returned North 150, South 110, difference 40 and doubled difference 80. The model repeated its SQL checks, so Siftella substituted alternative arithmetic over the same rows. See reports/phase-5.1-qwen7b.txt. Python multi-file execution used simulated replies. Phase 6 remains paused.
Final build passed all 52 browser regression tests and both offline and served standalone checks.


### Analytical engine reliability repair

Engine routing, structured scopes, source comparisons, schema checks, follow-up boundaries and bounded repairs updated. Full suite 121/121 before the final Python feedback improvement. Both final builds and offline check passed. Final focused rerun, 30 passed (2.6m). Live CPU Qwen2.5-Coder 1.5B produced 147 in SQL with incomplete provenance. Python file operations were blocked and the run reached its deadline. Laptop 7B remains untested here. [Report and reproduction steps](reports/analytical_engine_reliability_report.md). Phase 6 remains paused.
