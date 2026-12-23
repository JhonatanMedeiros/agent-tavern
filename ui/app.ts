import { strings } from './i18n.ts'
import {
  type Hero,
  type Journal,
  type TavernState,
  type Mood,
  XP_PER_LEVEL,
  cast,
  hash,
  level,
  moodOf,
  record
} from './model.ts'

const MAX_SPRITES = 12
const WANDER_MS = 4_000
const WALK_MS = 2_400

// Floor spots as percentages of the hall picture.
const SPOTS: Record<Mood, [number, number][]> = {
  adventure: [[68, 50], [55, 56], [38, 62], [52, 72], [64, 66], [46, 52]],
  help: [[31, 70], [45, 84], [60, 80], [27, 60], [52, 90], [70, 74]],
  rest: [[76, 84], [22, 66], [72, 66], [40, 50], [62, 90], [82, 70]]
}

const demoHeroes = (): Hero[] => {
  const now = Date.now()
  const hero = (n: number, title: string, agent: string, state: Hero['state'], activity: Hero['activity']): Hero => ({
    key: `demo-${n}`,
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

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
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
  app.append(stage, side)
  root.append(app)

  const views = new Map<string, View>()
  let agents: Hero[] = []
  let truncated = false
  let journal: Journal = {}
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
    const heroes = cast(keyed.map((h) => h.key))
    if (!selected || !heroes.has(selected)) selected = keyed[0]?.key ?? null

    for (const [key, v] of views) {
      if (!onStage.has(key)) {
        v.sprite.remove()
        views.delete(key)
      }
    }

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
        el('span', 'quest', agent.task?.title ?? agent.title ?? t.unnamed),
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
    truncated = failed = false
    render()
    if (!demo) void refresh()
  }

  orca.plugin.on('tavern.changed', show)
  setInterval(() => {
    step++
    if (agents.some((agent) => agent.state === 'working')) render()
  }, WANDER_MS)
  await refresh()
}
