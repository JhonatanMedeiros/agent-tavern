import { el } from './dom.ts'
import { ACHIEVEMENTS, MISSIONS, today } from './goals.ts'
import type { strings } from './i18n.ts'
import type { Guild } from './rpg.ts'

export function boardView(t: ReturnType<typeof strings>) {
  const root = el('div', 'bag')
  let shown = ''

  function render(guild: Guild) {
    const day = today(guild, Date.now())
    const signature = JSON.stringify([day, guild.done])
    if (signature === shown) return
    shown = signature

    const missions = el('div', 'box')
    missions.append(el('b', '', t.dailyTitle))
    for (const mission of MISSIONS) {
      const value = Math.min(mission.target, mission.value(day))
      const done = day.claimed.includes(mission.id)
      const row = el('div', done ? 'goal done' : 'goal')
      const bar = el('span', 'bar')
      const fill = el('i')
      fill.style.width = `${(value / mission.target) * 100}%`
      bar.append(fill)
      const note = done ? `✓ +${mission.gold} 🪙` : `${value}/${mission.target} · ${mission.gold} 🪙`
      row.append(el('b', '', t.missions[mission.id]), el('span', 'dim', note), bar)
      missions.append(row)
    }

    const feats = el('div', 'box')
    const have = guild.done ?? []
    feats.append(el('b', '', `${t.achievementsTitle} · ${have.length}/${ACHIEVEMENTS.length}`))
    for (const achievement of ACHIEVEMENTS) {
      const done = have.includes(achievement.id)
      const [name, how] = t.achievements[achievement.id]
      const row = el('div', done ? 'goal done' : 'goal locked')
      row.append(el('b', '', `${done ? '🎖️' : '🔒'} ${name}`), el('span', 'dim', `${how} · ${achievement.gold} 🪙`))
      feats.append(row)
    }

    root.replaceChildren(missions, feats)
  }

  return { root, render }
}
