import { useState } from 'react'
import { Check, ChevronsUp } from 'lucide-react'
import type { Row } from '../shared/model'
import type { Editor } from './editing'
import { GuildDialog } from './ggmControls'
import './progress.css'

export function JobLevels({editor,row}:{editor:Editor;row:Row}) {
  const [targets,set] = useState<Record<string,string>>({})
  const [bulk,enter] = useState('')
  const [confirm,ask] = useState(false)
  const action = row.actions.find(a=>a.id==='lord.jobs')
  if (!action?.fields.length) return null
  const jobs = action.fields
  const limit = Math.max(...jobs.map(f=>f.max??100))
  const valid = (n:string,min:number,max:number) => /^[1-9]\d*$/.test(n) && +n>=min && +n<=max
  const selected = jobs.filter(f=>targets[f.id] && +targets[f.id]!==Number(f.defaultValue))
  const invalid = jobs.find(f=>targets[f.id] && !valid(targets[f.id],+f.defaultValue,f.max??limit))
  const done = jobs.every(f=>+f.defaultValue>=(f.max??limit))
  const disabled = editor.busy || !!editor.pending.length
  function fill(n:number) {
    set(Object.fromEntries(jobs.map(f=>[f.id,+f.defaultValue<n ? String(Math.min(n,f.max??limit)) : ''])))
    enter('')
  }
  function apply(){
    ask(false)
    if (!action || disabled || invalid || !selected.length) return
    const values=Object.fromEntries(jobs.map(f=>[f.id,targets[f.id]||f.defaultValue]))
    void editor.submit([{row:row.id,action:action.id,values}])
  }
  return <div className="poiProgress">
    <section>
      <div className="poiLine">
        <ChevronsUp size={18}/><h2>魔偶等级</h2>
        <small>{jobs.filter(f=>+f.defaultValue===f.max).length} / {jobs.length} 已满级</small>
        {!done && <button type="button" className="secondary" disabled={disabled}
          onClick={()=>{fill(limit);ask(true)}}>全部升至 {limit} 级</button>}
      </div>
      {!done && <p>可分别输入目标等级，留空不变。批量升级只补低等级，保留已有属性分配。</p>}
      <div className="poiJobs">
        {jobs.map(f=><label key={f.id} data-on={+targets[f.id]>+f.defaultValue}>
          <b>{f.label}</b><small>{f.defaultValue} 级</small>
          {+f.defaultValue===(f.max??limit) ? <span className="poiComplete"><Check size={14}/>已满</span> :
            <input type="number" inputMode="numeric" min={f.defaultValue} max={f.max??limit} disabled={disabled}
              aria-label={f.label+'魔偶目标等级'} placeholder="目标等级" value={targets[f.id]??''}
              onChange={e=>set({...targets,[f.id]:e.currentTarget.value})}/>}
        </label>)}
      </div>
      {!done && <div className="poiLine poiBulk">
        <input type="number" inputMode="numeric" min={1} max={limit} disabled={disabled}
          placeholder="统一等级" aria-label="魔偶统一等级" value={bulk} onChange={e=>enter(e.currentTarget.value)}/>
        <button className="secondary" disabled={disabled||!valid(bulk,1,limit)} onClick={()=>fill(+bulk)}>填入全部</button>
        <button className="refresh" disabled={disabled} onClick={()=>{set({});enter('')}}>清空</button>
        <button className="primary" disabled={disabled||!selected.length||!!invalid} onClick={()=>ask(true)}>
          {selected.length?'预览升级 · '+selected.length+' 个':'预览升级'}</button>
      </div>}
      {!!editor.pending.length && <p>请先应用或撤销下方的草稿。</p>}
      {invalid && <p role="alert">{invalid.label}请输入 {invalid.defaultValue} 至 {invalid.max} 的整数。</p>}
      <small>提升后可在下方分配属性点，再到「完美佣兵」补满新开放的天赋等级。</small>
    </section>
    {confirm && <GuildDialog title="确认升级魔偶" busy={editor.busy} close={()=>ask(false)}>
      {selected.map(f=><p key={f.id}>{f.label}　{f.defaultValue} → {targets[f.id]} 级</p>)}
      <p>跳过材料与崇拜者等级要求。先备份当前槽位，完成后自动保存。</p>
      <div className="ggmActions">
        <button className="secondary" autoFocus onClick={()=>ask(false)}>返回调整</button>
        <button className="primary" disabled={disabled||!selected.length||!!invalid} onClick={apply}>确认升级</button>
      </div>
    </GuildDialog>}
  </div>
}
