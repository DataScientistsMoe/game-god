import { CheckCircle2, Crosshair, Flame, LoaderCircle, Search, ShieldPlus, Sparkles, UserPlus, Users, Zap } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { Change, Row } from '../shared/model'
import type { Editor } from './editing'
import './perfect.css'

const jobs = [
  { icon: Flame, color: 'damage' },
  { icon: Crosshair, color: 'speed' },
  { icon: Zap, color: 'loot' },
  { icon: Sparkles, color: 'xp' },
  { icon: Crosshair, color: 'damage' },
  { icon: ShieldPlus, color: 'loot' },
]

const teams = [
  { name: 'A 队', focus: '物理续航', lineup: ['血液沸腾战士', '穿透猎人', '图腾祭司'] },
  { name: 'B 队', focus: '闪电爆发', lineup: ['天罚神官', '闪电法师', '图腾祭司'] },
  { name: 'C 队', focus: '召唤削弱', lineup: ['霜狼猎人', '巨弩佣兵', '图腾祭司'] },
]

const addAction = (row?: Row) =>
  row?.busy ? undefined : row?.actions.find((action) => action.id === 'perfect.add' && action.fields.length === 0)

const addChange = (row: Row): Change => ({ row: row.id, action: 'perfect.add', values: {} })

export function PerfectMercenaries({ editor, notice }: { editor: Editor; notice: string }) {
  const [activeRow, setActiveRow] = useState('')
  const [search, setSearch] = useState('')
  const [job, setJob] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const confirm = useRef<HTMLDialogElement>(null)
  const rows = new Map(editor.rows.map((row) => [row.id, row]))
  const teamsRow = rows.get('teams')
  const resume = rows.get('continue')
  const roster = editor.rows.filter((row) => row.id.startsWith('member/'))
  const catalog = editor.rows.filter((row) => /^\d+$/.test(row.id))
  const classes = Array.from(new Set(catalog.map((row) => row.title)))
  const query = search.normalize('NFKC').trim().toLocaleLowerCase()
  const matches = catalog.filter((row) =>
    (!job || row.title === job) && [row.value, row.title, row.profile?.role, row.profile?.skills, row.profile?.equipment, row.profile?.runes].join(' ').normalize('NFKC').toLocaleLowerCase().includes(query),
  )
  const selectedRows = catalog.filter((row) => selected.includes(row.id))
  const slots = teamsRow?.value.match(/空位\s*(\d+)/)?.[1]
  const available = slots === undefined ? Infinity : Number(slots)
  const canAddTeams = !!addAction(teamsRow) && available >= 9
  const canAddBatch = selectedRows.length > 0 && selectedRows.length <= available &&
    selectedRows.every((row) => addAction(row))

  async function add(entries: Row[], source: string) {
    if (editor.busy || !entries.length || entries.some((row) => !addAction(row))) return
    const required = source === 'teams' ? 9 : entries.length
    if (required > available) return
    setActiveRow(source)
    const changes = entries.map(addChange)
    const outcome = await editor.submit(changes)
    if (!outcome) return
    const handled = new Set(changes.slice(0, outcome.completed).map((change) => change.row))
    const unconfirmed = changes[outcome.failedIndex ?? outcome.completed]
    if (outcome.uncertain && unconfirmed) handled.add(unconfirmed.row)
    setSelected((previous) => previous.filter((id) => !handled.has(id)))
  }

  function feedback(rowId: string) {
    if (activeRow !== rowId || editor.busy) return null
    if (editor.error) return <div className="alert" role="alert">{editor.error}</div>
    return notice && <div className="perfectFeedback" role="status"><CheckCircle2 size={17} />{notice}</div>
  }

  return (
    <div className="perfect">
      {!rows.has(activeRow) && activeRow !== 'batch' && feedback(activeRow)}
      {!rows.size && <div className="empty"><Users />进入游戏存档后可添加终局佣兵。</div>}
      {resume && (
        <section className="perfectTeams">
          <h2>继续游戏</h2>
          <div className="perfectTeamFooter">
            <p>{resume.detail} · 进入城镇后刷新即可配置佣兵</p>
            <button className="primary" type="button" disabled={editor.busy || !!notice} onClick={() => {
              setActiveRow('continue')
              void editor.submit([{ row: 'continue', action: 'perfect.continue', values: {} }])
            }}>继续游戏</button>
          </div>
          {feedback('continue')}
        </section>
      )}
      {teamsRow && (
        <section className="perfectTeams" aria-labelledby="perfect-teams">
          <div className="perfectTeamsHeading">
            <div className="tile speed"><Users size={21} /></div>
            <div>
              <h2 id="perfect-teams">{teamsRow.title}</h2>
              <p>阵容按前排到后排排列</p>
            </div>
            {teamsRow.value && <span className="perfectCapacity">{teamsRow.value}</span>}
          </div>
          <div className="perfectLineups">
            {teams.map((team) => (
              <div className="perfectLineup" key={team.name}>
                <h3>{team.name} <span>{team.focus}</span></h3>
                <ol>
                  {team.lineup.map((member) => <li key={member}>{member}</li>)}
                </ol>
              </div>
            ))}
          </div>
          <div className="perfectTeamFooter">
            <p>{available === 0 && roster.length === 9 ? '当前 9 个出战位置均已安排。再次组建需另有 9 个空位。' : teamsRow.detail}</p>
            <button type="button" className="primary" disabled={editor.busy || !canAddTeams} onClick={() => confirm.current?.showModal()}>
              {editor.busy && activeRow === 'teams' ? <LoaderCircle className="spin" size={17} /> : <Users size={17} />}
              {editor.busy && activeRow === 'teams' ? '正在组建…' : '组建三支队伍'}
            </button>
          </div>
          {feedback(teamsRow.id)}
          <dialog className="perfectDialog" ref={confirm} aria-labelledby="perfect-confirm" aria-describedby="perfect-confirm-detail">
            <h2 id="perfect-confirm">组建三支终局队</h2>
            <p id="perfect-confirm-detail">将新增 9 名佣兵并替换三支队伍的出战阵容。现有佣兵会保留在名册中。</p>
            <div className="perfectDialogActions">
              <form method="dialog">
                <button type="submit" className="secondary" autoFocus>取消</button>
              </form>
              <button type="button" className="primary" disabled={editor.busy || !canAddTeams} onClick={() => {
                confirm.current?.close()
                void add([teamsRow], 'teams')
              }}>确认组建</button>
            </div>
          </dialog>
        </section>
      )}
      {!!roster.length && (
        <section className="perfectRoster">
          <details>
            <summary>当前出战 · {roster.length} 人　查看实装与天赋</summary>
            {roster.map((member) => (
              <article key={member.id}>
                <h3>{String.fromCharCode(65 + Number(member.id.split('/')[1]))} 队 · {member.title}</h3>
                <div>{member.detail}</div><p>{member.value}</p>
              </article>
            ))}
          </details>
        </section>
      )}
      {!!catalog.length && (
        <section aria-labelledby="perfect-catalog">
          <h2 id="perfect-catalog">佣兵流派</h2>
          <p className="perfectGuide">神话佣兵 · 等级 100 · 赐福 50 · 21 项天赋全满 · 8 件极品装备 +50 · 每件扩至 3 孔并镶满神话符文</p>
          {available === 0 && <p className="perfectGuide">名册已满。升级崇拜者解锁更多空位后即可添加，原佣兵会保留。</p>}
          <div className="perfectToolbar">
            <div className="perfectFilters">
              <label className="search">
                <Search size={16} />
                <input type="search" placeholder="流派、定位、技能或装备" aria-label="搜索流派" value={search} disabled={editor.busy}
                  onChange={(event) => setSearch(event.currentTarget.value)} />
              </label>
              <select aria-label="筛选职业" value={job} disabled={editor.busy}
                onChange={(event) => setJob(event.currentTarget.value)}>
                <option value="">全部职业</option>
                {classes.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            <div className="perfectBatch">
              <p aria-live="polite">
                {selectedRows.length ? `已选 ${selectedRows.length} 名` : `${matches.length} / ${catalog.length} 个流派`}
                {selectedRows.length > available && <span className="perfectShortage"> · 空位不足</span>}
              </p>
              {!!selectedRows.length && <button type="button" className="perfectClear" disabled={editor.busy} onClick={() => setSelected([])}>清空</button>}
              <button type="button" className="primary" disabled={editor.busy || !canAddBatch} onClick={() => void add(selectedRows, 'batch')}>
                {editor.busy && activeRow === 'batch' ? <LoaderCircle className="spin" size={16} /> : <UserPlus size={16} />}
                {editor.busy && activeRow === 'batch' ? '正在添加…' : '批量添加'}
              </button>
            </div>
            {!!selectedRows.length && (
              <div className="perfectSelection" aria-label="已选流派">
                {selectedRows.map((row) => (
                  <button type="button" key={row.id} disabled={editor.busy} aria-label={'取消选择' + row.value}
                    onClick={() => setSelected((previous) => previous.filter((id) => id !== row.id))}>
                    {row.value} ×
                  </button>
                ))}
              </div>
            )}
            {feedback('batch')}
          </div>
          {matches.length ? (
            <div className="perfectCards">
              {matches.map((row) => {
                const active = editor.busy && activeRow === row.id
                const checked = selected.includes(row.id)
                const action = addAction(row)
                return (
                  <MercenaryCard key={row.id} row={row} blocked={editor.busy || !action || available < 1}
                    selected={checked} active={active} label={action?.label ?? '添加佣兵'}
                    selectDisabled={editor.busy || (!checked && (!action || selectedRows.length >= available))}
                    onSelect={() => setSelected((previous) =>
                      checked ? previous.filter((id) => id !== row.id) : [...previous, row.id],
                    )}
                    onAdd={() => void add([row], row.id)} feedback={feedback(row.id)} />
                )
              })}
            </div>
          ) : <p className="perfectNoMatches">没有匹配的流派。</p>}
        </section>
      )}
    </div>
  )
}

function MercenaryCard({ row, selected, active, label, blocked, selectDisabled, onSelect, onAdd, feedback }: {
  row: Row
  selected: boolean
  active: boolean
  label: string
  blocked: boolean
  selectDisabled: boolean
  onSelect: () => void
  onAdd: () => void
  feedback: ReactNode
}) {
  const profile = row.profile
  const name = row.value || row.title
  const { icon: Icon, color } = jobs[(profile?.jobId ?? Math.floor(Number(row.id) / 100)) - 1] ?? { icon: Sparkles, color: 'speed' }
  const details = [
    [profile ? '属性' : '属性与配装', row.detail],
    ['装备', profile?.equipment],
    ['符文', profile?.runes],
    ['技能', profile?.skills],
  ].filter((entry) => entry[1])

  return (
    <article className="perfectCard" data-selected={selected}>
      <div className="perfectCardHeading">
        <div className={'tile ' + color}><Icon size={19} /></div>
        <div>
          <div className="perfectClass">{row.title}</div>
          <h3>{name}</h3>
        </div>
        {profile?.role && <span className="perfectRole">{profile.role}</span>}
      </div>
      {profile?.description && <p className="perfectDescription">{profile.description}</p>}
      {!!details.length && (
        <details className="perfectBuildDetails">
          <summary>配装详情</summary>
          <dl>
            {details.map(([title, value]) => (
              <div key={title}><dt>{title}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </details>
      )}
      <div className="perfectCardActions">
        <button type="button" className="secondary" aria-label={`添加${name}`} disabled={blocked} onClick={onAdd}>
          {active ? <LoaderCircle className="spin" size={15} /> : <UserPlus size={15} />}
          {active ? '正在添加…' : label}
        </button>
        <label className="check">
          <input type="checkbox" aria-label={`选择${name}`} checked={selected} disabled={selectDisabled} onChange={onSelect} />
          选择
        </label>
      </div>
      {feedback}
    </article>
  )
}
