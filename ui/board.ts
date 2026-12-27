import { el, paint } from './dom.ts'
import { ACHIEVEMENTS, MISSIONS, featsOf, missionGold, today } from './goals.ts'
import type { strings } from './i18n.ts'
import type { Journal } from './model.ts'
import type { Guild } from './rpg.ts'

export function boardView(t: ReturnType<typeof strings>, answer: (start: number, accept: boolean) => void) {
  const root = el('div', 'boxes')
  let shown = ''

  function progress(name: string, note: string, share: number, done: boolean) {
    const row = el('div', done ? 'goal done' : 'goal')
    const bar = el('span', 'bar')
    const fill = el('i')
    fill.style.width = `${done ? 100 : share * 100}%`
    bar.append(fill)
    row.append(el('b', '', name), paint(el('span', 'dim'), note), bar)
    return row
  }

  function render(guild: Guild, journal: Journal) {
    const day = today(guild, Date.now())
    const feats = featsOf(guild, journal)
    const signature = JSON.stringify([day, guild.done, feats, guild.works, guild.event])
    if (signature === shown) return
    shown = signature

    const missions = el('div', 'box')
    missions.append(el('h3', '', t.dailyTitle))
    for (const mission of MISSIONS) {
      const value = Math.min(mission.target, mission.value(day))
      const done = day.claimed.includes(mission.id)
      const gold = missionGold(guild, mission.gold)
      const note = done ? `✓ +${gold} 🪙` : `${value}/${mission.target} · ${gold} 🪙`
      missions.append(progress(t.missions[mission.id], note, value / mission.target, done))
    }

    const have = guild.done ?? []
    const rows = ACHIEVEMENTS.map((achievement) => {
      const done = have.includes(achievement.id)
      const value = Math.min(achievement.target, achievement.value(feats))
      const [name, how] = t.achievements[achievement.id]
      // Every hero starts at level 1, which is no progress towards a higher one.
      const start = 'start' in achievement ? achievement.start : 0
      const share = (value - start) / (achievement.target - start)
      const note = done
        ? `${how} · ✓ +${achievement.gold} 🪙`
        : `${how} · ${value}/${achievement.target} · ${achievement.gold} 🪙`
      const row = el('div', done ? 'feat won' : 'feat')
      const medal = el('img')
      medal.src = `../assets/medal-${achievement.id}.webp`
      medal.alt = ''
      row.append(medal, progress(name, note, share, done))
      return { row, done, share }
    })
    const list = el('div', 'box')
    list.append(el('h3', '', `${t.achievementsTitle} · ${have.length}/${ACHIEVEMENTS.length}`))
    list.append(...rows.filter((one) => !one.done).sort((a, b) => b.share - a.share).map((one) => one.row))
    if (have.length) {
      // Stays open across redraws, which happen as the numbers move.
      const finished = el('details')
      finished.open = !!root.querySelector('details[open]')
      finished.append(el('summary', '', t.finished(have.length)), ...rows.filter((one) => one.done).map((one) => one.row))
      list.append(finished)
    }

    const events = el('div', 'box')
    events.append(el('h3', '', t.events.title))
    const event = guild.event
    if (event?.active) {
      const active = event.active
      events.append(el('b', '', t.events[active.kind]), el('span', 'dim', t.events.offer))
      const accept = el('button', 'demo', t.events.accept)
      const skip = el('button', 'demo', t.events.skip)
      accept.onclick = () => answer(active.start, true)
      skip.onclick = () => answer(active.start, false)
      events.append(accept, skip)
    } else events.append(el('span', 'dim', event?.result ? t.events[event.result] : t.events.waiting))
    // The keyboard stays in the box: on the same choice, or on the outcome once there is none.
    const held = [...root.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement)
    root.replaceChildren(events, missions, list)
    if (held < 0) return
    const next = events.querySelectorAll('button')[held]
    if (next) return next.focus()
    const outcome = events.lastElementChild as HTMLElement
    outcome.tabIndex = -1
    outcome.focus()
  }

  return { root, render }
}
