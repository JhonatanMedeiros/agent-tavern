import { el } from './dom.ts'
import type { strings } from './i18n.ts'

export type ExportAdapter = {
  prepare(): Promise<string>
  save?: (data: string) => Promise<{ status: 'saved' | 'cancelled' }>
}

export function portableView(t: ReturnType<typeof strings>, adapter: ExportAdapter) {
  const root = el('div', 'box')
  const prepare = el('button', 'demo', t.exportPrepare)
  const save = el('button', 'demo', t.exportSave)
  const status = el('span', 'dim')
  const copy = el('textarea')
  copy.readOnly = true
  copy.rows = 6
  copy.setAttribute('aria-label', t.exportCopy)
  copy.hidden = true
  save.hidden = true
  status.setAttribute('role', 'status')
  let ready = ''
  prepare.type = save.type = 'button'
  prepare.onclick = () => {
    prepare.disabled = true
    save.hidden = true
    copy.hidden = true
    ready = ''
    status.textContent = t.exportPreparing
    void adapter.prepare().then((json) => {
      ready = json
      copy.value = json
      save.hidden = !adapter.save
      copy.hidden = !!adapter.save
      status.textContent = adapter.save ? t.exportReady : t.exportUnsupported
    }).catch(() => { status.textContent = t.exportFailed }).finally(() => { prepare.disabled = false })
  }
  save.onclick = () => {
    if (!ready || !adapter.save) return
    save.disabled = true
    // Invoke while the click still has transient user activation.
    try {
      const result = adapter.save(ready)
      void result.then(({ status: outcome }) => {
        status.textContent = outcome === 'saved' ? t.exportSaved : t.exportCancelled
      }).catch(() => { status.textContent = t.exportFailed }).finally(() => { save.disabled = false })
    } catch {
      status.textContent = t.exportFailed
      save.disabled = false
    }
  }
  root.append(el('h3', '', t.exportGuild), el('span', 'dim', t.exportPrivacy), prepare, save, status, copy)
  return root
}
