import {
  Boxes,
  CircleDot,
  Diamond,
  Layers,
  Package,
  Shirt,
  ArrowUpRight,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react'
import { useState } from 'react'
import type { Category } from '../shared/model'
import {
  type Entry,
  type Facet,
  type Filters,
  facets,
  facetOptions,
  emptyFilters,
  setsOnly,
  noSet,
} from './catalog'

const groups = [
  { key: '奇物', icon: CircleDot },
  { key: '符文', icon: Diamond },
  { key: '资源', icon: Layers },
  { key: '道具／宝箱', icon: Package },
]
const titles: Record<Facet, string> = {
  quality: '物品品质',
  part: '装备部位',
  grade: '装备质量',
  subtype: '小类',
}

export function CatalogFilters({
  entries,
  category,
  filters,
  update,
  openGear,
}: {
  entries: Entry[]
  category: Category
  filters: Filters
  update: (f: Filters) => void
  openGear: () => void
}) {
  const [collapsed, collapse] = useState(false)
  const gear = category.layout === 'equipment'
  const counts = new Map<string, number>()
  for (const { info } of entries) counts.set(info.group, (counts.get(info.group) ?? 0) + 1)
  const groupEntries = filters.group ? entries.filter((e) => e.info.group === filters.group) : entries
  const sets = [...new Set(entries.flatMap((e) => (e.info.set ? [e.info.set] : [])))].sort((a, b) =>
    a.localeCompare(b, 'zh'),
  )
  const active = facets.reduce((n, k) => n + filters.parts[k].length, 0) + Number(!!filters.set)
  const hasFilter = !!(active || filters.query || filters.group)
  const options = facets.map((key) => ({
    key,
    values: [...new Set([...facetOptions(groupEntries, key), ...filters.parts[key]])],
  }))
  const weapon = entries.find((e) => e.info.partId === 1)?.info.part
  const hasSets = gear && (!!sets.length || !!filters.set)
  const setCount = entries.filter((e) => e.info.set).length
  const pickGroup = (group: string) => update({ ...emptyFilters, query: filters.query, group })
  function toggle(key: Facet, value: string) {
    const chosen = filters.parts[key]
    const parts = {
      ...filters.parts,
      [key]: chosen.includes(value) ? chosen.filter((v) => v !== value) : [...chosen, value],
    }
    if (gear && key === 'part' && parts.part.length && weapon && !parts.part.includes(weapon))
      parts.subtype = []
    update({ ...filters, parts })
  }
  return (
    <section className="catalogFilters" aria-label="分类筛选">
      <div className="shelves">
        {gear ? (
          <>
            <button type="button" aria-pressed={!filters.set} onClick={() => update({ ...filters, set: '' })}>
              <Shirt />
              全部装备 <span>{entries.length}</span>
            </button>
            {hasSets && (
              <>
                <button
                  type="button"
                  aria-pressed={!!filters.set && filters.set !== noSet}
                  onClick={() => update({ ...filters, set: setsOnly })}
                >
                  <Boxes />
                  套装装备 <span>{setCount}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={filters.set === noSet}
                  onClick={() => update({ ...filters, set: noSet })}
                >
                  非套装 <span>{entries.length - setCount}</span>
                </button>
              </>
            )}
          </>
        ) : (
          <>
            <button type="button" aria-pressed={!filters.group} onClick={() => pickGroup('')}>
              <Boxes />
              全部物品 <span>{entries.length}</span>
            </button>
            {category.gearLink && (
              <button type="button" onClick={openGear}>
                <Shirt />
                装备
                <ArrowUpRight size={13} />
              </button>
            )}
            {groups.map(({ key, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={filters.group === key}
                onClick={() => pickGroup(key)}
              >
                <Icon />
                {key === '道具／宝箱' ? '道具' : key} <span>{counts.get(key) ?? 0}</span>
              </button>
            ))}
          </>
        )}
        <div className="filterActions">
          <button type="button" disabled={!hasFilter} onClick={() => update(emptyFilters)}>
            <RotateCcw />
            重置
          </button>
          <button type="button" aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
            <SlidersHorizontal />
            {collapsed ? '筛选' : '收起'}
            {active > 0 ? ' · ' + active : ''}
          </button>
        </div>
      </div>
      {!collapsed && (
        <div className="facets">
          {options.map(({ key, values }) => {
            if (!values.length) return null
            if (
              key === 'subtype' &&
              gear &&
              filters.parts.part.length &&
              weapon &&
              !filters.parts.part.includes(weapon)
            )
              return null
            const label =
              key === 'subtype' && filters.group === '符文'
                ? '符文类型'
                : key === 'subtype' && gear
                  ? '武器类型'
                  : key === 'quality' && gear
                    ? '装备品质'
                    : titles[key]
            return (
              <div key={key} role="group" aria-label={label} className="facet">
                <b>{label}</b>
                <div>
                  <button
                    type="button"
                    aria-pressed={!filters.parts[key].length}
                    onClick={() => update({ ...filters, parts: { ...filters.parts, [key]: [] } })}
                  >
                    全部
                  </button>
                  {values.map((value) => (
                    <button
                      type="button"
                      key={value}
                      data-quality={key === 'quality' ? value : undefined}
                      aria-pressed={filters.parts[key].includes(value)}
                      onClick={() => toggle(key, value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
          {hasSets && (
            <div className="facet">
              <b>装备套装</b>
              <select
                aria-label="装备套装"
                value={filters.set}
                onChange={(e) => update({ ...filters, set: e.target.value })}
              >
                <option value="">不限套装</option>
                <option value={setsOnly}>所有套装装备</option>
                <option value={noSet}>仅非套装</option>
                {sets.map((name) => (
                  <option value={name} key={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {entries.length > 0 && !entries.some((e) => e.row.filter) && (
            <p>当前游戏仍在使用旧插件，保存后从 GameGod 重新启动游戏即可读取完整分类。</p>
          )}
        </div>
      )}
    </section>
  )
}
