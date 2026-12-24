/** One hero's page: who they are, what they have done, and the way to start over. */
import type { Backup, BackupSlot } from '../src/store.ts'
import { el } from './dom.ts'
import type { strings } from './i18n.ts'
import { type Entry, type HeroClass, type Journal, CLASSES, XP_PER_LEVEL, level, xpOf } from './model.ts'
import type { Guild } from './rpg.ts'

export type SheetActions = { save(name: string, heroClass: HeroClass): void; reset(): void; restore(slot: BackupSlot): void }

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
  const copies = el('div', 'box')
  root.append(who, deeds, history, copies, danger)
  let shownCopies = ''

  /** A button that acts on the second click; the question expires by itself. */
  function twice(button: HTMLButtonElement, label: string, question: string, act: () => void) {
    let armed: number | undefined
    const disarm = () => {
      clearTimeout(armed)
      armed = undefined
      button.textContent = label
    }
    button.textContent = label
    button.onclick = () => {
      if (armed === undefined) {
        button.textContent = question
        armed = window.setTimeout(disarm, 5_000)
      } else {
        disarm()
        act()
      }
    }
  }

  let shownKey = ''
  let shownLook = ''
  twice(reset, t.reset, t.resetConfirm, actions.reset)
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
    demo: boolean,
    backups: Backup[]
  ) {
    danger.hidden = demo
    copies.hidden = demo || !backups.length
    const signature = JSON.stringify(backups)
    if (signature !== shownCopies) {
      shownCopies = signature
      const rows = backups.map((backup) => {
        const row = el('div', 'goal')
        const when = new Date(backup.at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })
        const button = el('button', 'demo')
        button.type = 'button'
        twice(button, t.restore, t.restoreConfirm, () => actions.restore(backup.slot))
        const about = t.copyAbout(when, backup.heroes, backup.gold)
        row.append(el('b', '', t.copies[backup.slot]), el('span', 'dim', about), button)
        return row
      })
      copies.replaceChildren(el('b', '', t.copiesTitle), ...rows)
    }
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
    const progress = level(xpOf(record))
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
