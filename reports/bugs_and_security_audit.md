# Siftella 5.4 | Bugs and security audit

**Release assessment** — Hold unattended financial use. Three accuracy failures were reproduced. No critical issue or unauthorized host access was observed in the tested cases. This is a bounded review of the website, with synthetic data and no live model host. Severity reflects the potential consequence. A review concern does not establish exploitation.

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| B01 | High | Guided analysis silently drops a population constraint | Offline SQL and Python |
| B02 | High | Default cleaning merges distinct date-shaped IDs | Direct source-module probe |
| B03 | High | Both calculations can omit the same filter | Injected model replies, real browser engines |
| B04 | Medium | Dashboard submission follows ordinary chat | Browser request and source |
| B05 | Medium | Saved CPU model restore trusts byte count | Static integrity review |
| B06 | Medium | Isolation and resource controls have limited assurance | Static review and rejection tests |
| B07 | Medium | Model runtime is a separate privacy trust boundary | Network observations and static review |
| B08 | Medium | Live model and large-data performance gaps | Environment and build measurements |
| B09 | Low | Documentation and delivery ambiguity | Package and configuration inspection |
| B10 | Low | Partial live generation visibility | Provider-specific code review |

## Reproduction data

Create Audit.csv with a trailing LF. All data here is synthetic.

~~~csv
Zone,Sales,Note
East,17,PRIVATE_91
West,40,B
East,6,C
~~~

**Expected** East = 17 + 6 = 23. Whole sheet = 63. Original SHA-256 before and after the custom and guided flows was `9c9ea1a5e608295463a4f498d757b392d90929b074fd885a4a8cd280704690d4`.

### B01 · Guided scope loss

Load the CSV in a fresh page and choose Analyze without a model. Ask **Total East Sales** separately in SQL and Python. Both showed **All rows 63**, share 100%, and “Checked against cleaned rows”. No model calls occurred. A separate planner probe showed the exact same unfiltered sum plan for “Total Sales”. “Total Sales for East” instead raises an unsupported-plan error.

`src/agent/plan.ts:36–77` detects operations and column names but does not account for every qualifier. The guided compiler and reference computation in `src/agent/engine.worker.ts:29–108` share the plan. The arithmetic check cannot recover lost intent. A user can overstate revenue. Accept an explicit supported predicate or stop with a clarification before computing.

### B02 · Identifier collision during cleaning

Run defaults, clean and inspect on this sheet with headers enabled.

~~~csv
CustomerID,Zone,Sales
2024-1-2,East,17
2024-01-02,West,40
001,East,6
~~~

Expected three distinct IDs. The cleaned values were `2024-01-02`, `2024-01-02`, `001`. Source rows stayed unchanged. The first two keys now collide. This could change group counts, lookup safety or later joins. No resulting financial loss was measured.

`src/cleaning/clean.ts:67–94` guards date and currency cleanup with a word-boundary test that misses CustomerID. `src/cleaning/profile.ts:28` separately recognizes camel-case IDs after transformation. Use consistent identifier handling before normalization and test cleaned exports as well as inferred types.

### B03 · Agreement without semantic verification

Choose custom Analyze and ask **Sum Sales for East only**. Intercept only the local model API and supply a plan named “East sales”. For SQL use SUM(c1) and TOTAL(c1) from t0. For Python use sum on the second column via generator and list comprehensions. With the East predicate applied to each program both engines independently returned 23. Omit that predicate from both programs. Each engine accepted 63 on its first response. UI showed “calculations agree · Review both for intent”. The activity log uses “Verified”.

This deliberately tests the verifier. It does not estimate how often Qwen makes this mistake. `src/agent/custom.ts:35–49` compares output cells and superficial differences. `src/agent/verification.ts` has narrow independent checks. `src/agent/engine.worker.ts:159–171` gates table checks on an explicit single-step two-file join without prior context. References to tables alone cannot prove predicates or cardinality. The grouped check requires recognizable field names and a supported shape. Preserve the distinction between agreement and independently checked scope in logs, results and follow-up memory. Reject demonstrable mismatches and request clarification when scope is unresolved.

### B04 · Dashboard control

Select Dashboard and submit the same question with the intercepted model available. The request carried the regular chat instruction “Never claim to have run code” and rendered the ordinary reply. `src/Home.tsx:122,212–217` passes only an Analyze boolean and `src/ai/useAnalyst.ts:151–174` takes the chat path. The example dashboard in `src/components/DesktopTour.tsx` and Build a chart are separate. The original Phase 2 control exists. An advanced dashboard builder has no approved due date. Clarify the action before expanding scope.

### B05 · Cached model integrity

`src/ai/direct.ts:13–49,77–104` checks the size and pinned digest when downloading a managed GGUF. Automatic restore checks file size and manual reuse retrieves the saved file without another digest check. Same-length corruption may reach the loader. No corrupted binary was loaded. Verify managed artifacts on reuse or transparently document the trust boundary. The WebGPU cache hook in `src/ai/gpu.worker.ts` checks cache additions. Full cache reuse remains untested.

### B06 · Generated-code containment

Read-only query checks, SQLite query_only and trusted_schema settings, token filtering, namespacing, browser workers, timeouts and output limits reduce exposure. `tests/custom.spec.ts` rejects representative host access, imports, attributes, extensions and write operations. `src/agent/run.ts` terminates the worker on abort or step timeout. `src/agent/engine.worker.ts` caps result dimensions and Python input. A worker shares browser resources and a timeout does not impose a peak memory budget. Static token filtering and unit rejections cannot certify containment. No destructive or offensive testing was conducted.

`scripts/web.mjs:27` supplies a single-file CSP allowing inline code, WebAssembly and specific download/loopback hosts. Root `index.html` has no equivalent policy. Actual hosted response headers were unavailable. Validate deployed policy, worker network isolation and bounded resource behavior separately for both build targets.

### B07 · Privacy boundary

The isolated page monitor saw zero unexpected routed destinations. It intercepted local API calls before they could leave the browser. The synthetic marker did not appear in those requests. This observation covers the tested paths only. `src/ai/analyst.worker.ts` can include up to five sample rows per sheet under the sample preference. Summary can include filenames, headers and statistics. A header misclassification could expose a data value as a label. Messages themselves may contain sensitive information.

`src/ai/ollama.ts` targets loopback, rejects redirects, omits credentials and filters remote metadata. A local service is still trusted to process and retain requests appropriately. Its downstream traffic was not observed. `src/imports/bridge.ts` has a separate optional local launcher bridge. Direct downloads use Hugging Face and WebGPU also uses GitHub-hosted assets. No confidential dataset was used. Test real provider egress separately with synthetic canaries before making universal privacy claims.

### B08 · Capacity and performance

The main production JavaScript chunk measured about 11.73 MB uncompressed and 4.17 MB gzip. Both builds emitted a MicroPython Node module externalization warning. Browser Python checks succeeded. Large paged inputs block questions. In-memory JSON copies, model allocations and per-worker data transfers can stress low-memory machines. No compatible GPU was available. These are release risks, not observed data loss.

### B09 · Packaging and tooling

The root HTML needs Vite. The standalone artifact lives under web, which `.gitignore` excludes. README contains historical Python and Tauri instructions whose runtimes are outside the website archive. The package version is 0.1.0 while 5.4 is a roadmap milestone. No project lint target exists. Separate web and historical instructions and identify the intended release artifact explicitly.

### B10 · Live generation

`src/ai/ollama.ts` requests custom output with stream disabled. The browser shows status and completed code for that route. Direct token callbacks in `src/ai/useAnalyst.ts` and WebGPU drafts in `src/ai/gpu.worker.ts` support incremental display. `src/agent/LiveAnalysis.tsx` renders drafts. Confirm provider-specific behavior with real weights. Pause holds the next checkpoint and may allow an in-flight operation to finish.
