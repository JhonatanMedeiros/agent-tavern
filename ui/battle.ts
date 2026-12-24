import type { strings } from './i18n.ts'
import { el } from './dom.ts'
import { type Hero, type Journal, type HeroClass, level, moodOf, openQuest, workedSoFar, xpOf } from './model.ts'
import { SKILLS, TIERS, skillFor } from './skills.ts'
import { type RegionId, monsterArt } from './world.ts'
import { type Guild, BOSS_MS, fight, monsterFor, stats } from './rpg.ts'

export function battleView(t: ReturnType<typeof strings>, portuguese: boolean) {
  const scene = el('div', 'scene battle')
  // The picture is taller than the scene; everything placed on it moves with it.
  const world = el('div', 'world')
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
  world.append(background, hero.box, foe.box, strike)
  scene.append(world, banner)
  const skills = el('div', 'box')
  const skillsTitle = el('h3', '', t.skills)
  skillsTitle.append(el('small', '', t.automatic))
  const skillRows = el('div')
  skills.append(skillsTitle, skillRows)
  const wins = el('div', 'box')
  const log = el('div', 'lines')
  wins.append(el('h3', '', t.fightLog), log)

  function render(
    agent: Hero | undefined,
    who: { name: string; heroClass: HeroClass } | undefined,
    journal: Journal,
    guild: Guild,
    region: RegionId = 'forest'
  ) {
    const arena = `../assets/battle-${region}.webp`
    if (background.getAttribute('src') !== arena) background.src = arena
    const quest = agent ? openQuest(journal[agent.key], Date.now()) : null
    const fighting = !!agent && !!who && !!quest && moodOf(agent.state) !== 'rest'
    hero.box.hidden = !who
    foe.box.hidden = !fighting
    strike.hidden = !fighting || agent.state !== 'working'
    scene.hidden = skills.hidden = wins.hidden = !who
    scene.classList.toggle('fighting', fighting && agent.state === 'working')
    if (who && agent) {
      const src = `../assets/${who.heroClass}.webp`
      if (hero.img.getAttribute('src') !== src) hero.img.src = src
      hero.name.textContent = who.name
    }
    if (fighting) {
      const monster = monsterFor(`${agent.key}:${quest.id}`)
      const src = monsterArt(region, monster)
      if (foe.img.getAttribute('src') !== src) foe.img.src = src
      const boss = workedSoFar(quest, Date.now()) >= BOSS_MS
      foe.box.classList.toggle('boss', boss)
      foe.name.textContent = t.foe(region, monster, boss)
      const hp = fight(Date.now() - quest.startedAt, stats(guild, agent.key, level(xpOf(journal[agent.key])).level))
      foe.fill.style.width = `${hp.monster}%`
      hero.fill.style.width = `${hp.hero}%`
      const doing = agent.state !== 'working' ? t.bubble.help : agent.activity ? t.activity[agent.activity] : t.bubble.adventure
      banner.textContent = doing
    } else {
      hero.fill.style.width = '100%'
      banner.textContent = who ? t.noFight(who.name) : ''
    }
    if (who && agent) {
      const heroLevel = level(xpOf(journal[agent.key])).level
      const active = skillFor(agent.activity, heroLevel)
      const names = SKILLS[who.heroClass].map(([icon, en, pt]) => `${icon} ${portuguese ? pt : en}`)
      skillRows.replaceChildren(
        ...TIERS.map((tier, i) => {
          const locked = heroLevel < tier.level
          const chip = el('div', `skill${locked ? ' locked' : fighting && i === active ? ' on' : ''}`)
          const bonus = Object.entries(tier.bonus).map(([stat, value]) => `+${value}${stat === 'gold' ? '%' : ''} ${t[stat as 'gold']}`)
          const note = locked ? [t.learns(tier.level), ...bonus] : [...bonus, ...(tier.on.length ? [t.uses[i]!] : [])]
          chip.append(el('b', '', names[i]!), el('small', '', note.join(' · ')))
          return chip
        })
      )
      const damage = stats(guild, agent.key, heroLevel).attack
      const text = `${names[active]} -${damage}`
      if (strike.textContent !== text) strike.textContent = text
    }
    const recent = guild.log.filter((loot) => loot.hero === agent?.key).slice(-5).reverse()
    log.replaceChildren(
      ...(recent.length
        ? recent.map((loot) =>
            el('p', '', t.won(t.theFoe(loot.region, loot.monster, loot.boss), loot.gold, loot.item ? t.items[loot.item] : null, loot.potion))
          )
        : [el('p', 'dim', t.noWins)])
    )
  }

  return { scene, skills, wins, render }
}
