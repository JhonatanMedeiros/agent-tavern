import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DECOR_IDS, ITEM_IDS, MONSTERS, furnish, newGuild } from '../ui/rpg.ts'
import { ACHIEVEMENTS } from '../ui/goals.ts'
import { type Pose, ICONS, heroArt } from '../ui/dom.ts'
import { STAGES, WORK_IDS } from '../ui/works.ts'
import { yardArt } from '../ui/yard.ts'
import { CLASSES } from '../ui/model.ts'
import { REGIONS, hallArt, monsterArt } from '../ui/world.ts'

const root = join(import.meta.dirname, '..')

test('every monster, item and decoration has its drawing', () => {
  const files = [
    ...REGIONS.flatMap((region) => Object.keys(MONSTERS).map((id) => monsterArt(region.id, id).slice(3))),
    ...REGIONS.map((region) => monsterArt(region.id, 'slime', true).slice(3)),
    ...CLASSES.flatMap((id) => ['help', 'sleep', 'attack'].map((pose) => heroArt(id, pose as Pose).slice(3))),
    ...[1, 3, 8].flatMap((top) => [0, 12].map((hour) => hallArt(top, hour).slice(3))),
    ...Object.values(ICONS).map((name) => `assets/icon-${name}.webp`),
    ...ACHIEVEMENTS.map((one) => `assets/medal-${one.id}.webp`),
    ...ITEM_IDS.map((id) => `assets/item-${id}.webp`),
    'assets/yard.webp',
    'assets/legends.webp',
    yardArt('site').slice(3),
    ...WORK_IDS.flatMap((id) => STAGES.map((_, i) => yardArt(id, i + 1).slice(3))),
    ...DECOR_IDS.map((id) => `assets/decor-${id}.webp`)
  ]
  assert.deepEqual(files.filter((file) => !existsSync(join(root, file))), [])
})

test('a decoration is paid for once, and only with enough gold', () => {
  const rich = { ...newGuild(), gold: 300 }
  const bought = furnish(rich, 'rug')!
  assert.equal(bought.gold, 100)
  assert.deepEqual(bought.decor, ['rug'])
  assert.equal(furnish(bought, 'rug'), null)
  assert.equal(furnish(bought, 'dog'), null)
})
