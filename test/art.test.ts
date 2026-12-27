import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { isLegendary, legendaryArt } from '../ui/legendary-gear.ts'
import { DECOR_IDS, ITEM_IDS, MONSTERS, furnish, newGuild } from '../ui/rpg.ts'
import { ACHIEVEMENTS } from '../ui/goals.ts'
import { ICONS, TALL, garbArt } from '../ui/dom.ts'
import { type Garb, GARBS } from '../ui/garb.ts'
import { STAGES, WORK_IDS } from '../ui/works.ts'
import { yardArt } from '../ui/yard.ts'
import { type HeroClass, CLASSES } from '../ui/model.ts'
import { REGIONS, hallArt, monsterArt } from '../ui/world.ts'

const root = join(import.meta.dirname, '..')
const POSES = [null, 'help', 'sleep', 'attack', 'walk'] as const
const drawing = (heroClass: HeroClass, garb: Garb, pose: (typeof POSES)[number]) => garbArt(heroClass, garb, pose).slice(3)

test('every monster, item and decoration has its drawing', () => {
  const files = [
    ...REGIONS.flatMap((region) => Object.keys(MONSTERS).map((id) => monsterArt(region.id, id).slice(3))),
    ...REGIONS.map((region) => monsterArt(region.id, 'slime', true).slice(3)),
    ...CLASSES.flatMap((id) => GARBS.flatMap((garb) => POSES.map((pose) => drawing(id, garb, pose)))),
    ...[1, 3, 8].flatMap((top) => [0, 12].map((hour) => hallArt(top, hour).slice(3))),
    ...Object.values(ICONS).map((name) => `assets/icon-${name}.webp`),
    ...ACHIEVEMENTS.map((one) => `assets/medal-${one.id}.webp`),
    ...ITEM_IDS.map((id) => `assets/item-${isLegendary(id) ? legendaryArt[id] : id}.webp`),
    'assets/yard.webp',
    'assets/legends.webp',
    yardArt('site').slice(3),
    ...WORK_IDS.flatMap((id) => STAGES.map((_, i) => yardArt(id, i + 1).slice(3))),
    ...DECOR_IDS.map((id) => `assets/decor-${id}.webp`)
  ]
  assert.deepEqual(files.filter((file) => !existsSync(join(root, file))), [])
})

test('the screens know how tall each outfit is drawn', () => {
  const heightOf = (file: string) => {
    const bytes = readFileSync(join(root, file))
    // The extended format, which every picture with a clear background is in, tells its size here.
    assert.equal(bytes.toString('latin1', 12, 16), 'VP8X', file)
    return bytes.readUIntLE(27, 3) + 1
  }
  for (const id of CLASSES) {
    for (const garb of GARBS) {
      // A drawing that is missing is for the test above to tell.
      for (const pose of POSES.filter((one) => existsSync(join(root, drawing(id, garb, one))))) {
        const [file, first] = [drawing(id, garb, pose), drawing(id, 1, pose)]
        assert.ok(Math.abs(heightOf(file) - heightOf(first) * TALL[id][garb]) <= 1, file)
      }
    }
  }
})

test('a decoration is paid for once, and only with enough gold', () => {
  const rich = { ...newGuild(), gold: 300 }
  const bought = furnish(rich, 'rug')!
  assert.equal(bought.gold, 100)
  assert.deepEqual(bought.decor, ['rug'])
  assert.equal(furnish(bought, 'rug'), null)
  assert.equal(furnish(bought, 'dog'), null)
})
