// Clicks through the real interface and worker in headless Chrome, with a pretend Orca behind them.
// Run with `npm run e2e`; screenshots go to the folder it prints. Set CHROME if it is elsewhere.
import { execFile } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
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

// Each run has a profile of its own, or two at once would share one Chrome.
let runs = 0
const chrome = (size, ...args) =>
  promisify(execFile)(
    process.env.CHROME ?? 'google-chrome',
    ['--headless', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${join(out, 'profiles', String(runs++))}`,
      `--window-size=${size}`, '--virtual-time-budget=20000', ...args],
    { maxBuffer: 20e6 }
  )

const reports = ['', '', '']
let report = ''
const compactReports = []
const shot = (size, name, query, ...args) => () => chrome(size, ...args, `--screenshot=${join(out, `${name}.png`)}`, `${url}?${query}&lang=pt`)
const jobs = [
  async () => {
    const { stdout } = await chrome('1100,900', '--virtual-time-budget=120000', '--dump-dom', `${url}?run`)
    reports[0] = /<pre id="report">([\s\S]*?)<\/pre>/.exec(stdout)?.[1] ?? 'FAIL the page did not finish'
  },
  async () => {
    const { stdout } = await chrome('1100,900', '--virtual-time-budget=120000', '--dump-dom', `${url}?onboarding=test`)
    reports[1] = (/<pre id="report">([\s\S]*?)<\/pre>/.exec(stdout)?.[1] ?? 'FAIL onboarding did not finish')
  },
  async () => {
    const { stdout } = await chrome('1100,900', '--virtual-time-budget=120000', '--dump-dom', `${url}?event-test`)
    reports[2] = /<pre id="report">([\s\S]*?)<\/pre>/.exec(stdout)?.[1] ?? 'FAIL event test did not finish'
  },
  shot('1100,900', 'event', 'tab=board&scene=event'),
  shot('900,1300', 'narrow-event', 'tab=board&scene=event&narrow=340'),
  shot('1100,900', 'onboarding', 'onboarding=welcome'),
  shot('900,1300', 'narrow-onboarding', 'onboarding=welcome&narrow=340'),
  ...[320, 340, 425].map((width) => async () => {
    const { stdout } = await chrome('900,1300', '--dump-dom', `${url}?narrow=${width}&compact-check`)
    compactReports.push(`${width}px: ${/<pre id="report">([\s\S]*?)<\/pre>/.exec(stdout)?.[1] ?? 'FAIL compact check did not finish'}`)
  }),
  ...['hall', 'map', 'hero', 'shop', 'board', 'settings'].flatMap((tab) => [
    shot('1100,900', tab, `tab=${tab}`),
    shot('900,1300', `narrow-${tab}`, `tab=${tab}&narrow=340`)
  ]),
  shot('1100,900', 'ledger', 'tab=book&scene=ledger'),
  shot('900,1300', 'narrow-ledger', 'tab=book&scene=ledger&narrow=340'),
  shot('1100,1100', 'crowd', 'crowd'),
  shot('900,1300', 'narrow-crowd', 'crowd&narrow=340'),
  shot('1100,1100', 'clans', 'crowd=46'),
  shot('900,1300', 'narrow-clans', 'crowd=46&narrow=340'),
  shot('1100,1300', 'camp', 'crowd=46&scene=camp'),
  shot('1100,900', 'raid', 'crowd=46&scene=raid'),
  shot('1100,900', 'clans-map', 'crowd=46&tab=map'),
  shot('900,1300', 'narrow-clans-map', 'crowd=46&tab=map&narrow=340'),
  shot('1100,1300', 'away', 'scene=away'),
  shot('900,1300', 'narrow-away', 'scene=away&narrow=340'),
  shot('1100,900', 'doors', 'scene=doors'),
  shot('1100,1000', 'yard', 'tab=yard&scene=yard'),
  shot('1100,1000', 'yard-forge', 'tab=yard&scene=yard-forge'),
  shot('1100,1000', 'yard-night', 'tab=yard&scene=yard-night'),
  shot('1100,1000', 'yard-full', 'tab=yard&scene=yard-full'),
  shot('900,1300', 'narrow-yard', 'tab=yard&scene=yard&narrow=340'),
  shot('1100,1500', 'bench', 'tab=yard&scene=bench1'),
  shot('1100,1500', 'bench-runic', 'tab=yard&scene=bench2'),
  shot('900,1300', 'narrow-bench', 'tab=yard&scene=bench1&narrow=340'),
  shot('1100,1500', 'bench-done', 'tab=yard&scene=bench1-done', '--virtual-time-budget=3000'),
  shot('1100,1300', 'gear', 'tab=hero&scene=bench2'),
  shot('900,1300', 'narrow-gear', 'tab=hero&scene=bench2&narrow=340'),
  shot('1100,1300', 'gear-all', 'tab=hero&scene=bench2-all'),
  shot('900,1300', 'narrow-gear-auto', 'tab=hero&scene=bench1-auto&narrow=340'),
  shot('1100,1100', 'garbs', 'scene=garbs'),
  shot('1100,1300', 'garbs-gold', 'scene=garbs&who=Mira'),
  shot('1100,1300', 'garbs-picked', 'scene=garbs&who=Iris&garb=1'),
  shot('900,1300', 'narrow-garbs', 'scene=garbs&who=Theo&narrow=340'),
  shot('1100,900', 'garbs-map', 'scene=garbs&tab=map'),
  shot('1100,1500', 'legends', 'tab=legends&scene=legends'),
  shot('900,1300', 'narrow-legends', 'tab=legends&scene=legends&narrow=340'),
  shot('1100,1000', 'chronicle-note', 'scene=chronicle'),
  shot('1100,1700', 'chronicle', 'tab=board&scene=chronicle'),
  shot('900,1300', 'narrow-chronicle', 'tab=board&scene=chronicle&narrow=340'),
  shot('1100,1100', 'mentor', 'tab=hero&scene=mentor'),
  shot('900,1300', 'narrow-mentor', 'tab=hero&scene=mentor&narrow=340'),
  shot('1100,1500', 'school', 'tab=legends&scene=mentor'),
  shot('900,1300', 'narrow-origin', 'tab=legends&scene=origin&narrow=340'),
  shot('1100,1100', 'legends-none', 'tab=legends'),
  shot('1100,900', 'noble', 'level=8'),
  shot('1100,900', 'noble-night', 'level=8&scene=night'),
  shot('1100,900', 'here', 'here=b'),
  shot('900,1300', 'narrow-here', 'here=b&narrow=340'),
  // The question goes away after five seconds.
  shot('1100,900', 'pets', 'tab=shop&scene=yard-pets', '--virtual-time-budget=3000'),
  shot('900,1300', 'narrow-pets', 'tab=shop&scene=yard-pets&narrow=340', '--virtual-time-budget=3000'),
  shot('1100,900', 'graduation', 'level=4&scene=graduation', '--virtual-time-budget=8000'),
  // Short budgets, so the banner and the steps are still there when the picture is taken.
  ...['walk', 'victory', 'decor', 'boss', 'night', 'moved', 'farewell', 'legend', 'return', 'lesson', 'dressed'].map((scene) => shot('1100,900', scene, `scene=${scene}`, '--virtual-time-budget=2000'))
]
// A few at a time: quick, without taking over the machine.
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await job()
}))
rmSync(join(out, 'profiles'), { recursive: true, force: true })
server.close()
report = reports.join('\n')
report += `\n${compactReports.join('\n')}`
console.log(report)
console.log(`screenshots: ${out}`)
process.exit(report.includes('FAIL') ? 1 : 0)
