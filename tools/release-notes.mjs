import { readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync('orca-plugin.json', 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(version) || process.argv[2] !== 'v' + version) {
  throw new Error(`Expected tag v${version}, got ${process.argv[2]}`)
}

const sections = readFileSync('CHANGELOG.md', 'utf8').split(/^## /m)
const notes = sections.find(section => section.startsWith(version + '\n'))?.slice(version.length).trim()
if (!notes) throw new Error(`Missing changelog entry for ${version}`)
console.log(notes)
