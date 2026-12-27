import type { strings } from './i18n.ts'
import { el } from './dom.ts'
import { IMPORT_CHUNK, IMPORT_MAX } from '../src/import-codec.ts'

/** File contents stay in the screen and worker; the preview shows only aggregate progress. */
export function importView(t: ReturnType<typeof strings>, refresh: () => Promise<void>) {
  const root = el('div', 'box')
  const input = el('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  const fileLabel = el('label', '', t.importFileLabel)
  fileLabel.append(input)
  const pasteLabel = el('label', '', t.importPasteLabel)
  const paste = el('textarea')
  paste.rows = 4
  pasteLabel.append(paste)
  const previewButton = el('button', 'demo', t.importPastePreview)
  previewButton.type = 'button'
  const status = el('p', 'dim')
  status.setAttribute('role', 'status')
  const confirm = el('button', 'demo danger', t.importConfirm)
  const cancel = el('button', 'demo', t.importCancel)
  confirm.type = cancel.type = 'button'
  confirm.hidden = cancel.hidden = true
  root.append(el('h3', '', t.importTitle), el('p', 'dim', t.importPrivacy), fileLabel, pasteLabel, previewButton, status, confirm, cancel)
  let id: number | undefined
  let generation = 0
  const clear = () => { confirm.hidden = cancel.hidden = true; input.value = '' }
  async function discard() {
    generation++
    const old = id
    id = undefined
    clear()
    if (old !== undefined) await orca.plugin.request('tavern.import.cancel', { id: old }).catch(() => {})
  }
  async function prepare(read: () => Promise<string>) {
    await discard()
    const current = generation
    try {
      const text = await read()
      if (new TextEncoder().encode(text).length > IMPORT_MAX) throw new Error('large')
      if (current !== generation) return
      const started = await orca.plugin.request('tavern.import.start', {})
      if (current !== generation) { await orca.plugin.request('tavern.import.cancel', { id: started.id }); return }
      id = started.id
      for (let i = 0; i < text.length; i += IMPORT_CHUNK) {
        const response = await orca.plugin.request('tavern.import.chunk', { id, chunk: text.slice(i, i + IMPORT_CHUNK) })
        if (current !== generation) return
        if (!response.done) throw new Error('chunk')
      }
      const preview = await orca.plugin.request('tavern.import.preview', { id })
      if (current !== generation) return
      if (!preview.valid || preview.heroes === undefined || preview.gold === undefined) throw new Error('invalid')
      status.textContent = t.importPreview(preview.heroes, preview.gold)
      confirm.hidden = cancel.hidden = false
    } catch {
      if (current !== generation) return
      await discard()
      status.textContent = t.importInvalid
    }
  }
  input.onchange = () => {
    const file = input.files?.[0]
    if (file) void prepare(async () => {
      if (file.size > IMPORT_MAX) throw new Error('large')
      return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    })
  }
  previewButton.onclick = () => { const text = paste.value; paste.value = ''; void prepare(async () => text) }
  cancel.onclick = () => { void discard(); status.textContent = t.importCancelled }
  confirm.onclick = async () => {
    if (id === undefined) return
    const selected = id
    id = undefined
    generation++
    clear()
    status.textContent = t.importWorking
    try {
      const result = await orca.plugin.request('tavern.import.confirm', { id: selected })
      status.textContent = result.result === 'done' ? t.importDone : result.result === 'stale' ? t.importStale : t.importFailed
      if (result.result === 'done') await refresh()
    } catch { status.textContent = t.importFailed }
  }
  return root
}
