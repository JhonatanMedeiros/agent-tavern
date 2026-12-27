import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decodeImport } from '../src/import-codec.ts'
import { encodePortable } from '../src/portable.ts'
import { newGuild, stats } from '../ui/rpg.ts'
import { newRoster } from '../ui/roster.ts'
import { fit } from '../src/store.ts'

test('a portable save retains all four features and rejects malformed fields', () => {
  const save = {
    journal: {}, roster: newRoster(),
    guild: { ...newGuild(), owned: { dawnblade: 1, cat: 1 }, equipped: { hero: { weapon: 'dawnblade' as const, pet: 'cat' as const } },
      specializations: { hero: 'champion' as const }, companions: { hero: { cat: 3 } } },
    dungeons: [{ clan: 'project', members: ['hero'], contributions: 1, defeated: false, receipts: ['task'] }]
  }
  const read = (value: typeof save) => decodeImport(encodePortable(value))
  assert.deepEqual(read(save), save)
  assert.equal(stats(save.guild, 'hero', 8).attack, stats({ ...save.guild, specializations: {} }, 'hero', 8).attack + 5)
  assert.equal(read({ ...save, dungeons: [{ ...save.dungeons[0]!, contributions: 2 }] }), null)
  assert.equal(read({ ...save, guild: { ...save.guild, companions: { hero: { cat: 11 } } } }), null)
  assert.equal(decodeImport(encodePortable({ journal: {}, guild: newGuild(), roster: newRoster() }))?.guild.gold, newGuild().gold)
})

test('a full save gives up an unattended dungeon before any history', () => {
  const entries = [{ at: 1, mood: 'rest' as const, quest: 'x'.repeat(100) }]
  const journal = Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`h${i}`, { entries, quests: 1, seen: i }]))
  const dungeons = [{ clan: 'away', members: ['gone'], contributions: 0, defeated: false, receipts: [], day: 1, tasks: [] }]
  const save = { journal, guild: { ...newGuild(), name: 'y'.repeat(220 * 1024 - 1000) }, roster: newRoster(), dungeons }
  const full = { ...save, dungeons: [{ ...dungeons[0]!, clan: 'z'.repeat(2000) }] }
  const fitted = fit(full, new Set(['h0']))
  assert.deepEqual(fitted.dungeons, [])
  assert.equal(Object.keys(fitted.journal).length, 4)
})
