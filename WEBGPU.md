# Siftella web • Phase 4.6

Open the site through HTTPS or localhost in a current Chromium browser with hardware acceleration enabled. The browser needs a WebGPU adapter with shader-f16, 1 GiB storage buffer limits and 32 KiB compute workgroup storage. Allow at least 4.7 GB free site storage. We recommend 6 GB of available GPU memory or more. Browser APIs cannot guarantee available GPU memory.

1. In Settings, open Add local model. Enable Allow model downloads.
2. In Run in Siftella, select Download beside Qwen 2.5 Coder · 7B WebGPU. Wait for Active. This selects the browser engine and disconnects the optional Ollama integration.
3. Click Done, attach a CSV and choose Analyze. Select SQL or Python, leave custom generation checked and send a question.
4. Inspect Code and Results. Each run uses only the selected language. Agreement between calculations does not prove that the model interpreted the question correctly.
5. Unload frees the worker. Use model reloads cached data. Remove deletes this model's cached assets. Cancel can leave completed files available for retry. Clearing site storage or browser eviction may require downloading again.

The model is mlc-ai/Qwen2.5-Coder-7B-Instruct-q4f16_1-MLC. WebLLM runs in a dedicated browser worker with a 4096-token context. The worker downloads model files from Hugging Face and the model program from the MLC project on GitHub. It checks SHA-256 before caching. The browser sends download requests to those services. Inference uses local files. No Ollama server, account or external AI API is required for this option.

## Developer checks

Run npm ci, npm run build and npm test for browser regressions. The WebGPU tests include a real worker startup and simulated generation for independent SQL and Python execution. Run npm run build:web for the single-file website. Serve web/index.html over HTTPS or localhost.

For live validation on a supported GPU run node scripts/check-webgpu.mjs with CHROMIUM_PATH pointing to a compatible Chrome executable. This downloads the weights into a temporary profile. It disables networking before asking both questions about tests/fixtures/Monthly_Sales.csv and checks the SQL sales range (30,000) and Python double peak order count (680). The check fails on incompatible devices.

## Verification in the Linux test environment

Chromium received all 88 weight files, totaling 4,284,263,424 bytes, and checked their SHA-256 digests in batches without retaining them. The test browser allowed the environment's proxy certificate. Production certificate handling is unchanged. A separate startup probe simulated the initial adapter check and verified that the real worker downloaded and cached the model config and WebAssembly program. WebLLM then stopped because there was no GPU adapter. The complete model cache, real inference and model-generated calculations remain unverified on GPU hardware. The SQL and Python execution tests used simulated model replies and real execution engines.
