import type { Mood } from './model.ts'

// Outline of the floor, as percentages of the hall picture (assets/tavern.webp).
export const FLOOR: [number, number][] = [
  [13, 64], [28, 56], [56, 51], [66, 50], [87, 64],
  [49, 90.5], [34, 81.5], [33, 83], [21, 77], [23, 71.5]
]

// Where each decoration stands: its foot (the middle, for the rug) and width, in percentages of the hall.
export const DECOR_SPOTS = {
  rug: [31, 71, 15],
  plant: [15, 65, 6.5],
  trophy: [79, 67, 5.5],
  suit: [23, 61, 6],
  aquarium: [64, 79, 9],
  dog: [32, 60, 8]
} as const

// Where a hero's feet can be: clear of tables and decorations, and all far enough apart that no two
// heroes cover each other. Those who need you stand in front, those at rest along the walls.
// The first four who call have room for their names too.
export const SPOTS: Record<Mood, [number, number][]> = {
  adventure: [[56, 53.5], [34, 67], [51, 66.5], [37, 56.5], [57, 61.7], [49, 53.5]],
  help: [[42, 83.5], [59, 76], [29.5, 79], [70, 72.5], [42.5, 72.5], [51.5, 85.5]],
  rest: [[26.5, 70.5], [74, 58], [18.5, 64], [82, 64], [27.5, 59], [64, 55]]
}

/**
 * A spot for each hero, given their moods in order. Working heroes wander, one spot further each
 * step. Once a mood has filled its spots, the rest borrow free ones, so that nobody shares.
 */
export function seat(moods: Mood[], step: number): [number, number][] {
  const count = (mood: Mood) => moods.filter((one) => one === mood).length
  // Borrowed from the end of each list, which its own mood reaches last.
  const free = (['rest', 'help', 'adventure'] as const).flatMap((mood) => SPOTS[mood].slice(count(mood)).reverse())
  const lent = Math.max(0, moods.length - (Object.keys(SPOTS) as Mood[]).reduce((sum, mood) => sum + Math.min(count(mood), SPOTS[mood].length), 0))
  const borrowed = free.slice(0, lent)
  const paths = SPOTS.adventure.filter((spot) => !borrowed.includes(spot))
  const taken: Record<Mood, number> = { adventure: 0, help: 0, rest: 0 }
  return moods.map((mood) => {
    const slot = taken[mood]++
    if (slot >= SPOTS[mood].length) return borrowed.shift() ?? SPOTS[mood][slot % SPOTS[mood].length]!
    return mood === 'adventure' ? paths[(slot + step) % paths.length]! : SPOTS[mood][slot]!
  })
}
