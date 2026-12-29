# Siftella Live Workspace — implementation and verification

## What changed

- Successful runs land on Results. While a program is being written the existing viewer stays available. Stopped runs and failures open Activity. The task selector, previous questions, file relationship warnings, pause, resume, stop, edit and close controls remain available.
- Results uses display metadata separate from the returned data and follow-up schema. Guided labels come from the validated operation and original fields. Supported, independently bound custom requests can use their measure and dimension. Other outputs retain meaningful aliases or use neutral field and measure labels when the meaning is uncertain.
- Cards and short observations use only returned rows. Additive totals appear only for a complete guided grouping. Extrema refer to the displayed set. Subsets retain the engine's shares of the full total. Averages are never summed. No currency, cause or forecast is inferred. Incomplete results show the table and a review notice without promoted KPIs or narrative conclusions.
- Overview summarizes completed steps with their execution language, coverage and verification basis. Activity reads events oldest first. Expand Technical log for event offsets measured from run start, including scheduling and paused time. These offsets are elapsed milliseconds, not engine timings.
- The original CodeViewer and captured worker scripts are preserved. The Analysis Code and Verification Code tabs, highlighting, line numbers, full-script copy and expansion use the existing implementation. Guided checks are local TypeScript calculations and have no separate SQL or Python script.
- Removed the minimum code body height and nested scrolling on previous questions and matches. Wide tables can scroll horizontally. Composer layout, attachment sizing and controls are scoped to the live analysis form. No changes to the logo, home page flow, data cleaning, models or dependencies.

## Independent verification

The guided verifier previously reused the runtime projection for metric and group extraction. It now rebuilds the buckets from the cleaned rows returned by the independent population check and checks zero-total shares for null. The engine and verifier still share cleaned data, the validated plan and primitive conversion helpers.

The custom scalar verifier previously failed to recognize table-qualified SQLite fields and a separate Python zero-initialized summation loop. It can now bind a matching table qualifier outside string literals and an exact, single-accumulator loop over rows. Both programs must still match the supported scope, operation, column, row membership and predicates, and the result must agree with the source calculation. Escaped Python predicate literals outside this simple grammar remain unresolved. The new tests use two different columns with the same sum to guard against accepting a wrong column.

Agreement alone cannot establish meaning. Repeated SQL rewritten as average times count checks arithmetic on the same population and still receives incomplete status when provenance is unresolved. Ambiguous questions, arbitrary generated expressions, some rankings and joins can remain incomplete. Unresolved results stay excluded from trusted follow-up memory. The existing engine restrictions, retry budget and privacy settings are unchanged. The UI uses local data and in-memory timing metadata. This work is not a security certification or a live model benchmark.

## Files

- src/agent/LiveAnalysis.tsx, Results.tsx and live.css
- src/agent/engine.worker.ts, semantic.ts and run.ts
- tests/workspace-results.spec.ts and scripts/check-web.mjs
- web/index.html (rebuilt standalone site)

## Reproduction and evidence

Use the project dependencies and Chromium. Run npm run build before starting the Playwright preview. Set CHROMIUM_PATH to the installed browser if using a system Chromium. Run npm test -- tests/workspace-results.spec.ts to reproduce the four desktop captures under test-results. The same test checks document width at 390 px in each view.

Import tests/fixtures/Monthly_Sales.csv, select Analyze and SQL, and ask “Total Sales by Month”. The six entries sum to 320,000. January is lowest at 40,000 and June is highest at 70,000 (21.88%). Ask “Top 3 months by total Sales” and confirm the visible extrema are 70,000 and 55,000 without a full-total card. Open Activity and expand the log. Open Code and compare the copied query with the executed source. Repeat using Python for the other worker.

These screenshots use the real guided SQLite worker with a synthetic CSV. Model fixtures in the regression suite simulate responses. No live Ollama or Qwen inference was performed.

## Test record

The first focused browser run overlapped a rebuild of dist and could not load the local preview. A rerun after build completion passed all three new tests. The first offline smoke check encountered a duplicate text locator because both a KPI and table now show 70,000. It now asserts both independently.

| Final command | Result |
| --- | --- |
| npm run build | PASS, TypeScript and Vite production build |
| npm run build:web | PASS, standalone HTML rebuilt |
| node scripts/check-web.mjs | PASS, Verified offline |
| npm test | PASS, 129/129 in 12.6 minutes, including all 126 existing tests and three additions |

Vite reported large chunks and the existing browser externalization of node:module in MicroPython. Both worker paths passed Chromium tests. Other browser engines, Windows hardware and live model output quality were not evaluated. The four desktop screenshots are in reports/screenshots.
