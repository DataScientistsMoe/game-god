import {useState} from 'react'
import {Check} from 'lucide-react'
import type {FarmDraft,FarmSnapshot,FarmMilestone} from '../shared/farm'
import {searchable} from './i18n'

const tabs=['农夫与物品','田地与住宅','时间与事件','背包与箱子']
const home=new Set(['cat','dog','upgradehouse','renovate','till','seed','until','mushroomtrees','trees','cleanup'])
const events=new Set(['addhour','rain','debrisweather','greenrain','train','createdino','sleep'])
function tabOf(item:FarmMilestone){
 if(item.group==='stack')return 3
 const key=item.id.slice(7)
 return home.has(key)?1:events.has(key)?2:0
}

export function FarmActions({farm,draft,change}:{farm:FarmSnapshot;draft:FarmDraft;change:(next:FarmDraft)=>void}){
 const [tab,setTab]=useState(0)
 const [filter,search]=useState('')
 const [targets,input]=useState<Record<string,string>>({})
 const actions=(farm.progress||[]).filter(x=>x.group==='action'||x.group==='stack')
 const locked=draft.orders.length>0||draft.heal||draft.energy||draft.money!==undefined||draft.assists!==undefined||
   draft.progress?.some(p=>!actions.some(x=>x.id===p.id))
 const shown=actions.filter(x=>filter.trim()?searchable(x.name+' '+x.detail+' '+x.id).toLowerCase().includes(filter.toLowerCase().trim()):tabOf(x)===tab)
 return <section className="farmPanel quickFarm">
   <div className="farmRow"><h2>快捷操作</h2><input type="search" placeholder="查找操作或物品" value={filter} onChange={e=>search(e.target.value)}/></div>
   <p>每次选择一项，核对后单独应用。涉及过夜或清理的操作请先备份。移动或换地点后请刷新。</p>
   {locked&&<p className="farmWarn">请先应用或撤销其他草稿。</p>}
   <div className="farmPills">{tabs.map((label,i)=><button key={i} aria-pressed={!filter&&tab===i} onClick={()=>{search('');setTab(i)}}>{label}</button>)}</div>
   {!filter&&tab===3&&<p>显示可堆叠的普通物品和当前地图最近的普通箱子。目标数量会替换现有数量。</p>}
   {!shown.length&&<p>没有符合条件的项目。</p>}
   <div className="farmProgress">{shown.map(a=>{
     const picked=draft.progress?.find(p=>p.id===a.id)
     const n=Number(targets[a.id]??picked?.target??(a.group==='stack'?a.max:1))
     function choose(target:number){
       change({...draft,progress:target?[{id:a.id,target}]:undefined})
     }
     return <div className="farmRow" key={a.id} data-picked={!!picked}>
       <div><b>{a.name}</b>{a.group==='stack'&&<em> × {a.current}</em>}
         <small>{a.detail}</small>{a.blocked&&<small className="farmWarn">{a.blocked}</small>}</div>
       {a.max>1&&<input type="number" min={1} max={a.max} disabled={!!locked||!!a.blocked} title={'1 – '+a.max} aria-label={a.name}
        value={targets[a.id]??n} onChange={e=>{input({...targets,[a.id]:e.target.value});if(picked)choose(0)}}/>}
       <button className="secondary" aria-pressed={!!picked} disabled={!!locked||!!a.blocked||!Number.isInteger(n)||n<1||n>a.max||n===a.current}
         onClick={()=>choose(picked?0:n)}>{picked?<><Check size={15}/>已选</>:'选择'}</button>
     </div>
   })}</div>
 </section>
}
