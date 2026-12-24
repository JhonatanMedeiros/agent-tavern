/** One hero's page: who they are, what they have done, and the way to start over. */
import { el } from './dom.ts'
import type { strings } from './i18n.ts'
import { type Entry, type HeroClass, type Journal, CLASSES, XP_PER_LEVEL, level } from './model.ts'
import type { Guild } from './rpg.ts'

export type SheetActions = { save(name: string, heroClass: HeroClass): void; reset(): void }

export const NAME_LIMIT = 16
export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT)

export function sheetView(t: ReturnType<typeof strings>, locale: string, actions: SheetActions) {
  const root = el('div', 'bag')
  const who = el('form', 'box')
  const portrait = el('img', 'portrait')
  portrait.alt = ''
  const nameLabel = el('label', '', t.heroName)
  const nameInput = el('input')
  nameInput.maxLength = NAME_LIMIT
  nameInput.required = true
  nameLabel.append(nameInput)
  const classLabel = el('label', '', t.heroClassLabel)
  const classSelect = el('select')
  for (const id of CLASSES) {
    const option = el('option', '', t.classes[id])
    option.value = id
    classSelect.append(option)
  }
  classLabel.append(classSelect)
  const save = el('button', 'demo', t.save)
  save.type = 'button'
  who.append(portrait, nameLabel, classLabel, save)

  const deeds = el('div', 'box')
  const history = el('div', 'box')
  const danger = el('div', 'box')
  const reset = el('button', 'demo danger', t.reset)
  danger.append(el('span', 'dim', t.resetHint), reset)
  root.append(who, deeds, history, danger)

  let shownKey = ''
  let shownLook = ''
  // Erasing takes a second click, and the question expires by itself.
  let armed: number | undefined
  function disarm() {
    clearTimeout(armed)
    armed = undefined
    reset.textContent = t.reset
  }
  reset.onclick = () => {
    if (armed === undefined) {
      reset.textContent = t.resetConfirm
      armed = window.setTimeout(disarm, 5_000)
    } else {
      disarm()
      actions.reset()
    }
  }
  const submit = () => {
    const name = cleanName(nameInput.value)
    if (name) actions.save(name, classSelect.value as HeroClass)
  }
  // No form submission: a sandboxed frame may refuse it.
  save.onclick = submit
  who.onsubmit = (event) => {
    event.preventDefault()
    submit()
  }

  function render(
    hero: { key: string; name: string; heroClass: HeroClass } | null,
    journal: Journal,
    guild: Guild,
    demo: boolean
  ) {
    danger.hidden = demo
    who.hidden = deeds.hidden = history.hidden = !hero
    if (!hero) return
    // The fields are filled only when the hero changes, so a refresh never undoes typing.
    const look = `${hero.name}|${hero.heroClass}`
    if (hero.key !== shownKey || look !== shownLook) {
      shownKey = hero.key
      shownLook = look
      nameInput.value = hero.name
      classSelect.value = hero.heroClass
      portrait.src = `../assets/${hero.heroClass}.webp`
    }

    const record = journal[hero.key]
    const progress = level(record?.quests ?? 0)
    const career = guild.careers?.[hero.key]
    const minutes = Math.round((career?.workedMs ?? 0) / 60_000)
    deeds.replaceChildren(
      el('b', '', t.deeds),
      el('span', '', `${t.level} ${progress.level} · ${progress.xp}/${XP_PER_LEVEL} XP`),
      el('span', '', t.stat.quests(record?.quests ?? 0)),
      el('span', '', t.stat.gold(career?.gold ?? 0)),
      el('span', '', t.stat.worked(minutes)),
      el('span', '', t.stat.bosses(career?.bosses ?? 0)),
      el('span', '', t.stat.dragons(career?.dragons ?? 0))
    )
    const line = (entry: Entry) => {
      const when = new Date(entry.at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })
      return el('p', '', `${when} · ${t.entry[entry.mood](entry.quest ?? t.unnamed)}`)
    }
    const entries = el('div', 'history')
    entries.append(...(record?.entries.length ? [...record.entries].reverse().map(line) : [el('p', 'dim', t.noDiary)]))
    history.replaceChildren(el('b', '', t.history), entries)
  }

  return { root, render }
}
