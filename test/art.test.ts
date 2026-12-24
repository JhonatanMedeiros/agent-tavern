import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { DECOR_IDS, ITEM_IDS, MONSTERS, furnish, newGuild } from '../ui/rpg.ts'
import { REGIONS, monsterArt } from '../ui/world.ts'

const root = join(import.meta.dirname, '..')

test('every monster, item and decoration has its drawing', () => {
  const files = [
    ...REGIONS.flatMap((region) => Object.keys(MONSTERS).map((id) => monsterArt(region.id, id).slice(3))),
    ...ITEM_IDS.map((id) => `assets/item-${id}.webp`),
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
