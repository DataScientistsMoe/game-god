import type { Game } from '../shared/model'
import { en, type Language } from './i18n'

// Steam Charts 30-day snapshot, shared with docs/wiki/Popularity.md via the guide test.
// New games without a rank sort alphabetically after the ranked titles.
export const popularity = ['413150','105600','2379780','1145360','535930','4243990','2849080','1367550','1649950','1043260']
const ranks = new Map(popularity.map((id, index) => [id, index]))
const aliases: Record<string,string> = {
  '413150': '星露谷 xlg xlgwy xingluguwuyu sdv stardewvalley',
  '105600': '泰拉 tlry tailaruiya terraria',
  '2379780': '小丑 xcp xiaochoupai balatro',
  '1145360': '哈迪斯 hds hadisi hades',
  '535930': '双点 sdyy shuangdianyiyuan tph two point hospital',
  '4243990': '放置 fzzl fangzhizhilu poi path of idle',
  '2849080': '王国保卫战5 王国联盟 王国5 王国保卫战联盟 wgbwz5 wangguobaoweizhan lianmeng kr5 kra kingdom rush alliance',
  '1367550': '王国复仇 王国保卫战4 wgbwz wangguobaoweizhan fuchou kr4 krv kingdom rush vengeance',
  '1649950': '新闻 xwds xinwendasha nt news tower',
  '1043260': '角斗士 jds jdsghjl jiaodoushigonghuijingli ggm gladiator guild manager',
}
export type Shelf = 'all' | 'recent' | 'favorites'
export type Order = 'smart' | 'popular' | 'name'
export type History = Record<string, number>
export type Options = {
  shelf: Shelf; order: Order; language: Language; search: string
  supportedOnly: boolean; installedOnly: boolean; favorites: string[]; history: History
}
export function loadList<T>(key: string, fallback: T, valid: (value: T) => boolean): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (value && valid(value)) return value
  } catch { /* A malformed preference must not break the library. */ }
  return fallback
}
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
export function libraryRows(games: Game[], options: Options, now = Date.now()) {
  const { shelf, order, favorites, history, language, search } = options
  const terms = search.trim().split(/\s+/).map(normalize).filter(Boolean)
  const loved = new Set(favorites)
  const collator = new Intl.Collator(language, { numeric:true, sensitivity:'base' })
  const rows = games.flatMap(game => {
    const {id, title, installed} = game
    const favorite = loved.has(id)
    if ((options.supportedOnly && !game.trainer) || (options.installedOnly && !installed) ||
        (shelf === 'favorites' && !favorite)) return []
    const played = installed ? Math.max(0, ...[history[id],game.lastPlayed].filter((v): v is number =>
      typeof v === 'number' && v <= now && v > now - 30 * 86400000)) : 0
    if (shelf === 'recent' && !played) return []
    const english = en(title)
    const name = language === 'en' ? english : title
    const fields = [title,english,game.name,...(terms.length===1?[id]:[]),...(aliases[id] ?? '').split(' ')].map(normalize)
    if (!terms.every(term => fields.some(field => field.includes(term)))) return []
    const exact = terms.length > 0 && fields.includes(terms.join(''))
    return [{game,name,played,favorite,exact,rank:ranks.get(id) ?? Infinity}]
  })
  type Row = typeof rows[number]
  const byName = (a:Row,b:Row) => collator.compare(a.name,b.name) || a.game.id.localeCompare(b.game.id)
  const byHeat = (a:Row,b:Row) => a.rank - b.rank || byName(a,b)
  const byTime = (a:Row,b:Row) => b.played - a.played || byHeat(a,b)
  const smart = order === 'smart' && shelf === 'all'
  const recent = new Set(smart ? rows.filter(row => row.played).sort(byTime).slice(0,3) : [])
  const group = (row:Row) => recent.has(row) ? 0 : smart && row.favorite ? 1 : 2
  rows.sort((a,b) => Number(b.exact) - Number(a.exact) || group(a) - group(b) ||
    (shelf === 'recent' || recent.has(a) ? byTime(a,b) : order === 'name' ? byName(a,b) : byHeat(a,b)))
  return rows.map(row => ({...row, section: terms.length ? 'results' : shelf !== 'all' ? shelf :
    recent.has(row) ? 'recent' : smart && row.favorite ? 'favorites' :
    order === 'name' ? 'name' : row.rank === Infinity ? 'other' : 'popular'} as const))
}
