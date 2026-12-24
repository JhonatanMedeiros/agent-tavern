import type { Backup } from '../src/store.ts'
import { bagView } from './bag.ts'
import { boardView } from './board.ts'
import { battleView } from './battle.ts'
import { el, walker } from './dom.ts'
import { strings } from './i18n.ts'
import { play } from './sound.ts'
import { newPrizes, newWins, victoryView } from './victory.ts'
import { mapView } from './map.ts'
import { sheetView } from './sheet.ts'
import { assign, guildLevel } from './world.ts'
import { type DecorId, type Guild, DECOR_IDS, buy, equip, furnish, isDecor, newGuild, reclass, unequip } from './rpg.ts'
import { DECOR_SPOTS, SPOTS } from './spots.ts'
import {
  type Hero,
  type Journal,
  type TavernState,
  type Mood,
  XP_PER_LEVEL,
  hash,
  level,
  moodOf,
  record,
  xpOf
} from './model.ts'

const MAX_SPRITES = 12
const WANDER_MS = 4_000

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
  background.src = '../assets/tavern.webp'
  background.alt = ''
  // Everything in the hall is placed on the picture, so a narrow panel can zoom into both at once.
  const world = el('div', 'world')
  world.append(background)
  stage.append(world)
  const side = el('div', 'side')
  const cards = el('div', 'cards')
  const notice = el('p', 'notice')
  const diaryTitle = el('b', 'diary-title')
  const diary = el('div', 'diary')
  const demoButton = el('button', 'demo')
  const goButton = el('button', 'demo', t.go)
  goButton.hidden = true
  side.append(el('b', '', `⚔ ${t.guild}`), notice, cards, goButton, diaryTitle, diary, demoButton)
  const main = el('div', 'main')
  const nav = el('nav')
  const purse = el('span', 'purse')
  type Tab = keyof typeof t.tabs
  let tab: Tab = 'hall'
  const portuguese = orca.locale.toLowerCase().startsWith('pt')
  const battle = battleView(t, portuguese)
  const bag = bagView(t, {
    buy: (item) =>
      void trade(
        () => orca.plugin.request('tavern.buy', { item }),
        (g) => (isDecor(item) ? furnish(g, item) : buy(g, item))
      ),
    equip: (item) =>
      void trade(
        () => orca.plugin.request('tavern.equip', { key: selected!, item }),
        (g) => equip(g, selected!, item, agents.map((agent) => agent.key), agents.find((agent) => agent.key === selected)?.heroClass)
      ),
    unequip: (slot) =>
      void trade(() => orca.plugin.request('tavern.unequip', { key: selected!, slot }), (g) => unequip(g, selected!, slot))
  })
  const map = mapView(t, {
    visit: (key) => {
      selected = key
      tab = 'battle'
      render()
    },
    home: () => {
      tab = 'hall'
      render()
    }
  })
  const board = boardView(t)
  const sheet = sheetView(t, orca.locale, {
    save: async (name, heroClass) => {
      const key = selected!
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
  const views_ = { hall: stage, map: map.root, battle: battle.root, bag: bag.root, board: board.root, hero: sheet.root }
  const tabButtons = (Object.keys(views_) as Tab[]).map((name) => {
    const button = el('button', 'tab')
    // The label is "icon words"; a narrow panel keeps only the icon.
    const [symbol, ...words] = t.tabs[name].split(' ')
    button.append(el('span', '', symbol), el('span', 'words', ` ${words.join(' ')}`))
    button.title = words.join(' ')
    button.setAttribute('aria-label', button.title)
    button.onclick = () => {
      tab = name
      render()
    }
    button.dataset.tab = name
    return button
  })
  const soundButton = el('button', 'tab')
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
  nav.append(...tabButtons, purse, soundButton)
  main.append(nav, victory.root, stage, map.root, battle.root, bag.root, board.root, sheet.root)
  // Until the first answer arrives only the hall shows.
  map.root.hidden = battle.root.hidden = bag.root.hidden = board.root.hidden = sheet.root.hidden = goButton.hidden = diary.hidden = true
  app.append(main, side)
  root.append(app)

  const views = new Map<string, View>()
  // Kept from one drawing to the next: a button replaced under the pointer loses its click.
  const cardViews = new Map<string, ReturnType<typeof newCard>>()
  // The hero Orca could not show; the message leaves with the selection.
  let complaint: string | null = null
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
    const card = el('button', 'card')
    card.dataset.key = key
    card.onclick = () => {
      selected = key
      render()
    }
    const face = el('span', 'face')
    const img = el('img')
    img.alt = ''
    face.append(img)
    const info = el('span', 'info')
    const head = el('span', 'head')
    const name = el('b')
    const mood = el('span')
    head.append(name, mood)
    const what = el('span', 'dim')
    const quest = el('span', 'quest')
    const where = el('span', 'dim quest')
    const bar = el('span', 'bar')
    const fill = el('i')
    bar.append(fill)
    info.append(head, what, quest, where, bar)
    card.append(face, info)
    return { card, img, name, mood, what, quest, where, fill }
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

  function move(v: View, key: string, mood: Mood, slot: number) {
    const spots = SPOTS[mood]
    // Working heroes wander; the others stay where you can find them.
    const [x, y] = spots[(slot + (mood === 'adventure' ? step : 0)) % spots.length]!
    const jitter = slot >= spots.length ? (hash(key) % 7) - 3 : 0
    v.body.go(x + jitter, y)
    v.sprite.style.zIndex = String(y)
  }

  function render() {
    // Those who need you come first, then the busy ones.
    const rank = { help: 0, adventure: 1, rest: 2 }
    const keyed = agents
      .map((agent) => ({ key: agent.key, agent }))
      .sort((a, b) => rank[moodOf(a.agent.state)] - rank[moodOf(b.agent.state)])
    const onStage = new Set(keyed.slice(0, MAX_SPRITES).map((h) => h.key))
    const heroes = new Map(keyed.map((h) => [h.key, h.agent]))
    if (!selected || !heroes.has(selected)) selected = keyed[0]?.key ?? null

    for (const [key, v] of views) {
      if (!onStage.has(key)) {
        v.sprite.remove()
        views.delete(key)
      }
    }

    decorate()
    const places = assign(agents.map((agent) => agent.workspaceId), guildLevel(journal))
    const slots: Record<Mood, number> = { adventure: 0, help: 0, rest: 0 }
    for (const [key, v] of cardViews) {
      if (!heroes.has(key)) {
        v.card.remove()
        cardViews.delete(key)
      }
    }
    for (const [index, { key, agent }] of keyed.entries()) {
      const mood = moodOf(agent.state)
      const src = `../assets/${agent.heroClass}.webp`
      if (onStage.has(key)) {
        const v = view(key)
        v.body.dress(agent.heroClass)
        v.sprite.setAttribute('aria-label', `${agent.name}: ${t.mood[mood]}`)
        v.sprite.classList.toggle('selected', key === selected)
        v.sprite.classList.toggle('help', mood === 'help')
        v.bubble.textContent = agent.activity ? t.activity[agent.activity] : t.bubble[mood]
        v.bubble.classList.toggle('alert', mood === 'help')
        v.tag.textContent = agent.name
        move(v, key, mood, slots[mood]++)
      }

      const progress = level(xpOf(journal[key]))
      let c = cardViews.get(key)
      if (!c) cardViews.set(key, (c = newCard(key)))
      c.card.className = key === selected ? 'card selected' : 'card'
      if (c.img.getAttribute('src') !== src) c.img.src = src
      c.name.textContent = agent.name
      c.mood.className = `mood ${mood}`
      c.mood.textContent = t.mood[mood]
      c.what.textContent = `${t.classes[agent.heroClass]} · ${agent.agent ?? '?'} · ${t.level} ${progress.level}`
      c.quest.textContent = agent.task?.title ?? agent.title ?? t.questIn(t.regions[places.get(agent.workspaceId)!])
      c.where.textContent = agent.activity ? `${agent.workspace} · ${t.activity[agent.activity]}` : agent.workspace
      c.fill.style.width = `${(progress.xp / XP_PER_LEVEL) * 100}%`
      // Moved only when out of place, which keeps focus and clicks.
      if (cards.children[index] !== c.card) cards.insertBefore(c.card, cards.children[index] ?? null)
    }

    const chosen = keyed.find((h) => h.key === selected)?.agent
    goButton.hidden = demo || !chosen
    goButton.textContent = chosen?.terminalId ? t.go : t.goWorkspace
    notice.textContent = complaint && complaint === selected ? t.goFailed : failed ? t.error : !keyed.length ? t.empty : truncated ? t.truncated : ''
    notice.hidden = !notice.textContent
    demoButton.textContent = demo ? t.leaveDemo : t.demo
    demoButton.hidden = !demo && keyed.length > 0

    for (const [name, node] of Object.entries(views_)) node.hidden = name !== tab
    for (const button of tabButtons) button.classList.toggle('selected', button.dataset.tab === tab)
    purse.textContent = `🪙 ${guild.gold}`
    soundButton.textContent = guild.sound ? '🔊' : '🔇'
    soundButton.setAttribute('aria-label', guild.sound ? t.soundOff : t.soundOn)
    soundButton.title = soundButton.getAttribute('aria-label')!
    const who = selected ? heroes.get(selected) : undefined
    // Drawn even when hidden, so heroes are already on their way when the map opens.
    map.render(agents, heroes, places, journal)
    if (tab === 'battle') battle.render(chosen, who, journal, guild, chosen && places.get(chosen.workspaceId))
    if (tab === 'bag') {
      const hero =
        who && selected ? { key: selected, name: who.name, xp: xpOf(journal[selected]), heroClass: who.heroClass } : null
      bag.render(guild, hero, agents.map((agent) => agent.key))
    }

    if (tab === 'board') board.render(guild, journal)
    if (tab === 'hero') sheet.render(who ?? null, journal, guild, demo, backups)

    diaryTitle.hidden = diary.hidden = !selected
    if (selected) {
      diaryTitle.textContent = `📜 ${t.diary(heroes.get(selected)!.name)}`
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
      victory.push([...newWins({ guild, journal }, state, portuguese), ...newPrizes(guild, state.guild)])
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

  goButton.onclick = async () => {
    const key = selected
    if (!key) return
    const result = await orca.plugin.request('tavern.focus', { key }).catch(() => ({ focused: false }))
    complaint = result.focused ? null : key
    render()
    if (complaint) {
      setTimeout(() => {
        complaint = null
        render()
      }, 6_000)
    }
  }

  demoButton.onclick = () => {
    demo = !demo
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
    if (tab !== 'bag' && tab !== 'board' && tab !== 'hero' && agents.some((agent) => agent.state === 'working')) render()
  }, WANDER_MS)
  await refresh()
}
