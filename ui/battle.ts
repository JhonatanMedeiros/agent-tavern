import type { strings } from './i18n.ts'
import { el } from './dom.ts'
import { type Hero, type Journal, type HeroClass, level, moodOf } from './model.ts'
import type { RegionId } from './world.ts'
import { type Guild, fight, monsterFor, questStart, stats } from './rpg.ts'

export function battleView(t: ReturnType<typeof strings>) {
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
  scene.append(background, banner, hero.box, foe.box)
  const log = el('div', 'diary')
  root.append(scene, el('b', 'diary-title', `⚔ ${t.fightLog}`), log)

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
      foe.name.textContent = t.monsters[monster]
      const hp = fight(Date.now() - start.at, stats(guild, agent.key, level(journal[agent.key]!.quests).level))
      foe.fill.style.width = `${hp.monster}%`
      hero.fill.style.width = `${hp.hero}%`
      const doing = agent.state !== 'working' ? t.bubble.help : agent.activity ? t.activity[agent.activity] : t.bubble.adventure
      banner.textContent = `${agent.workspace} · ${doing}`
    } else {
      hero.fill.style.width = '100%'
      banner.textContent = who ? t.noFight(who.name) : t.empty
    }
    const wins = guild.log.filter((loot) => loot.hero === agent?.key).slice(-5).reverse()
    log.replaceChildren(
      ...(wins.length
        ? wins.map((loot) =>
            el('p', '', t.won(t.monsters[loot.monster], loot.gold, loot.item ? t.items[loot.item] : null, loot.potion))
          )
        : [el('p', 'dim', t.noWins)])
    )
  }

  return { root, render }
}
