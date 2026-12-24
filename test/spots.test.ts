import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FLOOR, SPOTS } from '../ui/spots.ts'

function onFloor(x: number, y: number) {
  let inside = false
  for (let i = 0, j = FLOOR.length - 1; i < FLOOR.length; j = i++) {
    const [ax, ay] = FLOOR[i]!
    const [bx, by] = FLOOR[j]!
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  }
  return inside
}

test('every spot keeps the hero on the floor, jitter included', () => {
  for (const [mood, spots] of Object.entries(SPOTS)) {
    for (const [x, y] of spots) {
      for (const dx of [-3, 0, 3]) assert.ok(onFloor(x + dx, y), `${mood} ${x + dx},${y}`)
    }
  }
})
