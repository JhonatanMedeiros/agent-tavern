import type { strings } from './i18n.ts'
import { el } from './dom.ts'
import { type Hero, type Journal, type HeroClass, level, moodOf, workedMs } from './model.ts'
import { SKILLS, TIERS, skillFor } from './skills.ts'
import type { RegionId } from './world.ts'
import { type Guild, BOSS_MS, fight, monsterFor, questStart, stats } from './rpg.ts'

export function battleView(t: ReturnType<typeof strings>, portuguese: boolean) {
  const root = el('div', 'battle')
  const scene = el('div', 'scene')
  const background = el('img', 'bg')
  background.alt = ''
  const banner = el('div', 'banner')
  const fighter = (side: string) => {
    const box = el('div', `fighter ${side}`)
    const bar = el('span', 'hp')
    const fill = el('i')
    const img = el('img')
    const name = el('span', 'tag')
    img.alt = ''
    bar.append(fill)
    box.append(bar, img, name)
    return { box, fill, img, name }
  }
  const hero = fighter('ally')
  const foe = fighter('foe')
  const strike = el('span', 'strike')
  scene.append(background, banner, hero.box, foe.box, strike)
  const skills = el('div', 'skills')
  const skillsTitle = el('b', 'diary-title')
  const log = el('div', 'diary')
  root.append(scene, skillsTitle, skills, el('b', 'diary-title', `⚔ ${t.fightLog}`), log)

  function render(
    agent: Hero | undefined,
    who: { name: string; heroClass: HeroClass } | undefined,
    journal: Journal,
    guild: Guild,
    region: RegionId = 'forest'
  ) {
    const arena = `../assets/battle-${region}.webp`
    if (background.getAttribute('src') !== arena) background.src = arena
    const start = agent ? questStart(journal[agent.key]?.entries ?? []) : null
    const fighting = !!agent && !!who && !!start && moodOf(agent.state) !== 'rest'
    hero.box.hidden = !who
    foe.box.hidden = !fighting
    strike.hidden = !fighting || agent.state !== 'working'
    skills.hidden = skillsTitle.hidden = !who
    scene.classList.toggle('fighting', fighting && agent.state === 'working')
    if (who && agent) {
      const src = `../assets/${who.heroClass}.webp`
      if (hero.img.getAttribute('src') !== src) hero.img.src = src
      hero.name.textContent = who.name
    }
    if (fighting) {
      const monster = monsterFor(`${agent.key}:${start.id}`)
      const src = `../assets/monster-${monster}.webp`
      if (foe.img.getAttribute('src') !== src) foe.img.src = src
      const entries = journal[agent.key]!.entries
      const boss = workedMs(entries, Date.now()) >= BOSS_MS
      foe.box.classList.toggle('boss', boss)
      foe.img.className = `tint-${region}`
      foe.name.textContent = t.foe(region, monster, boss)
      const hp = fight(Date.now() - start.at, stats(guild, agent.key, level(journal[agent.key]!.quests).level))
      foe.fill.style.width = `${hp.monster}%`
      hero.fill.style.width = `${hp.hero}%`
      const doing = agent.state !== 'working' ? t.bubble.help : agent.activity ? t.activity[agent.activity] : t.bubble.adventure
      banner.textContent = `${agent.workspace} · ${doing}`
    } else {
      hero.fill.style.width = '100%'
      banner.textContent = who ? t.noFight(who.name) : t.empty
    }
    if (who && agent) {
      const heroLevel = level(journal[agent.key]?.quests ?? 0).level
      const active = skillFor(agent.activity, heroLevel)
      const names = SKILLS[who.heroClass].map(([icon, en, pt]) => `${icon} ${portuguese ? pt : en}`)
      skillsTitle.textContent = t.skillsOf(who.name)
      skills.replaceChildren(
        ...TIERS.map((tier, i) => {
          const locked = heroLevel < tier.level
          const chip = el('div', `skill${locked ? ' locked' : fighting && i === active ? ' on' : ''}`)
          const bonus = Object.entries(tier.bonus).map(([stat, value]) => `+${value}${stat === 'gold' ? '%' : ''} ${t[stat as 'gold']}`)
          const note = locked ? [t.learns(tier.level), ...bonus] : [...bonus, ...(tier.on.length ? [t.uses[i]!] : [])]
          chip.append(el('b', '', names[i]!), el('small', 'dim', note.join(' · ')))
          return chip
        })
      )
      const damage = stats(guild, agent.key, heroLevel).attack
      const text = `${names[active]} -${damage}`
      if (strike.textContent !== text) strike.textContent = text
    }
    const wins = guild.log.filter((loot) => loot.hero === agent?.key).slice(-5).reverse()
    log.replaceChildren(
      ...(wins.length
        ? wins.map((loot) =>
            el('p', '', t.won(t.theFoe(loot.region, loot.monster, loot.boss), loot.gold, loot.item ? t.items[loot.item] : null, loot.potion))
          )
        : [el('p', 'dim', t.noWins)])
    )
  }

  return { root, render }
}
