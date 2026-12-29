// Output a single static document so file:// and subdirectory deployments work.
import { createHash } from 'node:crypto'
import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const logo = 'data:image/svg+xml;base64,' + (await readFile('public/siftella.svg')).toString('base64')
const output = await build({
  build: {
    write: false, copyPublicDir: false,
    assetsInlineLimit: () => true,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const { output: files } = output
const chunks = files.filter(file => file.type === 'chunk')
const styles = files.filter(file => file.fileName.endsWith('.css'))
if (chunks.length !== 1 || styles.length !== 1 || files.length !== 3) {
  throw new Error('Unexpected web assets. Check the inline build before distributing.')
}

const code = chunks[0].code.replaceAll('/siftella.svg', logo).replace(/<\/script/gi, '<\\/script')
// Bind the standalone script to this exact build. HTML normalizes newlines.
const scriptHash = createHash('sha256').update(code.replace(/\r\n?/g,'\n')).digest('base64')
const licenses = await Promise.all(['Inter', 'Newsreader', 'Instrument-Serif', 'SheetJS', 'PapaParse', 'fflate', 'Wllama', 'Llama', 'SQLjs', 'MicroPython', 'Noble','WebLLM'].map(name =>
  readFile('licenses/' + name + '.txt', 'utf8')
))
const html = files.find(file => file.fileName === 'index.html').source
  .replace(/<meta http-equiv="Content-Security-Policy" data-hosted [^>]+>/, '')
  .replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${scriptHash}' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data:; font-src data:; worker-src blob:; connect-src blob: data: http://127.0.0.1:11434 https://raw.githubusercontent.com https://huggingface.co https://*.hf.co https://*.huggingface.co; base-uri 'none'; form-action 'none'">`)
  .replace('/siftella.svg', logo)
  .replace(/<script [^>]*src="[^"]+\.js"[^>]*><\/script>/, () => '<script type="module">' + code + '</script>')
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + styles[0].source + '</style>')
  // The inline Excel reader contains its own HTML export template.
  .replace(/<\/body>\s*<\/html>\s*$/, () => '<!-- Third-party licenses\n' + licenses.join('\n').replaceAll('--', '—') + '\n-->\n</body>\n</html>')
await mkdir('web', {recursive: true})
await writeFile('web/index.html', html)
