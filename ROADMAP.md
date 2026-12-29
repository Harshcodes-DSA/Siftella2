# Siftella roadmap

This checklist uses the user's approved roadmap screenshots. Track implementation and verification in [PROGRESS.md](PROGRESS.md). Keep additional requests alongside the roadmap. Verify each item before marking a phase complete. Stay on the current phase until the user approves advancing.

## Phase 1 — Project setup and design system

- [x] Set up the desktop application with Tauri and React.
- [x] Establish the project folder structure.
- [x] Integrate the Siftella logo.
- [x] Configure typography, icons and animations.
- [x] Provide reusable buttons, cards and inputs.
- [x] Apply the 60/30/10 palette of cream `#F3EEE3`, ink black `#111111` and burnt orange `#D9541E`.

## Phase 2 — Homepage and user interface

Deliver an interactive frontend using sample data based on the approved homepage.

- [x] Siftella header and logo.
- [x] “Your private analyst.” headline.
- [x] Message input bar.
- [x] File attachment cards.
- [x] Add files, Analyze and Dashboard controls.
- [x] Drag-and-drop interface.
- [x] Settings navigation.
- [x] Responsive layouts and smooth transitions.

## Phase 3 — File handling and local data engine

Deliver local import and inspection of real datasets using Python, Polars and DuckDB.

- [x] CSV, Excel and JSON support.
- [x] Multiple-file selection.
- [x] Local file processing.
- [x] Automatic column and data type detection.
- [x] Missing value detection.
- [x] Duplicate detection.
- [x] Large dataset handling for paged CSV inspection. See PROGRESS.md for verified limits.
- [x] Original file protection.

## Phase 4 — Local AI and model management

Deliver local model selection and data-aware conversations. Implemented. See PROGRESS.md for verification and limits.

### 4.1 AI integration

- [x] Integrate Ollama.
- [x] Connect installed local models.
- [x] Enable offline AI conversations.
- [x] Provide dataset context to the model.

### 4.2 Model library

- [x] Browse and search models.
- [x] Download and manage models.
- [x] Display download progress.
- [x] Import compatible models from disk (single GGUF).
- [x] Detect hardware compatibility.

### 4.3 Settings

- [x] Select a default AI model.
- [x] Configure model preferences.
- [x] Manage local storage.
- [x] Configure privacy preferences.

### 4.4 — Built-in model downloads and inference

- [x] Download compact GGUF models directly in the model library.
- [x] Display progress, pause, resume and cancel a transfer.
- [x] Check available storage, display RAM guidance and verify model integrity.
- [x] Load, select, restore, unload and delete models stored on this device.
- [x] Run local chat and provide a local generation path for Phase 5 without Ollama.
- [x] Keep the existing Ollama and manual GGUF choices.
- [ ] Native GPU acceleration and multi-file models remain outside this CPU release.

## Phase 4.5 — Bundled desktop Ollama

- [x] Include a Linux x64 CPU runtime, app-specific storage and on-demand startup.
- [x] Retain the external runtime and direct browser downloads.
- [x] Offer Qwen2.5 Coder 7B and 14B in the download catalog.
- [x] Separate SQL and Python execution in both guided and custom analysis.
- [ ] Verify larger weights end to end on target laptops and test Windows packaging.

## Phase 4.6 — Website only

- [x] Add Qwen 2.5 Coder 7B WebGPU with compatibility checks, cache controls and download integrity checks.
- [x] Verify separate SQL and Python execution with simulated WebGPU replies.
- [ ] Verify a full cached model and live generation on a compatible GPU.

## Phase 5 — Autonomous AI analyst

Deliver independent multi-step analysis. Implemented with local model code generation and optional guided calculations. See README.md for execution limits. See PROGRESS.md for verification.

- [x] Understand natural language instructions beyond the existing limited question types.
- [x] Create an analysis plan.
- [x] Generate SQL queries.
- [x] Generate Python analysis scripts.
- [x] Execute generated code in a restricted sandbox.
- [x] Detect execution errors and attempt corrections.
- [x] Verify calculated results.
- [x] Display live code generation.
- [x] Show progress and activity logs.
- [x] Allow users to pause and stop tasks.

## Phase 5.1 — Multi-step analysis and follow-ups

- [x] Detect candidate keys across sheets and display overlap, cardinality and unmatched counts.
- [x] Support guided lookups with unique, fully matched keys.
- [x] Execute and check up to five ordered custom SQL or Python steps.
- [x] Keep up to three analysis questions and the final verified table in session memory when enabled.
- [x] Verify a live SQL join and follow-up through local Qwen 2.5 Coder 7B using Ollama.
- [ ] Broader model and dataset testing, including live Python multi-file generation and WebGPU.

## Phase 5.2 — Error correction and verification


- [x] Limit custom code repairs to two per step, keeping verified steps and the selected language.
- [x] Diagnose common errors without forwarding exception text or calculated values.
- [x] Compare output dimensions and numeric values, with an extra source check for supported single-sheet questions.

- [x] Test live Qwen 2.5 Coder 7B repairs separately in SQL and Python using the local CPU service. See [evidence](reports/phase-5.2-qwen7b.txt).

## Phase 5.3 — Grouped result verification

- [x] Check supported totals, averages, minima and maxima against cleaned rows across files.
- [x] Preserve leading zeros for identifiers such as CustomerID and CustomerId.
- [x] Reject missing or repeated groups and unsafe lookup keys for recognized requests.
- [x] Request corrections in the selected language without sending the reference table.

## Phase 5.4 — Live multi-file validation

- [x] Test Qwen 2.5 Coder 7B on local CPU in SQL and Python separately.
- [x] Verify a filtered join, net sum and independent follow-up against known answers.
- [x] Improve physical schema instructions and flag omitted tables for explicit two-file joins.
- [x] Independently check simple double, triple and halve requests against the previous scalar.
- [ ] Live browser WebGPU model generation still requires compatible hardware.

## Later phases

Phase 6 and later are outside the current work. Their original checklists have not been supplied in the available roadmap screenshots.

## Additional approved changes to retain

- Compact responsive web homepage with the pixel S, sticky navigation, desktop tour and footer.
- Local cleaning controls, read-only original, cleaned preview, side-by-side comparison and export to a new CSV.
- Direct Compare trends, Find duplicates, Summarize data and Build a chart actions.
- Inline local answers in place of the old request preview popup. Keep the existing GGUF picker.
