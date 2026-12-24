import type { Mood } from './model.ts'

// Outline of the floor, as percentages of the hall picture (assets/tavern.webp).
export const FLOOR: [number, number][] = [
  [13, 64], [28, 56], [56, 51], [66, 50], [87, 64],
  [49, 90.5], [34, 81.5], [33, 83], [21, 77], [23, 71.5]
]

// Where a hero's feet can be. Kept away from the edges to leave room for the name.
export const SPOTS: Record<Mood, [number, number][]> = {
  adventure: [[56, 58], [36, 71], [56, 67], [30, 65], [63, 57], [43, 71]],
  help: [[40, 77], [61, 76], [30, 72], [53, 82], [68, 70], [35, 64]],
  rest: [[26, 68], [73, 65], [22, 65], [61, 79], [70, 59], [39, 80]]
}
