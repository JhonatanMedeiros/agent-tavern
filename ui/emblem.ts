import type { Guild } from './rpg.ts'

export const SYMBOLS = ['⚔', '★', '✦', '♜'] as const
export const COLORS = ['#572c30', '#173d50', '#24452d', '#48345c'] as const
export type Emblem = { symbol: typeof SYMBOLS[number]; color: typeof COLORS[number] }
export const DEFAULT_EMBLEM: Emblem = { symbol: '⚔', color: '#572c30' }
export function setEmblem(guild: Guild, value: unknown): Guild | null {
  if (!value || typeof value !== 'object') return null
  const { symbol, color } = value as Emblem
  if (!SYMBOLS.includes(symbol) || !COLORS.includes(color)) return null
  return { ...guild, emblem: { symbol, color } }
}

export function emblemView(labels: { title: string; symbol: string; color: string; colors: string[] }, save: (value: Emblem) => void) {
  const root = document.createElement('div')
  root.className = 'box emblem-editor'
  const heading = document.createElement('h3'); heading.textContent = labels.title
  const preview = document.createElement('div'); preview.className = 'guild-emblem'
  preview.setAttribute('aria-label', labels.title)
  const symbolLabel = document.createElement('label'); symbolLabel.textContent = labels.symbol
  const symbol = document.createElement('select')
  for (const s of SYMBOLS) { const option = document.createElement('option'); option.value = s; option.textContent = s; symbol.append(option) }
  symbolLabel.append(symbol)
  const colorLabel = document.createElement('label'); colorLabel.textContent = labels.color
  const color = document.createElement('select')
  COLORS.forEach((c, i) => { const option = document.createElement('option'); option.value = c; option.textContent = labels.colors[i]!; color.append(option) })
  colorLabel.append(color)
  const changed = () => save({ symbol: symbol.value as Emblem['symbol'], color: color.value as Emblem['color'] })
  symbol.onchange = changed; color.onchange = changed
  root.append(heading, preview, symbolLabel, colorLabel)
  return { root, render(guild: Guild) { const e = setEmblem(guild, guild.emblem)?.emblem ?? DEFAULT_EMBLEM; symbol.value = e.symbol; color.value = e.color; preview.textContent = e.symbol; preview.style.backgroundColor = e.color } }
}
