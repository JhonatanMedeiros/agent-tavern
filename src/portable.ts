import type { Save } from './store.ts'

/** Portable v1 contains the complete progress save, excluding local backups and visit state. */
export type PortableGuild = { format: 'agent-tavern'; version: 1; save: Save }

export function encodePortable(save: Save): string {
  return JSON.stringify({ format: 'agent-tavern', version: 1, save } satisfies PortableGuild)
}

// Slice by UTF-16 code units: even JSON escaping every unit stays below Orca's message limit.
export const PORTABLE_CHUNK_SIZE = 32 * 1024
export function portableChunks(save: Save): string[] {
  const json = encodePortable(save)
  const chunks: string[] = []
  for (let i = 0; i < json.length; i += PORTABLE_CHUNK_SIZE) chunks.push(json.slice(i, i + PORTABLE_CHUNK_SIZE))
  return chunks
}
