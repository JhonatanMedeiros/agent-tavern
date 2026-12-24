/** What each class learns as it levels up. Pure data and rules. */
import type { Activity, HeroClass } from './model.ts'

export type Bonus = { attack?: number; defense?: number; luck?: number; gold?: number }

// The same ladder for every class, so the worker can pay a victory without knowing the class.
export const TIERS: { level: number; bonus: Bonus; on: Activity[] }[] = [
  { level: 1, bonus: {}, on: ['forge', 'other'] },
  { level: 2, bonus: { defense: 2 }, on: ['read', 'search'] },
  { level: 4, bonus: { attack: 3 }, on: ['run'] },
  { level: 8, bonus: { luck: 5, gold: 10 }, on: [] }
]

type Name = [icon: string, en: string, pt: string]

export const SKILLS: Record<HeroClass, [Name, Name, Name, Name]> = {
  mage: [['✨', 'Arcane bolt', 'Raio arcano'], ['🔮', 'Scrying', 'Vidência'], ['🔥', 'Fireball', 'Bola de fogo'], ['☄️', 'Meteor', 'Meteoro']],
  smith: [['🔨', 'Hammer blow', 'Martelada'], ['🔍', 'Keen eye', 'Olho de artesão'], ['⚒️', 'Red-hot strike', 'Golpe em brasa'], ['🌋', 'Great forge', 'Grande forja']],
  ranger: [['🏹', 'True arrow', 'Flecha certeira'], ['👁️', 'Eagle eye', 'Olho de águia'], ['🪤', 'Snare', 'Armadilha'], ['🌧️', 'Arrow rain', 'Chuva de flechas']],
  knight: [['⚔️', 'Sword slash', 'Corte de espada'], ['🛡️', 'Watchful guard', 'Guarda atenta'], ['🐎', 'Charge', 'Investida'], ['👑', 'Royal oath', 'Juramento real']],
  healer: [['🌿', 'Mending touch', 'Toque curativo'], ['📖', 'Old wisdom', 'Saber antigo'], ['💫', 'Smite', 'Castigo'], ['🕊️', 'Miracle', 'Milagre']],
  rogue: [['🗡️', 'Quick stab', 'Estocada'], ['🦉', 'Shadow watch', 'Espreita'], ['💨', 'Smoke bomb', 'Bomba de fumaça'], ['🌑', 'Night dance', 'Dança da noite']]
}

/** The strike that fits what the agent is doing; the first one when unknown or not learned yet. */
export function skillFor(activity: Activity | null, heroLevel: number): number {
  const index = TIERS.findIndex((tier) => activity !== null && tier.on.includes(activity) && heroLevel >= tier.level)
  return index < 0 ? 0 : index
}
