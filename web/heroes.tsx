import { searchable } from './i18n'
import { Confirmation } from './partyPlanner'
import { useState } from 'react'
import { ChevronsUp, Crown, Gem, Minus, Plus, Search, Sparkles, UserRound, Users } from 'lucide-react'
import type { Change, Row } from '../shared/model'
import { defaults, guardEnter, inlineEdit, NumberBox, ReviewBar, type Editor } from './editing'

// The 2.1 plugin sent only the number. New versions supply localized table entries.
const legacyGrades = ['普通', '精良', '稀有', '传说', '神话'].map((label, index) => ({
  label,
  value: String(index + 1),
  detail: '初始天赋点 ' + (index + 1),
}))
function gradeField(hero: Row) {
  return hero.actions.find((a) => a.id === 'hero.quality')!.fields[0]
}
function grades(hero: Row) {
  const options = gradeField(hero).options
  return options.length ? options : legacyGrades
}
function gradeName(hero: Row) {
  const id = gradeField(hero).defaultValue
  return grades(hero).find((g) => g.value === id)?.label ?? '品级 ' + id
}
function level(hero: Row) {
  return hero.detail.match(/等级\s*(\d+)/)?.[1] ?? '—'
}
function owns(hero: Row, rowId: string) {
  return rowId === hero.id || rowId.startsWith(hero.id + '/')
}

function HeroFields({ hero, editor }: { hero: Row; editor: Editor }) {
  function field(id: string) {
    const action = hero.actions.find((a) => a.id === id)!
    const { entry, set } = inlineEdit(editor, hero, action)
    const initial = defaults(action)
    const values = { ...initial, ...entry?.values }
    function update(key: string, next: string) {
      const edited = { ...entry?.values, [key]: next }
      if (next === initial[key]) delete edited[key]
      set(Object.keys(edited).length ? edited : undefined)
    }
    return { action, values, update, entry, set }
  }
  const quality = field('hero.quality')
  const name = field('hero.name')
  const bless = field('hero.bless')
  const attributes = field('hero.attributes')
  const selected = grades(hero).find((item) => item.value === quality.values.quality)
  return (
    <>
      <div className="identity">
        <div>
          <h3 translate="no">{hero.title}</h3>
          <span>Lv. {level(hero)}</span>
          <span className="rank" data-grade={gradeField(hero).defaultValue}>
            {gradeName(hero)}
          </span>
        </div>
        <span>
          {hero.value}　·　{hero.detail.match(/赐福\s*\d+/)?.[0]}
        </span>
      </div>
      <div className="growth">
        {[
          {
            key: 'hero.exp',
            label: '增加经验',
            presets: [1000, 10000, 100000],
            max: 1000000,
            Icon: ChevronsUp,
          },
          { key: 'hero.points', label: '增加天赋点', presets: [1, 10, 100], max: 1000, Icon: Sparkles },
        ].map(({ key, label, presets, max, Icon }) => {
          const resource = field(key)
          const count = resource.entry?.values.count ?? '0'
          const update = (next: string) =>
            resource.set(!next || Number(next) === 0 ? undefined : { count: next })
          return (
            <div className={'resource' + (resource.entry ? ' dirty' : '')} key={key}>
              <div className="fieldLabel">
                <Icon size={16} />
                {label}
              </div>
              <div className="increase">
                <NumberBox
                  label={label}
                  value={resource.entry ? count : ''}
                  placeholder="0"
                  max={max}
                  onChange={update}
                />
                {presets.map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={Number(count) + n > max}
                    onClick={() => update(String(Number(count) + n))}
                  >
                    +{n >= 10000 ? n / 10000 + '万' : n}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="gradeBlock">
        <div className="fieldLabel">
          <Crown size={16} />
          目标品级
          <small>
            {quality.entry ? gradeName(hero) + ' → ' + selected?.label : '品级越高，属性成长越高'}
          </small>
        </div>
        <div className="gradeGroup">
          {grades(hero).map((option) => (
            <button
              type="button"
              key={option.value}
              aria-pressed={quality.values.quality === option.value}
              data-grade={option.value}
              onClick={() => quality.update('quality', option.value)}
            >
              <Gem size={15} />
              {option.value} {option.label}
            </button>
          ))}
        </div>
        <p>{selected?.detail} · 调整品级会重算属性，实际结果受游戏进度限制</p>
      </div>
      <div className="statGrid">
        {attributes.action.fields.map((f) => (
          <label className={attributes.values[f.id] === f.defaultValue ? '' : 'dirty'} key={f.id}>
            {f.label}
            <NumberBox
              label={f.label}
              max={100000}
              decimal
              value={attributes.values[f.id]}
              onChange={(v) => attributes.update(f.id, v)}
            />
          </label>
        ))}
      </div>
      <div className="minorFields">
        <label className={name.entry ? 'dirty' : ''}>
          <UserRound size={15} />
          姓名
          <input
            value={name.values.name}
            required
            maxLength={32}
            onChange={(e) => name.update('name', e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!bless.entry}
            onChange={(e) => bless.set(e.target.checked ? {} : undefined)}
          />
          赐福升 1 级
        </label>
      </div>
    </>
  )
}

function Talent({ row, editor }: { row: Row; editor: Editor }) {
  const action = row.actions[0]
  const f = action.fields[0]
  const { entry, set } = inlineEdit(editor, row, action)
  const value = entry?.values.level ?? f.defaultValue
  function update(next: string) {
    set(next !== '' && Number(next) === Number(f.defaultValue) ? undefined : { level: next })
  }
  return (
    <div className={'talent' + (entry ? ' dirty' : '')}>
      <div title={row.detail}>
        {row.title}
        <small>
          当前 {f.defaultValue}
          {f.max != null && ' / 上限 ' + f.max}
        </small>
      </div>
      <div className="stepper">
        <button
          type="button"
          aria-label={'降低' + row.title}
          disabled={Number(value) <= (f.min ?? 0)}
          onClick={() => update(String(Number(value) - 1))}
        >
          <Minus size={14} />
        </button>
        <NumberBox
          label={row.title + '等级'}
          min={f.min}
          max={entry ? f.max : undefined}
          value={value}
          onChange={update}
        />
        <button
          type="button"
          aria-label={'提高' + row.title}
          disabled={f.max != null && Number(value) >= f.max}
          onClick={() => update(String(Number(value) + 1))}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>
  )
}

function sortHeroChanges(edits: Change[], rows: Row[]) {
  function priority(change: Change) {
    if (change.action === 'hero.talent') {
      const row = rows.find((r) => r.id === change.row)
      return Number(change.values.level) < Number(row?.actions[0].fields[0].defaultValue) ? 6 : 7
    }
    return ['hero.quality', 'hero.exp', 'hero.bless', 'hero.name', 'hero.attributes', 'hero.points'].indexOf(
      change.action,
    )
  }
  return [...edits].sort((a, b) => priority(a) - priority(b))
}

export function Heroes({ editor }: { editor: Editor }) {
  const [chosen, choose] = useState('')
  const [query, search] = useState('')
  const [talentQuery, searchTalent] = useState('')
  const [confirmGrowth, setConfirmGrowth] = useState('')
  const [onlyChanges, filter] = useState(false)

  const heroes = editor.rows.filter((row) => row.actions.some((a) => a.id === 'hero.quality'))
  const visible = heroes.filter((h) =>
    searchable([h.title, h.id, h.detail, gradeName(h)].join(' ')).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const hero = visible.find((h) => h.id === chosen) ?? visible[0]
  if (!heroes.length) return <p className="empty">暂无可编辑的角色，请进入城镇后刷新。</p>
  const count = (h: Row) => editor.pending.filter((e) => owns(h, e.row)).length
  const current: Editor = {
    ...editor,
    pending: hero
      ? sortHeroChanges(
          editor.pending.filter((e) => owns(hero, e.row)),
          editor.rows,
        )
      : [],
    stage(changes) {
      editor.stage([...editor.pending.filter((e) => !owns(hero, e.row)), ...changes])
    },
  }
  const growth = hero && editor.rows.find(row=>row.id.startsWith('growth/hero'+hero.id+'/') &&
    row.actions.some(a=>a.id==='perfect.optimize'))
  const hasTalentDraft = current.pending.some((edit) => edit.action === 'hero.talent')
  const pendingOnly = onlyChanges && hasTalentDraft
  const talents = hero
    ? editor.rows.filter((r) => r.id.startsWith(hero.id + '/') && r.actions[0]?.id === 'hero.talent')
    : []
  const matches = talents.filter(
    (r) =>
      (!pendingOnly || current.pending.some((e) => e.row === r.id)) &&
      searchable((r.title + ' ' + r.id)).toLowerCase().includes(talentQuery.trim().toLowerCase()),
  )
  return (
    <div className="party">
      <section className="roster">
        <div className="fieldLabel">
          <Users size={17} />
          佣兵{' '}
          <small>
            {visible.length} / {heroes.length}
          </small>
        </div>
        <label className="search">
          <Search size={15} />
          <input
            type="search"
            placeholder="姓名、品级或 ID"
            disabled={editor.busy}
            aria-label="筛选佣兵"
            value={query}
            onChange={(e) => {
              if (hero && !e.target.value) choose(hero.id)
              search(e.target.value)
              searchTalent('')
              filter(false)
            }}
          />
        </label>
        <div className="members">
          {visible.map((h) => (
            <button
              key={h.id}
              title={h.title + ' · ID ' + h.id}
              disabled={editor.busy}
              aria-current={hero === h}
              onClick={() => {
                choose(h.id)
                searchTalent('')
                filter(false)
                const panel = document.querySelector('.party')
                if (panel && panel.getBoundingClientRect().top < 52) panel.scrollIntoView({ block: 'start' })
              }}
            >
              <div>
                <b translate="no">{h.title}</b>
                <small>
                  Lv. {level(h)}
                  <span className="rank" data-grade={gradeField(h).defaultValue}>
                    {gradeName(h)}
                  </span>
                  {h.busy && ' · 冒险中'}
                </small>
              </div>
              {count(h) > 0 && <span className="badge">{count(h)}</span>}
            </button>
          ))}
        </div>
      </section>
      {growth && confirmGrowth===growth.id && !current.pending.length && <Confirmation
        intent={{row:growth,action:'perfect.optimize',label:'优化当前流派'}} rows={new Map()}
        close={()=>setConfirmGrowth('')} apply={()=>{
          setConfirmGrowth('')
          void editor.submit([{row:growth.id,action:'perfect.optimize',values:{}}])
        }}/>}
      {hero ? (
        <form
          onKeyDown={guardEnter}
          className="person"
          onSubmit={(e) => {
            e.preventDefault()
            if (!hero.busy && !editor.busy) {
              filter(false)
              editor.submit(current.pending)
            }
          }}
        >
          <fieldset disabled={editor.busy || hero.busy}>
            <section className="profile">
              <HeroFields hero={hero} editor={current} />
            </section>
            {growth && <div className="partyFlex partyGrowth">
              <div><b>优化当前流派</b><p>{current.pending.length ? '先应用或撤销本人的草稿，再优化。' : growth.detail}</p></div>
              <button type="button" className="secondary" disabled={!!current.pending.length}
                onClick={()=>setConfirmGrowth(growth.id)}><Sparkles size={15}/>一键优化</button>
            </div>}
            <div className="talentHeader">
              <h3>
                天赋 <small>{talents.length}</small>
              </h3>
              <label className="check">
                <input
                  type="checkbox"
                  checked={pendingOnly}
                  disabled={!hasTalentDraft}
                  onChange={(e) => filter(e.target.checked)}
                />
                只看已改
              </label>
              <label className="search">
                <Search size={14} />
                <input
                  type="search"
                  placeholder="搜索天赋"
                  value={talentQuery}
                  onChange={(e) => searchTalent(e.target.value)}
                />
              </label>
            </div>
            <div className="talents">
              {matches.map((r) => (
                <Talent key={r.id} row={r} editor={current} />
              ))}
            </div>
            {!matches.length && <p className="empty">没有符合条件的天赋</p>}
          </fieldset>
          <ReviewBar
            key={hero.id}
            editor={current}
            subject={hero.title}
            blocked={hero.busy ? '冒险中，请先返回城镇' : undefined}
          />
        </form>
      ) : (
        <p className="empty">没有匹配的佣兵，请调整筛选条件。</p>
      )}
    </div>
  )
}
