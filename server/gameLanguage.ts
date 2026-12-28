import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { scan } from './steam'
import { preference } from './languageFormats'
import type { GameLanguage, LanguageChange, LanguageState, LanguageIssue } from '../shared/gameLanguage'

const supported: Record<string, [string, RegExp]> = {
  '413150': ['16826371', /^(Stardew ?Valley|StardewModdingAPI)(\.bin\.osx)?$/i],
  '105600': ['27049944', /^(Terraria|GameGod)(\.bin\.osx|\.exe)$|^Terraria$/i],
  '1043260': ['23600457', /^Gladiator Manager$/i],
  '535930': ['20226401', /^(Two Point Hospital|TPH)$/i],
  '4243990': ['27492202', /^PathOfIdle$/i],
  '1145360': ['10929685', /^Game\.macOS$/i],
  '1649950': ['26082946', /^News Tower$/i],
  '1367550': ['22944017', /^Kingdom Rush Vengeance$/i],
  '2379780': ['17459173', /^(Balatro|Balatro\.app\/Contents\/MacOS\/love)$/i],
  '2849080': ['22337238', /^(Kingdom Rush Alliance|Kingdom Rush Alliance\.app\/Contents\/MacOS\/love)$/i],
}
function fail(issue: LanguageIssue): never { throw Error(issue) }
const domain = 'com.Sparrow-Night.News-Tower'
const key = 'Locale Setting'
const defaults = (...argv: string[]) => execFileSync('/usr/bin/defaults', argv, { encoding:'utf8', timeout:2500, stdio:['ignore','pipe','pipe'] })
const mac = {
  build(id: string): string | false | undefined {
    let ready = false
    const games = scan((app, _, flags) => { if (app === id) ready = flags === 4 })
    return ready && games.get(id)?.build
  },
  processes() {
    return execFileSync('/bin/ps', ['-axo','comm='], { encoding:'utf8', timeout:2000, maxBuffer:4*1024*1024 }).split('\n')
  },
  readNews() {
    const xml = defaults('export', domain, '-')
    if (!xml.includes('<key>'+key+'</key>')) return null
    const value = xml.match(/<key>Locale Setting<\/key>\s*<integer>(\d+)<\/integer>/)?.[1]
    if (!value) fail('invalid')
    return Number(value)
  },
  setNews(index: number | null) {
    if (index === null) defaults('delete', domain, key)
    else defaults('write', domain, key, '-int', String(index))
  },
}

const stat = (file: string) => lstatSync(file, {throwIfNoEntry:false})
function safe(file: string) {
  for (let p = resolve(file); p !== '/'; p = dirname(p)) {
    if (stat(p)?.isSymbolicLink()) fail('invalid')
  }
  return file
}
function read(file: string) {
  const info = stat(safe(file))
  if (!info) return null
  if (!info.isFile() || info.nlink !== 1 || info.size > 8*1024*1024) fail('invalid')
  return readFileSync(file)
}
function replace(file: string, bytes: Buffer) {
  const mode = stat(safe(file))?.mode ?? 0o600
  mkdirSync(dirname(file), {recursive:true})
  const tmp = file + '.' + randomUUID()
  try {
    writeFileSync(tmp, bytes, {flag:'wx', mode:mode & 0o777, flush:true})
    renameSync(tmp, file)
  } finally { rmSync(tmp, {force:true}) }
}

function location(id: string, home: string, config: string) {
  const app = (name: string) => join(home, 'Library/Application Support', name)
  switch (id) {
    case '413150': return join(config, 'StardewValley/startup_preferences')
    case '105600': return app('Terraria/config.json')
    case '2379780': return app('Balatro/settings.jkr')
    case '2849080': return app('kingdom_rush_alliance/settings.lua')
    case '1367550': return join(home, 'Documents/Kingdom Rush Vengeance/config.plist')
    case '4243990': return app('SmallMill/PathOfIdle/NativeData.es3')
    case '1043260': return app('com.Company.ProductName/Save_General_V1.ggm')
    case '535930': {
      const base = safe(app('com.twopointstudios.twopointhospital/Cloud'))
      if (!stat(base)) fail('missing')
      const dirs = readdirSync(base).filter(name => /^\d+$/.test(name))
      if (!dirs.length) fail('missing')
      if (dirs.length !== 1) fail('multiple')
      return join(base, dirs[0], 'preferences.json')
    }
    case '1145360': {
      const base = safe(app('Supergiant Games/Hades'))
      const active = read(join(base,'activeProfile'))
      let name = 'Profile1'
      if (active) {
        name = active.subarray(8).toString('ascii')
        if (active.length < 9 || active.toString('ascii',0,4) !== 'SGB1' ||
            active.readUInt32LE(4) !== active.length-8 || !/^Profile[1-9]\d?$/.test(name)) fail('invalid')
      } else if (stat(base)) {
        const profiles = new Set(readdirSync(base).map(f=>f.match(/^(Profile\d+)\.(sav|sjson)$/)?.[1]).filter(Boolean))
        if (profiles.size > 1) fail('multiple')
        name = [...profiles][0] || name
      }
      return join(base, name+'.sjson')
    }
    default: fail('unsupported')
  }
}

// Only seed formats that merge individual preferences with game defaults.
// Never create global progress, cloud data or a farm.
function firstRun(id: string, language: GameLanguage) {
  const zh = language === 'zh'
  switch (id) {
    case '105600': return Buffer.from(JSON.stringify({Language:zh?'zh-Hans':'en-US'}))
    case '2379780': return deflateRawSync('return {["language"]="'+(zh?'zh_CN':'en-us')+'",}')
    case '1367550': return Buffer.from('<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict><key>language</key><integer>'+(zh?10:0)+'</integer></dict></plist>')
    case '1145360': return Buffer.from('{\n  Language = "'+(zh?'zh-CN':'en')+'"\n}\n')
    default: fail('missing')
  }
}

export function gameLanguages(builds: string, home = homedir(), platform = mac,
  config = home === homedir() && process.env.XDG_CONFIG_HOME || join(home,'.config')) {
  function access(id: string, change?: LanguageChange): LanguageState {
    if (!Object.hasOwn(supported,id) || platform.build(id) !== supported[id][0]) fail('unsupported')
    const isRunning = () => platform.processes().some(path => {
      const name = path.trim().split('/').pop()!
      const pattern = supported[id][1]
      return pattern.test(name) || pattern.test(path.trim().split('/').slice(-4).join('/')) ||
        (name === 'love' && (id === '2379780' || id === '2849080') && !path.includes('.app/'))
    })
    const running = isRunning()
    const news = id === '1649950'
    const file = news ? key : location(id, home, config)
    // News Tower uses PlayerPrefs. Zero follows Steam, entries 1 and 8 are English and Simplified Chinese.
    const index = news ? platform.readNews() : null
    const original = news ? Buffer.from(JSON.stringify(index)) : read(file)
    const revision = createHash('sha256').update(id).update(file).update(original ?? 'missing').digest('hex')
    const pref = !news && original ? preference(id, original) : null
    if (!original && !['105600','2379780','1367550','1145360'].includes(id)) fail('missing')
    const current = news ? (index === 8 ? 'zh' : index === 1 ? 'en' : index ? 'other' : 'default') : pref?.current ?? 'default'
    if (!change) return {current,revision,running}
    if (running) fail('busy')
    if (change.revision !== revision) fail('changed')
    const language = change.language
    if (language !== 'zh' && language !== 'en') fail('invalid')
    if (current === language) return {current,revision,running}
    const bytes = news ? null : pref ? pref.patch(language) : firstRun(id, language)
    if (bytes && preference(id,bytes).current !== language) fail('invalid')
    const verifySource = () => {
      if (isRunning()) fail('busy')
      if (news) {
        if (platform.readNews() !== index) fail('changed')
        return
      }
      const now = read(file)
      if (location(id,home,config) !== file || (original ? !now?.equals(original) : now !== null)) fail('changed')
    }
    verifySource()
    if (original) {
      const backup = join(builds,'Backups/GameLanguage',id,news ? 'locale.json' : file.split('/').pop()!)
      replace(backup,original)
      if (!read(backup)?.equals(original)) fail('failed')
    }
    verifySource()
    if (news) {
      const next = language === 'zh' ? 8 : 1
      platform.setNews(next)
      if (platform.readNews() !== next) fail('failed')
    } else if (bytes) {
      replace(file,bytes)
      if (!read(file)?.equals(bytes)) fail('failed')
    }
    return access(id)
  }
  return (id: string, change?: LanguageChange): LanguageState => {
    try { return access(id, change) }
    catch (error) {
      const code = error instanceof Error ? error.message : ''
      const known = ['missing','invalid','busy','unsupported','changed','multiple']
      return {issue:known.includes(code) ? code as LanguageIssue : 'failed'}
    }
  }
}
