import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Mood } from '../ui/model.ts'
import { FLOOR, SPOTS, seat } from '../ui/spots.ts'

function onFloor(x: number, y: number) {
  let inside = false
  for (let i = 0, j = FLOOR.length - 1; i < FLOOR.length; j = i++) {
    const [ax, ay] = FLOOR[i]!
    const [bx, by] = FLOOR[j]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}

test('every spot keeps the hero on the floor, with room to spare', () => {
  for (const [mood, spots] of Object.entries(SPOTS)) {
    for (const [x, y] of spots) {
      for (const dx of [-3, 0, 3]) assert.ok(onFloor(x + dx, y), `${mood} ${x + dx},${y}`)
    }
  }
})

test('no two heroes share a spot, whatever the crowd is doing', () => {
  for (let help = 0; help <= 12; help++) {
    for (let busy = 0; help + busy <= 12; busy++) {
      const moods: Mood[] = [
        ...Array<Mood>(help).fill('help'), ...Array<Mood>(busy).fill('adventure'), ...Array<Mood>(12 - help - busy).fill('rest')
      ]
      for (const step of [0, 1, 5, 7]) {
        assert.equal(new Set(seat(moods, step).map(String)).size, 12, `${help} ${busy} ${step}`)
      }
    }
  }
})

test('those who stay put keep their spot while others wander', () => {
  const moods: Mood[] = ['help', 'adventure', 'rest']
  const [first, second] = [seat(moods, 0), seat(moods, 1)]
  assert.deepEqual([first[0], first[2]], [second[0], second[2]])
  assert.notDeepEqual(first[1], second[1])
})

test('spots are far enough apart for heroes not to cover each other', () => {
  const all = Object.values(SPOTS).flat()
  for (const [i, [ax, ay]] of all.entries()) {
    // A hero is about 7% of the hall wide; one much further back is seen over the shoulder.
    for (const [bx, by] of all.slice(0, i)) assert.ok(Math.hypot((ax - bx) / 7, (ay - by) / 8) >= 1, `${ax},${ay} ${bx},${by}`)
  }
})

test('the first four who call do not stand on the name of another', () => {
  const first = SPOTS.help.slice(0, 4)
  for (const [ax, ay] of first) {
    // A name is about 8% of the hall wide and 3% high, under the feet; a hero is 17% high.
    for (const [bx, by] of first) assert.ok(by <= ay || by - 17 >= ay + 3 || Math.abs(ax - bx) >= 7.5, `${bx},${by} on ${ax},${ay}`)
  }
})
