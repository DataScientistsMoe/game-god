import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Game } from '../shared/model'

const steam = join(homedir(), 'Library/Application Support/Steam')
const labels: Record<string, string> = {
  '535930': '双点医院',
  '1043260': '角斗士公会经理',
  '2849080': '王国保卫战 5：联盟',
}

function read(path: string) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

export function scan(onInstall?: (id: string, directory: string, flags: number) => void) {
  const games = new Map<string, Game>()
  const folders = read(join(steam, 'steamapps/libraryfolders.vdf'))
  const libraries = new Set([steam])
  for (const match of folders.matchAll(/"path"\s+"(\/[^"]+)"/g)) libraries.add(match[1])
  for (const folder of libraries) {
    const apps = join(folder, 'steamapps')
    if (!existsSync(apps)) continue
    for (const file of readdirSync(apps)) {
      if (!/^appmanifest_\d+\.acf$/.test(file)) continue
      const data = read(join(apps, file))
      const fields = Object.fromEntries(
        Array.from(data.matchAll(/"(\w+)"\s+"([^"]*)"/g), ([, key, value]) => [key.toLowerCase(), value]),
      )
      const { appid: id, name, buildid, installdir, stateflags } = fields
      if (
        !name ||
        !/^\d+$/.test(id) ||
        !(Number(stateflags) & 4) ||
        !installdir ||
        !existsSync(join(apps, 'common', installdir))
      )
        continue
      onInstall?.(id, join(apps, 'common', installdir), Number(stateflags))
      const lastPlayed = Number(fields.lastplayed) * 1000
      games.set(id, { id, name, lastPlayed: Number.isSafeInteger(lastPlayed) && lastPlayed > 0 ? lastPlayed : undefined, build: buildid, installed: true, title: labels[id] || name, art: {} })
    }
  }
  return games
}

// Steam keeps both the original flat cache and newer hash-named subdirectories.
export function artwork(game: Game, files: Map<string, string>) {
  const root = join(steam, 'appcache/librarycache', game.id)
  if (!existsSync(root)) return
  const images = readdirSync(root, { recursive: true, encoding: 'utf8' })
  const choices = {
    icon: /(^|\/)[a-f0-9]{40}\.jpg$/,
    hero: /(^|\/)library_hero(_schinese)?\.jpg$/,
    cover: /(^|\/)library_(capsule|600x900)(_schinese)?\.jpg$/,
  }
  for (const kind of Object.keys(choices) as (keyof typeof choices)[]) {
    const image = images.find((path) => choices[kind].test(path))
    if (!image) continue
    const url = '/art/' + game.id + '/' + kind
    game.art[kind] = url
    files.set(url, join(root, image))
  }
}
