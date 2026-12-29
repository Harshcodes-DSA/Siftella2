# Stabilization Batch 2 · Identifier preservation

**PASS for B02 in the tested browser and supported formats.** All 67 existing tests and 12 new tests passed. No existing test file changed relative to the Batch 1 archive.

## Reproduction and root cause

Import, cleaning and profiling used different identifier rules. The cleaner missed camel-case suffixes and applied date normalization before profiling. It also trimmed and filled recognized keys. Numeric profiling could coerce codes or account numbers, and JSON parsing could round large integers before conversion to text.

Before editing application code, both initial tests failed under `node_modules/.bin/playwright test identifiers.spec.ts`. The original three-row audit reproduced two distinct keys instead of three.

| Original CustomerID | Before | After cleaning | After offline export and reimport |
|---|---|---|---|
| `2024-1-2` | `2024-01-02` | `2024-1-2` | `2024-1-2` |
| `2024-01-02` | `2024-01-02` | `2024-01-02` | `2024-01-02` |
| `001` | `001` | `001` | `001` |

## Implementation

- The importer and the cleaner share a naming rule that splits camel case, acronyms and separators. The cleaner and profiler inspect original column values before coercion. Protected cells bypass trimming, fill, date and money conversion. Exact row comparison retains the difference between null and text.
- The JSON importer reads source tokens for named numeric identifiers and unsafe integers when available. The existing SQLite text bindings and MicroPython payload now receive protected strings through the shared profile. Execution workers, model generation and B03 verification were left unchanged.
- Grouping uses raw keys. Monthly planning excludes identifiers. A folded identifier filter is declined to prevent merging distinct keys. The comparison view preserves visible whitespace.
- Ordinary exports remain CSV. Protected null or formula-like keys trigger a visible JSON export notice. This avoids both stripping null identity and weakening spreadsheet formula escaping.

## Collision coverage

`CustomerID`, `CustomerId`, `Customer_ID`, `customer_id`, `Order ID`, `ProductCode`, `SKU`, `AccountNumber`, `EmployeeID`, `TransactionID`, `Fleet-Key`, `WarehouseRef`. Each column retained all 23 distinct values and removed exactly one added repeat. The matrix covers case, punctuation, currency, blank text, null, literal null, significant spaces, leading zeros, exponent-like strings and adjacent 20-digit values. The date control became `2025-01-02` and the fee became `20.00`. The JSON report includes all values.

## Join evidence

The browser ran real SQLite and MicroPython separately with intercepted model responses. Fees of 1 through N were joined to a reversed JSON lookup on AccountNumber. Alternating keys assign odd fees to Alpha and even fees to Beta. Both queries and their alternate calculations ran locally.

| Engine | Keys | Expected Alpha / Beta | Actual Alpha / Beta |
|---|---|---|---|
| SQL | 6 | 9 / 12 | 9 / 12 |
| Python | 6 | 9 / 12 | 9 / 12 |
| SQL | 12 | 36 / 42 | 36 / 42 |
| Python | 12 | 36 / 42 | 36 / 42 |

## Round trips and original bytes

Playwright compared original and cleaned cells, disabled date cleanup, reset defaults, downloaded the result and reimported it. Each input was compared byte for byte after the round trip. The JSON report records both digests. A separate offline browser probe repeated the exact audit through the standalone build.

| Source | Bytes | Export | Identical SHA-256 before and after |
|---|---:|---|---|
| csv | 231 | Ledger-cleaned.csv | `6a7e477a545b3c962ad1caf567a73b1f7d8245c5e8cfd309c2b6e46a5796cf2e` |
| xlsx | 17028 | Ledger-cleaned.csv | `1ee1e1f02dffe9ab7bc0bfd2637546e69d867ee2a135dd63cb6c90fe7da6af96` |
| json | 502 | Ledger-cleaned.json | `d81e69230a689205430bef524c28ad5c804f476b9e45cef8463344950751b448` |

## Verification

Linux, Node 24.22.3, Chromium 156.0.8078.79, CHROMIUM_PATH=/usr/bin/chromium, npm_config_offline=true

- `npm run build` passed. built in 26.67s
- `npm run build:web` passed. built in 30.24s
- `node scripts/check-web.mjs` passed. Verified offline
- `npm test` passed. 79 passed (5.6m)

Vite reported browser externalization of node:module in MicroPython and a bundle-size advisory. The independent engine tests passed. See the accompanying JSON for individual test names and durations.

## Files changed or added

- `src/agent/guidedScope.ts`
- `src/agent/plan.ts`
- `src/ai/answer.ts`
- `src/cleaning/clean.ts`
- `src/cleaning/profile.ts`
- `src/components/FilePreview.tsx`
- `src/components/QuickResults.tsx`
- `src/imports/reader.worker.ts`
- `src/imports/schema.ts`
- `web/index.html`
- `src/imports/identifiers.ts`
- `tests/identifiers.spec.ts`
- `reports/stabilization_batch_2_verification.md`
- `reports/stabilization_batch_2_test_results.json`

## Limits and scope

- Identification depends on headings and available values. Explicit ID markers take priority. Unknown columns get extra protection for padded integers, long digits and colliding year-first dates. A single unlabeled date or ordinary integer can still be indistinguishable from a measure. Confirm header selection. The streaming inspection badge can differ from the conservative full-column decision.
- CSV has no native null. Missing JSON properties and absent Excel cells become blanks. The blank-row option still removes wholly empty text rows. Use JSON with explicit null for typed missing identifiers. CSV opened in other spreadsheet programs may be auto-converted.
- XLSX tests used text cells. Excel numeric/date cells use workbook display formatting. Precision or original spelling lost upstream cannot be recovered. Legacy XLS and external spreadsheet resaves were not tested.
- Use quoted JSON strings for exact tokens across browsers. Modern Chromium exposed the original large integer token. Without token support the importer rejects unsafe integers. Unquoted decimals or exponents in unnamed arrays can already have changed representation.
- Guided filters that require folding an identifier ask for custom analysis. Missing and empty join keys are excluded from automatic relationship matching. Explicit user or model casts can still change identifiers. No live model, GPU or external service was used. B03 remains open.

No dependencies, desktop changes, Phase 6 work or repository publication. Further remediation awaits approval.
