import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwind(), {
    name: 'hosted-security-policy', apply: 'build',
    transformIndexHtml(html,ctx) {
      // The standalone writer supplies a separate policy for its inline entry.
      if(ctx.bundle && Object.values(ctx.bundle).some(asset=>asset.type==='chunk' && asset.isEntry)){
        return html.replace('<head>', `<head>
    <meta name="referrer" content="no-referrer">
    <meta http-equiv="Content-Security-Policy" data-hosted content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src blob:; connect-src 'self' blob: data: http://127.0.0.1:11434 http://127.0.0.1:11435 https://raw.githubusercontent.com https://huggingface.co https://*.hf.co https://*.huggingface.co; base-uri 'none'; object-src 'none'; form-action 'none'">`)
      }
      return html
    },
  }],
  worker: {
    // Classic blob workers also work on offline pages with an opaque origin.
    // Remove the MicroPython package's Node CLI branch with top-level await.
    plugins: () => [{
      name: 'browser-only-micropython',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/micropython.mjs')) return
        const start = code.indexOf('if(globalThis.loadMicroPython=loadMicroPython,')
        const end = code.indexOf('class PyProxy{', start)
        if (start < 0 || end < start) throw Error('Check the MicroPython CLI boundary after updating dependencies')
        return code.slice(0, start) + code.slice(end)
      },
    }],
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  server: { host: '127.0.0.1', port: 1420, strictPort: true },
  build: { target: 'es2022' }
})
