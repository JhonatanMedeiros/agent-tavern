import type { TavernState } from '../ui/model.ts'

declare module 'orca' {
  interface PluginRequests {
    'tavern.state': { input: Record<string, never>; output: TavernState }
    'tavern.focus': { input: { key: string }; output: { focused: boolean } }
  }
  interface PluginPanelEvents {
    'tavern.changed': TavernState
  }
}
