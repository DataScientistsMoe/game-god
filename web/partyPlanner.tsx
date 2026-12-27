import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, ChevronDown, LoaderCircle, Sparkles, Users } from 'lucide-react'
import type { Change, Row, Formation, FormationSeat } from '../shared/model'
import type { Editor } from './editing'
import './partyPlanner.css'

type Proposal = Row & { formation: Formation }
type Intent = { row: Row; action: string; label: string }
type Props = {
  editor: Editor
  capacity: string
  members: Row[]
  feedback: ReactNode
  onSubmit: (change: Change) => Promise<unknown>
}
const allowed = (row: Row, id: string) => row.actions.some(a => a.id === id)
const teamName = (team: number) => team < 0 ? '三队一起' : '一二三'[team] + '队'
const line = (seat: FormationSeat, recruit: boolean) => {
  if (recruit || !seat.match) return '新招'
  if (seat.move) return '调入'
  return seat.deploy ? '在队' : '待命'
}
const needsUpgrade = (s: FormationSeat) => s.match && !s.complete

function Confirmation({ intent, rows, close, apply }: {
  intent: Intent; rows: Map<string, Row>; close: () => void; apply: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = ref.current!
    modal.showModal()
    return () => modal.close()
  }, [])
  const { row, action, label } = intent
  const view = row.formation
  const newTeam = action === 'perfect.recruit'
  const rank = action === 'perfect.upgrade'
  const target = rows.get(row.id.split('/')[2])
  return (
    <dialog ref={ref} className="perfectDialog partyConfirm" aria-labelledby="partyTitle" onCancel={close}>
      <h2 id="partyTitle">{label}</h2>
      {view ? <>
        <p>{view.team === -1 ? '全部三队' : row.title} · 每队 {view.size} 人　新增 {view.seats.filter(s => newTeam || !s.match).length} 人
         　出战 {view.seats.filter(s => s.deploy).length} 人　待命 {view.seats.filter(s => !s.deploy).length} 人</p>
        {newTeam && <p className="partyWarn">整队新招会为每个位置创建新人，即使名册中已有相同流派。原成员会保留，可能出现同名佣兵。</p>}
        <div className="partyPreview">{view.seats.map(s => (
          <div key={s.name}>
            <b>{s.name} · {rows.get(String(s.build))?.value}</b>
            <span>{line(s,newTeam)}{!newTeam && s.match ? ' · ' + s.match : ''}{rank && needsUpgrade(s) ? ' · 强化' : ''}
              {!s.deploy ? ' · 名册待命' : ''}</span>
            {s.deploy && s.current && (s.move || newTeam) && <small>原位置 {s.current} 将调位或退回名册</small>}
          </div>
        ))}</div>
        <p>按队号与顺序统一命名。只调整所选位置，其他出战位保持原状。变更阵容可能停止自动冒险。</p>
        {rank && <p>按流派重配属性、天赋、装备与符文。换下的 {view.returned} 件装备放入背包。已完美的成员沿用原装。</p>}
      </> : <>
        <p>将「{row.title}」强化为 {target?.title} · {target?.value}，保留编号、姓名与位置。替换基础属性、技能、天赋和配装，原装备 {row.value} 件退回背包。</p>
        <p>{target?.detail}</p><p>{target?.profile?.skills}</p><p>{target?.profile?.equipment}</p>
      </>}
      <div className="perfectDialogActions">
        <button className="secondary" type="button" autoFocus onClick={close}>取消</button>
        <button className="primary" type="button" onClick={apply}>确认应用</button>
      </div>
    </dialog>
  )
}

function Member({ member, rows, options, busy, ask }: {
  member: Row; rows: Map<string,Row>; options: Row[]; busy: boolean; ask: (i: Intent) => void
}) {
  const [picked,setPicked]=useState('')
  const [,team,index,id]=member.id.split('/')
  const current = options.find(r => r.detail === '已完美')
  const chosen = options.find(r=>r.id.split('/')[2] === picked) ?? current ??
    options.find(r=>r.id.split('/')[2] === member.parent)
  const label = (r: Row) => rows.get(r.id.split('/')[2])?.value
  return <article className="partyMember">
    <div className="partyFlex">
      <b>{member.title}</b><small>#{id} · {Number(team)<0?'待命':teamName(Number(team))+' / '+(Number(index)+1)+' 号位'}</small>
      {current && <span className="partyStatus">{label(current)} · 已完美</span>}
    </div>
    <p>{member.detail}</p>
    <details><summary>查看装备和符文</summary><p>{member.value}</p></details>
    {!!options.length && <div className="partyFlex">
      <select aria-label={member.title+' 的目标流派'} value={chosen?.id.split('/')[2]??''} disabled={busy} onChange={e=>setPicked(e.target.value)}>
        <option disabled value="">选择同职业流派</option>
        {options.map(r=><option key={r.id} value={r.id.split('/')[2]}>{label(r)}{r.detail==='已完美'?' · 已完美':''}</option>)}
      </select>
      <button type="button" className="secondary" disabled={!chosen || busy || !allowed(chosen,'perfect.train')}
        onClick={()=>chosen && ask({row:chosen,action:'perfect.train',label:'强化单名佣兵'})}>强化为完美</button>
      {chosen?.detail && chosen.detail!=='已完美' && <small>{chosen.detail}</small>}
    </div>}
  </article>
}

export function PartyPlanner({editor,capacity,members,feedback,onSubmit}:Props) {
  const [size,setSize]=useState(5)
  const [intent,setIntent]=useState<Intent>()
  const [filter,setFilter]=useState('all')
  const [query,setQuery]=useState('')
  const [pending,setPending]=useState('')
  const map=new Map(editor.rows.map(r=>[r.id,r]))
  const proposals=editor.rows.filter((r):r is Proposal=>r.formation?.size===size)
  const group=proposals.find(r=>r.formation.team===-1)
  const cards=proposals.filter(r=>r.formation.team>=0)
  const visible=members.filter(m=>(filter==='all'||filter===m.id.split('/')[1]) &&
    (m.title+' '+m.detail+' '+m.value).toLowerCase().includes(query.trim().toLowerCase()))
  function actions(row:Proposal) {
    const v=row.formation
    const all=v.team===-1
    const need=v.seats.filter(s=>!s.match).length
    const rank=v.seats.filter(needsUpgrade).length
    const shift=v.seats.filter(s=>s.move&&!!s.match).length
    function button(action:string,text:string,primary=false) {
      const ready=allowed(row,action)
      const full=teamName(v.team)+' · '+text
      return <button type="button" className={primary?'primary':'secondary'} aria-label={full}
        disabled={editor.busy||!ready} onClick={()=>setIntent({row,action,label:full})}>
        {pending===row.id+action?<LoaderCircle className="spin" size={15}/>:action==='perfect.upgrade'?<Sparkles size={15}/>:null}
        {text}
      </button>
    }
    const fill=allowed(row,'perfect.fill')
    return <div className="partyButtons">
      {v.block && <small className="partyWarn">{v.block}</small>}
      {!!rank && !v.block && v.returned>v.bagFree && <small className="partyWarn">强化还需 {v.returned-v.bagFree} 格装备背包空间。</small>}
      <div className="partyFlex">
        {(fill||need>0||shift>0) && button('perfect.fill',need?'补齐 '+need+' 人':shift?'安排出战':'统一命名',true)}
        {rank>0 && button('perfect.upgrade', (need?'补齐并强化':'一键完美')+' · '+rank+' 人',!fill)}
        {!fill && !need && !rank && !shift && !v.block && <span className="partyStatus"><CheckCircle2 size={14}/> 已配齐</span>}
        {!all && button('perfect.recruit','整队新招')}
      </div>
      {!all && !v.block && !allowed(row,'perfect.recruit') && <small>整队新招需要 {v.size} 个空位，可优先补缺。</small>}
    </div>
  }
  return <>
    <section className="perfectTeams partyPlanner">
      <div className="perfectTeamsHeading">
        <div className="tile speed"><Users size={21}/></div>
        <h2>队伍配置</h2>
        <span className="perfectCapacity">{capacity}</span>
      </div>
      <div className="partyFlex partySizes" role="group" aria-label="目标人数">
        {[3,4,5].map(n=><button type="button" key={n} aria-pressed={size===n} onClick={()=>setSize(n)} disabled={editor.busy}>{n} 人队</button>)}
        <small>{['先配齐前排、输出与增益','保留三人核心，再补一名关键队员','补齐两名扩展队员，应对后期关卡'][size-3]}</small>
      </div>
      <p>先看各队当前阵容，再按目标人数补缺。优先沿用已有流派，超出当前上场限制的成员留在名册。切换关卡后刷新，点「安排出战」调入待命成员。选择较小人数不会撤下其余位置。</p>
      {!cards.length && <p className="partyWarn">暂无可读取的队伍，请解锁冒险队，或重启模组版加载 2.5.0 插件。</p>}
      <div className="partyGrid">
        {cards.map(row=>{
          const v=row.formation
          const current=members.filter(m=>Number(m.id.split('/')[1])===v.team)
          return <article className="partyCard" key={v.team}>
            <div className="partyFlex"><b>{teamName(v.team)} · {row.title.split(' · ')[0]}</b><span className="partyStatus">{v.state} {current.length}/{v.visible}</span></div>
            <h3>{row.title.split(' · ')[1]}</h3>
            <p className="partyGuide">{v.guide}</p>
            <details className="partyCurrent"><summary>当前出战 · {current.length} 人 <ChevronDown size={13}/></summary>
              {current.length ? current.map(m=><p key={m.id}>{Number(m.id.split('/')[2])+1}　{m.title} · {m.detail.split(' · ')[0]}</p>):<p>尚未安排出战</p>}
            </details>
            <ol>{v.seats.map((s,i)=>{
              const build=map.get(String(s.build))
              return <li key={s.name} data-gap={!s.match}>
                <span>{i+1}</span>
                <div><b>{build?.value} · {build?.title}</b>
                  <small>{s.match||s.name} · {build?.profile?.role}</small>
                  {s.current && s.move && s.deploy && <small className="partyWarn">当前 {s.current} · {s.currentBuild}</small>}
                </div>
                <small className={!s.match?'partyWarn':''}>{!s.match?'缺员':!s.complete?'可强化':s.move?'可调入':s.deploy?'已完美':'已备齐'}
                  {!s.deploy && <span>待命</span>}</small>
              </li>
            })}</ol>
            {actions(row)}
          </article>
        })}
      </div>
      {group && <div className="partyAll partyFlex"><div><b>三队一起 · 每队 {size} 人</b><p>{group.detail} · 计划上场 {group.formation.seats.filter(s=>s.deploy).length} 人</p></div>{actions(group)}</div>}
      {feedback}
    </section>
    {!!members.length && <details className="perfectRoster">
      <summary>佣兵名册 · {members.length} 人　查看实装或单人强化</summary>
      <div className="partyFlex partyFilter">
        <input type="search" placeholder="搜索名字、职业、装备" aria-label="搜索已有佣兵" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="筛选所在队伍" value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">全部佣兵</option>
          {[0,1,2,-1].map(i=><option value={i} key={i}>{i<0?'待命':teamName(i)}</option>)}
        </select>
      </div>
      {!visible.length && <p>没有匹配的佣兵。</p>}
      {visible.map(m=><Member key={m.id} member={m} rows={map} busy={editor.busy} ask={setIntent}
        options={editor.rows.filter(r=>r.id.startsWith('train/'+m.id.split('/')[3]+'/'))}/>)}
      {feedback}
    </details>}
    {intent && <Confirmation intent={intent} rows={map} close={()=>setIntent(undefined)} apply={async()=>{
      if(editor.busy)return
      setIntent(undefined)
      setPending(intent.row.id+intent.action)
      try{await onSubmit({row:intent.row.id,action:intent.action,values:{}})}finally{setPending('')}
    }}/>}
  </>
}
