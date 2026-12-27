// Runs inside the browser for tools/e2e.mjs: a pretend Orca, the real worker, then the real panel.
import activate from './src/worker.js'
import { exportFrame } from './src/export-frame.js'
import { portableChunks } from './src/portable.js'
import { importView } from './ui/import.js'
import { portableView } from './ui/portable.js'
import { mount } from './ui/app.js'
import { shopView } from './ui/bag.js'
import { galleryView } from './ui/gallery.js'
import { strings } from './ui/i18n.js'
import { reportView } from './ui/keeper.js'
import { arrange } from './ui/dom.js'

const query = new URLSearchParams(location.search)

// A narrow sidebar: the same page again inside a frame of that width.
if (query.has('narrow')) {
  const frame = document.createElement('iframe')
  frame.style.cssText = `width:${query.get('narrow')}px;height:1300px;border:0`
  query.delete('narrow')
  frame.src = `index.html?${query}`
  document.body.replaceChildren(frame)
  if (query.has('compact-check')) {
    await new Promise((resolve) => setTimeout(resolve, 3000))
    const doc = frame.contentDocument
    const side = doc.querySelector('.side')
    const main = doc.querySelector('.main')
    const button = side.querySelector('.card.help .pick')
    button.focus()
    await new Promise((resolve) => setTimeout(resolve, 6000))
    const checks = [
      ['no horizontal overflow', doc.documentElement.scrollWidth <= doc.documentElement.clientWidth],
      ['attention list comes first at compact widths', frame.clientWidth > 420 || side.getBoundingClientRect().top < main.getBoundingClientRect().top],
      ['focus survives refresh', doc.activeElement === button],
    ]
    const report = document.createElement('pre')
    report.id = 'report'
    report.textContent = checks.map(([name, ok]) => `${ok ? 'ok' : 'FAIL'} ${name}`).join('\n')
    document.body.append(report)
  }
} else await run()

async function run() {
  const now = Date.now()
  const agent = (session, type, state, terminalId = null) => ({
    sessionId: session, terminalId, title: null, agent: type, state, stateStartedAt: now - 600_000
  })
  const world = {
    a: [agent('s1', 'claude', 'working', 't1')],
    b: [agent('s2', 'codex', 'waiting')],
    c: [agent('s3', 'antigravity', 'done')]
  }
  if (query.has('onboarding')) for (const key of Object.keys(world)) delete world[key]
  const projects = {}
  // A full guild, with the long names of real life. A number asks for a crowd that large, in three projects.
  if (Number(query.get('crowd'))) clans(Number(query.get('crowd')))
  else if (query.has('crowd')) crowd()
  function clans(size) {
    const states = ['working', 'working', 'done', 'working', 'done', 'working', 'working', 'done', 'working', 'working']
    const waits = [53, 12, 2]
    for (let i = 0; i < size; i++) {
      const id = `clan-${i}`
      const project = ['Mobile App', 'Mobile App', 'Billing API', 'Agent Tavern', 'Mobile App', 'Billing API'][i % 6]
      const minutes = waits[i - 3] ?? 1 + (i * 7) % 18
      const state = waits[i - 3] ? 'waiting' : states[i % states.length]
      world[id] = [{ ...agent(`m${i}`, ['claude', 'codex'][i % 2], state, `clan-term${i}`), stateStartedAt: now - minutes * 60_000 }]
      projects[id] = { project, projectId: `p-${project}`, name: ['login', 'invoices', 'docs', 'review-ui', 'checkout'][i % 5] + `-${i}` }
    }
  }
  function crowd() {
    const states = ['working', 'working', 'waiting', 'done', 'working', 'waiting', 'done', 'working', 'done', 'working', 'done', 'done']
    states.forEach((state, i) => {
      const title = ['Fix the login flow with OAuth on the staging environment', 'Review migrations', null][i % 3]
      world[`feature-checkout-refactor-${i}`] = [{ ...agent(`c${i}`, ['claude', 'codex'][i % 2], state, `term${i}`), title }]
    })
  }
  const stored = {}
  // Nobody has been here for hours.
  if (query.has('run') || query.get('scene') === 'away') stored.visit = { seen: now - 160 * 60_000 }
  // Pictures of the hall as the guild grows; the level is that of a hero who left.
  if (query.has('level')) {
    stored.journal = { old: { entries: [], quests: 0, seen: now, xp: (Number(query.get('level')) - 1) * 100 } }
  }
  // For a picture of the furnished hall; the worker reads it as progress from an older version.
  if (query.get('scene') === 'decor') {
    const decor = ['rug', 'plant', 'trophy', 'suit', 'aquarium', 'dog']
    const pets = { 'a|claude|0': { pet: 'wolf' }, 'b|codex|0': { pet: 'owl' }, 'c|antigravity|0': { pet: 'drake' } }
    stored.guild = { gold: 100, owned: { wolf: 1, owl: 1, drake: 1 }, equipped: pets, log: [], decor }
  }
  // A task long enough to meet the lord of the region.
  if (query.get('scene') === 'boss') world.a[0].stateStartedAt = now - 25 * 60_000
  if (query.get('scene')?.startsWith('yard')) {
    const all = query.get('scene') === 'yard-full'
    const works = all ? { forge: 3, library: 3, stable: 3, garden: 3, bell: 3 } : { forge: 2, library: 1, stable: 1 }
    stored.save = {
      journal: {}, roster: { heroes: {}, sessions: {} },
      guild: { gold: 6186, owned: {}, equipped: {}, log: [], works, ...(all ? {} : { building: { id: 'stable', wins: 7 } }) }
    }
  }
  // Pieces to share out and to forge; the number is the level of the forge.
  const smithy = /^bench(\d)/.exec(query.get('scene') ?? '')
  if (smithy) {
    const level = Number(smithy[1])
    stored.save = {
      journal: { 'a|claude|0': { entries: [], quests: 20, seen: now, xp: 610, open: null }, 'c|antigravity|0': { entries: [], quests: 9, seen: now, xp: 140, open: null } },
      roster: { heroes: {}, sessions: {} },
      guild: {
        gold: 2617, log: [], works: { forge: level }, equipped: { 'a|claude|0': { head: 'steelhelm', weapon: level > 1 ? 'runesword' : 'sword' } }, auto: query.get('scene').endsWith('auto'),
        owned: { sword: 5, boots: 4, helmet: 1, hp: 2, steelhelm: 1, ...(level > 1 && { runesword: 1, steelsword: 3, steelboots: 1 }) }
      }
    }
  }
  if (query.get('scene') === 'yard-full') Date.prototype.getHours = () => 12
  if (query.get('scene')?.endsWith('night')) Date.prototype.getHours = () => 22
  if (query.get('scene') === 'away') {
    const loot = (hero, minutes, rest) => ({ at: now - minutes * 60_000, hero, monster: 'golem', gold: 62, item: null, potion: false, region: 'tower', workedMs: 48 * 60_000, ...rest })
    const done = (minutes, quest) => ({ id: `done:${minutes}`, at: now - minutes * 60_000 - 5_000, mood: 'rest', quest })
    const past = (...entries) => ({ entries, quests: entries.length, seen: now, xp: 720, open: null })
    stored.save = {
      journal: { 'a|claude|0': past(done(90, 'Checkout tests'), done(30, 'Profile page')), 'c|antigravity|0': past(done(1500, 'Old docs'), done(70, 'Payment API')) },
      guild: { gold: 900, owned: {}, equipped: {}, log: [loot('a|claude|0', 90), loot('c|antigravity|0', 70, { boss: true, item: 'boots', gold: 150 }), loot('a|claude|0', 30), loot('gone', 20)] },
      roster: { heroes: { 'old|claude|0': { name: 'Odin', heroClass: 'ranger' } }, sessions: {}, trails: { 'old|claude|0': { clan: 'web-shop', place: 'web-shop', host: 'local', left: now - 60 * 60_000, ended: now - 50 * 60_000 } } }
    }
    stored.save.journal['old|claude|0'] = past(done(100, 'Coupons'))
    stored.save.guild.careers = { 'old|claude|0': { gold: 1, bosses: 0, dragons: 0, workedMs: 9e6 } }
  }
  if (query.get('scene') === 'legends') {
    const names = [['Edric', 'knight', 1140], ['Mira', 'healer', 560], ['Odin', 'ranger', 240], ['Hilda', 'mage', 60], ['Bryn', 'smith', 30], ['Kael', 'ranger', 880], ['Zora', 'rogue', 130], ['Nerys', 'mage', 4], ['Petra', 'smith', 4]]
    stored.save = { journal: {}, guild: { gold: 1480, owned: { owl: 1 }, equipped: {}, log: [], careers: {} }, roster: { heroes: {}, sessions: {}, trails: {} } }
    names.forEach(([name, heroClass, xp], i) => {
      // The first ones worked in places that are no more, the next in one that still is.
      const key = `${i < 5 ? `gone-${i}` : 'a'}|claude|${i + 1}`
      const at = now - (i + 1) * 5 * 60 * 60_000
      const { journal, guild, roster } = stored.save
      roster.heroes[key] = { name, heroClass }
      roster.trails[key] = { place: 'web-shop · checkout', clan: 'web-shop', host: 'local', since: at - 40 * 86_400_000, left: at, ...(i < 5 && { ended: at }) }
      const entry = (id, mood, quest, before) => ({ id, at: at - before * 60_000, mood, quest })
      journal[key] = { quests: Math.ceil(xp / 14), xp, seen: at, open: null, entries: [entry('1', 'help', 'Invalid coupon', 90), entry('2', 'adventure', 'Checkout page', 80), entry('3', 'rest', 'Checkout page', 10)] }
      guild.careers[key] = { gold: xp, bosses: i ? 0 : 9, dragons: 0, workedMs: xp * 100_000, best: { at, monster: 'golem', region: 'mine', boss: !i, workedMs: 112 * 60_000, quest: 'Payments API' } }
      if (!i) guild.equipped[key] = { pet: 'owl' }
    })
  }
  // A legend with a project to teach, or one whose project nobody noted.
  if (['mentor', 'origin'].includes(query.get('scene'))) {
    const known = query.get('scene') === 'mentor'
    const look = (name, heroClass) => ({ name, heroClass })
    const past = (xp, quests) => ({ quests, xp, seen: now, open: null, entries: [] })
    projects.a = projects.b = { project: 'web-shop', projectId: 'p-shop' }
    stored.save = {
      journal: { 'old|claude|0': past(1140, 84), 'c|codex|0': past(230, 15), 'a|claude|0': past(148, 9) },
      guild: { gold: 1480, owned: {}, equipped: {}, log: [], careers: { 'old|claude|0': { gold: 4000, bosses: 9, dragons: 0, workedMs: 9e7 } } },
      roster: {
        heroes: { 'old|claude|0': look('Edric', 'knight'), 'c|codex|0': look('Bryn', 'smith'), 'a|claude|0': look('Freya', 'ranger') }, sessions: {},
        trails: {
          'old|claude|0': { host: 'local', left: now - 9e7, ended: now - 9e7, ...(known && { place: 'web-shop · checkout', clan: 'web-shop', clanId: 'p-shop' }) },
          ...(known && { 'c|codex|0': { place: 'web-shop · shipping', host: 'local', left: now - 9e6, mentor: 'old|claude|0', graduated: now - 9e6 } })
        }
      }
    }
  }
  // One victory away from the last outfit.
  if (query.get('scene') === 'dressed') {
    stored.save = {
      journal: { 'a|claude|0': { entries: [], quests: 60, seen: now, xp: 890, open: null } }, guild: { gold: 1480, owned: {}, equipped: {}, log: [] },
      roster: { heroes: { 'a|claude|0': { name: 'Iris', heroClass: 'mage' } }, sessions: {} }
    }
  }
  // Every class in its two finer outfits.
  if (query.get('scene') === 'garbs') {
    for (const id of Object.keys(world)) delete world[id]
    stored.save = { journal: {}, guild: { gold: 1480, owned: {}, equipped: {}, log: [] }, roster: { heroes: {}, sessions: {} } }
    const team = [['Iris', 'mage'], ['Borin', 'smith'], ['Freya', 'ranger'], ['Edric', 'knight'], ['Mira', 'healer'], ['Zora', 'rogue'], ['Theo', 'mage'], ['Bryn', 'smith'], ['Odin', 'ranger'], ['Hilda', 'knight'], ['Juno', 'healer'], ['Kael', 'rogue']]
    team.forEach(([name, heroClass], i) => {
      const id = `garb-${i}`
      const state = ['working', 'working', 'working', 'done', 'done', 'waiting'][(i + Math.floor(i / 6)) % 6]
      world[id] = [{ ...agent(`g${i}`, 'claude', state, `garb-term${i}`), title: 'Checkout page' }]
      stored.save.journal[`${id}|claude|0`] = { entries: [], quests: 60, seen: now, xp: i < 6 ? 950 : 450, open: null }
      stored.save.roster.heroes[`${id}|claude|0`] = { name, heroClass }
    })
  }
  // A week that ended, before one just like it but quieter.
  if (query.get('scene') === 'chronicle') {
    const DAY = 86_400_000
    const monday = (at) => new Date(new Date(at).setHours(0, 0, 0, 0) - ((new Date(at).getDay() + 6) % 7) * DAY).getTime()
    const start = monday(monday(now) - 3 * DAY)
    const doer = (name, heroClass, wins, xp) => ({ name, heroClass, wins, workedMs: wins * 13 * 60_000, xp, levels: 5 })
    const best = { at: start + DAY, monster: 'golem', region: 'mine', boss: true, workedMs: 112 * 60_000, quest: 'Payments API', name: 'Hilda', heroClass: 'mage' }
    const quiet = { n: 2, start: monday(start - 3 * DAY), wins: 181, workedMs: 32 * 3_600_000, gold: 8640, days: [30, 40, 50, 30, 31, 0, 0], best, legends: [], graduates: [], works: [], arrived: { count: 0, names: [] }, left: { count: 0, names: [] } }
    const look = (name, heroClass) => ({ name, heroClass })
    stored.save = {
      journal: { 'x|claude|0': { entries: [], quests: 84, seen: now, xp: 1140, open: null }, 'z|claude|0': { entries: [], quests: 4, seen: now, xp: 40, open: null } },
      guild: {
        gold: 1480, owned: {}, equipped: {}, log: [], works: { forge: 2 }, built: [{ id: 'forge', level: 2, at: start + 4 * DAY }], editions: [quiet], read: 2,
        careers: { 'x|claude|0': { gold: 1, bosses: 9, dragons: 0, workedMs: 9e7 } },
        week: { start, told: now, wins: 212, workedMs: 38 * 3_600_000, gold: 9840, days: [28, 47, 61, 39, 33, 4, 0], best, heroes: { 'a|claude|0': doer('Hilda', 'mage', 41, 520), 'x|claude|0': doer('Edric', 'knight', 30, 400) } }
      },
      roster: {
        heroes: { 'a|claude|0': look('Hilda', 'mage'), 'x|claude|0': look('Edric', 'knight'), 'y|claude|0': look('Freya', 'ranger'), 'z|claude|0': look('Kael', 'rogue') }, sessions: {},
        trails: {
          'x|claude|0': { clan: 'web-shop', place: 'web-shop', host: 'local', left: start + 2 * DAY, ended: start + 2 * DAY },
          'y|claude|0': { clan: 'web-shop', host: 'local', since: start + DAY, left: start + 5 * DAY, mentor: 'x|claude|0', graduated: start + 3 * DAY },
          'z|claude|0': { clan: 'docs', host: 'elsewhere', left: start + 5 * DAY }
        }
      }
    }
  }
  if (query.has('event-test') || query.get('scene') === 'event') {
    stored.save = {
      journal: {}, roster: { heroes: {}, sessions: {} },
      guild: { gold: 100, owned: {}, equipped: {}, log: [], event: { next: now + 30 * 60_000, active: { kind: 'merchant', start: now, success: true } } }
    }
  }
  const calls = []
  const handlers = {}
  const listeners = {}
  let focusWorks = true

  let previewActivity
  const workerApi = {
    host: {
      async call(method, params) {
        calls.push([method, params])
        if (method === 'workspace.list') {
          const workspaces = Object.keys(world).map((id) => ({ id, name: `repo-${id}`, status: { state: 'working' }, ...projects[id] }))
          return { workspaces, truncated: false }
        }
        if (method === 'agents.list') return { agents: structuredClone(world[params.workspaceId]) }
        return { focused: focusWorks, opened: focusWorks }
      }
    },
    storage: { get: async (key) => stored[key] ?? null, set: async (key, value) => void (stored[key] = structuredClone(value)), delete: async (key) => void delete stored[key] },
    settings: { get: async () => false },
    events: { on: (name, handler) => (listeners[name] = handler) },
    hooks: { on: (name, handler) => (listeners[name] = handler) },
    panels: { handle: (name, handler) => (handlers[name] = handler), post: (name, data) => listeners[name]?.(structuredClone(name === 'tavern.changed' && previewActivity ? { ...data, activity: previewActivity } : data)) },
    commands: { register: () => {} },
    log: (message) => fail(message)
  }
  await activate(workerApi)
  if (query.get('scene') === 'chronicle') {
    // Simulated daily aggregates for the chronicle preview; no real storage is used.
    const today = new Date(now)
    const elapsed = (today.getDay() + 6) % 7
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - elapsed, 12)
    const localDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const activity = []
    for (let i = 0; i < elapsed; i++) for (const weeks of [0, -1]) {
      const date = new Date(monday); date.setDate(date.getDate() + i + 7 * weeks)
      activity.push({ day: localDay(date), heroKey: 'a|claude|0', projectKey: 'project', projectName: 'Tavern', completed: 2, workedMs: 3600000, waitedMs: 600000, pending: 0 })
    }
    previewActivity = activity
    const state = handlers['tavern.state']
    handlers['tavern.state'] = async (input) => ({ ...await state(input), activity })
  }

  if (query.get('scene') === 'ledger') {
    const day = new Date(now)
    const localDay = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
    previewActivity = [
      { day: localDay, heroKey: 'a|claude|0', projectKey: 'p1', projectName: 'Alpha', completed: 2, workedMs: 600000, waitedMs: 60000, pending: 1 },
      { day: localDay, heroKey: 'b|codex|0', projectKey: 'p2', projectName: 'Beta', completed: 3, workedMs: 120000, waitedMs: 0, pending: 1 }
    ]
    const state = handlers['tavern.state']
    handlers['tavern.state'] = async (input) => ({ ...await state(input), activity: previewActivity })
  }

  // Orca refuses a message with a field set to undefined.
  const json = (value) => {
    JSON.stringify(value, (key, one) => {
      if (one === undefined) fail(`${key} is undefined in a message`)
      return one
    })
    return value
  }
  let saveOutcome = 'saved'
  const savedExports = []
  window.orca = {
    files: { saveAs: (options) => { savedExports.push(options); return saveOutcome === 'failed' ? Promise.reject(new Error('save failed')) : Promise.resolve({ status: saveOutcome }) } },
    locale: query.get('lang') ?? 'en',
    // Orca tells a new listener which workspace is open.
    on: (name, handler) => {
      listeners[name] = handler
      if (name === 'workspace.changed') handler({ context: { workspaceId: query.get('here') ?? 'elsewhere', branch: '', displayName: '', terminals: [] } })
    },
    plugin: {
      request: async (name, input) => structuredClone(json(await handlers[name](input))),
      on: (name, handler) => (listeners[name] = handler)
    }
  }
  const errors = []
  addEventListener('error', (event) => errors.push(event.message))
  addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)))
  // An Orca that never answers leaves the doors shut.
  if (query.get('scene') === 'doors') orca.plugin = { request: () => new Promise(() => {}), on: () => {} }
  if (query.get('scene') === 'doors') return void mount(document.getElementById('app'), exportFrame(orca))
  await mount(document.getElementById('app'), exportFrame(orca))

  const ledgerState = async () => {
    const next = await handlers['tavern.state']({})
    const day = (offset) => { const d = new Date(now); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    next.activity = [
      { day: day(0), heroKey: 'a|claude|0', projectKey: 'p1', projectName: 'Alpha', completed: 2, workedMs: 600000, waitedMs: 60000, pending: 1 },
      { day: day(0), heroKey: 'b|codex|0', projectKey: 'p2', projectName: 'Beta', completed: 3, workedMs: 120000, waitedMs: 0, pending: 1 }
    ]
    return next
  }
  const $ = (selector) => document.querySelector(selector)
  const $$ = (selector) => [...document.querySelectorAll(selector)]
  const wait = () => new Promise((done) => setTimeout(done, 50))
  const click = async (node) => {
    node.click()
    await wait()
  }
  const card = (type) => $$('.card').find((node) => node.textContent.includes(` · ${type}`))
  const pick = (type) => click(card(type).querySelector('.pick'))
  const tab = (name) => click($(`[data-tab=${name}]`))

  if (query.has('event-test')) {
    const lines = []
    const check = (name, ok) => lines.push(`${ok ? 'ok' : 'FAIL'} ${name}`)
    const eventBox = () => $$('.boxes > .box').find((node) => node.querySelector('h3')?.textContent === 'Tavern events')
    const refresh = async () => { listeners['tavern.changed'](structuredClone(await handlers['tavern.state']({}))); await wait() }
    await tab('board')
    let box = eventBox()
    check('event offer explains its chance, reward and duration', box.textContent.includes('A merchant arrives') && box.textContent.includes('70%') && box.textContent.includes('50 gold') && box.textContent.includes('30 minutes'))
    const accept = [...box.querySelectorAll('button')].find((node) => node.textContent === 'Take part')
    const skip = [...box.querySelectorAll('button')].find((node) => node.textContent === 'Pass')
    check('event offers both optional choices', !!accept && !!skip)
    await refresh()
    check('refresh preserves the offer and its controls', accept.isConnected && eventBox().contains(accept))
    await click(card('codex').querySelector('.go'))
    check('waiting agent remains reachable while an event is offered', calls.some(([method, params]) => method === 'workspace.open' && params.workspaceId === 'b'))
    await click(accept)
    check('accepting the offer pays once and shows the result', stored.save.guild.gold === 150 && eventBox().textContent.includes('Success!'))
    const repeat = await handlers['tavern.event']({ start: now, accept: true })
    await refresh()
    check('a repeated decision across refresh cannot pay again', !repeat.done && stored.save.guild.gold === 150 && eventBox().textContent.includes('Success!') && !eventBox().querySelector('button'))
    const realSave = JSON.stringify(stored.save)
    const realEvent = JSON.stringify(stored.save.guild.event)
    await click($('.news .demo'))
    await tab('board')
    box = eventBox()
    const demoAccept = [...box.querySelectorAll('button')].find((node) => node.textContent === 'Take part')
    check('demo provides a playable event', box.textContent.includes('A merchant arrives') && !!demoAccept)
    await click(demoAccept)
    check('demo decision changes demo gold and leaves saved progress untouched', $('.purse').textContent.includes('550') && JSON.stringify(stored.save) === realSave && eventBox().textContent.includes('Success!'))
    await pick('codex')
    await tab('hero')
    check('demo veteran has earned the first prestige reward', document.body.textContent.includes('Level 10 · 250 gold · Earned'))
    const paths = () => $$('.goal button').filter(button => ['Choose', 'Selected'].includes(button.textContent))
    await click(paths()[0])
    await click(paths()[1])
    check('demo veteran can switch paths without saving', paths()[1].textContent === 'Selected' && JSON.stringify(stored.save) === realSave)
    await click($('.news .demo'))
    await tab('board')
    check('leaving demo restores the saved event result without another reward', JSON.stringify(stored.save.guild.event) === realEvent && stored.save.guild.gold === 150 && eventBox().textContent.includes('Success!') && $('.purse').textContent.includes('150'))
    const fought = structuredClone(await handlers['tavern.state']({}))
    const fighter = fought.heroes[0]
    fighter.state = 'working'
    fought.journal[fighter.key].open = { id: 'raid', session: fighter.session, startedAt: now, worked: 0, since: now, seenAt: now }
    fought.dungeons = [{ clan: 'alpha', members: [fighter.key], contributions: 2, defeated: false, receipts: ['one', 'two'], day: 1, tasks: [{ hero: fighter.key, seed: `${fighter.key}:raid` }] }]
    fought.guild.owned.cat = 1
    fought.guild.equipped[fighter.key] = { pet: 'cat' }
    fought.guild.companions = { [fighter.key]: { cat: 3 } }
    listeners['tavern.changed'](structuredClone(fought))
    await tab('hall')
    await pick(fighter.agent)
    await tab('hero')
    check('the fight tells the progress of the shared dungeon', $('.banner').textContent.includes('Shared boss · 2/5 tasks') && $('.fighter.foe').innerHTML.includes('width: 60%'))
    check('a grown companion shows its stage and what is next', !!$('.pet[data-stage="2"]') && document.body.textContent.includes('Companion stage 2 · Next stage: 3/10 tasks'))
    fought.heroes[0].state = 'waiting'
    listeners['tavern.changed'](structuredClone(fought))
    await wait()
    check('news of the dungeon never covers a call for help', !$('.banner').textContent.includes('Shared boss') && $('.banner').textContent !== '')
    check('no browser errors in event interaction', errors.length === 0)
    const pre = document.createElement('pre'); pre.id = 'report'; pre.textContent = lines.join('\n'); document.body.append(pre)
    return
  }
  if (query.get('onboarding') === 'test') {
    const lines = []
    const check = (name, ok) => lines.push(`${ok ? 'ok' : 'FAIL'} ${name}`)
    const guide = () => $('.onboarding')
    const visible = () => guide().checkVisibility()
    const reopen = async () => { document.getElementById('app').replaceChildren(); await mount(document.getElementById('app')) }
    const buttons = () => guide().querySelectorAll('button')
    check('new empty guild offers welcome', visible())
    await click(buttons()[1])
    check('skip is stored separately', stored['tutorial.dismissed'] === true && !visible())
    await reopen()
    check('skip survives reopening', !visible())
    await tab('settings')
    await click($('.tutorial-replay'))
    check('tutorial can be replayed', visible())
    const saved = JSON.stringify(stored.save)
    await click(buttons()[0])
    check('replay starts demo', $$('.card').length === 3)
    await click(buttons()[0]); await click(buttons()[0]); await click(buttons()[0])
    check('completion leaves saved game untouched', !visible() && JSON.stringify(stored.save) === saved)
    await click($('.news .demo'))
    delete stored['tutorial.dismissed']
    await activate(workerApi)
    await reopen()
    check('fresh preference offers welcome again', visible())
    await click(buttons()[0]); await click(buttons()[0]); await click(buttons()[0]); await click(buttons()[0])
    await click($('.news .demo'))
    await reopen()
    check('completion survives reopening', stored['tutorial.dismissed'] === true && !visible())
    const pre = document.createElement('pre'); pre.id = 'report'; pre.textContent = lines.join('\n'); document.body.append(pre)
    return
  }
  if (!query.has('run')) {
    const place = $(`[data-place=${query.get('tab')}]:not([data-place=hall])`)
    if (place) await click(place)
    if (query.get('scene') === 'yard-forge') await click($('.plot'))
    else if (['legends', 'mentor', 'origin'].includes(query.get('scene')) && query.get('tab') === 'legends') await click($('.portrait-of'))
    else if (query.get('tab') && !place) await tab(query.get('tab'))
    if (query.get('scene') === 'yard-pets') {
      const wolf = () => $$('.ware').find((node) => /wolf|lobo/i.test(node.textContent)).querySelector('.price')
      await click($('[data-section=pets]'))
      await click(wolf())
      await click(wolf())
    }
    if (query.get('scene') === 'chronicle' && query.get('tab')) {
      await tab('hall')
      await click($('.chronicle-note .main-action'))
    }
    if (query.get('scene') === 'origin') await click($('.origin .demo'))
    if (query.get('scene') === 'mentor' && query.get('tab') === 'hero') {
      await tab('hall')
      await click($('[data-place=hall]'))
      await pick('claude')
      await tab('hero')
    }
    if (query.get('scene') === 'boss' || (smithy && query.get('tab') === 'hero')) {
      await tab('hall')
      await pick('claude')
      await tab('hero')
    }
    if (query.get('scene') === 'bench1-done') await click($('.recipe .price'))
    if (query.get('scene') === 'bench2-all') await click($('.everyone button'))
    if (query.get('scene') === 'raid') {
      await click($('.clan'))
      await click($('.card.member .pick'))
      await tab('hero')
    }
    if (query.get('scene') === 'camp') await click($('.clan'))
    if (query.get('scene') === 'garbs' && query.has('who')) {
      await click($$('.card').find((node) => node.textContent.includes(query.get('who'))).querySelector('.pick'))
      await tab('hero')
      if (query.has('garb')) await click($$('.garb')[Number(query.get('garb')) - 1])
    }
    // Two moments too short to catch by chance.
    if (query.get('scene') === 'walk') $$('.sprite').forEach((sprite) => sprite.classList.add('walk'))
    if (query.get('scene') === 'moved') {
      const next = await handlers['tavern.state']({})
      for (const hero of Object.values(next.journal)) hero.xp = 700
      listeners['tavern.changed'](structuredClone(next))
    }
    if (query.get('scene') === 'dressed') {
      const next = await handlers['tavern.state']({})
      next.journal['a|claude|0'].xp = 905
      listeners['tavern.changed'](structuredClone(next))
    }
    if (['farewell', 'legend', 'return'].includes(query.get('scene'))) {
      const next = await handlers['tavern.state']({})
      const hero = { key: 'z', name: 'Edric', heroClass: 'knight', agent: 'claude', clan: 'web-shop', left: now, quests: 84, xp: 1140, workedMs: 9e6 }
      if (query.get('scene') === 'return') next.heroes[0].back = { at: now, left: now - 2 * 86_400_000 }
      else next.gone = [query.get('scene') === 'legend' ? { ...hero, ended: now } : hero]
      listeners['tavern.changed'](structuredClone(next))
    }
    if (['lesson', 'graduation'].includes(query.get('scene'))) {
      const next = await handlers['tavern.state']({})
      const taught = structuredClone(next)
      taught.heroes[0].mentor = { key: 'z', name: 'Edric', heroClass: 'knight', xp: 1140, title: 'knight', percent: 20 }
      listeners['tavern.changed'](taught)
      if (query.get('scene') === 'graduation') {
        next.journal[next.heroes[0].key].xp = 200
        await new Promise((done) => setTimeout(done, 6_100))
        listeners['tavern.changed'](structuredClone(next))
      }
    }
    if (query.get('scene') === 'victory') {
      world.a[0] = { ...world.a[0], state: 'done', stateStartedAt: Date.now() }
      listeners['agent.status.changed']()
      await wait()
    }
    return
  }

  const lines = []
  function fail(message) {
    lines.push(`FAIL ${message}`)
  }
  const check = (name, ok) => (ok ? lines.push(`ok ${name}`) : fail(name))
  const seen = (selector) => $(selector)?.checkVisibility() ?? false
  const seenNode = (node) => node.checkVisibility()
  const visible = () => ['.stage', '.yard', '.map', '.battle', '.shop'].filter(seen)
  const gold = () => Number($('.purse').textContent.replace(/\D/g, ''))
  const price = (name) => $$('.ware').find((node) => node.textContent.includes(name)).querySelector('.price')
  const change = async () => {
    listeners['agent.status.changed']()
    await wait()
    await wait()
  }

  try {
    const list = document.createElement('div')
    const first = document.createElement('button')
    const second = document.createElement('button')
    list.append(first, second)
    document.body.append(list)
    first.focus()
    arrange(list, [second, first])
    check('reordering keeps focus on the same control', document.activeElement === first && list.firstElementChild === second)
    list.remove()
    check('opens on the tavern only', visible().join() === '.stage')
    check('draws a card and a hero for each agent', $$('.card').length === 3 && $$('.sprite').length === 3)
    check('lists who needs you first', $$('.card')[0] === card('codex'))
    await pick('antigravity')
    check('a card selects its hero', card('antigravity').classList.contains('selected'))
    await click($$('.sprite')[0])
    check('a hero in the hall selects too', $$('.card.selected').length === 1)

    const report = () => $('.report')
    check('tells what happened while nobody was here', seen('.report') && report().textContent.includes('2 h away') && $$('.deed.help').length === 1)
    const answer = $('.deed.help .go')
    const move = async (screenX) => {
      dispatchEvent(new PointerEvent('pointermove', { screenX }))
      await wait()
    }
    await move(5)
    await move(5)
    check('a mouse at rest is nobody', stored.visit.until === undefined)
    await move(6)
    check('and goes on telling once someone is back', seen('.report') && stored.visit.until > stored.visit.from && answer === $('.deed.help .go'))
    await click(answer)
    check('leads to who is calling', calls.some(([method, params]) => method === 'workspace.open' && params.workspaceId === 'b'))
    calls.length = 0
    await click($('.report .end button'))
    await change()
    check('until it is closed', !seen('.report') && stored.visit.from === undefined)
    for (let i = 0; i < 40 && $('.doors'); i++) await wait()
    check('the doors open and leave', !$('.doors') && seen('.bg'))

    const kept = card('claude')
    await change()
    check('a refresh keeps the same buttons', kept === card('claude') && kept.isConnected)

    const strips = $$('.sprite .legs img')
    for (let i = 0; i < 100 && !strips.every((img) => img.complete); i++) await wait()
    check('loads a walking strip per hero', strips.every((img) => img.naturalWidth === img.naturalHeight * 4 * 278 / 300))
    await pick('claude')
    listeners['agent.tool.after']({ terminalId: 't1', tool: 'Bash' })
    await wait()
    check('shows what a terminal agent does', card('claude').textContent.includes('fighting bugs') && $('.sprite .bubble').textContent.length < 3 && $('.card .icon[src$="icon-swords.webp"]') !== null)
    check('says how long and where', card('codex').textContent.includes('10 min') && card('codex').textContent.includes('repo-b'))

    await click($('[data-place=map]'))
    check('switches to the map', visible().join() === '.map')
    await click($$('.pin:not(:disabled)').find((node) => node.textContent.includes('repo-b')))
    check('a region opens its battle', visible().join() === '.battle' && card('codex').classList.contains('selected'))
    check('shows a monster and four skills', !$('.fighter.foe').hidden && $$('.skill').length === 4)
    await tab('hall')
    check('remembers the map', visible().join() === '.map')
    await click($$('.pin')[0])
    check('the tavern pin goes home', visible().join() === '.stage')

    const way = (type) => card(type).querySelector('.go')
    const stand = async (workspaceId) => {
      listeners['workspace.changed']({ context: workspaceId && { workspaceId, branch: '', displayName: '', terminals: [] } })
      await wait()
    }
    check('nobody is here at first', !$('.card.here') && way('codex').textContent === 'Go')
    await stand('b')
    check('says which hero is in the open workspace', $$('.card.here').length === 1 && card('codex').classList.contains('here') && way('codex').textContent === 'Here')
    await pick('codex')
    check('and so does the hero at a glance', $('.hero-head .main-action').textContent === 'You are here')
    await stand('a')
    check('a terminal can still be reached from its workspace', card('claude').classList.contains('here') && way('claude').textContent === 'Go' && way('codex').textContent === 'Go')
    await stand(null)
    check('and nobody is here with no workspace open', !$('.card.here'))

    await pick('claude')
    await tab('hero')
    check('labels the empty slots', $$('.worn .slot small').length === 7 && $$('.worn .ghost').length === 7)
    await tab('shop')
    const before = gold()
    await click(price('Leather boots'))
    check('buys an item', gold() === before - 90)
    check('greys out what is too expensive', price('Old staff').disabled && price('Old staff').parentElement.textContent.includes('short'))
    await tab('hero')
    await click($('.worn .slot'))
    check('says when nothing fits a slot', $('.pack').textContent.includes('Nothing in the backpack fits here: Head') && !$('.pack .slot'))
    await click($$('.worn .slot')[3])
    check('offers what fits a slot', $$('.pack .slot').length === 1)
    await click($('.pack .slot'))
    const worn = () => $$('.worn .slot img:not(.ghost)')
    check('equips it', worn().length === 1)
    await click(worn()[0].parentElement)
    check('takes it off again', worn().length === 0)
    const dress = $('.everyone button')
    check('counts the idle pieces, and tells what a piece is for', $('.pack h3').textContent.includes('1 idle piece') && $('.gear').textContent.includes('each point of defense 1%'))
    await click(dress)
    check('dresses everyone at once', worn().length === 1 && $('.gear .up').textContent === '+3% XP' && dress.disabled && dress.textContent.includes('best there is'))
    const arrivals = $('.check input')
    await click(arrivals)
    check('and whoever arrives, if asked to', arrivals.checked && stored.save.guild.auto === true)
    await change()
    check('with the same buttons after a refresh', dress === $('.everyone button') && arrivals === $('.check input') && arrivals.checked)

    const rich = gold()
    world.a[0] = { ...world.a[0], state: 'done', stateStartedAt: Date.now() }
    await change()
    check('celebrates the victory', !$('.victory').hidden && $('.victory').textContent.includes('beat the'))
    await tab('hall')
    const told = (name) => click($(`[data-filter=${name}]`))
    check('the diary tells of everyone', new Set($$('.line b').map((node) => node.textContent)).size === 3)
    await told('wins')
    check('only the victories when asked', $$('.line').length === 1 && $('.line .paid') !== null)
    await told('one')
    check('or only the selected hero', new Set($$('.line b').map((node) => node.textContent)).size === 1)
    const line = $('.line')
    await change()
    check('a refresh keeps its lines', line === $('.line'))
    await told('all')
    await tab('settings')
    await tab('hall')
    await click($('[data-place=yard]'))
    check('the yard has five plots, all free', visible().join() === '.yard' && $$('.plot.free').length === 5 && seen('.work') && !seen('.hero-head'))
    await click($$('.plot')[1])
    check('and shows what it would look like', $('.change .better img').src.endsWith('work-library.webp') && $('.change img.none') !== null)
    check('no building covers a name', Math.min(...$$('.yard .label').map((node) => getComputedStyle(node).zIndex)) > Math.max(...$$('.plot').map((node) => getComputedStyle(node).zIndex)))
    check('a plot tells what it would give', $('.work').textContent.includes('Library') && $('.work').textContent.includes('+5% XP') && $('.work .price').disabled)
    const plot = $$('.plot')[1]
    await change()
    check('and stays chosen after a refresh', plot === $$('.plot')[1] && plot.classList.contains('selected'))
    await click($('[data-place=hall]'))
    await tab('settings')
    const nameBox = $('.guild-name-settings')
    const nameInput = nameBox.querySelector('input')
    const [saveName, resetName] = nameBox.querySelectorAll('button')
    nameInput.value = '  <b>Guild</b>  '
    nameInput.dispatchEvent(new Event('input', { bubbles: true }))
    await change()
    check('refresh keeps the guild name being typed', nameInput.value === '  <b>Guild</b>  ')
    await click(saveName)
    check('saves the trimmed guild name', stored.save.guild.name === '<b>Guild</b>')
    await tab('hall')
    check('shows markup as text in the hall', $('.guild-name').textContent === '<b>Guild</b>' && !$('.guild-name b'))
    await tab('settings')
    await click(resetName)
    await tab('hall')
    check('restores the default guild name', $('.guild-name').textContent === 'The Guild' && !('name' in stored.save.guild))
    await tab('settings')
    const speaker = () => $$('.page .demo').find((node) => /[🔊🔇]/u.test(node.textContent))
    await click(speaker())
    check('turns sounds on', speaker().textContent.includes('🔊') && stored.save.guild.sound === true)
    const emblemControls = $$('.emblem-editor select')
    const preview = () => $('.guild-emblem')
    emblemControls[0].value = '★'
    emblemControls[0].dispatchEvent(new Event('change', { bubbles: true }))
    await wait()
    emblemControls[1].value = '#173d50'
    emblemControls[1].dispatchEvent(new Event('change', { bubbles: true }))
    await wait()
    check('saves both emblem choices and updates the preview', stored.save.guild.emblem?.symbol === '★' && stored.save.guild.emblem?.color === '#173d50' && preview().textContent === '★' && getComputedStyle(preview()).backgroundColor === 'rgb(23, 61, 80)')
    await change()
    check('keeps the emblem choices after refresh', emblemControls[0].value === '★' && emblemControls[1].value === '#173d50')
    await tab('book')
    const workerState = await handlers['tavern.state']({})
    listeners['tavern.changed'](structuredClone(workerState))
    check('worker activity reaches the book', workerState.activity?.length > 0 && !$('.ledger-result').textContent.includes('No activity recorded'))
    check('worker waiting hero reaches the daily report', workerState.activity.some(row => row.pending === 1) && $('.ledger .sums').textContent.includes('Waiting heroes at observation'))
    const noHistory = structuredClone(workerState); delete noHistory.activity
    listeners['tavern.changed'](noHistory)
    check('ledger shows missing history', $('.ledger-result').textContent.includes('No activity recorded'))
    const absent = structuredClone(workerState)
    absent.activity = [{ ...workerState.activity[0], heroKey: '/private/path|codex|0' }]
    listeners['tavern.changed'](absent)
    check('missing agents never expose workspace paths in ledger labels', $('.ledger').textContent.includes('Agent #') && !$('.ledger').textContent.includes('/private/path'))
    const ledgerSample = await ledgerState()
    listeners['tavern.changed'](ledgerSample)
    const filters = $$('.ledger-filters select')
    check('ledger shows observed totals', $('.ledger-result').textContent.includes('Alpha') && $('.ledger-result').textContent.includes('Beta'))
    ledgerSample.heroes = ledgerSample.activity.map((row, i) => ({ ...workerState.heroes[i], key: row.heroKey, state: 'waiting', clan: { id: row.projectKey, name: row.projectName } }))
    previewActivity = ledgerSample.activity
    workerApi.panels.post('tavern.changed', { ...workerState, heroes: ledgerSample.heroes })
    check('ledger preview survives a worker refresh', $('.ledger-result').textContent.includes('Alpha') && $('.ledger-result').textContent.includes('Beta') && $('.ledger-result').textContent.includes('12 min'))
    previewActivity = undefined
    check('daily report shows distinct waiting heroes', $$('.ledger .sums b')[2].textContent === '2')
    filters[2].value = 'p1'; filters[2].dispatchEvent(new Event('change'))
    check('ledger filters projects', $('.ledger-result').textContent.includes('Alpha') && !$('.ledger-result').textContent.includes('Beta'))
    filters[1].value = 'b|codex|0'; filters[1].dispatchEvent(new Event('change'))
    check('ledger shows empty filtered state', $('.ledger-result').textContent.includes('No activity recorded'))
    filters[1].value = 'a|claude|0'; filters[1].dispatchEvent(new Event('change')); filters[1].focus()
    listeners['tavern.changed'](structuredClone(ledgerSample))
    check('ledger preserves filters and focus on refresh', filters[1].value === 'a|claude|0' && filters[2].value === 'p1' && document.activeElement === filters[1])
    const unavailable = structuredClone(ledgerSample); unavailable.activity = []
    listeners['tavern.changed'](unavailable)
    check('ledger preserves filters and focus when activity disappears', filters[1].value === 'a|claude|0' && filters[2].value === 'p1' && document.activeElement === filters[1] && $('.ledger-result').textContent.includes('No activity recorded'))
    listeners['tavern.changed'](structuredClone(ledgerSample))
    check('ledger restores filtered results when activity returns', filters[1].value === 'a|claude|0' && filters[2].value === 'p1' && $('.ledger-result').textContent.includes('Alpha') && !$('.ledger-result').textContent.includes('Beta'))
    const earlier = new Date(now); earlier.setDate(earlier.getDate() - (earlier.getDay() + 6) % 7 - 7)
    const later = new Date(earlier); later.setDate(later.getDate() + 1)
    const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const ambiguous = structuredClone(ledgerSample)
    ambiguous.activity = [
      { ...ledgerSample.activity[0], day: localDay(earlier) },
      { ...ledgerSample.activity[0], day: localDay(earlier), projectKey: 'p2', projectName: 'Beta' },
      { ...ledgerSample.activity[0], day: localDay(later), projectKey: 'p2', projectName: 'Beta' }
    ]
    filters[0].value = 'previous'; filters[0].dispatchEvent(new Event('change'))
    listeners['tavern.changed'](ambiguous)
    check('daily report warns of ambiguity on its own day', $('.ledger > section.box').textContent.includes('unknown') && !$('.ledger-result').textContent.includes('unknown'))
    filters[0].value = 'current'; filters[0].dispatchEvent(new Event('change'))
    listeners['tavern.changed'](structuredClone(ledgerSample))
    const moved = structuredClone(ledgerSample)
    moved.activity = moved.activity.map(row => ({ ...row, day: localDay(earlier) }))
    filters[0].value = 'previous'; filters[0].dispatchEvent(new Event('change'))
    moved.activity.push({ ...moved.activity[0], projectKey: 'p2', projectName: 'Beta', pending: 1 })
    listeners['tavern.changed'](moved)
    check('ledger flags ambiguous historical project moves', $('.ledger-result').textContent.includes('unknown'))
    listeners['tavern.changed'](structuredClone(ledgerSample))
    filters[0].value = 'previous'; filters[0].dispatchEvent(new Event('change'))
    check('ledger filters period', $('.ledger-result').textContent.includes('No activity recorded'))
    listeners['tavern.changed'](structuredClone(workerState))
    await tab('board')
    const trendState = structuredClone(workerState)
    const current = new Date(now); const weekday = (current.getDay() + 6) % 7
    if (weekday) {
      current.setDate(current.getDate() - weekday)
      const previous = new Date(current); previous.setDate(previous.getDate() - 7)
      const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      trendState.activity = [ { ...ledgerSample.activity[0], day: day(current) }, { ...ledgerSample.activity[0], day: day(previous), completed: 1 } ]
      listeners['tavern.changed'](trendState)
      check('weekly comparison reaches the board', $('.trends').textContent.includes('matching weekdays') && $('.trends').textContent.includes('last week'))
    } else check('weekly comparison marks unavailable history on Monday', $('.trends').textContent.includes('No matching observations'))
    check('shows missions and achievements', visible().length === 0 && $$('.goal').filter((node) => node.closest('.press + .boxes')).length === 13)
    check('folds the finished ones away', $('details .goal.done') !== null && !$('details').open)
    check('unlocks the first achievement', $('.goal.done') !== null && stored.save.guild.done.includes('first'))
    await tab('hero')
    check('pays a finished task', gold() > rich && $('.page .boxes').textContent.includes('Beat the'))
    check('the resting hero has no monster', $('.fighter.foe').hidden)

    await tab('hall')
    const go = () => $('.hero-head > .main-action')
    await pick('claude')
    await click(go())
    check('goes to the terminal', calls.some(([method, params]) => method === 'terminal.focus' && params.terminalId === 't1'))
    await pick('codex')
    await click(go())
    check('goes to the workspace of a chat', calls.some(([method, params]) => method === 'workspace.open' && params.workspaceId === 'b'))
    calls.length = 0
    await click(card('claude').querySelector('.go'))
    check('goes straight from the list, keeping the selection', calls.some(([method]) => method === 'terminal.focus') && card('codex').classList.contains('selected'))
    focusWorks = false
    await click(go())
    await change()
    check('keeps the complaint on screen', $('.notice').textContent.includes('could not show'))

    await pick('claude')
    await click($('.hero-head .pencil'))
    check('the pencil opens the name', seen('.edit') && document.activeElement === $('.edit input'))
    const field = () => $('.edit input')
    field().value = '  Sir   Reads-a-lot  '
    $('.edit select').value = 'healer'
    await click($('.edit button'))
    check('renames a hero and changes the class', card('claude').textContent.includes('Sir Reads-a-lot') && $('.hero-head').textContent.includes('Healer') && !seen('.edit'))
    await click($('.hero-head .pencil'))
    check('the original name remains accessible', field().value === 'Sir Reads-a-lot')
    const nickname = () => $$('.edit input')[1]
    nickname().value = 'Scout'
    await click($('.edit button'))
    check('the hall shows the nickname and keeps other heroes separate', card('claude').textContent.includes('Scout') && !card('codex').textContent.includes('Scout'))
    await click($('[data-place=map]'))
    check('the map shows the nickname', $$('.map .token').some((token) => token.title.includes('Scout')))
    await click($('[data-place=hall]'))
    await click($('.hero-head .pencil'))
    check('the original name remains editable beside the nickname', field().value === 'Sir Reads-a-lot' && nickname().value === 'Scout')
    nickname().value = ''
    await click($('.edit button'))
    check('removing the nickname restores the original name', card('claude').textContent.includes('Sir Reads-a-lot') && !card('claude').textContent.includes('Scout'))
    await click($('.hero-head .pencil'))
    field().value = 'half typed'
    await change()
    check('a refresh keeps what is being typed', field().value === 'half typed')
    check('shows the deeds', $('.page .boxes').textContent.includes('Tasks finished: 1'))
    await tab('settings')

    const fileInput = $('.page input[type="file"]')
    check('the import picker has a visible label in settings', fileInput?.labels[0]?.textContent === 'Guild progress file (JSON)' && seenNode(fileInput.labels[0]))
    const ptImport = importView(strings('pt-BR'), async () => {})
    document.body.append(ptImport)
    const ptPicker = ptImport.querySelector('input[type="file"]')
    check('the import picker has a Portuguese label', ptPicker.labels[0]?.textContent === 'Arquivo de progresso da guilda (JSON)')
    ptImport.remove()

    // The save adapter receives the prepared JSON directly from a fresh save click.
    const beforeExport = structuredClone(stored.save)
    stored['backup.test'] = { privateBackupSentinel: true }
    stored.visit = { privateVisitSentinel: true }
    const beforeStorage = structuredClone(stored)
    const button = (text) => $$('.page button').find((node) => node.textContent === text)
    check('settings explains the private data in an export', button('Prepare export').parentElement.textContent.includes('task names'))
    await click(button('Prepare export'))
    check('prepares before asking to save', savedExports.length === 0 && !button('Save export').hidden)
    saveOutcome = 'cancelled'
    await click(button('Save export'))
    check('reports cancellation and permits retry', button('Save export').parentElement.textContent.includes('Save cancelled') && !button('Save export').disabled)
    saveOutcome = 'failed'
    await click(button('Save export'))
    check('reports save failure and permits retry', button('Save export').parentElement.textContent.includes('Could not export') && !button('Save export').disabled)
    saveOutcome = 'saved'
    await click(button('Save export'))
    const saved = savedExports.at(-1)
    const exported = JSON.parse(saved.data)
    check('saves the complete simulated save with the Orca contract', saved.suggestedName === 'agent-tavern-guild.json' && saved.mimeType === 'application/json' && exported.format === 'agent-tavern' && exported.version === 1 && JSON.stringify(exported.save) === JSON.stringify(beforeExport))
    check('reports success and excludes private local state', button('Save export').parentElement.textContent.includes('Guild export saved') && !saved.data.includes('privateBackupSentinel') && !saved.data.includes('privateVisitSentinel'))
    check('export does not mutate storage', JSON.stringify(stored) === JSON.stringify(beforeStorage))

    const large = structuredClone(beforeExport)
    large.journal.large = { entries: [{ quest: '😀"\\'.repeat(90000), at: 1, mood: 'rest' }], seen: 1, quests: 0 }
    const chunks = portableChunks(large)
    const exportHandler = handlers['tavern.export']
    handlers['tavern.export'] = async ({ index = 0 }) => ({ id: 100, index, total: chunks.length, chunk: chunks[index] })
    await click(button('Prepare export'))
    await click(button('Save export'))
    check('saves a snapshot above 256 KiB without losing data', chunks.length > 1 && JSON.stringify(JSON.parse(savedExports.at(-1).data).save) === JSON.stringify(large))
    handlers['tavern.export'] = exportHandler

    const fallback = portableView(strings('en'), { prepare: async () => saved.data })
    document.body.append(fallback)
    await click(fallback.querySelector('button'))
    check('unsupported frames offer private JSON for manual copying', fallback.textContent.includes('Copy the private JSON') && fallback.querySelector('textarea').value === saved.data && !fallback.querySelector('textarea').hidden)
    fallback.remove()
    delete stored['backup.test']

    const erase = () => $('.danger')
    await click(erase())
    check('asks before erasing', Object.keys(stored.save.journal).length > 0)
    await click(erase())
    for (let i = 0; i < 20 && gold() !== 100; i++) await wait()
    check('erasing returns the emblem preview to its default', preview().textContent === '⚔' && emblemControls[1].value === '#572c30')
    check('erases all progress', gold() === 100 && !card('claude').textContent.includes('Sir Reads-a-lot') && $('.hero-head').textContent.includes('lv 1'))
    await tab('settings')
    const copy = () => $$('.goal').find((row) => row.textContent.includes('Before erasing'))
    check('keeps a safety copy', copy() !== undefined)
    // Let earlier banners finish, so that any shown from here on is new.
    for (let i = 0; i < 1_000 && !$('.victory').hidden; i++) await wait()
    // A state from before the restore may arrive while it is still being made.
    const stale = await handlers['tavern.state']({})
    const restore = handlers['tavern.restore']
    handlers['tavern.restore'] = async (input) => {
      listeners['tavern.changed'](structuredClone(stale))
      return restore(input)
    }
    await click(copy().querySelector('button'))
    await click(copy().querySelector('button'))
    for (let i = 0; i < 20 && !card('claude').textContent.includes('Sir Reads-a-lot'); i++) await wait()
    check('restores the emblem choices', preview().textContent === '★' && emblemControls[0].value === '★' && emblemControls[1].value === '#173d50')
    check('brings the progress back', card('claude').textContent.includes('Sir Reads-a-lot'))
    check('without announcing old victories', $('.victory').hidden)
    await tab('hall')

    for (const id of Object.keys(world)) world[id] = []
    await change()
    check('says the tavern is empty', $('.notice').textContent.includes('empty') && !$$('.card').length && !$$('.sprite').length)
    await click($('.news .demo'))
    check('plays a demo', $$('.card').length === 3)
    await pick('claude')
    check('the demo heroes have a diary', $('.diary').textContent.includes('set out'))
    await tab('hero')
    check('the demo heroes fight', !$('.fighter.foe').hidden)
    const garb = (n) => $$('.garb')[n - 1]
    const wardrobe = () => $('.garbs').parentElement.textContent
    const wears = (n) => garb(n).classList.contains('on') && $$('.garb.on').length === 1 && $('.card.selected .portrait').getAttribute('src').endsWith(`mage${n > 1 ? `-${n}` : ''}.webp`)
    check('an outfit still to come is only a shadow', garb(1).classList.contains('on') && garb(2).disabled && garb(3).disabled && garb(3).textContent.includes('🔒 level 10'))
    await pick('antigravity')
    check('finer clothes come with the level', wears(2) && garb(3).disabled && wardrobe().includes('change by themselves'))
    await Promise.all($$('.garb img').map((img) => img.decode()))
    const bodies = $$('.garb img').map((img) => img.getBoundingClientRect().height / img.naturalHeight)
    check('and the body keeps its size under them', Math.max(...bodies) - Math.min(...bodies) < .003)
    await click(garb(3))
    await click(garb(1))
    check('an earlier outfit can be put on again', wears(1) && wardrobe().includes('your choice'))
    await click(garb(2))
    check('and left for the finest', wears(2) && wardrobe().includes('change by themselves'))
    await pick('claude')
    await tab('hall')
    await click($('[data-place=yard]'))
    await click($$('.plot')[0])
    check('a forge has a bench', seen('.bench') && $('.todo').textContent === '1 to forge' && $$('.recipe').filter(seenNode).length === 3 && seen('.sealed'))
    const boots = $$('.recipe')[1].querySelector('.price')
    boots.dispatchEvent(new MouseEvent('click', { detail: 2 }))
    await wait()
    check('the second half of a double click melts nothing', boots.textContent === 'Forge')
    await click(boots)
    check('three equal pieces make a better one', $('.victory').textContent.includes('Steel boots forged!') && $('.victory').textContent.includes('+5% XP') && boots.disabled && boots.textContent === '2 missing' && !seen('.todo'))
    await click($$('.plot')[1])
    check('the bench stays with the forge', !seen('.bench') && seen('.work'))
    await click($('[data-place=hall]'))
    await tab('shop')
    await click(price('Iron sword'))
    check('the demo shop spends demo gold', gold() === 380)
    check('the shop does not sell what the smith makes', $$('.ware').length === 10 && $('.shop').textContent.includes('each point of defense'))
    await click($('[data-section=relics]'))
    check('lists the relics apart', $$('.ware').length === 6)
    await click($('[data-section=decor]'))
    await click(price('Red rug'))
    check('a decoration appears in the hall', gold() === 180 && $('.stage .decor.rug') !== null)
    check('and is bought only once', price('Red rug').disabled)

    // The shop alone, with gold to spare and an answer that comes late.
    const orders = []
    const counter = shopView(strings('en'), { buy: (id) => orders.push(id) })
    const purse = { gold: 9000, owned: {}, equipped: {}, log: [] }
    counter.render(purse)
    document.body.append(counter.root)
    const buys = (name) => [...counter.root.querySelectorAll('.ware')].find((node) => node.textContent.includes(name)).querySelector('.price')
    const press = (name, detail = 1) => buys(name).dispatchEvent(new MouseEvent('click', { detail }))
    for (const [section, name, id] of [['gear', 'Iron sword', 'sword'], ['gear', 'Health potion', 'hp'], ['relics', 'Oath blade', 'oathblade']]) {
      counter.root.querySelector(`[data-section=${section}]`).click()
      orders.length = 0
      for (const detail of [1, 2]) press(name, detail)
      check(`asks before a second ${id}`, orders.join() === id && buys(name).textContent === 'Buy another?')
    }
    counter.root.querySelector('[data-section=pets]').click()
    orders.length = 0
    for (const detail of [1, 2, 3]) press('Wolf pup', detail)
    check('a double click buys one pet', orders.join() === 'wolf' && buys('Wolf pup').textContent === 'Buy another?')
    counter.render({ ...purse, gold: 8000, owned: { wolf: 1 } })
    check('the question goes away with the purchase', buys('Wolf pup').textContent.includes('1000'))
    press('Wolf pup')
    check('asks before a pet the guild has', orders.length === 1 && buys('Wolf pup').textContent === 'Buy another?')
    press('Wolf pup')
    check('and buys it on a yes', orders.join() === 'wolf,wolf')
    counter.root.remove()

    // A legend from before projects were noted.
    const picked = []
    const wall = galleryView(strings('en'), 'en', { settle: (...choice) => picked.push(choice.join()) })
    const lost = { key: 'k', name: 'Hugo', heroClass: 'mage', agent: 'grok', left: 1, ended: 1, quests: 2, xp: 44, workedMs: 9e6 }
    const origins = [{ id: 'p1', name: 'docs' }, { id: 'p2', name: 'web-shop' }]
    document.body.append(wall.root)
    wall.render([lost], {}, purse, now, origins)
    wall.show('k')
    const part = (selector) => wall.root.querySelector(selector)
    part('.origin .demo').click()
    part('.origin .main-action').click()
    check('no project is chosen by accident', !picked.length && !part('.origin select').hidden)
    part('.origin select').value = 'p2'
    wall.render([lost], {}, purse, now, origins)
    check('a choice under way survives a refresh', part('.origin select').value === 'p2' && !part('.origin select').hidden)
    part('.origin .main-action').click()
    check('the project of an old legend can be chosen', picked.join() === 'k,p2')
    wall.render([{ ...lost, clan: 'web-shop', chosen: true }], {}, purse, now, origins)
    check('and changed later', part('.origin .demo').textContent === 'Change project')
    wall.render([{ ...lost, clan: 'web-shop' }], {}, purse, now, origins)
    check('unless Orca itself told it', part('.origin').hidden)
    wall.root.remove()

    // A long night: six winners, two farewells and a new legend.
    const keeper = reportView(strings('en'), {})
    const winner = (n) => ({ hero: { key: `h${n}`, name: `Hero ${n}`, heroClass: 'mage', workspaceId: 'w', workspace: 'w', state: 'done' }, loots: [{ at: now, hero: `h${n}`, monster: 'slime', gold: 1 }] })
    const trip = (kind, name) => ({ kind, hero: { key: name, name, heroClass: 'mage', quests: 1 } })
    keeper.render(
      { calls: [], built: [], returns: [], others: 0, wins: 6, gold: 6, winners: [1, 2, 3, 4, 5, 6].map(winner), trips: [trip('legend', 'Edric'), trip('away', 'Kael'), trip('guest', 'Nerys')] },
      { from: now - 9e6, until: now }, {}, new Map(), now, null
    )
    check('a new legend is told before the victories', keeper.root.querySelector('.deed').textContent.includes('Edric is now a legend'))
    check('and only heroes of the list are counted as being there', keeper.root.querySelector('.end').textContent.includes('+2 in the list'))

    await tab('hall')
    check('a new chronicle is announced, and its hero crowned', seen('.chronicle-note') && $$('.sprite.crowned').length === 1 && $('.sprite.crowned').title.includes('hero of the week'))
    await click($('.chronicle-note .main-action'))
    check('which opens it on the board', seen('.paper') && $('.paper h3').textContent === 'Edric is now a legend' && $('.paper .totals').textContent.includes('212') && $$('.paper .week div').length === 7)
    await click($('.press button.deed'))
    check('and puts it back on the shelf', !seen('.paper') && $('.press').textContent.includes('This week, so far'))
    await tab('hall')
    check('once read it is not announced again', !seen('.chronicle-note'))
    await click($('[data-place=legends]'))
    check('the hall of legends hangs who is gone for good', $$('.fame .portrait-of').length === 2 && $('.fame').textContent.includes('Edric') && $('.fame .frame.gold') !== null && !seen('.hero-head'))
    check('and lists who may return, and who only passed by', $$('.deed.away').filter(seenNode).length === 1 && $('.gallery').textContent.includes('Nerys passed by'))
    const hung = $('.portrait-of')
    await click(hung)
    check('a portrait tells its story', seen('.story') && $('.story').textContent.includes('Edric, Bane of Giants') && $('.story').textContent.includes('Forge Titan'))
    await click($('button.deed.away'))
    check('and so does whoever is on the road', $('.story').textContent.includes('Kael') && hung === $('.portrait-of'))
    await click($('.story .pencil'))
    check('until it is closed again', !seen('.story'))
    await click($('[data-place=hall]'))
    await pick('claude')
    check('an apprentice shows who teaches it', seen('.mentor') && $('.mentor').textContent.includes('Edric, Bane of Giants') && $('.mentor').textContent.includes('200 XP to graduate'))
    await click($('.mentor'))
    check('which leads to the story of the legend', visible().length === 0 && seen('.story') && $('.story').textContent.includes('1 learning') && $('.fame .teaches').textContent === 'teaches 1')
    await click($('.story .pencil'))
    await click($('[data-place=hall]'))
    await pick('codex')
    check('others have no mentor', !seen('.mentor'))

    await click($('.news .demo'))
    check('leaves the demo', !$$('.card').length && !$('.decor'))

    crowd()
    await change()
    await tab('hall')
    const names = $$('.card b').map((node) => node.textContent)
    check('names nobody twice', names.length === 12 && new Set(names).size === 12)
    const shownCards = () => $$('.card').filter((node) => node.checkVisibility()).length
    check('folds a long rest', shownCards() === 7)
    await click($('.group.rest'))
    check('and unfolds it', shownCards() === 12)
    await change()
    check('and it stays unfolded', shownCards() === 12)

    // Keep fixture timestamps and rendered wait durations on the same clock.
    const realNow = Date.now
    let clanNow = now + 59_999
    Date.now = () => clanNow
    for (const id of Object.keys(world)) delete world[id]
    clans(43)
    await change()
    check('says how many are left out', $('.notice').textContent.includes('3 more workspaces') && $('.notice').textContent.includes('None'))
    for (const id of Object.keys(world)) delete world[id]
    clans(30)
    await change()
    const calls_ = () => $$('.card.call')
    check('a crowd puts the calls first, longest wait on top', calls_().length === 3 && $$('.cards > *')[1] === calls_()[0] && calls_()[0].textContent.includes('53 min') && calls_()[2].textContent.includes('2 min'))
    check('and marks how urgent each is', calls_().map((node) => /urgent-(\d)/.exec(node.className)[1]).join() === '3,2,1')
    const rows = () => $$('.clan')
    const pick_ = () => click($('.face.help'))
    check('gathers the rest in clans, folded', rows().length === 3 && rows()[0].textContent.includes('Clan Mobile App') && !$('.card.member'))
    await click(rows()[0])
    check('a clan opens on its first members', $$('.card.member').length === 8 && $('.card.member').textContent.includes('leader'))
    const row = rows()[0]
    await change()
    check('and stays open, with the same buttons', row === rows()[0] && $$('.card.member').length === 8)
    await click($('.camped'))
    check('shows the whole camp when asked', $$('.card.member').length > 8 && !$('.camped'))
    await click(rows()[0])
    check('and folds again', !$('.card.member'))
    calls.length = 0
    await click(calls_()[0].querySelector('.go'))
    check('answers the most urgent call', calls.some(([method, params]) => method === 'terminal.focus' && params.terminalId === 'clan-term3'))
    check('counts those outside', $$('.sprite').length === 12 && $('.more').textContent.includes('+18'))
    check('the leaders in the hall carry their crest', $$('.sprite.leader + .tag .crest:not([hidden])').length === 3)
    const layer = (node) => Number(getComputedStyle(node).zIndex)
    const over = (tags, sprites) => Math.min(...$$(tags).map(layer)) > Math.max(...$$(sprites).map(layer))
    check('no hero covers the name of a caller', over('.sprite.help + .tag', '.sprite'))
    check('other names give way to callers only', over('.world > .tag', '.sprite:not(.help)') && over('.sprite.help', '.sprite:not(.help, .selected) + .tag'))
    check('names stay under their heroes', $$('.sprite').every((node) => node.style.left === node.nextElementSibling.style.left && node.style.top === node.nextElementSibling.style.top))
    await click($('[data-place=map]'))
    const tokens = $$('.token').length
    check('the map shows camps, not everyone', tokens >= 6 && tokens <= 12 && $$('.pin .number').filter(seenNode).length === 3)
    const lit = $$('.pin').find((node) => node.textContent.includes('53 min · signal lit'))
    check('a call lights a signal on the map', lit?.textContent.includes('Agent Tavern'))
    clanNow += 1
    await change()
    await click($('[data-place=hall]'))
    check('calls remain ordered across a minute', calls_().length === 3 && calls_()[0].textContent.includes('54 min') && calls_()[1].textContent.includes('13 min') && calls_()[2].textContent.includes('3 min'))
    await click($('[data-place=map]'))
    check('the signal advances across a minute', $$('.pin').some((node) => node.textContent.includes('54 min · signal lit') && node.textContent.includes('Agent Tavern')))
    Date.now = realNow
    await click(lit)
    check('which leads to the caller', visible().join() === '.battle' && $('.hero-head').textContent.includes('review-ui'))
    await tab('hall')
    await click($('[data-place=hall]'))
    await tab('hero')
    await tab('hall')
    await click(rows()[0])
    await click($('.card.member .pick'))
    await tab('hero')
    check('a large clan raids together', $('.battle .banner').textContent.includes('heroes of Clan Mobile App') && $$('.mate').filter(seenNode).length === 5 && $('.fighter.foe').classList.contains('boss'))
    await pick_()
    check('a hero who calls is not on the raid', !$$('.mate').some(seenNode))
    check('keeps the faces few', $$('.face').length <= 16 && $('.face.selected') !== null)
    await tab('hall')
  } catch (error) {
    fail(`${error.message} after ${lines.at(-1)}`)
  }
  for (const error of errors) fail(error)

  const report = document.createElement('pre')
  report.id = 'report'
  report.textContent = lines.join('\n')
  document.body.append(report)
}
