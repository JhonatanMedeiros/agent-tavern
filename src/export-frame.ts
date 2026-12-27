import type { OrcaFrameApi } from 'orca/frame'

/** Adapts the frame bridge to the portable export view. */
export function exportFrame(frame: OrcaFrameApi) {
  return {
    async prepare(): Promise<string> {
      const first = await frame.plugin.request('tavern.export', {})
      const chunks = [first.chunk]
      for (let index = 1; index < first.total; index++) {
        const part = await frame.plugin.request('tavern.export', { id: first.id, index })
        if (part.id !== first.id || part.index !== index || part.total !== first.total) throw new Error('Invalid export chunk')
        chunks.push(part.chunk)
      }
      return chunks.join('')
    },
    save: frame.files ? (data: string) => frame.files!.saveAs({ suggestedName: 'agent-tavern-guild.json', mimeType: 'application/json', data }) : undefined
  }
}
