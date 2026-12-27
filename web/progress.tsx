import { useState } from 'react'
import { Castle, Check, Compass, Crown, Flag, Landmark, ShieldCheck, Swords, Orbit, TowerControl } from 'lucide-react'
import { maxTown, progressPlan, runeSupply, type Targets } from '../shared/progress'
import { GuildDialog } from './ggmControls'
import type { Editor } from './editing'
import './progress.css'

export function ProgressPanel({editor}: {editor:Editor}) {
  const [targets,set] = useState<Targets>({})
  const [levels,edit] = useState<Record<string,string>>({})
  const [confirm,ask] = useState(false)
  const row = editor.rows[0]
  const v = row?.progress
  if (!v) return <p>请进入城镇后刷新。</p>
  const goals = v.adventures ?? []
  const plan = progressPlan(v,{...targets,...Object.fromEntries(Object.entries(levels).map(([key,value])=>[key,Number(value)]))})
  const invalid = goals.find(g=>levels[g.key] && (!/^[1-9]\d*$/.test(levels[g.key]) || +levels[g.key]>g.max))
  const problem = invalid ? invalid.name+'请输入 1 至 '+invalid.max+' 的整数' : plan.error
  const done = !plan.changes.length || !!problem
  const update = (patch:Targets) => set(prev => ({...prev,...patch}))
  const max = {chapters:v.names.length,stages:v.stageCap,lord:v.lordCap}
  const slots = v.runeSlots ?? []
  const clearing = !!Number(plan.fields.outlands)
  const missing = slots.filter(s=>!s.filled && !s.choices && (!s.locked || clearing)).length
  const cards = [
    {key:'chapters', icon:Flag, name:'征程主线', now:v.chapters, limit:max.chapters,
      hint:v.names[v.chapters] ? '下一章 · '+v.names[v.chapters] : '已通过所有章节首领', all:'主线全清'},
    {key:'stages', icon:Landmark, name:'圣碑任务', now:v.stages, limit:max.stages,
      hint:'已领 '+v.tasks+' / '+v.taskCap+' 项任务奖励', all:'完成并领奖'},
    {key:'lord', icon:Crown, name:'崇拜者', now:v.lord, limit:max.lord,
      hint:'当前上限 '+v.currentCap+' 级 · 名册 '+v.capacity+' 人', all:'升至满级'},
  ]
  const locked = v.houses.filter(h=>h.locked)
  const all = maxTown(v,2)
  const houseLevels = maxTown(v,1)
  const apply = async () => {
    ask(false)
    await editor.submit([{row:row.id,action:'progress.apply',values:plan.fields}])
  }
  return <div className="poiProgress">
    <div className="poiLine">
      <h2>进度解锁</h2><small>只调整选中项，先预览再应用</small>
      <button className="secondary" disabled={cards.every(c=>c.now>=c.limit) && !Object.values(all).some(Boolean)}
        onClick={()=>update({...max,...all})}>主线、圣碑、崇拜者及建筑全满</button>
    </div>
    <div className="poiGrid">
      {cards.map(({key,name,now,limit,hint,icon:Icon,all})=>{
        const selected = targets[key] || 0
        const required = Number(plan.fields[key]) > selected
        return <section key={key} data-on={!!Number(plan.fields[key])}>
          <div className="poiLine"><Icon size={17}/><b>{name}</b><strong>{now} / {limit}</strong></div>
          <progress max={limit} value={now}/>
          <small>{hint}</small>
          {now>=limit ? <span className="poiComplete"><Check size={15}/>已完成</span> :
            <div className="poiLine">
              <select aria-label={name+'目标'} value={selected} onChange={e=>update({[key]:+e.target.value})}>
                <option value="0">{required?'前置 · '+plan.fields[key]:'保持当前'}</option>
                {Array.from({length:limit-now},(_,i)=>now+i+1).filter(n=>key!=='lord'||n<=v.currentCap||n===limit)
                  .map(n=><option value={n} key={n}>{key==='chapters' ? n+' · '+v.names[n-1] : '升至 '+n+(key==='lord'?' 级':' 阶')}</option>)}
              </select>
              <button className="secondary" aria-pressed={selected===limit} onClick={()=>update({[key]:selected===limit?0:limit})}>{all}</button>
            </div>}
        </section>
      })}
    </div>
    {!!goals.length && <section>
      <div className="poiLine"><Compass size={18}/><h2>冒险进度</h2><small>等级和层数可上调或下调，留空保持当前</small></div>
      <div className="poiAdventures">
        {goals.map(g=>{
          const {key,name,current,max,block,complete}=g
          const Icon={probe:Compass,tower:TowerControl,outlands:Orbit,doom:Swords}[key]
          const clear=key==='outlands'||key==='doom'
          const unit=key==='tower'?'层':'级'
          const selected=!!Number(plan.fields[key])
          const hint=key==='tower'?'最高纪录 '+g.highest+' 层 · '+g.normalFloors+' 层后进入无尽模式':
            key==='probe'?'切换后刷新探索地图，当级经验清零':
            key==='outlands'?'推进至最终阶段并完成全部位面':'通过最终阶段，更新可出战人数与等级上限'
          const quick=key==='tower'?Math.max(g.normalFloors,g.highest):max
          return <div className="poiAdventure" key={key} data-on={selected}>
            <div className="poiLine"><Icon size={16}/><b>{name}</b>
              <strong>{clear?current+' / '+max+' 阶':current+' '+unit}</strong>
            </div>
            <small>{hint}</small>
            {complete ? <span className="poiComplete"><Check size={14}/>已全部完成</span> :
              block ? <small className="poiBlocked">{block}</small> :
              clear ? <button type="button" className="secondary" aria-pressed={selected}
                onClick={()=>update({[key]:selected?0:max})}>{selected?'已选 · 取消':'全部完成'+name}</button> :
              <div className="poiLine">
                <input type="number" inputMode="numeric" min={1} max={max} step={1} aria-label={name+'目标'+(key==='tower'?'层数':'等级')}
                  placeholder={'目标'+unit+' · 1–'+max} value={levels[key]??''}
                  onChange={e=>edit({...levels,[key]:e.currentTarget.value})}/>
                {quick!==current && <button type="button" className="secondary" aria-pressed={Number(levels[key])===quick}
                  onClick={()=>edit({...levels,[key]:Number(levels[key])===quick?'':String(quick)})}>
                  {key==='probe'?'满级 '+quick:quick>g.normalFloors?'回到 '+quick+' 层':'第 '+quick+' 层'}
                </button>}
              </div>}
          </div>
        })}
      </div>
      {!!slots.length && <div className="poiRunes">
        <div className="poiLine">
          <Orbit size={16}/><b>异界符石</b>
          <small>{slots.filter(s=>s.filled).length} / {slots.length} 已增幅</small>
          {missing>0 && <small className="poiBlocked">{missing} 个空槽缺符文</small>}
        </div>
        <div className="poiRuneGrid">
          {Array.from(new Set(slots.map(s=>s.quality))).map(quality=>
            <div key={quality}>
              <b>{quality}</b>
              {slots.filter(s=>s.quality===quality).map(s=>
                <small key={s.index} className={!s.filled && !s.choices && (!s.locked || clearing)?'poiBlocked':''}>
                  {s.type} · {s.filled?'已增幅':s.locked && !clearing?'未解锁':s.choices?s.choices+' 种可选':'缺符文'}
                </small>)}
            </div>)}
        </div>
        <small>普通符文不能用于异界。按槽位品质和攻防类型补入背包，保留已有增幅。在游戏里重新打开地图，点「＋」选符文增幅。</small>
        <div className="poiLine">
          {[1,3].map(n=>{
            const selected=targets.outlandRunes===n
            const {valid,count}=runeSupply(slots,n,clearing)
            if (!valid && !selected) return null
            return <button type="button" className="secondary" key={n} aria-pressed={selected}
              onClick={()=>update({outlandRunes:selected?0:n})}>
              {selected?'已选 · 取消':n===1?'补齐缺口 · '+count+' 枚':'每槽备足 3 种 · 补 '+count+' 枚'}
            </button>
          })}
        </div>
      </div>}
    </section>}
    <section>
      <div className="poiLine">
        <Castle size={18}/><h2>城镇建筑</h2>
        <small>{v.houses.length-locked.length} / {v.houses.length} 已开放</small>
        <div className="poiLine">
          <button className="secondary" disabled={!locked.length} aria-pressed={!!targets.open}
            onClick={()=>update({open:targets.open?0:1})}>开放全部建筑</button>
          <button className="secondary" disabled={!Object.values(houseLevels).some(Boolean)} onClick={()=>update(houseLevels)}>全部满级</button>
          <button className="secondary" disabled={!Object.values(all).some(Boolean)} onClick={()=>update(all)}>全部改建</button>
        </div>
      </div>
      <p>满级只强化建筑等级。全部改建还会开启功能和加成。已开放的入口保持不变。</p>
      {v.houses.map(h=>{
        const key='h'+h.id
        const active=targets[key]||0
        return <div className="poiHouse" data-on={!!active} key={key}>
          <b>{h.name}</b>
          <span>{h.locked?'未开放':'等级 '+h.level+' / '+h.max}</span>
          <small>改建 {h.active} / {h.total}{h.features.length>0 ? ' · '+h.features.join('、'):''}</small>
          {h.active>=h.total ? <span className="poiComplete"><Check size={14}/>已完成</span> :
            <select value={active} aria-label={h.name+'改建'} onChange={e=>update({[key]:+e.target.value})}>
              <option value="0">保持当前</option>
              {h.level<h.max && <option value="1">仅升至满级</option>}
              <option value="2">满级及全部改建</option>
            </select>}
        </div>
      })}
    </section>
    {editor.error && <div role="alert" className="alert">{editor.error}</div>}
    <section className="poiFoot">
      {problem && <p role="alert">{problem}</p>}
      {!!plan.dependencies.length && <p>将同时补齐前置条件　{plan.dependencies.join('、')}</p>}
      <div className="poiLine">
        <ShieldCheck size={16}/><b>{done?'尚未选择':'将调整 '+plan.changes.length+' 项'}</b>
        <small>解锁前自动备份当前存档</small>
        <button className="refresh" onClick={()=>{set({});edit({})}} disabled={(!Object.keys(targets).length&&!Object.keys(levels).length)||editor.busy}>清空</button>
        <button className="primary" disabled={done||editor.busy} onClick={()=>ask(true)}>预览并应用</button>
      </div>
    </section>
    {confirm && <GuildDialog title="确认解锁进度" busy={editor.busy} close={()=>ask(false)}>
      <p>仅影响当前赛季和槽位。应用会直接保存，回退需要恢复备份。</p>
      {plan.changes.map(x=><p key={x}>{x}{plan.dependencies.includes(x)?'（必要前置）':''}</p>)}
      {!!Number(plan.fields.outlandRunes) && <p>只向背包补入缺少的符文。不会自动增幅、消耗符文或替换已有词缀。</p>}
      {!!Number(plan.fields.chapters) && <p>征程将通过关卡与首领，可能跳过剧情，不代开宝箱。</p>}
      {!!Number(plan.fields.stages) && <p>圣碑将直接完成未领任务并结算奖励，不会代打神塔、探索或终焉。</p>}
      {!!Number(plan.fields.probe) && <p>探索将刷新地图并清空当级经验。</p>}
      {!!Number(plan.fields.tower) && <p>神塔将重建目标层，保留历史最高层。未完成的房间进度会重置。</p>}
      {(!!Number(plan.fields.doom)||!!Number(plan.fields.outlands)) && <p>直接标记通关，可能跳过首领和剧情。不会补发逐场战斗掉落。</p>}
      <div className="ggmActions">
        <button className="secondary" autoFocus onClick={()=>ask(false)}>返回调整</button>
        <button className="primary" disabled={done||editor.busy} onClick={apply}>确认解锁</button>
      </div>
    </GuildDialog>}
  </div>
}
