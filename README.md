# Siftella website

## Phase 5.4 — Reproduce the live test

Select a coding model with Summary context and turn on **Remember last 3 turns in memory**. Attach [Invoices54.csv](tests/fixtures/Invoices54.csv) and [Accounts54.csv](tests/fixtures/Accounts54.csv). Choose Analyze, SQL and custom generation.

> Join invoices to accounts by AccountID. For Paid invoices from Gold tier accounts only, sum Gross minus Refund. Return one number.

Expect 25,159 from 172 invoices. Without closing analysis, ask “Double that result.” Expect 50,318. Repeat in a fresh session using Python. The CSVs are synthetic and include partial refunds, negative net amounts, void invoices, repeated account references, one unused account and distinct IDs 001 and 1.

Run `node scripts/check-qwen54.mjs qwen2.5-coder:7b` with a local Ollama model and the built website to reproduce [the live test](reports/phase-5.4-qwen7b.txt). The test calculates an independent reference from the fixtures. For this filtered join the app itself checks agreement between programs. A table-reference check can catch an omitted source in an explicit two-file join but cannot establish that the join or filter is correct. For simple double, triple and halve follow-ups, the worker also compares the answer with the previous numeric result.

## Phase 5.3 — Grouped results

Attach `tests/fixtures/Orders51.csv` and `tests/fixtures/Customers51.csv`. Choose Analyze, select SQL or Python, enable custom generation and ask “Total Sales by Region”. Expect North 150 and South 110. Try “Average Sales by Region” for North 75 and South 55.

The browser independently computes a reference for simple unfiltered total, average, minimum and maximum questions with exact column names. This requires one complete numeric measure and one text grouping column. A cross-file lookup needs one detected key, unique lookup rows and a match for every sales row. If the key is ambiguous, describe the intended join explicitly and review the generated code. Custom joins, filtered questions and more complex prompts may receive only the two-program check.

## Phase 5.2 — Correction and verification

Under Analyze, choose SQL or Python and enable custom generation. Try “What is the total Sales?” on tests/fixtures/Monthly_Sales.csv. The expected total is 320,000. Open Code to inspect both programs. A failed step never becomes an input for later steps. Cancel, service errors and timeouts stop the run.

“Checked against cleaned data” means a separate calculation on the cleaned sheet also matched. This covers a limited set of single-step questions about totals, averages, extrema, ranges, twice a maximum and the sum of the two largest values. It requires a complete numeric field and one sheet. Other custom questions rely on agreement between two calculations, which can share a mistake. An arithmetic rewrite preserves the original row selection.

For a reproducible recovery test with local Ollama and an installed Qwen model, build the website and run `node scripts/check-qwen-separate.mjs qwen2.5-coder:7b --correction`. The test injects a wrong first answer in each language. Every subsequent response comes from the installed model. Omit the flag for an unmodified first response.


[Phase 5.1 walkthrough and sample questions](PHASE-5.1.md) · [Live 7B SQL test](reports/phase-5.1-qwen7b.txt)

This folder is the main project. Edit the website in `src/`. Static assets live in `public/` and browser tests live in `tests/`.

- Run `npm ci` and `npm run dev` for local development.
- Run `npm run build:web` to rebuild the self-contained website in `web/index.html`. Publish the contents of `web/` over HTTPS.
- See [WEBGPU.md](WEBGPU.md) for browser model requirements and testing limits. Models download separately.
- See [ROADMAP.md](ROADMAP.md) and [PROGRESS.md](PROGRESS.md) for project history.

The earlier desktop and Python experiments are preserved in `src-tauri/` and `engine/`. The website build does not require either folder.

## Earlier project notes

## Phase 4.5 desktop preview

The Linux x86-64 Debian test package includes the CPU runtime from Ollama v0.40.25. Install it using your desktop package manager. In Settings leave Runtime on Bundled Ollama, turn on Connect to Ollama, enable downloads and open Add local model. Pick Qwen2.5 Coder 7B (about 4.7 GB) or 14B (about 9 GB) if memory permits. After downloading, select the model. Weights are separate downloads with their own licenses. No standalone Ollama installation is needed.

Siftella starts the bundled server on demand on 127.0.0.1 port 11435 with cloud features disabled. Models live in the app local data directory under models. Disconnecting stops requests. Quitting the app stops its server. Local programs can access this loopback service while running. To switch to an existing Ollama on port 11434, disconnect first and change Runtime. The browser edition cannot launch an executable.

The source archive includes the Linux runtime and notices. On a Windows x64 build machine, run scripts/windows-runtime.ps1 before building with Tauri to stage the checksum-pinned Windows runtime. Windows packaging is untested. The current runtime is platform-specific and does not target macOS.


The Analyze button opens a local analysis workflow. Ordinary questions, Ollama chat, model management, file inspection and cleaning are still available. See [ROADMAP.md](ROADMAP.md) and [PROGRESS.md](PROGRESS.md) for the approved scope and the separate user-requested features.

## Phase 4.4 · Download a model inside Siftella

1. Open the hosted preview or the standalone app in a recent Chromium browser. Use a secure origin with private file storage enabled. No command line, Ollama, API key or Python installation is needed for this path.
2. Open **Settings → Add local model**. Switch on **Allow model downloads**. In **Run in Siftella**, choose Qwen 2.5 0.5B for lightweight chat or Qwen 2.5 Coder 1.5B for code. For a 16 GB laptop, Qwen 2.5 Coder 3B Q4_K_M is an experimental 1.93 GB download. Its [Qwen Research License](https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct/blob/main/LICENSE) restricts use to noncommercial research and evaluation unless separately licensed. Browser RAM estimates may be capped at 8 GB. Choose your actual memory under System RAM to refine the recommendation. Check the hardware estimate. It uses browser-reported memory or the RAM override and cannot measure free RAM.
3. Click Download. The app streams a single quantized GGUF file from Hugging Face and verifies its size and SHA-256 digest before committing the file. Pause and Resume control the current transfer. Cancelling or closing the tab requires a new transfer. Downloads require internet access. The model provider receives the download request, not the user's data or questions.
4. The model loads automatically. Once Active, click Done and send a question. For generated code attach a file, keep Summary context enabled and choose Analyze. A small model can fail to follow instructions. Review generated code and verified values. Turn off custom generation for the deterministic guided planner.
5. Downloads live in private storage for this browser profile and site. Settings lets you switch, unload or delete them. Clearing site data, private browsing or browser eviction can remove them. The app restores the previous selection from local storage. Once the page and model are loaded, inference stays on the device. The hosted preview itself still needs connectivity to open. Browser storage support varies on file URLs and embedded webviews.

This implementation uses the bundled single-thread CPU llama.cpp WebAssembly runtime through Wllama. It has a 4096-token context for downloaded models. It does not provide GPU acceleration or a separate native Rust inference backend. The model files are separate downloads. See the [general model](https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF) and [coding model](https://huggingface.co/bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF) cards for sources and licenses.

## Start here

1. Extract the archive. For the Python edition, install Python 3.12 with pip and run `python "Start Siftella.py"` from this folder. Windows users can use `py -3.12 "Start Siftella.py"`. On macOS or Linux use `python3 "Start Siftella.py"`. If Polars and DuckDB are unavailable, the launcher creates a local .venv and installs the pinned packages from PyPI on first use. This setup needs network access. The app then works offline. Keep the terminal open until finished and press Ctrl+C to stop the service.
2. For the no-install edition, open `web/index.html` in a modern browser. It uses a bundled browser worker and needs no server, account or API key. The standalone edition includes MicroPython for analysis. It uses the browser importer.
3. Choose **Add files** or drop files into the composer. Click a filename, then **Columns**. The source line identifies the engine. Look for **Polars + DuckDB** in the Python edition. The local browser edition uses **Browser**. Original cells are kept as imported even if a type guess is wrong.
4. In an ordinary sheet, use **First row as headers** to override detection. JSON object fields are already named. Use **Find duplicates** to review repeated rows. Empty cells include null, missing and whitespace-only values. An exact duplicate counts each extra copy after the first nonblank row. The Columns view describes the original input, independent of cleaning settings.
5. Larger CSVs switch to a read-only viewer. **Rows** lets you jump to a page or the end, **Columns** profiles the whole dataset, and **Duplicates** identifies repeats and the first matching row. The page numbers in this viewer exclude an inferred header. All-text first rows are assumed to be labels. For a headerless all-text large CSV, add labels to a separate copy before importing. Cleaning, charting, export and questions currently require files within the ordinary workspace limits. Remove large attachments before using Send.

## Run a Phase 5 analysis

1. Open the app and attach **tests/fixtures/Monthly_Sales.csv**. You can also keep the two example sheets to try the original comparison.
2. Select **Analyze**, enter **Top 3 months by total Sales**, then press Send. With the original sample sheets, try **Compare sales and expenses by month**.
3. Inspect the task list, generated code in the selected language, and activity log. Each task runs locally and is checked against the cleaned rows. Select a completed task to inspect it, then use Code or Results. Share is relative to all groups before limiting the display. A zero denominator shows a dash.
4. **Pause** holds the next checkpoint. The in-flight operation may finish. **Resume** continues and **Stop** aborts a pending model call and terminates the worker. Earlier verified outputs remain available. **Edit question** restores the request. Click Analyze again to return to ordinary questions.

### Model-authored code

Select Summary context and a local coding model. Choose Analyze and pick SQL (default) or Python. With custom generation enabled, the model writes two calculations in the chosen language. Both run in a fresh worker per request. Siftella compares the results and allows up to two repairs per step for invalid JSON, execution errors or verification failures. Review the code to confirm the model understood your question.

The local model gets your question and schema, plus any failed program and generic feedback. SQL runs read-only SELECTs against in-memory SQLite tables t0, t1 and so on with fields c0, c1 and so on. Python uses restricted MicroPython with cleaned tables as lists of rows. rows is the first table and tables contains all tables. Each script receives fresh input.

Scripts and queries are limited to 6,000 characters. Outputs have at most 100 rows and 32 columns per calculation. Python mode accepts up to 1.5 million serialized input characters. Large inputs can hit the interpreter memory limit sooner.

### Guided planning and execution

The offline planner recognizes totals, averages, minimums, maximums, counts, grouping, monthly date buckets, rankings and shares. Try **Average Sales by Region** or **Total Sales and Expenses by Month**. With a local Ollama model selected and Dataset context enabled, the model can interpret other wording. It receives the current question, limited sheet and column metadata and a candidate plan when available. Analyze never sends the actual rows to the model. Use **None** to plan entirely in the browser. GGUF imports remain calculation interpreters for ordinary questions.

The guided compiler accepts up to eight typed calculations. SQL mode runs SQLite with JavaScript ranking and shares. Python mode groups, aggregates and ranks cleaned rows in MicroPython. The selected language also applies during retry.

The worker independently recomputes aggregates, ranking and percentage shares in JavaScript using the same cleaned input. Verification checks the arithmetic of the displayed plan. Check the selected measures and grouping against your intended question. Floating-point rounding and ambiguous wording can affect results. An invalid plan can trigger a correction request and fallback to local rules. Date bucketing can retry with unambiguous dates normalized on a temporary copy. Each worker step has a 45-second timeout. Ollama generation has a five-minute budget per attempt. Direct CPU code generation allows fifteen minutes per attempt and displays the model output as it arrives.

Only ordinary editable sheets are supported. Each step has one measure and at most one group field, up to 5,000 groups with up to 100 displayed. Blank numeric cells are omitted, while row count includes all retained rows. Guided mode calculates each sheet separately. Joins, arbitrary filters, forecasts, custom user code and automatic dashboards are outside the guided planner’s supported operations.

## Local engine design

The browser worker decodes files, identifies headings and labels columns as identifiers, integers, decimals, currency, percentages, Boolean values, dates, times, timestamps, text, mixed or empty. It preserves leading zeros in text fields. Ambiguous dates can remain text. CSV decoding carries split UTF-8 characters and quoted multiline records across chunks.

In the local Python edition, the worker passes bounded row batches to Python and waits for each acknowledgement. Polars counts missing cells, marks blank rows and writes temporary Parquet batches. DuckDB uses fixed internal queries to find duplicate source rows and page through records in input order. The engine receives cell values, never an original file path, user SQL or code. The desktop application uses a private subprocess with the engine embedded in the Rust binary. The browser launcher binds only to 127.0.0.1 and checks the origin and a per-tab token. The public preview and standalone HTML never contact that service.

The desktop runtime uses the Python interpreter specified by `SIFTELLA_PYTHON` or the platform Python on PATH. Install `engine/requirements.txt` in that interpreter, or point the variable to the launcher's .venv interpreter. If that runtime is unavailable, imports use the built-in browser worker. Large browser imports keep serialized records and an index in worker memory. Available memory and temporary disk space affect practical limits.

## Local conversations with Ollama

1. For external Ollama only, install [Ollama](https://ollama.com/download) on the same computer and start its desktop app or run `ollama serve`. Use the Python launcher above for a stable browser origin. The default is http://127.0.0.1:14235/. If the port is busy, use `--port 14236`. Preferences are separate per origin, port and browser profile. Remote previews and file URLs may block loopback requests. Avoid wildcard origin permissions.
2. In **Settings**, enable **Connect to Ollama** and select a locally installed chat model. To get one, choose **Add local model**, enable **Allow model downloads**, choose a model and click **Download**. A small starting option is qwen2.5:0.5b. Larger models tend to follow instructions better. Review the model's license before downloading. The library is a curated catalog. Refresh detects additional models installed through Ollama.
3. Progress reports each Ollama layer separately. Pause ends the pull request. Resume asks Ollama to reuse available layers. Ollama controls caching and partial downloads. Reported sizes can overlap where models share layers. The RAM check estimates working memory from model size and browser-reported device memory or your override. It cannot measure free RAM, GPU capacity or available disk space. Confirm available space before downloading.
4. Choose **Use model** or click its row in Settings. The default model, response limit, temperature and privacy options save automatically. **Done** returns to your draft. Turn downloads off after installation. Local model chat works without an internet connection as long as Ollama is running. No API key is required. For extra protection use Ollama's offline setting `OLLAMA_NO_CLOUD=1` on supported versions. Siftella checks local metadata, rejects remote models and only contacts Ollama at 127.0.0.1:11434.
5. Import a regular CSV, Excel workbook or JSON file. Ask a question and then a follow-up. For example, use tests/fixtures/Monthly_Sales.csv and ask “What is the total Sales amount?” followed by “What is the average per month?” Verify AI responses before relying on them. For exact supported calculations use **Built-in**. Ollama does not run generated SQL or Python.
6. **Dataset context** defaults to file and sheet names, cleaned row counts, column labels, missing counts and numeric summaries. **Summary + rows** includes up to five cleaned rows per sheet. Only the first 30 columns per sheet and about 5,200 characters overall are provided. Long inputs may be truncated further by the model. **None** omits dataset context. Questions always go to the selected local runtime. Only use trusted local models and data sources.
7. Up to three previous question and answer pairs are kept in memory for follow-ups, with 700 characters per prior answer sent. Turn memory off for independent questions. Clear chat, dismiss the answer, change context, change files or reload to end the conversation. Siftella does not persist prompts or data in browser storage. Ollama is a separate service with its own storage and logging. **Reset AI settings** clears saved preferences. To remove installed weights use the bin beside an installed model and confirm. This affects other Ollama clients too.

## Built-in question tools

Press **Send** or Enter on the sample prompt. The inline answer covers January 2025, with 4,830 in sales and 425 in expenses. The repeated expense is included because duplicate removal starts off. **Edit question** restores the question. **New request** removes attachments and starts over. Use the composer under an answer for a new, independent question about the same files.

Try importing `tests/fixtures/Monthly_Sales.csv` and asking the following questions.

- “Which month had the highest sales?” June leads with 70,000.
- “What are the total sales?” The six months add up to 320,000.
- “What were the sales for June?” The filter matches one row.
- “Compare sales and expenses by month.” Check both measures in one table.
- “How many rows are in this file?” The result is 6.

The built-in model is a small nearest-neighbor text classifier trained on labeled examples. It understands common English questions about sums, averages, extremes, counts, summaries, distinct values, duplicates and missing data. Use the column names in your question. Try a single grouping or one exact filter such as “Total Amount for Asha”. Ambiguous or complex wording can be misinterpreted. Check the calculation label, filter, file and row count before using an answer.

Each matching sheet is calculated independently over its current cleaned rows. Changing files or cleaning rules clears the displayed answer. Numeric columns require all nonblank values to be numeric. Empty numeric cells are skipped. Results use JavaScript number precision and display up to four decimal places. Tables show at most 50 results. Group rankings such as “Which customer had the highest total Amount?” compare group totals. With Analyze off, Send uses the ordinary question flow. Dashboard is still a visual selector.

### Optional GGUF calculation interpreter

Open **Settings → Add local model → Import from disk** and select a trusted, single-file GGUF chat model up to 1 GiB. Tested with [Qwen2.5 0.5B Instruct Q4_K_M](https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/blob/main/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf). Model weights are separate. Use a recent WebAssembly-capable browser with sufficient memory. If your browser blocks local model workers when opening the standalone file, serve the web directory on localhost (for example, run `python3 -m http.server 3000 --bind 127.0.0.1 --directory web` from the app folder and open http://127.0.0.1:3000/). Inference speed and compatible architectures depend on the device and runtime. Select **Use built-in model** to unload it. Reloading clears the model and workspace.

The optional model runs in a local Wllama worker. It receives the question and a fixed list of operations. It does not receive the attached rows. Its output selects one supported calculation. A separate worker resolves fields and calculates results. If interpretation fails or an operation is unknown, the answer identifies the built-in fallback. The app has no cloud model fallback.

## Local shortcuts

**Compare trends** shows changes between successive groups and the first-to-last difference. **Summarize data** reports missing values and numeric statistics. **Build a chart** plots sums or row counts as bars or lines. Choose a file and sheet to use its current cleaning settings. ISO dates sort chronologically. Other groups follow their first appearance in the file. Charts show ten groups per page. Missing numeric values are skipped.

## Compare and clean data
 
**Find duplicates** opens Compare immediately. It groups identical nonblank rows within the selected sheet and highlights repeated copies with their first matching row number. Switch files or sheets to check another table. This shortcut uses temporary settings, keeps your draft and leaves your original file intact. **Show all rows** restores context. Export saves the complete deduplicated sheet.

Open **Data** in the navigation bar to see the built-in example. On a phone, open the menu first. The Sales example has two dates and one currency value to fix. For a longer exercise, drop `tests/fixtures/Sales_to_clean.csv` on the workspace and select **Clean data**. You can also click a filename to begin with **Original**.

- **Original** shows imported values. **Cleaned** shows retained rows. **Compare** aligns the two tables by source row number, marks removed rows and highlights edited cells in burnt orange. On narrow screens the two tables stack. They scroll together. Switch to either single view to read long values.
- **Changes only** filters rows in the preview. The counts cover the whole selected sheet. Each edited cell counts once overall even if several steps affect it. The sidebar gives the number of edits per step, excluding removed rows.
- **Cleaning steps** update a separate, in-memory copy. Toggle individual rules or choose **Reset defaults**. The app remembers your choices for each sheet until you remove the file or clear the session.
- **Export cleaned** creates a new UTF-8 CSV of all retained rows in the current sheet, regardless of the page or filter. The export uses the selected header setting. Excel formatting, macros and formulas are not included. Text that resembles a spreadsheet formula receives a protective apostrophe. Import identifier columns as text in your spreadsheet software to keep leading zeroes.

### Cleaning defaults

1. Remove completely blank rows, including rows made entirely of whitespace or null values. Switch this off to fill those rows instead.
2. Trim surrounding whitespace. Keep the text inside each value intact.
3. Format recognizable dates as YYYY-MM-DD. English month names, year-first dates and unambiguous numeric day/month pairs are supported. Ambiguous dates such as 03/04/2025 and invalid dates stay untouched.
4. Normalize amounts by removing supported currency symbols and thousands separators from recognized numeric values. The reader expects a decimal point and comma grouping. No exchange-rate conversion takes place. Disable this step to retain currency symbols, especially when currencies are mixed. Common identifier columns are excluded from date and amount conversion.

**Fill missing values** and **Remove duplicates** start off. Filling replaces empty or null cells with the text you specify. Press **Set** to confirm your text. Duplicate removal keeps the first occurrence of each exact row after the other transformations. Repeated transactions can be legitimate, so review the comparison before exporting.

## Try a local file

1. Choose **Add files** or drag one or more data files onto the workspace. Try `tests/fixtures/Monthly_Sales.csv` to see six rows. The first successful import replaces the examples and clears the untouched example prompt. A question you have typed stays in place.
2. Click the filename or **Preview data** to view a read-only table. Choose another file or Excel sheet, switch **First row as headers** on or off, and page through ten rows at a time. Wide tables scroll horizontally.
3. Use **×** to remove an attachment. Remove an existing file before importing a replacement with the same name. **Cancel** stops the current and queued reads. Already imported files remain available. A failed import shows a per-file message.
4. Use **Settings → Clear workspace** to discard files and the draft. **Restore example** or a reload starts over with sample data.

## What stays on the device

File reads stay on the device running the app. The optional Python engine uses a private temporary folder on local disk. It closes small tables after profiling, releases paged tables on removal and clears them on normal shutdown. The browser launcher also expires sessions after an hour of inactivity. Reload if the local session expires. An unexpected system or process crash can leave temporary files. Original files are never opened for writing. An explicit CSV export saves a new file. The standalone HTML bundles fonts, images, parsers and workers. Its content security policy permits the local Ollama endpoint and Hugging Face model downloads.

## Supported input

- CSV text is read with Papa Parse, including quoted fields, leading zeroes and common delimiters. Use UTF-8 or UTF-16 with a byte order mark.
- Standard XLS and XLSX workbooks use SheetJS CE. The preview shows saved cell values from nonempty worksheets. It skips blank rows and does not execute macros or recalculate formulas. Encrypted files are unsupported.
- JSON supports a single object, arrays of records, arrays of rows and lists of values. Nested fields appear as JSON text. For exact long identifiers use strings, since JSON numbers use JavaScript number precision.
- Workspace limits are 10 files, 150 MiB combined, 512 columns per sheet and 20 million cells overall. CSV supports up to 100 MiB and 2 million data rows per file. CSVs exceeding 10 MiB, 100,000 data rows or the remaining one-million-cell editable budget use paged inspection. Excel and JSON retain the existing 10 MiB, 100,000 rows per sheet and one-million-cell editable budget. The XLSX expansion check is 64 MiB. Reads time out after 90 seconds without progress. Very long individual records may be refused.

## Build the desktop app

Use Node.js 22.12+ or 24, stable Rust and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). On Linux, install GTK 3 and WebKitGTK 4.1 including the runtime helpers.

```sh
npm ci
npm run tauri dev
```

For the browser version run `npm run dev` and visit http://127.0.0.1:1420. To see the Phase 1 component preview, load http://127.0.0.1:1420/#design-system in a new tab.

## Verification

1. Run `npm run build` to check TypeScript and build the web assets.
2. Run `npx playwright install chromium` then `npm test`. Alternatively set CHROMIUM_PATH to the path of an installed Chromium. Screenshots appear in test-results.
3. Run `npm run tauri -- build --debug --no-bundle` to create a local desktop binary without an installer.
4. Run `npm run build:web` and `node scripts/check-web.mjs` for offline verification. To test local inference, run `node scripts/check-model.mjs /path/to/your-model.gguf` with the Qwen model above.

5. With Python dependencies installed, run `node scripts/check-engine.mjs` from the project folder. The script creates a synthetic million-row CSV in a temporary folder, verifies both local editions and removes the test fixture. Use `SIFTELLA_PYTHON` for a non-default interpreter. Run `cargo test --manifest-path src-tauri/Cargo.toml` with the same environment to verify native IPC.

## Structure

- `engine/` contains the Python worker, pinned dependencies and optional loopback launcher. `src/imports/schema.ts` handles inference. `src/components/Inspection.tsx` renders column profiles and read-only pages.

- `src/ai/` contains the built-in classifier, Ollama client, model library state, GGUF integration, source selection, answer worker and lifecycle. `src/components/LocalAnswer.tsx` renders results. `src/components/ModelSettings.tsx` contains the settings and library screens.

- `src/main.tsx` mounts the shell. The component preview lives in `src/Foundations.tsx`.
- `src/Home.tsx` and `src/home.css` define the responsive homepage and its in-memory draft.
- `src/imports/` contains the import queue, sample data, limits and local parsing worker. `src/components/FilePreview.tsx` and `src/cleaning/preview.css` implement the comparison workspace.
- `src/cleaning/clean.ts` defines the cleaning rules and CSV export. `src/cleaning/clean.worker.ts` runs the rules on a separate thread.
- `src/showcase.css` styles the desktop illustration, tour and footer. `src/assets` holds compressed copies of the original Siftella mockups.
- `src/components` contains reusable controls, icons and the modal views.
- `src/theme.css` sets the shared colors and typography. The homepage pairs Inter and Newsreader italic. The component preview retains Instrument Serif. Fontsource assets are packaged locally with OFL licenses in licenses/.
- `public/siftella.svg` is the Phase 1 vector recreation of the pixel S. Desktop icons derive from it.
- `src-tauri` contains desktop configuration and the Rust entry point. Native drag interception is disabled so the webview can receive HTML drag-and-drop events. The local_data command transports validated engine messages. No broad webview filesystem access is granted.

## Standalone web frontend

Use Node 22.12+ or 24. The browser version needs no Rust, GTK or Tauri runtime.
Run `npm ci` and `npm run build:web`. The complete page at `web/index.html`
contains the styles, scripts, logo, mockups and fonts. Open it in a browser or serve the
web directory with any static host. Rebuild after changing the source.

Run `node scripts/check-web.mjs` after installing Chromium through Playwright to
check the page with networking disabled. To check a running version too, pass its
URL with a trailing slash as an argument. The web source archive omits the native
src-tauri directory, so desktop build commands apply only to the desktop project.

### Offline coder check

With the standalone page served on port 3000, run `node scripts/check-coder.mjs` from the project directory. This developer check downloads the 1.5B model in Chromium, then disables the network and asks for the range of Sales in Monthly_Sales.csv. It expects 30,000 and checks that generated SQL and verification SQL appear. Set SIFTELLA_STRESS=1 to also try the harder top-two Orders question (expected 627). Small models sometimes fail this question. A matching SQL calculation checks agreement, and both programs can still reflect the same misunderstanding.
