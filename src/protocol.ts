import type { HeroClass, TavernState } from '../ui/model.ts'
import type { Garb } from '../ui/garb.ts'
import type { ForgedId } from '../ui/gear.ts'
import type { DecorId, ItemId, Slot } from '../ui/rpg.ts'
import type { WorkId } from '../ui/works.ts'
import type { BackupSlot } from './store.ts'

declare module 'orca' {
  interface PluginRequests {
    'tavern.export': { input: { id?: number; index?: number }; output: { id: number; index: number; total: number; chunk: string } }
    'tavern.import.start': { input: Record<string, never>; output: { id: number } }
    'tavern.import.chunk': { input: { id: number; chunk: string }; output: { done: boolean } }
    'tavern.import.preview': { input: { id: number }; output: { valid: boolean; heroes?: number; gold?: number } }
    'tavern.import.confirm': { input: { id: number }; output: { result: 'done' | 'stale' | 'failed' } }
    'tavern.import.cancel': { input: { id: number }; output: { done: boolean } }
    'tavern.state': { input: Record<string, never>; output: TavernState }
    'tavern.focus': { input: { key: string }; output: { focused: boolean } }
    'tavern.specialize': { input: { key: string; specialization: import('../ui/specialization.ts').Specialization }; output: { done: boolean } }
    'tavern.hero': { input: { key: string; name: string; heroClass: HeroClass; nickname?: string }; output: { done: boolean } }
    /** Puts on an outfit the hero has earned. */
    'tavern.garb': { input: { key: string; garb: Garb }; output: { done: boolean } }
    'tavern.reset': { input: Record<string, never>; output: { done: boolean } }
    'tavern.restore': { input: { slot: BackupSlot }; output: { done: boolean } }
    /** Someone is at a screen; `close` puts the report of their absence away. */
    'tavern.tutorial.dismiss': { input: Record<string, never>; output: { done: boolean } }
    'tavern.visit': { input: { close?: boolean }; output: { done: boolean } }
    /** Says which project a legend came from. */
    'tavern.project': { input: { key: string; project: string }; output: { done: boolean } }
    /** The last chronicle was read, or put away. */
    'tavern.read': { input: Record<string, never>; output: { done: boolean } }
    'tavern.event': { input: { start: number; accept: boolean }; output: { done: boolean } }
    'tavern.guildName': { input: { name: string }; output: { done: boolean } }
    'tavern.emblem': { input: { emblem: import('../ui/emblem.ts').Emblem }; output: { done: boolean } }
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
