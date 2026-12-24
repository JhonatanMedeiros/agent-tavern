import { bagView } from './bag.ts'
import { battleView } from './battle.ts'
import { el } from './dom.ts'
import { strings } from './i18n.ts'
import { mapView } from './map.ts'
import { assign, guildLevel } from './world.ts'
import { type Guild, buy, equip, newGuild, unequip } from './rpg.ts'
import { SPOTS } from './spots.ts'
import {
  type Hero,
  type Journal,
  type TavernState,
  type Mood,
  XP_PER_LEVEL,
  hash,
  level,
  moodOf,
  record
} from './model.ts'

const MAX_SPRITES = 12
const WANDER_MS = 4_000
const WALK_MS = 2_400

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

type View = { sprite: HTMLButtonElement; img: HTMLImageElement; bubble: HTMLElement; tag: HTMLElement; walking?: number }

export async function mount(root: HTMLElement) {
  const t = strings(orca.locale)
  const app = el('div', 'app')
  const stage = el('div', 'stage')
  const background = el('img', 'bg')
  background.src = '../assets/tavern.webp'
  background.alt = ''
  stage.append(background)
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
  const battle = battleView(t, orca.locale.toLowerCase().startsWith('pt'))
  const bag = bagView(t, {
    buy: (item) => void trade(() => orca.plugin.request('tavern.buy', { item }), (g) => buy(g, item)),
    equip: (item) =>
      void trade(
        () => orca.plugin.request('tavern.equip', { key: selected!, item }),
        (g) => equip(g, selected!, item, agents.map((agent) => agent.key))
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
  const views_ = { hall: stage, map: map.root, battle: battle.root, bag: bag.root }
  const tabButtons = (Object.keys(views_) as Tab[]).map((name) => {
    const button = el('button', 'tab', t.tabs[name])
    button.onclick = () => {
      tab = name
      render()
    }
    button.dataset.tab = name
    return button
  })
  nav.append(...tabButtons, purse)
  main.append(nav, stage, map.root, battle.root, bag.root)
  // Until the first answer arrives only the hall shows.
  map.root.hidden = battle.root.hidden = bag.root.hidden = goButton.hidden = diary.hidden = true
  app.append(main, side)
  root.append(app)

  const views = new Map<string, View>()
  let agents: Hero[] = []
  let truncated = false
  let journal: Journal = {}
  let guild: Guild = newGuild()
  let demo = false
  let failed = false
  let selected: string | null = null
  let step = 0

  function view(key: string): View {
    let v = views.get(key)
    if (v) return v
    const sprite = el('button', 'sprite')
    const bubble = el('span', 'bubble')
    const img = el('img')
    img.alt = ''
    const tag = el('span', 'tag')
    sprite.append(bubble, img, tag)
    sprite.onclick = () => {
      selected = key
      render()
    }
    stage.append(sprite)
    v = { sprite, img, bubble, tag }
    views.set(key, v)
    return v
  }

  function move(v: View, key: string, mood: Mood, slot: number) {
    const spots = SPOTS[mood]
    // Working heroes wander; the others stay where you can find them.
    const [x, y] = spots[(slot + (mood === 'adventure' ? step : 0)) % spots.length]!
    const jitter = slot >= spots.length ? (hash(key) % 7) - 3 : 0
    const left = `${x + jitter}%`
    const top = `${y}%`
    const { style, classList } = v.sprite
    if (style.left === left && style.top === top) return
    if (style.left) {
      classList.toggle('flip', x + jitter > parseFloat(style.left))
      classList.add('walk')
      clearTimeout(v.walking)
      v.walking = window.setTimeout(() => classList.remove('walk'), WALK_MS)
    }
    style.left = left
    style.top = top
    style.zIndex = String(y)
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

    const places = assign(agents.map((agent) => agent.workspaceId), guildLevel(journal))
    const slots: Record<Mood, number> = { adventure: 0, help: 0, rest: 0 }
    const focused = document.activeElement?.getAttribute('data-key')
    cards.replaceChildren()
    for (const { key, agent } of keyed) {
      const hero = heroes.get(key)!
      const mood = moodOf(agent.state)
      const src = `../assets/${hero.heroClass}.webp`
      if (onStage.has(key)) {
      const v = view(key)
      if (v.img.getAttribute('src') !== src) v.img.src = src
      v.sprite.setAttribute('aria-label', `${hero.name}: ${t.mood[mood]}`)
      v.sprite.classList.toggle('selected', key === selected)
      v.bubble.textContent = agent.activity ? t.activity[agent.activity] : t.bubble[mood]
      v.bubble.classList.toggle('alert', mood === 'help')
      v.tag.textContent = hero.name
      move(v, key, mood, slots[mood]++)
      }

      const progress = level(journal[key]?.quests ?? 0)
      const card = el('button', key === selected ? 'card selected' : 'card')
      card.dataset.key = key
      card.onclick = () => {
        selected = key
        render()
      }
      const face = el('span', 'face')
      const faceImg = el('img')
      faceImg.src = src
      faceImg.alt = ''
      face.append(faceImg)
      const info = el('span', 'info')
      const head = el('span', 'head')
      head.append(el('b', '', hero.name), el('span', `mood ${mood}`, t.mood[mood]))
      const bar = el('span', 'bar')
      const fill = el('i')
      fill.style.width = `${(progress.xp / XP_PER_LEVEL) * 100}%`
      bar.append(fill)
      info.append(
        head,
        el('span', 'dim', `${t.classes[hero.heroClass]} · ${agent.agent ?? '?'} · ${t.level} ${progress.level}`),
        el('span', 'quest', agent.task?.title ?? agent.title ?? t.questIn(t.regions[places.get(agent.workspaceId)!])),
        el('span', 'dim quest', agent.activity ? `${agent.workspace} · ${t.activity[agent.activity]}` : agent.workspace),
        bar
      )
      card.append(face, info)
      cards.append(card)
      if (focused === key) card.focus()
    }

    const chosen = keyed.find((h) => h.key === selected)?.agent
    goButton.hidden = demo || !chosen
    goButton.textContent = chosen?.terminalId ? t.go : t.goWorkspace
    notice.textContent = failed ? t.error : !keyed.length ? t.empty : truncated ? t.truncated : ''
    notice.hidden = !notice.textContent
    demoButton.textContent = demo ? t.leaveDemo : t.demo
    demoButton.hidden = !demo && keyed.length > 0

    for (const [name, node] of Object.entries(views_)) node.hidden = name !== tab
    for (const button of tabButtons) button.classList.toggle('selected', button.dataset.tab === tab)
    purse.textContent = `🪙 ${guild.gold}`
    const who = selected ? heroes.get(selected) : undefined
    // Drawn even when hidden, so heroes are already on their way when the map opens.
    map.render(agents, heroes, places, journal)
    if (tab === 'battle') battle.render(chosen, who, journal, guild, chosen && places.get(chosen.workspaceId))
    if (tab === 'bag') {
      const hero = who && selected ? { key: selected, name: who.name, quests: journal[selected]?.quests ?? 0 } : null
      bag.render(guild, hero, agents.map((agent) => agent.key))
    }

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
    if (demo) return
    agents = state.heroes
    journal = state.journal
    guild = state.guild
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

  goButton.onclick = async () => {
    const key = selected
    if (!key) return
    const result = await orca.plugin.request('tavern.focus', { key }).catch(() => ({ focused: false }))
    notice.textContent = result.focused ? '' : t.goFailed
    notice.hidden = result.focused
  }

  demoButton.onclick = () => {
    demo = !demo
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
    if (tab !== 'bag' && agents.some((agent) => agent.state === 'working')) render()
  }, WANDER_MS)
  await refresh()
}
