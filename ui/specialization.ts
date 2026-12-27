/** Veteran paths apply to every base class and leave equipment untouched. */
export const SPECIALIZATIONS = ['champion', 'guardian'] as const
export type Specialization = (typeof SPECIALIZATIONS)[number]
export const SPECIALIZATION_LEVEL = 8
export const isSpecialization = (value: unknown): value is Specialization =>
  typeof value === 'string' && (SPECIALIZATIONS as readonly string[]).includes(value)
export function chooseSpecialization(level: number, value: unknown): Specialization | null {
  return level >= SPECIALIZATION_LEVEL && isSpecialization(value) ? value : null
}
export function specializationBonus(value: Specialization | undefined) {
  return value === 'champion' ? { attack: 5, defense: 0 } : value === 'guardian' ? { attack: 0, defense: 5 } : { attack: 0, defense: 0 }
}
