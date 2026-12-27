import type { Guild } from './rpg.ts'

export const MAX_GUILD_NAME = 60

export function renameGuild(guild: Guild, value: unknown): Guild {
  const name = typeof value === 'string' ? Array.from(value.trim()).slice(0, MAX_GUILD_NAME).join('').trim() : ''
  const { name: _old, ...rest } = guild
  return name ? { ...rest, name } : rest
}
