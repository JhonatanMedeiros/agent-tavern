import type { Backup } from '../src/store.ts'
import { gearView, shopView } from './bag.ts'
import { boardView } from './board.ts'
import { battleView } from './battle.ts'
import { type Pose, el, paint, walker, wear } from './dom.ts'
import { headView } from './head.ts'
import { strings } from './i18n.ts'
import { play } from './sound.ts'
import { newHall, newPrizes, newWins, victoryView } from './victory.ts'
import { mapView } from './map.ts'
import { sheetView } from './sheet.ts'
import { assign, guildLevel, hallArt } from './world.ts'
import { type DecorId, type Guild, DECOR_IDS, buy, equip, furnish, isDecor, newGuild, reclass, unequip } from './rpg.ts'
import { DECOR_SPOTS, seat } from './spots.ts'
import {
  type Hero,
  type Journal,
  type TavernState,
  type Mood,
  level,
  moodOf,
  record,
  xpOf
} from './model.ts'

const MAX_SPRITES = 12
const WANDER_MS = 4_000
// Those who need you come first, then the busy ones.
const MOODS: Mood[] = ['help', 'adventure', 'rest']
// More heroes at rest than this and they start folded away.
const MAX_RESTING = 3
const POSES: Record<Mood, Pose | null> = { help: 'help', adventure: null, rest: 'sleep' }
const SIGNS: Record<Mood, string> = { adventure: '⚔', help: '!', rest: '🌙' }

const demoHeroes = (): Hero[] => {
  const now = Date.now()
  const looks = [['Lyra', 'ranger'], ['Borin', 'smith'], ['Theo', 'mage']] as const
  const hero = (n: number, title: string, agent: string, state: Hero['state'], activity: Hero['activity']): Hero => ({
    key: `demo-${n}`,
    session: `demo-${n}`,
    name: looks[n - 1]![0],
    heroClass: looks[n - 1]![1],
    terminalId: null,
    workspaceId: 'demo',
    workspace: 'demo',
    title,
    agent,
    state,
    activity,
    stateStartedAt: now
  })
  return [
    hero(1, 'Fix the login', 'claude', 'working', 'forge'),
    hero(2, 'Review migrations', 'codex', 'waiting', null),
    hero(3, 'Update the README', 'antigravity', 'done', null)
  ]
}

type View = { sprite: HTMLButtonElement; body: ReturnType<typeof walker>; bubble: HTMLElement; tag: HTMLElement }

export async function mount(root: HTMLElement) {
  const t = strings(orca.locale)
  const app = el('div', 'app')
  const stage = el('div', 'stage')
  const background = el('img', 'bg')
  background.alt = ''
  // Everything in the hall is placed on the picture, so a narrow panel can zoom into both at once.
  const world = el('div', 'world')
  world.append(background)
  stage.append(world)
  const more = el('span', 'more')
  stage.append(more)
  const side = el('div', 'side')
  const cards = el('div', 'cards')
  side.append(cards)
  const notice = el('p', 'notice')
  notice.setAttribute('role', 'status')
  const demoButton = el('button', 'demo')
  const news = el('div', 'news')
  news.append(notice, demoButton)
  const diaryBox = el('div', 'box diary')
  const diaryTitle = el('h3')
  const diary = el('div', 'lines')
  diaryBox.append(diaryTitle, diary)
  const main = el('div', 'main')
  const nav = el('nav')
  const purse = el('span', 'purse')
  type Tab = keyof typeof t.tabs | 'settings'
  type Place = keyof typeof t.places
  let tab: Tab = 'hall'
  let place: Place = 'hall'
  let editing = false
  // One column: the list is a page of its own, and a line in it opens the hero.
  const stacked = matchMedia('(max-width: 765px)')
  const portuguese = orca.locale.toLowerCase().startsWith('pt')
  const battle = battleView(t, portuguese)
  const shop = shopView(t, {
    buy: (item) =>
      void trade(
        () => orca.plugin.request('tavern.buy', { item }),
        (g) => (isDecor(item) ? furnish(g, item) : buy(g, item))
      )
  })
  const gear = gearView(t, {
    equip: (item) =>
      void trade(
        () => orca.plugin.request('tavern.equip', { key: selected!, item }),
        (g) => equip(g, selected!, item, agents.map((agent) => agent.key), agents.find((agent) => agent.key === selected)?.heroClass)
      ),
    unequip: (slot) =>
      void trade(() => orca.plugin.request('tavern.unequip', { key: selected!, slot }), (g) => unequip(g, selected!, slot)),
    shop: () => open('shop')
  })
  const head = headView(t, {
    go: () => void go(selected),
    edit: () => {
      editing = tab !== 'hero' || !editing
      tab = 'hero'
      render()
      if (editing) sheet.focus()
    }
  })
  const map = mapView(t, {
    visit: (key) => {
      selected = key
      open('hero')
    },
    home: () => {
      place = 'hall'
      open('hall')
    }
  })
  const board = boardView(t)
  const sheet = sheetView(t, orca.locale, {
    save: async (name, heroClass) => {
      const key = selected!
      editing = false
      if (demo) {
        agents = agents.map((agent) => (agent.key === key ? { ...agent, name, heroClass } : agent))
        guild = reclass(guild, key, heroClass)
        render()
        return
      }
      await orca.plugin.request('tavern.hero', { key, name, heroClass }).catch(() => ({ done: false }))
      await refresh()
    },
    reset: () => void swap(() => orca.plugin.request('tavern.reset', {})),
    restore: (slot) => void swap(() => orca.plugin.request('tavern.restore', { slot }))
  })
  const places_ = { hall: stage, map: map.root }
  const placeButtons = (Object.keys(places_) as Place[]).map((name) => {
    const button = el('button', '', t.places[name])
    button.dataset.place = name
    button.onclick = () => {
      place = name
      render()
    }
    return button
  })
  const switcher = el('div', 'switcher')
  switcher.append(...placeButtons)
  const scene = el('div', 'place')
  scene.append(stage, map.root, switcher)
  // Changes the hero of the page where the list does not fit beside it.
  const strip = el('div', 'strip')
  const heroPage = el('div', 'page')
  const heroBoxes = el('div', 'boxes')
  heroBoxes.append(gear.gear, gear.pack, battle.skills, battle.wins, sheet.deeds, sheet.history)
  heroPage.append(sheet.form, battle.scene, heroBoxes)
  const settings = el('div', 'page')
  const pages: Record<Tab, HTMLElement> = { hall: scene, hero: heroPage, shop: shop.root, board: board.root, settings }
  function open(name: Tab) {
    tab = name
    editing = false
    render()
  }
  const tabButton = (name: Tab, symbol: string, words: string) => {
    const button = el('button', 'tab')
    button.append(paint(el('span', 'symbol'), symbol), el('span', 'words', words))
    button.title = words
    button.setAttribute('aria-label', words)
    button.onclick = () => open(name)
    button.dataset.tab = name
    return button
  }
  const tabButtons = (Object.keys(t.tabs) as (keyof typeof t.tabs)[]).map((name) => {
    const [symbol, ...words] = t.tabs[name].split(' ')
    return tabButton(name, symbol!, words.join(' '))
  })
  const cog = tabButton('settings', '⚙', t.settings)
  cog.classList.add('cog')
  const soundButton = el('button', 'demo')
  soundButton.onclick = () => {
    const on = !guild.sound
    guild = { ...guild, sound: on }
    if (on) play('coin')
    render()
    if (!demo) void orca.plugin.request('tavern.sound', { on }).catch(() => refresh())
  }
  const victory = victoryView(t, (win) => {
    if (guild.sound) play('kind' in win || win.level ? 'level' : 'victory')
  })
  const soundBox = el('div', 'box')
  soundBox.append(el('h3', '', t.sound), soundButton)
  settings.append(soundBox, sheet.guildBoxes)
  nav.append(...tabButtons, purse, cog)
  tabButtons.push(cog)
  main.append(nav, victory.root, news, strip, scene, head.root, diaryBox, heroPage, shop.root, board.root, settings)
  // Until the first answer arrives only the hall shows.
  for (const node of [map.root, head.root, diaryBox, heroPage, shop.root, board.root, settings, strip, news]) node.hidden = true
  app.append(main, side)
  root.append(app)

  const views = new Map<string, View>()
  // Kept from one drawing to the next: a button replaced under the pointer loses its click.
  const cardViews = new Map<string, ReturnType<typeof newCard>>()
  // Orca could not show a hero; the message leaves by itself.
  let complaint = false
  let forget: number | undefined
  let agents: Hero[] = []
  let truncated = false
  let journal: Journal = {}
  let guild: Guild = newGuild()
  let demo = false
  let loaded = false
  let swapping = false
  let backups: Backup[] = []
  let failed = false
  let selected: string | null = null
  let step = 0

  function view(key: string): View {
    let v = views.get(key)
    if (v) return v
    const sprite = el('button', 'sprite')
    const bubble = el('span', 'bubble')
    const tag = el('span', 'tag')
    sprite.append(bubble, tag)
    const body = walker(sprite)
    sprite.onclick = () => {
      selected = key
      render()
    }
    world.append(sprite)
    v = { sprite, body, bubble, tag }
    views.set(key, v)
    return v
  }

  function newCard(key: string) {
    const card = el('div', 'card')
    card.dataset.key = key
    const pick = el('button', 'pick')
    pick.onclick = () => {
      selected = key
      if (stacked.matches) open('hero')
      else render()
    }
    const img = el('img', 'portrait')
    img.alt = ''
    const info = el('span', 'info')
    const top = el('span', 'head')
    const name = el('b')
    const mood = el('span')
    top.append(name, mood)
    const quest = el('span', 'quest')
    const where = el('span', 'dim quest')
    info.append(top, quest, where)
    pick.append(img, info)
    const goButton = el('button', 'demo go', t.goShort)
    goButton.onclick = () => void go(key)
    card.append(pick, goButton)
    const face = el('button', 'face')
    const small = el('img')
    small.alt = ''
    face.append(small)
    face.onclick = () => {
      selected = key
      render()
    }
    return { card, pick, img, name, mood, quest, where, goButton, face, small }
  }

  // Null until someone folds or unfolds it.
  let restFolded: boolean | null = null
  const group = (mood: Mood) => {
    const title = el(mood === 'rest' ? 'button' : 'div', `group ${mood}`)
    const count = el('span', 'number')
    const arrow = el('span', 'arrow')
    title.append(el('b', '', t.groups[mood]), count, arrow)
    return { title, count, arrow }
  }
  const groups = { help: group('help'), adventure: group('adventure'), rest: group('rest') }
  groups.rest.title.onclick = () => {
    restFolded = groups.rest.title.getAttribute('aria-expanded') === 'true'
    render()
  }

  /** What a hero is on, and where. Many agents report no title; the workspace then says the most. */
  function questOf(agent: Hero, places: ReturnType<typeof assign>): [quest: string, where: string] {
    const title = agent.task?.title ?? agent.title
    if (title) return [title, agent.workspace]
    const resting = moodOf(agent.state) === 'rest'
    return [agent.workspace, resting ? t.noTask : t.questIn(t.regions[places.get(agent.workspaceId)!])]
  }

  /** Puts these in order, moving only what is out of place, which keeps focus and clicks. */
  function arrange(parent: HTMLElement, nodes: HTMLElement[]) {
    for (const [index, node] of nodes.entries()) {
      if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] ?? null)
    }
    while (parent.children.length > nodes.length) parent.lastElementChild!.remove()
  }

  const decorations = new Map<DecorId, HTMLImageElement>()
  function decorate() {
    for (const id of DECOR_IDS) {
      const placed = decorations.get(id)
      if (!guild.decor?.includes(id)) {
        placed?.remove()
        decorations.delete(id)
      } else if (!placed) {
        const [x, y, width] = DECOR_SPOTS[id]
        const img = el('img', `decor ${id}`)
        img.src = `../assets/decor-${id}.webp`
        img.alt = ''
        Object.assign(img.style, { left: `${x}%`, top: `${y}%`, width: `${width}%` })
        // Heroes pass in front or behind by where their feet are; all walk over the rug.
        img.style.zIndex = id === 'rug' ? '0' : String(Math.round(y))
        decorations.set(id, img)
        world.append(img)
      }
    }
  }

  function render() {
    const now = Date.now()
    const keyed = agents
      .map((agent) => ({ key: agent.key, agent }))
      .sort((a, b) => MOODS.indexOf(moodOf(a.agent.state)) - MOODS.indexOf(moodOf(b.agent.state)))
    const onStage = new Set(keyed.slice(0, MAX_SPRITES).map((h) => h.key))
    const heroes = new Map(keyed.map((h) => [h.key, h.agent]))
    if (!selected || !heroes.has(selected)) selected = keyed[0]?.key ?? null

    for (const [key, v] of views) {
      if (!onStage.has(key)) {
        v.sprite.remove()
        views.delete(key)
      }
    }

    const top = guildLevel(journal)
    // Nothing is known of the guild before the first answer, and the wrong hall would flash by.
    if (loaded || demo) wear(background, hallArt(top, new Date(now).getHours()))
    decorate()
    const places = assign(agents.map((agent) => agent.workspaceId), top)
    const spots = seat(keyed.slice(0, MAX_SPRITES).map((h) => moodOf(h.agent.state)), step)
    for (const [key, v] of cardViews) {
      if (!heroes.has(key)) {
        v.card.remove()
        v.face.remove()
        cardViews.delete(key)
      }
    }
    const resting = keyed.filter((h) => moodOf(h.agent.state) === 'rest').length
    const folded = restFolded ?? resting > MAX_RESTING
    const lines: HTMLElement[] = []
    const faces: HTMLElement[] = []
    for (const [index, { key, agent }] of keyed.entries()) {
      const mood = moodOf(agent.state)
      const src = `../assets/${agent.heroClass}.webp`
      if (onStage.has(key)) {
        const v = view(key)
        v.body.dress(agent.heroClass, POSES[mood], guild.equipped[key]?.pet)
        v.sprite.setAttribute('aria-label', `${agent.name}: ${t.mood[mood]}`)
        v.sprite.classList.toggle('selected', key === selected)
        v.sprite.classList.toggle('help', mood === 'help')
        v.sprite.classList.toggle('rest', mood === 'rest')
        // A sign, not a sentence: in a full hall sentences cover each other.
        paint(v.bubble, agent.activity ? t.activity[agent.activity].split(' ')[0]! : SIGNS[mood])
        v.sprite.title = `${agent.name} · ${agent.activity ? t.activity[agent.activity] : t.mood[mood]}`
        v.bubble.classList.toggle('alert', mood === 'help')
        v.tag.textContent = agent.name
        const [x, y] = spots[index]!
        v.body.go(x, y)
        v.sprite.style.zIndex = String(Math.round(y))
      }

      let c = cardViews.get(key)
      if (!c) cardViews.set(key, (c = newCard(key)))
      const chosen = key === selected
      c.card.className = `card ${mood}${chosen ? ' selected' : ''}`
      c.pick.setAttribute('aria-pressed', String(chosen))
      for (const img of [c.img, c.small]) wear(img, src)
      c.name.textContent = agent.name
      c.mood.className = `mood ${mood}`
      paint(c.mood, `${agent.activity ? `${t.activity[agent.activity]} · ` : ''}${t.time(now - agent.stateStartedAt)}`)
      const [quest, where] = questOf(agent, places)
      c.quest.textContent = quest
      c.where.textContent = `${where} · ${agent.agent ?? '?'}`
      c.pick.title = `${c.quest.textContent}\n${c.where.textContent}`
      c.goButton.hidden = demo
      c.goButton.title = agent.terminalId ? t.go : t.goWorkspace
      c.goButton.setAttribute('aria-label', `${c.goButton.title}: ${agent.name}`)
      c.face.className = `face ${mood}${chosen ? ' selected' : ''}`
      c.face.title = agent.name
      c.face.setAttribute('aria-label', `${agent.name}: ${t.mood[mood]}`)
      c.face.setAttribute('aria-pressed', String(chosen))
      const { title } = groups[mood]
      if (!lines.includes(title)) lines.push(title)
      lines.push(c.card)
      faces.push(c.face)
      // Whoever is selected stays in sight.
      c.card.hidden = mood === 'rest' && folded && !chosen
    }
    for (const mood of MOODS) {
      groups[mood].count.textContent = String(keyed.filter((h) => moodOf(h.agent.state) === mood).length)
    }
    groups.rest.title.setAttribute('aria-expanded', String(!folded))
    groups.rest.arrow.textContent = folded ? '▸' : '▾'
    arrange(cards, lines)
    arrange(strip, faces)
    more.textContent = keyed.length > MAX_SPRITES ? t.offStage(keyed.length - MAX_SPRITES) : ''
    more.hidden = !more.textContent

    const chosen = keyed.find((h) => h.key === selected)?.agent
    notice.textContent = complaint ? t.goFailed : failed ? t.error : !keyed.length && loaded ? t.empty : truncated ? t.truncated : ''
    notice.hidden = !notice.textContent
    demoButton.textContent = demo ? t.leaveDemo : t.demo
    demoButton.hidden = !demo && keyed.length > 0
    news.hidden = notice.hidden && demoButton.hidden

    app.dataset.tab = tab
    side.hidden = !keyed.length
    for (const [name, node] of Object.entries(pages)) node.hidden = name !== tab
    for (const [name, node] of Object.entries(places_)) node.hidden = name !== place
    for (const button of placeButtons) button.setAttribute('aria-pressed', String(button.dataset.place === place))
    strip.hidden = tab !== 'hero' || keyed.length < 2
    head.root.hidden = !chosen || (tab !== 'hall' && tab !== 'hero')
    head.render(chosen, chosen ? questOf(chosen, places) : ['', ''], journal, demo, now)
    sheet.form.hidden = !chosen || !editing
    for (const button of tabButtons) {
      const here = button.dataset.tab === tab
      button.classList.toggle('selected', here)
      if (here) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
    paint(purse, `🪙 ${guild.gold}`)
    soundButton.textContent = guild.sound ? `🔊 ${t.soundOff}` : `🔇 ${t.soundOn}`
    const who = selected ? heroes.get(selected) : undefined
    // Drawn even when hidden, so heroes are already on their way when the map opens.
    map.render(agents, heroes, places, journal, guild)
    if (tab === 'hero') {
      battle.render(chosen, who, journal, guild, chosen && places.get(chosen.workspaceId))
      const hero =
        who && selected ? { key: selected, name: who.name, xp: xpOf(journal[selected]), heroClass: who.heroClass } : null
      gear.render(guild, hero, agents.map((agent) => agent.key))
    }
    if (tab === 'shop') shop.render(guild)
    if (tab === 'board') board.render(guild, journal)
    if (tab === 'hero' || tab === 'settings') sheet.render(who ?? null, journal, guild, demo, backups)

    diaryBox.hidden = !selected || tab !== 'hall'
    if (selected) {
      diaryTitle.textContent = t.diary(heroes.get(selected)!.name)
      const entries = journal[selected]?.entries.slice(-8).reverse() ?? []
      diary.replaceChildren(
        ...(entries.length
          ? entries.map((entry) => {
              const time = new Date(entry.at).toLocaleTimeString(orca.locale, { hour: '2-digit', minute: '2-digit' })
              return el('p', '', `${time} · ${t.entry[entry.mood](entry.quest ?? t.unnamed)}`)
            })
          : [el('p', 'dim', t.noDiary)])
      )
    }
  }

  function show(state: TavernState) {
    // While progress is being replaced, what arrives may still be the old one.
    if (demo || swapping) return
    // The first state is history, not news.
    if (loaded) {
      victory.push([...newWins({ guild, journal }, state, portuguese), ...newPrizes(guild, state.guild), ...newHall(journal, state.journal)])
      const calls = state.heroes.some((hero) => {
        const before = agents.find((other) => other.key === hero.key)
        return moodOf(hero.state) === 'help' && (!before || moodOf(before.state) !== 'help')
      })
      if (calls && state.guild.sound) play('help')
    }
    loaded = true
    agents = state.heroes
    journal = state.journal
    guild = state.guild
    backups = state.backups ?? []
    truncated = state.truncated
    failed = false
    render()
  }

  async function refresh() {
    try {
      show(await orca.plugin.request('tavern.state', {}))
    } catch (error) {
      console.error('agent-tavern refresh failed', error)
      failed = true
      render()
    }
  }

  // The worker owns the real guild; the demo plays with a throwaway one.
  async function trade(real: () => Promise<{ done: boolean }>, pretend: (g: Guild) => Guild | null) {
    if (demo) {
      guild = pretend(guild) ?? guild
      render()
      return
    }
    const { done } = await real().catch(() => ({ done: false }))
    if (!done) await refresh()
  }

  // Progress replaced as a whole is not news to announce.
  async function swap(request: () => Promise<unknown>) {
    swapping = true
    await request().catch(() => {})
    swapping = false
    loaded = false
    await refresh()
  }

  async function go(key: string | null) {
    if (!key) return
    const result = await orca.plugin.request('tavern.focus', { key }).catch(() => ({ focused: false }))
    complaint = !result.focused
    render()
    if (complaint) {
      clearTimeout(forget)
      forget = window.setTimeout(() => {
        complaint = false
        render()
      }, 6_000)
    }
  }

  demoButton.onclick = () => {
    demo = !demo
    editing = false
    restFolded = null
    // The next real state is where we left off, not a list of fresh victories.
    loaded = false
    selected = null
    agents = demo ? demoHeroes() : []
    journal = demo ? record({}, agents, Date.now()).journal : {}
    guild = demo ? { ...newGuild(), gold: 500 } : newGuild()
    truncated = failed = false
    render()
    if (!demo) void refresh()
  }

  orca.plugin.on('tavern.changed', show)
  setInterval(() => {
    step++
    // Also moves the clocks on, for those waiting as well.
    if (agents.length) render()
  }, WANDER_MS)
  await refresh()
}
