import { SPECIALIZATIONS, SPECIALIZATION_LEVEL, type Specialization } from './specialization.ts'
/** One hero's name, class and past, and apart from them what concerns the whole guild: copies and starting over. */
import type { Backup, BackupSlot } from '../src/store.ts'
import { el, paint, twice } from './dom.ts'
import type { strings } from './i18n.ts'
import { type Entry, type HeroClass, type Journal, CLASSES, XP_PER_LEVEL, level, xpOf } from './model.ts'
import type { Guild } from './rpg.ts'
import { PRESTIGE } from './prestige.ts'
import { portableView, type ExportAdapter } from './portable.ts'

export type SheetActions = { specialize(path: Specialization): void; save(name: string, heroClass: HeroClass, nickname: string): void; reset(): void; restore(slot: BackupSlot): void }

export const NAME_LIMIT = 16
export const cleanName = (name: string) => name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT)

export function sheetView(t: ReturnType<typeof strings>, locale: string, actions: SheetActions, exportAdapter: ExportAdapter) {
  const who = el('form', 'box edit')
  const nameLabel = el('label', '', t.heroName)
  const nameInput = el('input')
  nameInput.maxLength = NAME_LIMIT
  nameInput.required = true
  nameLabel.append(nameInput)
  const nicknameLabel = el('label', '', t.nickname)
  const nicknameInput = el('input')
  nicknameInput.maxLength = NAME_LIMIT
  nicknameLabel.append(nicknameInput)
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
  who.append(nameLabel, nicknameLabel, classLabel, save)

  const specialization = el('div', 'box')
  let shownSpecialization = ''
  const paths: { id: (typeof SPECIALIZATIONS)[number]; button: HTMLButtonElement }[] = []
  const deeds = el('div', 'box')
  const history = el('div', 'box')
  // Nothing here belongs to one hero, so it lives in the settings.
  const guildBoxes = el('div', 'boxes')
  const danger = el('div', 'box')
  const reset = el('button', 'demo danger', t.reset)
  danger.append(el('h3', '', t.reset), el('span', 'dim', t.resetHint), reset)
  const copies = el('div', 'box')
  const portable = portableView(t, exportAdapter)
  guildBoxes.append(portable, copies, danger)
  let shownCopies = ''
  let shownPast = ''

  let shownKey = ''
  let shownLook = ''
  twice(reset, t.reset, t.resetConfirm, actions.reset)
  const submit = () => {
    const name = cleanName(nameInput.value)
    if (name) actions.save(name, classSelect.value as HeroClass, cleanName(nicknameInput.value))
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
    portable.hidden = demo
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
        row.append(el('b', '', t.copies[backup.slot]), paint(el('span', 'dim'), about), button)
        return row
      })
      copies.replaceChildren(el('h3', '', t.copiesTitle), ...rows)
    }
    specialization.hidden = deeds.hidden = history.hidden = !hero
    if (!hero) return
    // The fields are filled only when the hero changes, so a refresh never undoes typing.
    const look = `${hero.name}|${hero.heroClass}|${guild.nicknames?.[hero.key] ?? ''}`
    if (hero.key !== shownKey || look !== shownLook) {
      shownKey = hero.key
      shownLook = look
      nameInput.value = hero.name
      nicknameInput.value = guild.nicknames?.[hero.key] ?? ''
      classSelect.value = hero.heroClass
    }

    const record = journal[hero.key]
    const progress = level(xpOf(record))
    const path = guild.specializations?.[hero.key]
    const signaturePath = JSON.stringify([hero.key, progress.level, path])
    if (signaturePath !== shownSpecialization) {
      shownSpecialization = signaturePath
      if (!paths.length) {
        const rows = SPECIALIZATIONS.map((id) => {
          const row = el('div', 'goal')
          const button = el('button', 'demo')
          button.type = 'button'
          button.onclick = () => { if (button.getAttribute('aria-pressed') !== 'true') actions.specialize(id) }
          paths.push({ id, button })
          row.append(el('span', '', t.specialization[id]), button)
          return row
        })
        specialization.replaceChildren(el('h3', '', t.specialization.title), el('span', 'dim', t.specialization.requirement), ...rows)
      }
      for (const { id, button } of paths) {
        const label = id === path ? t.specialization.selected : t.specialization.choose
        button.textContent = label
        button.disabled = progress.level < SPECIALIZATION_LEVEL
        button.setAttribute('aria-pressed', String(id === path))
        button.setAttribute('aria-label', `${label}: ${t.specialization[id]}`)
      }
    }
    const career = guild.careers?.[hero.key]
    // Rebuilt only on a change, so a refresh does not scroll the history back to its top.
    const past = JSON.stringify([hero.key, record?.entries, record?.quests, progress, career, guild.prestige?.[hero.key]])
    if (past === shownPast) return
    shownPast = past
    const minutes = Math.round((career?.workedMs ?? 0) / 60_000)
    deeds.replaceChildren(
      el('h3', '', t.deeds),
      el('span', '', `${t.level} ${progress.level} · ${progress.xp}/${XP_PER_LEVEL} XP`),
      el('span', '', t.stat.quests(record?.quests ?? 0)),
      el('span', '', t.stat.gold(career?.gold ?? 0)),
      el('span', '', t.stat.worked(minutes)),
      el('span', '', t.stat.bosses(career?.bosses ?? 0)),
      el('span', '', t.stat.dragons(career?.dragons ?? 0)),
      el('h3', '', t.prestige),
      el('span', 'dim', t.prestigeHint),
      ...PRESTIGE.map((one, i) => el('span', '', t.prestigeMilestone(one.level, one.gold, i < (guild.prestige?.[hero.key] ?? 0))))
    )
    const line = (entry: Entry) => {
      const when = new Date(entry.at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })
      return el('p', '', `${when} · ${t.entry[entry.mood](entry.quest ?? t.unnamed)}`)
    }
    const entries = el('div', 'history')
    entries.append(...(record?.entries.length ? [...record.entries].reverse().map(line) : [el('p', 'dim', t.noDiary)]))
    history.replaceChildren(el('h3', '', t.history), entries)
  }

  return {
    form: who,
    deeds,
    specialization,
    history,
    guildBoxes,
    /** Puts the cursor in the name, for when the form has just opened. */
    focus: () => nameInput.select(),
    render
  }
}
