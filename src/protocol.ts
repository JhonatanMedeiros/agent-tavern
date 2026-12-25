import type { HeroClass, TavernState } from '../ui/model.ts'
import type { Garb } from '../ui/garb.ts'
import type { ForgedId } from '../ui/gear.ts'
import type { DecorId, ItemId, Slot } from '../ui/rpg.ts'
import type { WorkId } from '../ui/works.ts'
import type { BackupSlot } from './store.ts'

declare module 'orca' {
  interface PluginRequests {
    'tavern.state': { input: Record<string, never>; output: TavernState }
    'tavern.focus': { input: { key: string }; output: { focused: boolean } }
    'tavern.hero': { input: { key: string; name: string; heroClass: HeroClass }; output: { done: boolean } }
    /** Puts on an outfit the hero has earned. */
    'tavern.garb': { input: { key: string; garb: Garb }; output: { done: boolean } }
    'tavern.reset': { input: Record<string, never>; output: { done: boolean } }
    'tavern.restore': { input: { slot: BackupSlot }; output: { done: boolean } }
    /** Someone is at a screen; `close` puts the report of their absence away. */
    'tavern.visit': { input: { close?: boolean }; output: { done: boolean } }
    /** Says which project a legend came from. */
    'tavern.project': { input: { key: string; project: string }; output: { done: boolean } }
    /** The last chronicle was read, or put away. */
    'tavern.read': { input: Record<string, never>; output: { done: boolean } }
    'tavern.sound': { input: { on: boolean }; output: { done: boolean } }
    'tavern.buy': { input: { item: ItemId | DecorId }; output: { done: boolean } }
    'tavern.build': { input: { work: WorkId }; output: { done: boolean } }
    'tavern.equip': { input: { key: string; item: ItemId }; output: { done: boolean } }
    'tavern.unequip': { input: { key: string; slot: Slot }; output: { done: boolean } }
    /** Dresses everyone with the best spare pieces; `auto` does it for whoever arrives. */
    'tavern.outfit': { input: Record<string, never>; output: { done: boolean } }
    'tavern.auto': { input: { on: boolean }; output: { done: boolean } }
    'tavern.smith': { input: { item: ForgedId }; output: { done: boolean } }
  }
  interface PluginPanelEvents {
    'tavern.changed': TavernState
  }
}
