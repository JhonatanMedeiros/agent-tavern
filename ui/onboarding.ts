import { el } from './dom.ts'
import type { strings } from './i18n.ts'
import type { TavernState } from './model.ts'
import { newGuild } from './rpg.ts'

/** An offer is unobtrusive and only appears automatically for a guild without history. */
export function welcomeEligible(state: TavernState): boolean {
  const g = state.guild
  return !state.tutorialDismissed && !state.heroes.length && !Object.keys(state.journal).length && !(state.gone?.length) &&
    g.gold === newGuild().gold && !Object.keys(g.owned).length && !Object.keys(g.equipped).length &&
    !g.log.length && !g.decor?.length && !g.works && !g.building && !g.built?.length &&
    !g.done?.length && !Object.keys(g.careers ?? {}).length && !g.editions?.length
}

export function onboardingView(t: ReturnType<typeof strings>, actions: { start: () => void; show: (step: number) => void; close: (dismiss: boolean) => void }) {
  const root = el('section', 'box onboarding')
  root.setAttribute('aria-label', t.tutorial.title)
  const title = el('h3', '', t.tutorial.title)
  const text = el('p')
  const buttons = el('div', 'onboarding-actions')
  const next = el('button', 'demo')
  const close = el('button', 'demo')
  buttons.append(next, close)
  root.append(title, text, buttons)
  let step = -1
  function render() {
    text.textContent = step < 0 ? t.tutorial.welcome : t.tutorial.steps[step]!
    next.textContent = step < 0 ? t.tutorial.start : step === t.tutorial.steps.length - 1 ? t.tutorial.finish : t.tutorial.next
    close.textContent = step < 0 ? t.tutorial.skip : t.tutorial.close
  }
  next.onclick = () => {
    if (step < 0) { step = 0; actions.start() }
    else if (step === t.tutorial.steps.length - 1) { root.hidden = true; actions.close(true); return }
    else step++
    actions.show(step)
    render()
  }
  close.onclick = () => { root.hidden = true; actions.close(step < 0) }
  root.hidden = true
  return { root, offer: () => { step = -1; render(); root.hidden = false }, hide: () => { root.hidden = true } }
}
