import assert from 'node:assert/strict'
import { after, mock, test } from 'node:test'
import { deactivate } from '../src/worker.ts'
import { start } from './fake-orca.ts'

after(deactivate)

test('shows a tool while it runs, and never stands in its way', async () => {
  let now = 1_000_000
  mock.method(Date, 'now', () => now)
  const agent = { terminalId: 't', title: null, agent: 'claude', state: 'working', stateStartedAt: now }
  const orca = await start({ w: [agent] })
  await orca.state()
  const doing = async () => (await orca.state()).heroes[0].activity
  const event = { terminalId: 't', tool: 'Bash', input: { command: 'do-not-keep' } }

  assert.equal(orca.hooks['agent.tool.before']!(event), undefined)
  assert.equal(await doing(), 'run')
  now += 5 * 60_000
  assert.equal(await doing(), 'run')
  orca.hooks['agent.tool.after']!(event)
  now += 10_000
  assert.equal(await doing(), 'run')
  now += 30_000
  assert.equal(await doing(), null)

  // A tool whose end is never reported does not last for ever.
  orca.hooks['agent.tool.before']!(event)
  now += 31 * 60_000
  assert.equal(await doing(), null)
  assert.ok(!JSON.stringify(orca.stored).includes('do-not-keep'))
})
