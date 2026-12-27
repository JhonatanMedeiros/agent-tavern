import { companionStage } from './companions.ts'
import { answerEvent } from './events.ts'
import { ledgerView } from './ledger.ts'
import type { ActivityRow } from './task-history.ts'
import { renameGuild, MAX_GUILD_NAME } from './guild-name.ts'
import { emblemView, setEmblem } from './emblem.ts'
import type { ExportAdapter } from './portable.ts'
import type { Backup } from '../src/store.ts'
import { gearView, shopView } from './bag.ts'
import { boardView } from './board.ts'
import { battleView } from './battle.ts'
import { outfit, smith, wearersOf } from './gear.ts'
import { type Pose, arrange, el, heroArt, paint, walker, wear } from './dom.ts'
import { galleryView } from './gallery.ts'
import { type Edition, type Week, crowned, unread, weekOf } from './chronicle.ts'
import { noteView, pressView } from './press.ts'
import type { WeeklyActivityRow } from './weekly-activity.ts'
import { putOn } from './garb.ts'
import { headView, wayTo } from './head.ts'
import { strings } from './i18n.ts'
import { onboardingView, welcomeEligible } from './onboarding.ts'
import { diaryView, reportView } from './keeper.ts'
import { type Visit, absence, reportOf } from './report.ts'
import { type Gone, newTrips } from './legends.ts'
import { play } from './sound.ts'
import { newForgings, newGarbs, newHall, newLessons, newPrizes, newReturns, newWins, newWorks, victoryView } from './victory.ts'
import { wardrobeView } from './wardrobe.ts'
import { mapView } from './map.ts'
import { build } from './works.ts'
import { yardView } from './yard.ts'
import { sheetView } from './sheet.ts'
import { importView } from './import.ts'
import { clanLine, crestView } from './camp.ts'
import { type Clan, byNeed, byRank, callNames, clanOf, clansOf, crowded, placeOf, raidOf, regionsOf, urgency } from './clans.ts'
import { guildLevel, hallArt } from './world.ts'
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
// In a crowded guild: lines of an open clan, and faces above the hero's page.
const MAX_MEMBERS = 8
const MAX_FACES = 16
const URGENCY = { 1: '🕯️', 2: '🔥', 3: '🚨' }
const WANDER_MS = 4_000
const DOORS_MS = 800
// How often a screen in use says that someone is there.
const PRESENT_MS = 60_000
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
    clan: { id: 'demo', name: 'demo' },
    title,
    agent,
    state,
    activity,
    stateStartedAt: now
  })
  return [
    { ...hero(1, 'Fix the login', 'claude', 'working', 'forge'), mentor: { key: 'demo-4', name: 'Edric', heroClass: 'knight', xp: 1140, title: 'giants', percent: 20 } },
    hero(2, 'Review migrations', 'codex', 'waiting', null),
    hero(3, 'Update the README', 'antigravity', 'done', null)
  ]
}

/** Those who came before them, for the walls of the demo. */
function demoPast(now: number) {
  const DAY = 24 * 60 * 60_000
  const past = [
    { key: 'demo-4', name: 'Edric', heroClass: 'knight', agent: 'claude', clan: 'web-shop', place: 'web-shop · checkout', since: now - 50 * DAY, left: now - DAY, ended: now - DAY, quests: 84, xp: 1140, workedMs: 31 * 60 * 60_000, school: { learning: 1, graduated: 0, some: [{ key: 'demo-1', name: 'Lyra', heroClass: 'ranger', xp: 0, place: 'demo' }] } },
    { key: 'demo-5', name: 'Mira', heroClass: 'healer', agent: 'codex', clan: 'payments', place: 'payments · refunds', since: now - 20 * DAY, left: now - 3 * DAY, ended: now - 2 * DAY, quests: 31, xp: 560, workedMs: 4 * 60 * 60_000 },
    { key: 'demo-6', name: 'Kael', heroClass: 'ranger', agent: 'claude', clan: 'docs', place: 'docs', since: now - 9 * DAY, left: now - DAY / 4, quests: 12, xp: 240, workedMs: 33 * 60_000 },
    { key: 'demo-7', name: 'Nerys', heroClass: 'rogue', agent: 'grok', clan: 'docs', place: 'docs', since: now - DAY, left: now - DAY / 2, quests: 1, xp: 4, workedMs: 60_000 }
  ] satisfies Gone[]
  const careers: Guild['careers'] = {
    'demo-4': { gold: 4200, bosses: 9, dragons: 2, workedMs: 31 * 60 * 60_000, best: { at: now - 5 * DAY, monster: 'golem', region: 'mine', boss: true, workedMs: 112 * 60_000, quest: 'Payments API' } }
  }
  // Last week as it was told, starting on a Monday.
  const start = weekOf(now - 7 * DAY)
  const edition: Edition = {
    n: 3, start, wins: 212, workedMs: 38 * 60 * 60_000, gold: 9840, days: [28, 47, 61, 39, 33, 4, 0],
    hero: { key: 'demo-3', name: 'Theo', heroClass: 'mage', garb: 2, wins: 41, workedMs: 9 * 60 * 60_000, xp: 520, levels: 5 },
    best: { at: start + DAY, monster: 'golem', region: 'mine', boss: true, workedMs: 112 * 60_000, quest: 'Payments API', name: 'Theo', heroClass: 'mage' },
    legends: [{ name: 'Edric', heroClass: 'knight', at: start + 3 * DAY, clan: 'web-shop', quests: 84, xp: 1140 }],
    graduates: [], works: [], arrived: { count: 2, names: ['Lyra', 'Borin'] }, left: { count: 1, names: ['Kael'] }
  }
  // Lyra has just arrived; the others are past the levels of the finer outfits.
  const veteran = (quests: number, xp: number) => ({ entries: [], quests, seen: now, xp })
  const deeds: Journal = { 'demo-2': veteran(71, 1040), 'demo-3': veteran(44, 640) }
  const week: Week = { start: weekOf(now), told: now, wins: 18, workedMs: 3 * 60 * 60_000, gold: 610, days: [18, 0, 0, 0, 0, 0, 0], heroes: {} }
  return { gone: past, deeds, careers, week, editions: [edition] }
}

type View = { sprite: HTMLButtonElement; tag: HTMLElement; body: ReturnType<typeof walker>; bubble: HTMLElement; name: HTMLElement; crest: ReturnType<typeof crestView> }

export async function mount(root: HTMLElement, exportAdapter: ExportAdapter) {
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
  // Shut until the first answer arrives, in place of an empty frame.
  const doors = el('div', 'doors')
  doors.append(el('i', 'leaf'), el('i', 'leaf'), el('span', 'sign', t.opening))
  stage.append(doors)
  background.hidden = true
  let shut = true
  function openDoors() {
    if (!shut) return
    shut = false
    doors.classList.add('open')
    setTimeout(() => doors.remove(), DOORS_MS)
  }
  const side = el('div', 'side')
  const cards = el('div', 'cards')
  side.append(cards)
  const notice = el('p', 'notice')
  notice.setAttribute('role', 'status')
  const demoButton = el('button', 'demo')
  const news = el('div', 'news')
  news.append(notice, demoButton)
  const diary = diaryView(t, orca.locale, () => render())
  const report = reportView(t, {
    go: (key) => void go(key),
    close: () => {
      visit = { seen: Date.now() }
      render()
      void orca.plugin.request('tavern.visit', { close: true }).catch(() => {})
    }
  })
  const main = el('div', 'main')
  const nav = el('nav')
  const purse = el('span', 'purse')
  type Tab = keyof typeof t.tabs | 'settings'
  type Place = keyof typeof t.places
  let tab: Tab = 'hall'
  let place: Place = 'hall'
  let editing = false
  // The workspace open in Orca.
  let here: string | null = null
  // One column: the list is a page of its own, and a line in it opens the hero.
  const stacked = matchMedia('(max-width: 765px)')
  const portuguese = orca.locale.toLowerCase().startsWith('pt')
  const battle = battleView(t, portuguese)
  const everyone = () => agents.map((agent) => agent.key)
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
        (g) => equip(g, selected!, item, everyone(), agents.find((agent) => agent.key === selected)?.heroClass)
      ),
    unequip: (slot) =>
      void trade(() => orca.plugin.request('tavern.unequip', { key: selected!, slot }), (g) => unequip(g, selected!, slot)),
    outfit: () => void trade(() => orca.plugin.request('tavern.outfit', {}), (g) => outfit(g, wearersOf(agents, journal), everyone())),
    auto: (on) => void trade(() => orca.plugin.request('tavern.auto', { on }), (g) => ({ ...g, auto: on })),
    shop: () => open('shop')
  })
  const wardrobe = wardrobeView(t, {
    putOn: async (garb) => {
      const key = selected!
      if (demo) {
        agents = agents.map((agent) => (agent.key === key ? (putOn(agent, garb, xpOf(journal[key])) ?? agent) : agent))
        render()
        return
      }
      const { done } = await orca.plugin.request('tavern.garb', { key, garb }).catch(() => ({ done: false }))
      if (!done) await refresh()
    }
  })
  const head = headView(t, {
    go: () => void go(selected),
    edit: () => {
      editing = tab !== 'hero' || !editing
      tab = 'hero'
      render()
      if (editing) sheet.focus()
    },
    mentor: (key) => {
      place = 'legends'
      open('hall')
      gallery.show(key)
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
  const yard = yardView(t, {
    build: (work) => void trade(() => orca.plugin.request('tavern.build', { work }), (g) => build(g, work)),
    smith: (item) => void trade(() => orca.plugin.request('tavern.smith', { item }), (g) => smith(g, item, everyone()))
  })
  const gallery = galleryView(t, orca.locale, {
    settle: (key, project) => { if (!demo) void orca.plugin.request('tavern.project', { key, project }).catch(() => {}).then(refresh) }
  })
  const ledger = ledgerView(t, orca.locale)
  const board = boardView(t, (start, accept) => void trade(() => orca.plugin.request('tavern.event', { start, accept }), (g) => answerEvent(g, start, accept, Date.now())))
  const press = pressView(t, orca.locale)
  const boardPage = el('div', 'page')
  boardPage.append(press.root, board.root)
  const putAway = () => {
    guild = { ...guild, read: guild.editions?.at(-1)?.n }
    render()
    if (!demo) void orca.plugin.request('tavern.read', {}).catch(() => refresh())
  }
  const note = noteView(t, orca.locale, {
    read: () => {
      const edition = unread(guild)
      open('board')
      if (edition) press.show(edition.n)
      putAway()
    },
    dismiss: putAway
  })
  const sheet = sheetView(t, orca.locale, {
    specialize: async (specialization) => {
      const key = selected!
      if (demo) {
        guild = { ...guild, specializations: { ...guild.specializations, [key]: specialization } }
        render()
        return
      }
      await orca.plugin.request('tavern.specialize', { key, specialization }).catch(() => ({ done: false }))
      await refresh()
    },
    save: async (name, heroClass, nickname) => {
      const key = selected!
      editing = false
      if (demo) {
        agents = agents.map((agent) => (agent.key === key ? { ...agent, name, heroClass } : agent))
        guild = { ...reclass(guild, key, heroClass), nicknames: { ...guild.nicknames, [key]: nickname } }
        render()
        return
      }
      await orca.plugin.request('tavern.hero', { key, name, heroClass, nickname }).catch(() => ({ done: false }))
      await refresh()
    },
    reset: () => void swap(() => orca.plugin.request('tavern.reset', {})),
    restore: (slot) => void swap(() => orca.plugin.request('tavern.restore', { slot }))
  }, exportAdapter)
  const places_ = { hall: stage, yard: yard.root, map: map.root, legends: gallery.root }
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
  scene.append(stage, yard.root, map.root, gallery.root, switcher)
  // Changes the hero of the page where the list does not fit beside it.
  const strip = el('div', 'strip')
  const heroPage = el('div', 'page')
  const heroBoxes = el('div', 'boxes')
  heroBoxes.append(gear.gear, gear.pack, wardrobe.root, battle.skills, battle.wins, sheet.specialization, sheet.deeds, sheet.history)
  heroPage.append(sheet.form, battle.scene, heroBoxes)
  const settings = el('div', 'page')
  const pages: Record<Tab, HTMLElement> = { hall: scene, hero: heroPage, shop: shop.root, board: boardPage, book: ledger.root, settings }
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
  const nameBox = el('div', 'box guild-name-settings')
  const nameLabel = el('label', '', t.guildName)
  const nameInput = document.createElement('input')
  nameInput.maxLength = MAX_GUILD_NAME * 2
  let nameDirty = false
  nameInput.oninput = () => { nameDirty = true }
  nameLabel.append(nameInput)
  const nameSave = el('button', 'demo', t.saveName)
  const nameReset = el('button', 'demo', t.defaultName)
  const setName = (name: string) => {
    guild = renameGuild(guild, name)
    nameDirty = false
    nameInput.value = guild.name ?? ''
    render()
    if (!demo) void orca.plugin.request('tavern.guildName', { name }).catch(() => refresh())
  }
  nameSave.onclick = () => setName(nameInput.value)
  nameReset.onclick = () => setName('')
  nameBox.append(el('h3', '', t.guildName), nameLabel, nameSave, nameReset)
  const guildHeading = el('h2', 'guild-name')
  const emblem = emblemView(t.emblem, (value) => void trade(() => orca.plugin.request('tavern.emblem', { emblem: value }), (g) => setEmblem(g, value)))
  const importer = importView(t, refresh)
  const tutorialButton = el('button', 'demo tutorial-replay', t.tutorial.replay)
  const tutorialBox = el('div', 'box')
  tutorialBox.append(el('h3', '', t.tutorial.title), tutorialButton)
  settings.append(nameBox, soundBox, emblem.root, tutorialBox, sheet.guildBoxes, importer)
  nav.append(...tabButtons, purse, cog)
  tabButtons.push(cog)
  const tutorial = onboardingView(t, {
    start: () => { if (!demo) demoButton.click() },
    show: (step) => { place = 'hall'; tab = step === 2 ? 'hero' : 'hall'; render() },
    close: (dismiss) => {
      if (dismiss) void orca.plugin.request('tavern.tutorial.dismiss', {}).catch(() => {})
    }
  })
  tutorialButton.onclick = () => { tab = 'hall'; place = 'hall'; tutorial.offer(); render() }
  main.append(nav, victory.root, tutorial.root, news, report.root, note.root, strip, guildHeading, scene, yard.page, head.root, diary.root, heroPage, shop.root, boardPage, ledger.root, settings)
  // Until the first answer arrives only the hall shows.
  for (const node of [map.root, yard.root, yard.page, gallery.root, report.root, note.root, head.root, diary.root, heroPage, shop.root, boardPage, ledger.root, settings, strip, news]) node.hidden = true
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
  let leftOut: TavernState['leftOut']
  let visit: Visit | undefined
  let gone: Gone[] = []
  let projects: NonNullable<TavernState['projects']> = []
  let activity: ActivityRow[] | undefined
  let journal: Journal = {}
  let guild: Guild = newGuild()
  let dungeons: NonNullable<TavernState['dungeons']> = []
  let activityRows: WeeklyActivityRow[] = []
  let demo = false
  let loaded = false
  let offered = false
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
    const crest = crestView()
    const name = el('span')
    // Beside the hero, not inside, so that it can lie over those who stand in front.
    tag.ariaHidden = 'true'
    tag.append(crest.root, name)
    sprite.append(bubble)
    const body = walker(sprite)
    sprite.onclick = () => {
      selected = key
      render()
    }
    world.append(sprite, tag)
    v = { sprite, tag, body, bubble, name, crest }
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

  const headline = (text: string) => {
    const title = el('div', 'group')
    const count = el('span', 'number')
    title.append(el('b', '', text), count)
    return { title, count }
  }
  const callsTitle = headline(t.calls)
  callsTitle.title.classList.add('help')
  const clansTitle = headline(t.clans)
  const clanLines = new Map<string, ReturnType<typeof clanLine>>()
  // Clans open in the list, and those of them showing every member.
  const opened = new Set<string>()
  const unrolled = new Set<string>()

  /** The list of a crowded guild: who is calling, then the clans. */
  function crowdLines(clans: Clan[], names: Map<string, string>): HTMLElement[] {
    const callers = agents.filter((agent) => moodOf(agent.state) === 'help').sort(byNeed)
    callsTitle.count.textContent = String(callers.length)
    clansTitle.count.textContent = String(clans.length)
    const lines: HTMLElement[] = callers.length ? [callsTitle.title, ...callers.map((agent) => cardViews.get(agent.key)!.card)] : []
    lines.push(clansTitle.title)
    for (const id of clanLines.keys()) if (!clans.some((clan) => clan.id === id)) clanLines.delete(id)
    for (const clan of clans) {
      const { id, leader } = clan
      let line = clanLines.get(id)
      if (!line) {
        line = clanLine(t, {
          toggle: () => {
            if (!opened.delete(id)) opened.add(id)
            unrolled.delete(id)
            render()
          },
          all: () => {
            unrolled.add(id)
            render()
          }
        })
        clanLines.set(id, line)
      }
      const open = opened.has(id)
      const members = clan.members.filter((agent) => moodOf(agent.state) !== 'help')
      const limit = !open ? 0 : unrolled.has(id) ? members.length : MAX_MEMBERS
      // Whoever is selected stays in sight.
      const shown = members.filter((agent, i) => i < limit || agent.key === selected)
      const hidden = members.length - shown.length
      line.render(clan, names.get(leader.key)!, xpOf(journal[leader.key]), open, hidden)
      lines.push(line.row, ...shown.map((agent) => cardViews.get(agent.key)!.card))
      if (open && hidden) lines.push(line.more)
    }
    return lines
  }

  /** What a hero is on, and where. Many agents report no title; the workspace then says the most. */
  function questOf(agent: Hero, places: ReturnType<typeof regionsOf>): [quest: string, where: string] {
    const title = agent.task?.title ?? agent.title
    if (title) return [title, agent.workspace]
    const resting = moodOf(agent.state) === 'rest'
    return [agent.workspace, resting ? t.noTask : t.questIn(t.regions[places.get(agent.key)!])]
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
    guildHeading.textContent = guild.name || t.guild
    guildHeading.hidden = tab !== 'hall' || place !== 'hall'
    if (!nameDirty && document.activeElement !== nameInput) nameInput.value = guild.name ?? ''
    const now = Date.now()
    const keyed = [...agents].sort(byNeed).map((agent) => ({ key: agent.key, agent }))
    const crowd = crowded(agents)
    const clans = crowd ? clansOf(agents, journal) : []
    const leaders = new Set(clans.map((clan) => clan.leader.key))
    const names = callNames(agents.map((agent) => ({ ...agent, name: guild.nicknames?.[agent.key] || agent.name })), crowd ? t.ofClan : (name) => name)
    const staged = (crowd ? byRank(agents, clans) : keyed.map((h) => h.agent)).slice(0, MAX_SPRITES)
    const onStage = new Set(staged.map((agent) => agent.key))
    const heroes = new Map(keyed.map((h) => [h.key, h.agent]))
    if (!selected || !heroes.has(selected)) selected = keyed[0]?.key ?? null

    for (const [key, v] of views) {
      if (!onStage.has(key)) {
        v.sprite.remove()
        v.tag.remove()
        views.delete(key)
      }
    }

    const top = guildLevel(journal)
    // Nothing is known of the guild before the first answer, and the wrong hall would flash by.
    if (loaded || demo) {
      wear(background, hallArt(top, new Date(now).getHours()))
      background.hidden = false
      openDoors()
    }
    decorate()
    const places = regionsOf(agents, top)
    const spots = seat(staged.map((agent) => moodOf(agent.state)), step)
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
    for (const [index, agent] of staged.entries()) {
      const { key } = agent
      const mood = moodOf(agent.state)
      const name = names.get(key)!
      const v = view(key)
      v.body.dress(agent, xpOf(journal[key]), POSES[mood], guild.equipped[key]?.pet, companionStage(guild, key))
      v.sprite.setAttribute('aria-label', `${name}: ${t.mood[mood]}`)
      v.sprite.classList.toggle('selected', key === selected)
      v.sprite.classList.toggle('help', mood === 'help')
      v.sprite.classList.toggle('rest', mood === 'rest')
      // A sign, not a sentence: in a full hall sentences cover each other.
      paint(v.bubble, agent.activity ? t.activity[agent.activity].split(' ')[0]! : SIGNS[mood])
      const star = crowned(guild) === key
      v.sprite.classList.toggle('crowned', star)
      v.sprite.title = `${name} · ${star ? `👑 ${t.crown} · ` : ''}${agent.activity ? t.activity[agent.activity] : t.mood[mood]}`
      v.bubble.classList.toggle('alert', mood === 'help')
      v.name.textContent = name
      // Leaders carry their clan's crest, and callers show whose they are.
      const clan = clans.find((one) => one.leader.key === key || (mood === 'help' && one.id === clanOf(agent).id))
      v.sprite.classList.toggle('leader', leaders.has(key))
      v.crest.root.hidden = !clan
      if (clan) v.crest.show(clan.crest)
      const [x, y] = spots[index]!
      v.body.go(x, y)
      v.sprite.style.zIndex = String(Math.round(y))
      Object.assign(v.tag.style, { left: `${x}%`, top: `${y}%` })
    }
    const kin = crowd ? clanOf(heroes.get(selected!)!).id : ''
    for (const { key, agent } of keyed) {
      const mood = moodOf(agent.state)
      const name = names.get(key)!
      const src = heroArt(agent, xpOf(journal[key]))

      let c = cardViews.get(key)
      if (!c) cardViews.set(key, (c = newCard(key)))
      const chosen = key === selected
      const waited = now - agent.stateStartedAt
      const calling = crowd && mood === 'help'
      const style = !crowd ? '' : calling ? ` call urgent-${urgency(waited)}` : ' member'
      c.card.className = `card ${mood}${style}${chosen ? ' selected' : ''}${agent.workspaceId === here ? ' here' : ''}`
      c.pick.setAttribute('aria-pressed', String(chosen))
      for (const img of [c.img, c.small]) wear(img, src)
      c.name.textContent = leaders.has(key) && !calling ? t.leads(name) : name
      c.mood.className = `mood ${mood}`
      // A clan has many lines: the sign of what each one does is enough.
      const doing = agent.activity && (crowd ? `${t.activity[agent.activity].split(' ')[0]} ` : `${t.activity[agent.activity]} · `)
      paint(c.mood, `${calling ? `${URGENCY[urgency(waited)]} ` : (doing ?? '')}${t.time(waited)}`)
      const [quest, where] = questOf(agent, places)
      const title = agent.task?.title ?? agent.title
      const clan = t.clan(clanOf(agent).name)
      c.quest.textContent = !crowd ? quest : calling && title ? title : placeOf(agent)
      c.where.textContent = `${!crowd ? where : calling && title ? `${clan} · ${placeOf(agent)}` : clan} · ${agent.agent ?? '?'}`
      c.pick.title = `${crowd && title ? `${title}\n` : ''}${c.quest.textContent}\n${c.where.textContent}${agent.workspaceId === here ? `\n${t.here}` : ''}`
      c.goButton.hidden = demo || (crowd && !calling)
      const way = wayTo(t, agent, here, calling)
      c.goButton.textContent = way.short
      c.goButton.title = way.long
      c.goButton.classList.toggle('arrived', way.arrived)
      c.goButton.setAttribute('aria-label', `${c.goButton.title}: ${name}`)
      c.face.className = `face ${mood}${chosen ? ' selected' : ''}`
      c.face.title = name
      c.face.setAttribute('aria-label', `${name}: ${t.mood[mood]}`)
      c.face.setAttribute('aria-pressed', String(chosen))
      if (!crowd || chosen || ((calling || clanOf(agent).id === kin) && faces.length < MAX_FACES)) faces.push(c.face)
      // Whoever is selected stays in sight.
      c.card.hidden = !crowd && mood === 'rest' && folded && !chosen
      if (crowd) continue
      if (!lines.includes(groups[mood].title)) lines.push(groups[mood].title)
      lines.push(c.card)
    }
    for (const mood of MOODS) {
      groups[mood].count.textContent = String(keyed.filter((h) => moodOf(h.agent.state) === mood).length)
    }
    groups.rest.title.setAttribute('aria-expanded', String(!folded))
    groups.rest.arrow.textContent = folded ? '▸' : '▾'
    arrange(cards, crowd ? crowdLines(clans, names) : lines)
    arrange(strip, faces)
    more.textContent = crowd ? t.outside(keyed.length - MAX_SPRITES) : ''
    more.hidden = !more.textContent

    const chosen = keyed.find((h) => h.key === selected)?.agent
    const full = truncated ? (leftOut?.count ? t.full(leftOut.count, leftOut.calling) : t.truncated) : ''
    const words = complaint ? t.goFailed : failed ? t.error : !keyed.length && loaded ? t.empty : full
    paint(notice, words)
    notice.hidden = !words
    notice.classList.toggle('calling', words === full && !!leftOut?.calling)
    demoButton.textContent = demo ? t.leaveDemo : t.demo
    demoButton.hidden = !demo && keyed.length > 0
    news.hidden = notice.hidden && demoButton.hidden

    const away = demo ? null : absence(visit, now)
    report.render(tab === 'hall' && away ? reportOf({ heroes: agents, guild, gone }, away) : null, away, journal, names, now, here)

    note.render(tab === 'hall' ? unread(guild) : undefined)

    app.dataset.tab = tab
    side.hidden = !keyed.length
    for (const [name, node] of Object.entries(pages)) node.hidden = name !== tab
    for (const [name, node] of Object.entries(places_)) node.hidden = name !== place
    for (const button of placeButtons) button.setAttribute('aria-pressed', String(button.dataset.place === place))
    strip.hidden = tab !== 'hero' || keyed.length < 2
    // The yard is about buildings, and the legends about those who left, not about the hero selected in the hall.
    const outside = tab === 'hall' && (place === 'yard' || place === 'legends')
    yard.page.hidden = !outside || place !== 'yard'
    if (outside && place === 'yard') yard.render(guild, everyone())
    if (outside && place === 'legends') gallery.render(gone, journal, guild, now, projects)
    head.root.hidden = !chosen || outside || (tab !== 'hall' && tab !== 'hero')
    head.render(chosen, names.get(selected!) ?? '', chosen ? questOf(chosen, places) : ['', ''], journal, demo, now, here)
    sheet.form.hidden = !chosen || !editing
    for (const button of tabButtons) {
      const here = button.dataset.tab === tab
      button.classList.toggle('selected', here)
      if (here) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
    paint(purse, `🪙 ${guild.gold}`)
    importer.hidden = demo
    soundButton.textContent = guild.sound ? `🔊 ${t.soundOff}` : `🔇 ${t.soundOn}`
    const who = selected ? heroes.get(selected) : undefined
    const known = who && { name: names.get(who.key)!, heroClass: who.heroClass }
    // Drawn even when hidden, so heroes are already on their way when the map opens.
    map.render(agents, names, places, journal, guild, clans)
    if (tab === 'hero') {
      battle.render(chosen, known, journal, guild, chosen && places.get(chosen.key), raidOf(clans, selected ?? ''), dungeons)
      const heroes = wearersOf(agents, journal)
      gear.render(guild, heroes.find((one) => one.key === selected) ?? null, heroes)
      wardrobe.render(chosen, xpOf(journal[selected ?? '']))
    }
    if (tab === 'shop') shop.render(guild)
    if (tab === 'board') {
      press.render(guild, demo ? [] : activityRows)
      board.render(guild, journal)
    }
    if (tab === 'book') {
      const labels = new Map(names)
      for (const hero of gone) if (!labels.has(hero.key)) labels.set(hero.key, guild.nicknames?.[hero.key] || hero.name)
      ledger.render(activity, labels, now, agents)
    }
    if (tab === 'settings') emblem.render(guild)
    if (tab === 'hero' || tab === 'settings') sheet.render(who ?? null, journal, guild, demo, backups)

    diary.root.hidden = !selected || outside || tab !== 'hall'
    if (!diary.root.hidden) diary.render({ heroes: agents, journal, guild }, selected, names, now)
  }

  function show(state: TavernState) {
    // While progress is being replaced, what arrives may still be the old one.
    if (demo || swapping) return
    // The first state is history, not news.
    if (loaded) {
      victory.push([...newWins({ guild, journal }, state, portuguese), ...newGarbs(journal, state), ...newPrizes(guild, state.guild), ...newWorks(guild, state.guild), ...newForgings(guild, state.guild), ...newHall(journal, state.journal),
        ...newReturns(agents, state), ...newLessons(agents, state), ...newTrips(gone, state.gone ?? [])])
      const calls = state.heroes.some((hero) => {
        const before = agents.find((other) => other.key === hero.key)
        return moodOf(hero.state) === 'help' && (!before || moodOf(before.state) !== 'help')
      })
      if (calls && state.guild.sound) play('help')
    }
    if (!offered) {
      offered = true
      if (welcomeEligible(state)) tutorial.offer()
    }
    loaded = true
    leftOut = state.leftOut
    visit = state.visit
    agents = state.heroes
    activity = (state as TavernState & { activity?: ActivityRow[] }).activity
    gone = state.gone ?? []
    projects = state.projects ?? []
    journal = state.journal
    guild = state.guild
    dungeons = state.dungeons ?? []
    activityRows = (state as TavernState & { activity?: WeeklyActivityRow[] }).activity ?? []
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
      const next = pretend(guild) ?? guild
      victory.push(newForgings(guild, next))
      guild = next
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
    if (!demo) tutorial.hide()
    editing = false
    restFolded = null
    // The next real state is where we left off, not a list of fresh victories.
    loaded = false
    selected = null
    agents = demo ? demoHeroes() : []
    activity = undefined
    const past = demo ? demoPast(Date.now()) : null
    journal = past ? record(past.deeds, agents, Date.now()).journal : {}
    gone = past?.gone ?? []
    projects = []
    guild = past ? { ...newGuild(), gold: 500, prestige: { 'demo-2': 1 }, event: { next: Date.now() + 30 * 60_000, active: { kind: 'merchant', start: Date.now(), success: true } }, owned: { boots: 4, helmet: 2 }, works: { forge: 1 }, careers: past.careers, week: past.week, editions: past.editions } : newGuild()
    truncated = failed = false
    render()
    if (!demo) void refresh()
  }

  let told = 0
  function present() {
    if (demo || Date.now() - told < PRESENT_MS) return
    told = Date.now()
    void orca.plugin.request('tavern.visit', {}).catch(() => {})
  }
  // Only a hand on the mouse or the keyboard counts: an open tab does not mean that anyone is there.
  for (const sign of ['pointerdown', 'wheel', 'keydown']) addEventListener(sign, present, { passive: true })
  // A screen that opens under a mouse at rest gets a move as well, so the place has to change.
  let spot = ''
  addEventListener('pointermove', ({ screenX, screenY }) => {
    const here = `${screenX},${screenY}`
    if (spot && spot !== here) present()
    spot = here
  })

  // The first one comes at once, with the workspace already open.
  orca.on('workspace.changed', ({ context }) => {
    const next = context?.workspaceId ?? null
    if (next === here) return
    here = next
    render()
  })
  orca.plugin.on('tavern.changed', show)
  setInterval(() => {
    step++
    // Also moves the clocks on, for those waiting as well.
    if (agents.length) render()
  }, WANDER_MS)
  await refresh()
}
