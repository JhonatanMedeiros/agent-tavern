import { after, test } from 'node:test'
import { deactivate } from '../src/worker.ts'

after(deactivate)
import { strict as assert } from 'node:assert'
import { renameGuild } from '../ui/guild-name.ts'
import { newGuild } from '../ui/rpg.ts'

test('guild names are trimmed, bounded, literal, and can be restored', () => {
  const guild = renameGuild(newGuild(), '  <b>Guild</b>  ')
  assert.equal(guild.name, '<b>Guild</b>')
  assert.equal(renameGuild(guild, 'x'.repeat(100)).name?.length, 60)
  assert.equal(renameGuild(guild, '   ').name, undefined)
})

import { start } from './fake-orca.ts'

test('a name alone survives reopening, reset backup and restore', async () => {
  const stored: Record<string, unknown> = {}
  let orca = await start({}, stored)
  assert.deepEqual(await orca.call('tavern.guildName', { name: '  <Guild>  ' }), { done: true })
  orca = await start({}, stored)
  assert.equal((await orca.state()).guild.name, '<Guild>')
  await orca.call('tavern.reset')
  assert.equal((await orca.state()).guild.name, undefined)
  assert.ok((await orca.state()).backups.some((one: any) => one.slot === 'reset'))
  assert.deepEqual(await orca.call('tavern.restore', { slot: 'reset' }), { done: true })
  orca = await start({}, stored)
  assert.equal((await orca.state()).guild.name, '<Guild>')
})
