# Stabilization Batch 4 · Privacy and security hardening

**Decision — PARTIAL.** All 112 automated tests passed. The controlled regressions were addressed. B05, B06 and B07 retain risks that browser tests and synthetic responses cannot resolve. This is not a general sandbox certification.

## Findings and reproduction

The original audits and B01–B03 reports guided scope. Before changing application code, four new tests failed under `node_modules/.bin/playwright test security.spec.ts`. They used synthetic inputs and intercepted requests. No damaged model was loaded and no real confidential data was used.

| Issue | Severity | Cause and before | After | Decision |
|---|---|---|---|---|
| B05 | Medium | CPU restore trusted file size. Manual use did not rehash. A simulated storage file reporting the catalog size exposed Use model. | Streaming SHA-256 and actual length gate restore and reuse. The same simulated file was rejected. A separate 128-byte fixture with one byte changed and identical length failed the digest check. | PASS for controlled CPU integrity checks |
| B06 | Medium | The hosted build lacked a packaged policy. A controlled fetch reached the test interceptor once. | The same browser request generated a connect-src violation. The interceptor saw zero requests. The standalone entry now has an exact script digest. | PASS for tested Chromium policy |
| B07 | Low | A numeric string passed as a model size through JavaScript coercion and appeared in the model picker. | Local listing validation now requires positive safe integer sizes and constrained names. The malformed item was hidden while the valid one remained. | PASS for metadata fixture |
| B06 | Medium | A literal range with two million elements passed preflight. It was never executed. The previous test stopped at this first failing assertion. | Static range checks, query complexity controls and result dimensions rejected the representative oversized inputs. Runtime budgets and parent termination remain separate controls. | PARTIAL for general resource containment |

## Verification evidence

- Local model requests use fixed loopback destinations. The browser test rejected a redirect even to a permitted asset domain. The optional launcher bridge now requests a same-origin URL with redirects rejected and no cookies or referrer. No live launcher was tested.
- The separate HTTP probe bound only to loopback, served the standalone website and used a synthetic local API. Ten requests arrived including three chat requests in Summary, Sample and None order. The row marker appeared only in Sample. Summary and Sample included the filename. None included neither. No credentials, referrer or unexpected external routes were observed.
- An intercepted six-request chat sequence saw the marker only on calls two and four, both authorized Sample calls. Clearing the workspace removed the old row and conversation before dataset B. The test checked localStorage, sessionStorage, failed response text and unexpected routes. SQL and Python failure tests separately checked visible activity, console output and three attempted generation requests each.
- The hosted CSP test used a controlled invalid hostname with a browser route to prevent external delivery. Chromium enforced the policy before routing. The standalone offline smoke test exercised local imports, export, analysis and responsive layouts. The report generator also recomputed the standalone module digest.
- The WebLLM test inserted a corrupt synthetic config into real Chromium Cache Storage. A real dedicated worker, with simulated adapter capabilities and downloads disabled, rejected and evicted it without an external request. The config test does not establish complete model validation. Managed GGUF restore used simulated OPFS metadata. A separate small-file check used a SHA-256 digest computed by Node.
- Existing transfer tests verified rejection of truncated downloads, pause, resume, cancellation and retry controls with intercepted responses. No large weights were fetched. The local model picker now checks listing metadata. Imported GGUF validation checks version, minimum layout and plausible counts, without claiming authenticity.
- The selected language runs in its own analytical path. The analysis worker restricts fetch to embedded runtime URLs. SQL uses in-memory SQLite, query-only mode, trusted schema off and a 32,768-page main database ceiling. Python uses a restricted lexer and 16 MiB custom interpreter heap. The shared worker deadline is 45 seconds per step. Custom outputs are limited to 100 rows, 32 columns and roughly 500,000 serialized characters. Python input is capped at 1,500,000 characters.
- Cancellation tests deliberately withheld the SQL dispatch after real worker initialization to simulate a stalled step. Stop and the actual 45-second watchdog called Worker.terminate and published no result. These tests did not run a harmful infinite loop. Representative forbidden operations were rejected by application validation. No sandbox escape or memory-exhaustion experiment was conducted.

## Full regression

Linux Chromium 156.0.8078.79, Node 24.22.3, CHROMIUM_PATH=/usr/bin/chromium, npm_config_offline=true

- `npm run build` — built in 14.83s
- `npm run build:web` — built in 13.69s
- `node scripts/check-web.mjs` — Verified offline
- `npm test` — 112 passed (8.3m)
- `node --input-type=module < /tmp/f4loop.mjs` — PASS. Synthetic HTTP loopback server. Identical script saved as scripts/check-privacy-loopback.mjs.

All 100 existing tests and 12 new tests passed. No baseline test file changed against the B03 archive. B01 guided filtering, B02 exact identifiers and B03 evidence and follow-up safeguards were exercised. Existing malformed, empty and oversized import checks passed. CSV, XLSX and JSON source bytes matched after export and reimport. Per-test outcomes, digests and network observations are in the JSON report.

An early intermediate run used a build started before the hosted policy edit and still failed that policy test. Rebuilding with the policy resolved it. Vite reported browser externalization of node:module for MicroPython and a bundle-size advisory. No dependency upgrade was made.

## Changed and new files

- `scripts/web.mjs`
- `src/agent/custom.ts`
- `src/agent/engine.worker.ts`
- `src/agent/run.ts`
- `src/ai/direct.ts`
- `src/ai/gpu.ts`
- `src/ai/gpu.worker.ts`
- `src/ai/model.ts`
- `src/ai/ollama.ts`
- `src/ai/useAnalyst.ts`
- `src/imports/bridge.ts`
- `vite.config.ts`
- `web/index.html`
- `src/ai/integrity.ts`
- `tests/security.spec.ts`
- `scripts/check-privacy-loopback.mjs`
- `reports/privacy_and_security_threat_model.md`
- `reports/stabilization_batch_4_verification.md`
- `reports/stabilization_batch_4_test_results.json`

## Remaining risks

- No independent browser-process, OS or per-sheet sandbox. All attachments in a request are available to the selected runtime. Keyword and shape checks are defense in depth. SQL temporary allocations, dynamic loops, JSON serialization and browser memory spikes are not comprehensively bounded.
- No real Qwen, hardware WebGPU inference, real Ollama process, live launcher or large downloads were used. Existing pin values were not independently re-sourced. Imported GGUF files have structural checks only. A valid header cannot authenticate weights.
- No production response-header audit, cross-browser certification or monitoring of a real provider’s outbound traffic. Allowlisted model domains receive asset requests. Data typed into prompts, names and summaries can itself be sensitive.
- Reset clears app context, not every runtime buffer or server log. Model caches are intentionally persistent. Hashing large models and checking cache hits can add latency and memory pressure. Large-model performance remains unmeasured.
- One invalid browser cache entry was tested. Full recovery after device failure, quota exhaustion and real multi-gigabyte transfers remains unverified. CPU retries restart the transfer. GPU retries can reuse surviving validated assets.

See [the threat model](privacy_and_security_threat_model.md) for the trust boundaries and decisions requiring separate approval. No separate execution origin, desktop migration, Batch 5, Phase 6, commit or push was undertaken. Approval is required before any further architectural work.
