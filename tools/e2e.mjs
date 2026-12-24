// Clicks through the real interface and worker in headless Chrome, with a pretend Orca behind them.
// Run with `npm run e2e`; screenshots go to the folder it prints. Set CHROME if it is elsewhere.
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { stripTypeScriptTypes } from 'node:module'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { promisify } from 'node:util'

const root = join(import.meta.dirname, '..')
const out = mkdtempSync(join(tmpdir(), 'tavern-e2e-'))
for (const folder of ['ui', 'src']) {
  mkdirSync(join(out, folder))
  for (const file of readdirSync(join(root, folder))) {
    const text = readFileSync(join(root, folder, file), 'utf8')
    if (file.endsWith('.ts')) {
      const code = stripTypeScriptTypes(text).replace(/(from\s+['"][^'"]+)\.ts(['"])/g, '$1.js$2')
      writeFileSync(join(out, folder, file.replace(/ts$/, 'js')), code)
    } else writeFileSync(join(out, folder, file), text)
  }
}
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true })
cpSync(join(root, 'tools', 'e2e-page.js'), join(out, 'page.js'))
mkdirSync(join(out, 'panel'))
writeFileSync(
  join(out, 'panel', 'index.html'),
  '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="../ui/style.css"><div id="app"></div><script type="module" src="../page.js"></script>'
)

const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp' }
const server = createServer((request, response) => {
  const path = normalize(new URL(request.url, 'http://local').pathname)
  try {
    const body = readFileSync(join(out, path))
    response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
    response.end(body)
  } catch {
    response.writeHead(404).end()
  }
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = `http://127.0.0.1:${server.address().port}/panel/index.html`

const chrome = (size, ...args) =>
  promisify(execFile)(
    process.env.CHROME ?? 'google-chrome',
    ['--headless', '--disable-gpu', '--hide-scrollbars', `--window-size=${size}`, '--virtual-time-budget=20000', ...args],
    { maxBuffer: 20e6 }
  )

const { stdout } = await chrome('1100,900', '--virtual-time-budget=120000', '--dump-dom', `${url}?run`)
const report = /<pre id="report">([\s\S]*?)<\/pre>/.exec(stdout)?.[1] ?? 'FAIL the page did not finish'
for (const tab of ['hall', 'map', 'hero', 'shop', 'board', 'settings']) {
  await chrome('1100,900', `--screenshot=${join(out, `${tab}.png`)}`, `${url}?tab=${tab}&lang=pt`)
  await chrome('900,1300', `--screenshot=${join(out, `narrow-${tab}.png`)}`, `${url}?tab=${tab}&narrow=340&lang=pt`)
}
await chrome('1100,1100', `--screenshot=${join(out, 'crowd.png')}`, `${url}?crowd&lang=pt`)
await chrome('900,1300', `--screenshot=${join(out, 'narrow-crowd.png')}`, `${url}?crowd&narrow=340&lang=pt`)
// Short budgets, so the banner and the steps are still there when the picture is taken.
for (const scene of ['walk', 'victory', 'decor']) {
  await chrome('1100,900', '--virtual-time-budget=2000', `--screenshot=${join(out, `${scene}.png`)}`, `${url}?scene=${scene}&lang=pt`)
}
server.close()
console.log(report)
console.log(`screenshots: ${out}`)
process.exit(report.includes('FAIL') ? 1 : 0)
