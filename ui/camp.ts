/** How a clan is drawn: its crest, and its line in the list. */
import type { Clan, Crest } from './clans.ts'
import { el, paint, wear } from './dom.ts'
import type { strings } from './i18n.ts'
import { type Mood, level } from './model.ts'

/** A shield in the clan's colour with its animal on it. */
export function crestView() {
  const root = el('span', 'crest')
  const animal = el('img')
  animal.alt = ''
  root.append(animal)
  return {
    root,
    show(crest: Crest) {
      root.style.background = crest.color
      wear(animal, `../assets/item-${crest.animal}.webp`)
    }
  }
}

const BAR: Mood[] = ['help', 'adventure', 'rest']

/** One clan in the list. Its members are the usual cards, placed between `row` and `more`. */
export function clanLine(t: ReturnType<typeof strings>, actions: { toggle(): void; all(): void }) {
  const row = el('button', 'clan')
  row.onclick = actions.toggle
  const crest = crestView()
  const info = el('span', 'info')
  const top = el('span', 'head')
  const name = el('b')
  const size = el('span', 'number')
  top.append(name, size)
  const leader = el('span', 'dim quest')
  const bar = el('span', 'troops')
  const parts = BAR.map((mood) => {
    const part = el('i', mood)
    bar.append(part)
    return part
  })
  const count = el('span', 'dim quest')
  info.append(top, leader, bar, count)
  const arrow = el('span', 'arrow')
  row.append(crest.root, info, arrow)
  const more = el('button', 'camped')
  more.onclick = actions.all

  function render(clan: Clan, leaderName: string, leaderXp: number, open: boolean, hidden: number) {
    crest.show(clan.crest)
    name.textContent = t.clan(clan.name)
    row.title = `${name.textContent}${clan.raid ? ` · ${t.raiding}` : ''}`
    paint(size, `${clan.raid ? '⚔ ' : ''}${clan.members.length}`)
    leader.textContent = t.ledBy(leaderName, level(leaderXp).level)
    for (const [i, mood] of BAR.entries()) parts[i]!.style.flexGrow = String(clan.count[mood])
    count.textContent = t.troops(clan.count.help, clan.count.adventure, clan.count.rest)
    row.setAttribute('aria-expanded', String(open))
    arrow.textContent = open ? '▾' : '▸'
    more.textContent = t.camped(hidden)
  }

  return { row, more, render }
}
