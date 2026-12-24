import type { TavernState } from '../ui/model.ts'
import type { ItemId, Slot } from '../ui/rpg.ts'

declare module 'orca' {
  interface PluginRequests {
    'tavern.state': { input: Record<string, never>; output: TavernState }
    'tavern.focus': { input: { key: string }; output: { focused: boolean } }
    'tavern.sound': { input: { on: boolean }; output: { done: boolean } }
    'tavern.buy': { input: { item: ItemId }; output: { done: boolean } }
    'tavern.equip': { input: { key: string; item: ItemId }; output: { done: boolean } }
    'tavern.unequip': { input: { key: string; slot: Slot }; output: { done: boolean } }
  }
  interface PluginPanelEvents {
    'tavern.changed': TavernState
  }
}
