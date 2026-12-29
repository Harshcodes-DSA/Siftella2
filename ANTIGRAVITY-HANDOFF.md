# Siftella MVP · Antigravity handoff

**Starting point** — Existing React and TypeScript website, Phase 5.4. Continue in this folder. Phase 6 is paused. Moving development into Antigravity changes the editor. A desktop migration was discussed and remains undecided.

## Why this product exists

A finance analyst may be allowed to work with invoices on their laptop but prohibited from uploading them to a hosted chatbot. Siftella should let that person answer a business question in plain English, inspect how the answer was calculated and keep control of the files. The product promise is “Your private analyst.”

The most important test of the MVP is whether someone can ask an unfamiliar question about their own files, understand the calculation and spot when the answer is uncertain. Local execution protects privacy. Displaying the generated code, data quality warnings and verification results helps users decide whether to trust a number.

## What a user should be able to do

1. Open the homepage, attach multiple CSV, Excel or JSON files, or drag them onto the message bar.
2. Inspect the original and cleaned tables side by side. Review missing values, duplicates, types and corrections. Export a separate cleaned CSV without changing the original.
3. Use quick actions for common tasks. For a custom question select Analyze, a local coding model, and either SQL or Python. Keep the languages separate throughout each request, including retries and checks.
4. Watch the plan, code and activity log. Pause or stop the task. Inspect the result, verification method and any join warnings.
5. Ask a follow-up in the same session. Respect the memory setting. Let the user review code and export cleaned data without needing a programming background.

The preferred experience is local model download and inference inside the website without a separate Ollama installation or terminal. That path still needs a live hardware test. Keep working alternatives available. Guided mode covers a fixed set of calculations. Custom mode must generate code from the user's question and schema. Never replace custom analysis with hardcoded answers.

## Read before changing code

1. [Phase summary](Siftella-Phases-1-to-6.md) covers implemented and remaining work.
2. [Roadmap](ROADMAP.md) records original requirements and later changes. Preserve both. [Progress](PROGRESS.md) records limits and evidence.
3. [README](README.md), [WebGPU setup](WEBGPU.md) and [multi-step examples](PHASE-5.1.md) explain how to reproduce behavior.
4. Compare documentation with actual source and tests. Flag conflicts. Older desktop notes refer to work outside this web package.

## How the website works

| Area | Where to start | Responsibility |
|---|---|---|
| Interface | `src/main.tsx`, `src/Home.tsx`, `src/components/`, `src/theme.css`, `src/home.css` | Homepage, attachments, navigation, model settings and styling |
| Data | `src/imports/`, `src/cleaning/` | Parse, profile, clean, compare and export locally |
| Model selection | `src/ai/useLibrary.ts`, `direct.ts`, `gpu.ts`, `gpu.worker.ts`, `ollama.ts` in the same directory | Compact GGUF, browser WebGPU and optional local Ollama |
| Request handling | `src/ai/useAnalyst.ts`, `src/agent/run.ts` | Route requests, generate plans, schedule steps and handle retries |
| Data relationships | `src/agent/relationships.ts`, `src/agent/context.ts` | Candidate join keys, overlap, missing matches and session context |
| Execution | `src/agent/engine.worker.ts`, `src/agent/custom.ts`, `src/agent/plan.ts` | Guided plans, read-only SQLite or restricted MicroPython in a browser worker |
| Verification and display | `src/agent/verification.ts`, `src/agent/LiveAnalysis.tsx` | Compare outputs, check supported questions against input data and show progress |
| Evidence | `tests/`, `tests/fixtures/`, `scripts/`, `reports/` | Automated checks, synthetic files, live-model scripts and saved results |

**Data flow** — Files stay in the browser for processing. The chosen local model receives context according to settings. Custom generation produces a plan and two calculations in the selected language. The worker executes and compares them. Only verified steps can feed later steps. SQL addresses tables as t0, t1 and columns as c0, c1. Python reads tables by index. Earlier steps are available as s0 or steps[0]. The last verified answer is available as prev.

**Limits** — Up to five custom steps, two repairs per failed step and 100 output rows per step. Optional memory keeps up to three questions and the final verified table for the session. Large paged CSVs support inspection only. A one-million-row inspection test does not establish AI analysis at that size. See the phase summary for file and memory limits.

## Preserve these decisions

- Keep the pixel S logo, compact responsive homepage, sticky navigation, tour, footer and message bar. Preserve cream `#F3EEE3` (60%), ink black `#111111` (30%) and burnt orange `#D9541E` (10%).
- Keep Compare trends, Find duplicates, Summarize data and Build a chart direct. Keep the original versus cleaned comparison. Avoid reintroducing the old request preview popup.
- Do not send user files, prompts, schema or outputs to hosted AI, analytics or debugging services. Use synthetic fixtures for development. Model downloads involve network access. Check actual network traffic before making offline or privacy claims.
- Treat cells, filenames and generated code as untrusted. Keep execution restrictions, timeouts, cancellation, bounded retries and privacy controls. Never run model code in a host shell or unrestricted interpreter.
- Distinguish agreement between programs from independent verification. Two calculations can share the wrong filter. If the intended metric or join is ambiguous, prefer clarification over a confident guess. General clarification remains an improvement area.
- Preserve existing work. Avoid unrelated rewrites, new dependencies or design changes. Keep developer tooling separate from the end-user experience. Do not start Phase 6 or convert to desktop without owner approval.

## Run locally

Open the folder containing package.json in Antigravity. Use Node.js 22.12+ and npm. From that folder run the following commands.

~~~sh
npm ci
npm run dev
~~~

Open the localhost URL printed by Vite. For a quick standalone preview, open **web/index.html**. Double-clicking the root index.html can show a blank page because it is the Vite entry point. Edit src and rebuild. Avoid hand-editing the bundled HTML.

For verification use a second terminal. Install Playwright Chromium if it is missing.

~~~sh
npx playwright install chromium
npm run build
npm test
npm run build:web
node scripts/check-web.mjs
~~~

Model weights, installed dependencies and desktop runtimes are excluded from the PC archive. The browser model requires HTTPS or localhost and compatible hardware. Consult WEBGPU.md for storage and adapter requirements. System RAM alone does not establish GPU compatibility.

## Reproduce the known results

**Without a model** — Import tests/fixtures/Sales_to_clean.csv. Open Find duplicates, check the comparison and export a separate cleaned CSV. Then use a fresh workspace with Orders51.csv and Customers51.csv. Guided “Total Sales by Region” should produce North 150 and South 110.

**Real model** — Start a clean session per language. Attach Invoices54.csv followed by Accounts54.csv from tests/fixtures. Enable Summary context and memory. Choose Analyze, enable custom generation and select SQL. Ask the following question.

> Join invoices to accounts by AccountID. For Paid invoices from Gold tier accounts only, sum Gross minus Refund. Return one number.

Expect **25,159** from 172 qualifying invoices out of 600 invoices and 40 accounts. Without closing the analysis, ask “Double that result.” Expect **50,318**. Repeat in a fresh Python session. Confirm the generated code uses both files, the correct filters, and prev for the follow-up. Never include expected values in the model prompt.

The [recorded test suite](reports/phase-5.4-tests.txt) passed 62 tests. The [live Qwen 2.5 Coder 7B log](reports/phase-5.4-qwen7b.txt) records all four correct answers with local Ollama on CPU. The script `node scripts/check-qwen54.mjs qwen2.5-coder:7b` reproduces that route with the model installed. These are historical results. Browser WebGPU tests used simulated responses. Real browser-only 7B inference, 14B hardware support and production readiness remain unverified.

## Recommended next milestone within Phase 5

1. Establish the local baseline and review current work before editing. Report any missing prerequisites or failing tests.
2. On a compatible device, test Qwen 7B using WebGPU with Ollama disconnected. Check download, progress, cache reuse after reload, both language sessions, follow-ups and deletion. Record browser, GPU, timing, memory issues and expected versus actual results. If hardware is unsupported, record the blocker and leave the test open.
3. Expand coverage to unfamiliar questions, three-file joins, ambiguous keys, missing matches, refunds, duplicate rows and IDs with leading zeros. Improve clarification, verification, large-data handling and speed based on measured failures.
4. For each fix add a regression test, rerun relevant checks and update progress with evidence. Separate live runs from simulations. Keep the original roadmap intact.

## First message to Antigravity

> Read ANTIGRAVITY-HANDOFF.md, Siftella-Phases-1-to-6.md, ROADMAP.md and PROGRESS.md. Inspect the existing code and reports. Give me a short summary of the product, how one custom request reaches the worker, what is proven and what remains unverified. Recommend the smallest next Phase 5 task and its acceptance test. Start with a read-only review. Do not modify files, download models, migrate to desktop or begin Phase 6 yet.
