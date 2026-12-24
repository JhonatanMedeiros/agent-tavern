// Runs inside the browser for tools/e2e.mjs: a pretend Orca, the real worker, then the real panel.
import activate from './src/worker.js'
import { mount } from './ui/app.js'

const query = new URLSearchParams(location.search)

// A narrow sidebar: the same page again inside a frame of that width.
if (query.has('narrow')) {
  const frame = document.createElement('iframe')
  frame.style.cssText = `width:${query.get('narrow')}px;height:1300px;border:0`
  frame.src = `index.html?tab=${query.get('tab')}&lang=${query.get('lang') ?? 'en'}`
  document.body.replaceChildren(frame)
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
  const stored = {}
  // For a picture of the furnished hall; the worker reads it as progress from an older version.
  if (query.get('scene') === 'decor') {
    const decor = ['rug', 'plant', 'trophy', 'suit', 'aquarium', 'dog']
    stored.guild = { gold: 100, owned: {}, equipped: {}, log: [], decor }
  }
  const calls = []
  const handlers = {}
  const listeners = {}
  let focusWorks = true

  await activate({
    host: {
      async call(method, params) {
        calls.push([method, params])
        if (method === 'workspace.list') {
          const workspaces = Object.keys(world).map((id) => ({ id, name: `repo-${id}`, status: { state: 'working' } }))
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
    panels: { handle: (name, handler) => (handlers[name] = handler), post: (name, data) => listeners[name]?.(structuredClone(data)) },
    commands: { register: () => {} },
    log: (message) => fail(message)
  })

  window.orca = {
    locale: query.get('lang') ?? 'en',
    plugin: {
      request: async (name, input) => structuredClone(await handlers[name](input)),
      on: (name, handler) => (listeners[name] = handler)
    }
  }
  const errors = []
  addEventListener('error', (event) => errors.push(event.message))
  addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)))
  await mount(document.getElementById('app'))

  const $ = (selector) => document.querySelector(selector)
  const $$ = (selector) => [...document.querySelectorAll(selector)]
  const wait = () => new Promise((done) => setTimeout(done, 50))
  const click = async (node) => {
    node.click()
    await wait()
  }
  const tab = (name) => click($(`[data-tab=${name}]`))

  if (!query.has('run')) {
    if (query.get('tab')) await tab(query.get('tab'))
    // Two moments too short to catch by chance.
    if (query.get('scene') === 'walk') $$('.sprite').forEach((sprite) => sprite.classList.add('walk'))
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
  const visible = () => ['.stage', '.map', '.battle', '.main > .bag'].filter((selector) => !$(selector).hidden)
  const sheet = () => $$('.main > .bag')[2]
  const card = (type) => $$('.card').find((node) => node.textContent.includes(`· ${type} ·`))
  const gold = () => Number($('.purse').textContent.replace(/\D/g, ''))
  const price = (name) => $$('.ware').find((node) => node.textContent.includes(name)).querySelector('.price')
  const change = async () => {
    listeners['agent.status.changed']()
    await wait()
    await wait()
  }

  try {
    check('opens on the tavern only', visible().join() === '.stage')
    check('draws a card and a hero for each agent', $$('.card').length === 3 && $$('.sprite').length === 3)
    check('lists who needs you first', $$('.card')[0] === card('codex'))
    await click(card('antigravity'))
    check('a card selects its hero', card('antigravity').classList.contains('selected'))
    await click($$('.sprite')[0])
    check('a hero in the hall selects too', $$('.card.selected').length === 1)

    const kept = card('claude')
    await change()
    check('a refresh keeps the same buttons', kept === card('claude') && kept.isConnected)

    const strips = $$('.sprite .legs img')
    for (let i = 0; i < 100 && !strips.every((img) => img.complete); i++) await wait()
    check('loads a walking strip per hero', strips.every((img) => img.naturalWidth === img.naturalHeight * 4 * 249 / 300))
    await click(card('claude'))
    listeners['agent.tool.after']({ terminalId: 't1', tool: 'Bash' })
    await wait()
    check('shows what a terminal agent does', card('claude').textContent.includes('fighting bugs'))

    await tab('map')
    check('switches to the map', visible().join() === '.map')
    await click($$('.pin:not(:disabled)').find((node) => node.textContent.includes('repo-b')))
    check('a region opens its battle', visible().join() === '.battle' && card('codex').classList.contains('selected'))
    check('shows a monster and four skills', !$('.fighter.foe').hidden && $$('.skill').length === 4)
    await tab('map')
    await click($$('.pin')[0])
    check('the tavern pin goes home', visible().join() === '.stage')

    await click(card('claude'))
    await tab('bag')
    const before = gold()
    await click(price('Leather boots'))
    check('buys an item', gold() === before - 90 && $$('.bag .box')[1].querySelectorAll('.slot').length === 1)
    check('greys out what is too expensive', price('Old staff').disabled)
    await click($$('.bag .box')[1].querySelector('.slot'))
    check('equips it', $$('.bag .box')[0].querySelectorAll('.slot img').length === 1)
    await click($$('.bag .box')[0].querySelector('.slot:not(:disabled)'))
    check('takes it off again', $$('.bag .box')[0].querySelectorAll('.slot img').length === 0)

    const rich = gold()
    world.a[0] = { ...world.a[0], state: 'done', stateStartedAt: Date.now() }
    await change()
    check('celebrates the victory', !$('.victory').hidden && $('.victory').textContent.includes('beat the'))
    const speaker = () => $$('nav .tab').at(-1)
    await click(speaker())
    check('turns sounds on', speaker().textContent === '🔊' && stored.save.guild.sound === true)
    await tab('board')
    check('shows missions and achievements', visible().length === 0 && $$('.goal').length === 13)
    check('folds the finished ones away', $('details .goal.done') !== null && !$('details').open)
    check('unlocks the first achievement', $('.goal.done') !== null && stored.save.guild.done.includes('first'))
    await tab('battle')
    check('pays a finished task', gold() > rich && $('.battle .diary').textContent.includes('Beat the'))
    check('the resting hero has no monster', $('.fighter.foe').hidden)

    await tab('hall')
    const go = () => $$('.side > button.demo')[0]
    await click(card('claude'))
    await click(go())
    check('goes to the terminal', calls.some(([method, params]) => method === 'terminal.focus' && params.terminalId === 't1'))
    await click(card('codex'))
    await click(go())
    check('goes to the workspace of a chat', calls.some(([method, params]) => method === 'workspace.open' && params.workspaceId === 'b'))
    focusWorks = false
    await click(go())
    await change()
    check('keeps the complaint on screen', $('.notice').textContent.includes('could not show'))

    await click(card('claude'))
    await tab('hero')
    const field = () => sheet().querySelector('input')
    field().value = '  Sir   Reads-a-lot  '
    sheet().querySelector('select').value = 'healer'
    await click(sheet().querySelector('form button'))
    check('renames a hero and changes the class', card('claude').textContent.includes('Sir Reads-a-lot') && card('claude').textContent.includes('Healer'))
    field().value = 'half typed'
    await change()
    check('a refresh keeps what is being typed', field().value === 'half typed')
    check('shows the deeds', sheet().textContent.includes('Tasks finished: 1'))

    const erase = () => sheet().querySelector('.danger')
    await click(erase())
    check('asks before erasing', Object.keys(stored.save.journal).length > 0)
    await click(erase())
    for (let i = 0; i < 20 && gold() !== 100; i++) await wait()
    check('erases all progress', gold() === 100 && !card('claude').textContent.includes('Sir Reads-a-lot') && card('claude').textContent.includes('lv 1'))
    await tab('hero')
    const copy = () => [...sheet().querySelectorAll('.goal')].find((row) => row.textContent.includes('Before erasing'))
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
    check('brings the progress back', card('claude').textContent.includes('Sir Reads-a-lot'))
    check('without announcing old victories', $('.victory').hidden)
    await tab('hall')

    for (const id of Object.keys(world)) world[id] = []
    await change()
    check('says the tavern is empty', $('.notice').textContent.includes('empty') && !$$('.card').length && !$$('.sprite').length)
    await click($$('.side > button.demo')[1])
    check('plays a demo', $$('.card').length === 3)
    await click(card('claude'))
    check('the demo heroes have a diary', $('.side .diary').textContent.includes('Set out'))
    await tab('battle')
    check('the demo heroes fight', !$('.fighter.foe').hidden)
    await tab('bag')
    await click(price('Iron sword'))
    check('the demo shop spends demo gold', gold() === 380)
    await click($('[data-section=relics]'))
    check('lists the relics apart', $$('.ware').length === 6)
    await click($('[data-section=decor]'))
    await click(price('Red rug'))
    check('a decoration appears in the hall', gold() === 180 && $('.stage .decor.rug') !== null)
    check('and is bought only once', price('Red rug').disabled)
    await click($$('.side > button.demo')[1])
    check('leaves the demo', !$$('.card').length && !$('.decor'))
  } catch (error) {
    fail(`${error.message} after ${lines.at(-1)}`)
  }
  for (const error of errors) fail(error)

  const report = document.createElement('pre')
  report.id = 'report'
  report.textContent = lines.join('\n')
  document.body.append(report)
}
