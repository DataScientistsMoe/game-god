import { deflateRawSync, gzipSync, gunzipSync, inflateRawSync } from 'node:zlib'
import { decode, encode } from './ggm/nrbf'
import type { GameLanguage, LanguageChoice } from '../shared/gameLanguage'

export type Preference = { current: LanguageChoice; patch(target: GameLanguage): Buffer }
const limit = { maxOutputLength: 8 * 1024 * 1024 }
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
function check(value: unknown): asserts value {
  if (!value) throw Error('invalid')
}
function choice(value: string, zh: string, en: string): LanguageChoice {
  return value === zh ? 'zh' : value === en ? 'en' : 'other'
}

// Preserve formatting, unrelated settings and unknown fields. Never evaluate Lua.
function field(text: string, pattern: RegExp, zh: string, en: string, expected?: unknown): Preference {
  const matches = [...text.matchAll(pattern)]
  check(matches.length === 1)
  const [whole, prefix, value] = matches[0]
  check(expected === undefined || String(expected) === value)
  const i = matches[0].index! + prefix.length
  check(whole.startsWith(prefix + value))
  return {
    current: choice(value, zh, en),
    patch: target => Buffer.from(text.slice(0, i) + (target === 'zh' ? zh : en) + text.slice(i + value.length)),
  }
}
function optional(current: Preference, present: boolean): Preference {
  return present ? current : { ...current, current: 'default' }
}
function json(text: string) {
  const obj = JSON.parse(text.replace(/^\uFEFF/, ''))
  check(obj && typeof obj === 'object' && !Array.isArray(obj))
  return obj
}
export function preference(id: string, source: Buffer): Preference {
  if (id === '1043260') {
    const data = decode(source, 'GeneralSaveData')
    const key = 'selectedLanguage_GeneralSave'
    check(typeof data[key] === 'string' && encode(data).equals(source))
    return { current: choice(data[key], 'zh', 'en'), patch(language) {
      data[key] = language
      return encode(data)
    } }
  }
  if (id === '4243990') {
    const text = utf8.decode(gunzipSync(source, limit))
    // ES3 emits bare numeric keys in dictionaries such as hotKeyDict.
    // Normalize only the validation view, never the bytes written to the game.
    const validated = text.replace(/([,{]\s*)(-?\d+)(?=\s*:)/g, '$1"$2"')
    const value = json(validated).NativeData_3?.value?.l10nIndex
    check(Number.isSafeInteger(value))
    const pref = field(text, /("l10nIndex"\s*:\s*)(\d+)(?=\s*[,}])/g, '1', '0', value)
    return { current: pref.current, patch: language => gzipSync(pref.patch(language)) }
  }
  if (id === '2379780') {
    const text = utf8.decode(inflateRawSync(source, limit))
    check(/^\s*return\s*\{/.test(text) && /\}\s*$/.test(text))
    const pref = field(text, /(\["language"\]\s*=\s*")([\w-]+)"/g, 'zh_CN', 'en-us')
    return { current: pref.current, patch: language => deflateRawSync(pref.patch(language)) }
  }
  let text = utf8.decode(source)
  switch (id) {
    case '413150':
      check(/<StartupPreferences\b/.test(text) && /<\/StartupPreferences>\s*$/.test(text))
      return field(text, /(<languageCode>)([\w-]+)<\/languageCode>/g, 'zh', 'en')
    case '105600': {
      const value = json(text).Language
      check(typeof value === 'string')
      return field(text, /("Language"\s*:\s*")([\w-]+)"/g, 'zh-Hans', 'en-US', value)
    }
    case '535930': {
      const value = json(text)._languagePreferences?._selectedLanguage
      check(typeof value === 'string')
      return field(text, /("_selectedLanguage"\s*:\s*")([\w-]+)"/g, 'SimplifiedChinese', 'English', value)
    }
    case '2849080':
      check(/^\s*local obj1 = \{/.test(text) && /return obj1\s*$/.test(text))
      return field(text, /(\["locale"\]\s*=\s*")([\w-]+)"/g, 'zh-Hans', 'en')
    case '1145360': {
      check(/^\s*\{[\s\S]*\}\s*$/.test(text))
      const present = /^\s*Language\b/m.test(text)
      if (!present) text = text.replace('{', '{\n  Language = "en"')
      return optional(field(text, /(^[ \t]*Language\s*=\s*")([\w-]+)"/gm, 'zh-CN', 'en'), present)
    }
    case '1367550': {
      check(/<plist\b[^>]*>\s*<dict>/.test(text) && /<\/dict>\s*<\/plist>\s*$/.test(text))
      const present = text.includes('<key>language</key>')
      if (!present) text = text.replace('<dict>', '<dict>\n\t<key>language</key>\n\t<integer>0</integer>')
      // The macOS launcher persists a zero-based row number, not a locale string.
      return optional(field(text, /(<key>language<\/key>\s*<integer>)(\d+)<\/integer>/g, '10', '0'), present)
    }
    default: throw Error('unsupported')
  }
}
