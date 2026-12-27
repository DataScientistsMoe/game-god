import {useState,useContext,useEffect,useRef} from 'react'
import {Play,Heart,ShieldCheck,Check,ChevronRight,RotateCcw,Sparkles,RefreshCw} from 'lucide-react'
import {workshops,buildsExclusive,needsSlot,checkValues,type Pair,type Session,type Values} from '../shared/workshop'
import type {Game} from '../shared/model'
import {api} from './api'
import {LanguageContext} from './i18n/render'
import './workshop.css'

const notes:Record<string,Pair>={
 setup:['请先运行 Setup.command 安装插件。','Run Setup.command to install the plugin.'],
 version:['Steam 版本不匹配或正在更新。','Steam build mismatch or update in progress.'],
 missing:['请先在 Steam 安装游戏。','Install the game in Steam first.'],
 running:['请先正常退出游戏。','Quit the game before launching again.'],
 steam:['请先启动并登录 Steam。','Start Steam and sign in first.'],
 stale:['存档或连接已变化，请重新核对方案。','Session changed. Review the loadout again.'],
 space:['背包空位不足，请先腾出空间。','Make room in your inventory first.'],
 item:['游戏不支持此物品或数量。','Unsupported item or quantity.'],
 journey:['全研究仅限旅行模式角色。','Research requires a Journey character.'],
 loading:['请等游戏完成载入后再试。','Wait for the game to finish loading.'],
 timeout:['尚未收到回执，请先查看游戏，避免重复添加。','No receipt. Check the game before repeating the request.'],
 failed:['未能完成全部操作，请核对游戏和备份。','Could not finish. Check the game and backup.'],
 ok:['已应用。永久改动请在游戏里保存。','Applied. Save permanent changes in game.'],
 written:['已备份并写入指定槽位。战斗方案将在下次启动时生效。','Slot backed up and updated. Battle plan saved for the next launch.'],
 saved:['方案已保存，下次从这里启动时生效。','Saved for the next launch from here.'],
 preparing:['首次启动正在创建独立副本，请预留游戏大小的空间。','Preparing a local copy. Allow space for the game on first launch.'],
 launched:['已请求启动。请在游戏中选择目标存档。','Launch requested. Choose your intended save in game.'],
 invalid:['请检查数值、物品编号和数量。','Check values, item ID and quantity.'],
}
const labels:Record<string,Pair>={hp:['生命','HP'],mp:['魔力','Mana'],free:['空位','Free slots'],money:['现金','Cash'],influence:['影响力','Influence'],subscribers:['订阅统计','Subscribers']}
interface Props{game:Game;applying:(v:boolean)=>void;favorite:()=>void;loved:boolean;offline:(v:boolean)=>void}
export function WorkshopTrainer({game,applying,favorite,loved,offline}:Props){
 const lang=useContext(LanguageContext)
 const tr=(z:string,e:string)=>lang==='zh'?z:e
 const t=(p:Pair)=>tr(...p)
 const spec=workshops[game.id],start=!!spec.plan,ven=spec.folder==='Vengeance'
 const [state,set]=useState<Session>()
 const [draft,edit]=useState<Values>()
 const [target,choose]=useState<number>()
 const [tab,select]=useState(0)
 const [busy,wait]=useState(false)
 const [msg,notify]=useState('')
 const dialog=useRef<HTMLDialogElement>(null)
 const session=useRef('')
 const generation=useRef(0)
 const saved=(start?state?.saved:state?.active)||{}
 const values=draft??saved
 const slot=target??state?.target??0
 const scoped=needsSlot(spec,values)
 const validSlot=!scoped||!!state?.slots?.[slot]
 const fields=spec.groups.flatMap(g=>g.fields)
 const changed=fields.filter(f=>values[f.key]!==saved[f.key])
 const dirty=changed.length>0||(scoped&&slot!==state?.target)
 const group=spec.groups[tab]
 function receive(next:Session){
   if(session.current && next.key!==session.current){
     edit(undefined);dialog.current?.close();notify('stale')
   }
   session.current=next.ready?next.key:''
   set(next);offline(false)
 }
 async function refresh(){
   if(dialog.current?.open)return
   const n=++generation.current
   try{const data=await api<Session>(game.id+'/status');if(n===generation.current)receive(data)}
   catch{if(n===generation.current){offline(true);set(undefined);dialog.current?.close()}}
 }
 useEffect(()=>{
   if(busy)return
   void refresh()
   const timer=setInterval(refresh,start?8000:2000)
   return ()=>{generation.current++;clearInterval(timer)}
 },[busy])
 function patch(changes:Values,replace=false){
   const next=replace?{}:{...values}
   for(const [key,n] of Object.entries(changes)){
     if(n===0) delete next[key]
     else next[key]=n
   }
   if(replace)choose(0)
   if(changes.wall||changes.siege){
     delete next[changes.wall?'siege':'wall']
     next.campaign=next.heroes=1
     if(ven)next.towers=1
   }
   if(changes.campaign===0||changes.heroes===0||changes.towers===0){delete next.wall;delete next.siege}
   if(changes.one)delete next.fragile
   if(changes.fragile)delete next.one
   if(changes.towers || changes.trials || (changes.tree&&spec.folder==='Alliance'))next.campaign=1
   if(changes.campaign===0){delete next.trials;delete next.towers;if(spec.folder==='Alliance')delete next.tree}
   const build=buildsExclusive.find(k=>changes[k])
   if(build)for(const k of buildsExclusive)if(k!==build)delete next[k]
   if(!buildsExclusive.some(k=>next[k]))delete next.foil
   if(changes.instant)delete next.newsTime
   if(changes.newsTime)delete next.instant
   if(changes.storm)delete next.hunt
   if(changes.hunt)delete next.storm
   if(changes.aspects)next.weapons=1
   if(changes.weapons===0)delete next.aspects
   if(changes.item===0)delete next.count
   if(next.item && next.count===undefined)next.count=1
   if(changes.count && next.item===undefined)next.item=9
   notify('');edit(next)
 }
 async function send(action:'launch'|'apply'){
   if(busy||!state)return
   wait(true);applying(true);notify(action==='launch'?'preparing':'');generation.current++
   try{
     const next=await api<Session>(game.id+'/workshop',{action,values:action==='apply'?checkValues(spec,values):{},key:state.key,slot,stamp:state.slots?.[slot]})
     receive(next)
     if(action==='apply'||scoped){edit(undefined);choose(undefined)}
     notify(action==='launch'?'launched':ven&&scoped?'written':start?'saved':'ok')
   }catch(e){const text=(e as Error).message;notify(Object.hasOwn(notes,text)?text:'failed')}
   finally{wait(false);applying(false);dialog.current?.close()}
 }
 const message=state?.reason||msg
 const progress=spec.groups.at(-1)!
 const excluded=(key:string)=>key==='journey' && state?.ready && state.stats.difficulty!==3 || key==='foil'&&!buildsExclusive.some(k=>values[k])
 const selected=Object.keys(values).length
 const applyTitle=ven&&scoped?tr('备份并写入存档','Back up & update save'):start?tr('保存启动方案','Save loadout'):tr('确认应用','Apply changes')
 return <div className="workshop">
   <section className="hero compact">
     {game.art.hero&&<img className="art" src={game.art.hero} alt=""/>}
     <div className="heroText">
       <div><h1>{game.art.icon&&<img src={game.art.icon} alt=""/>}{t(spec.name)}</h1>
       <div className="farmVersion">Steam · macOS　Build {game.build||spec.build}</div></div>
       <div className="actions"><button className="primary" disabled={busy||!state?.launchable||(start&&dirty)} onClick={()=>send('launch')}>
         <Play size={15}/>{state?.online?tr('已启动','Running'):tr('启动模组版','Launch with mods')}</button>
         <button className="heart" onClick={favorite} aria-pressed={loved} aria-label={tr('收藏','Favorite')}><Heart size={17} fill={loved?'currentColor':'none'}/></button></div>
     </div>
   </section>
   <div className="wkLine"><span className="status" data-on={!!state?.ready}><i/>{start?tr('启动方案','Launch loadout'):state?.ready?tr('单人已连接','Single player'):state?.online?tr('等待进档','Load a save'):tr('离线预设','Offline planning')}</span>
     {Object.entries(state?.stats||{}).map(([k,v])=>labels[k]&&<b key={k}>{t(labels[k])} {v.toLocaleString()}</b>)}
     <button className="refresh" onClick={refresh} disabled={busy}><RefreshCw size={14}/>{tr('刷新','Refresh')}</button>
   </div>
   <p>{t(spec.start)}</p>
   {(ven||spec.folder==='Alliance')&&<div className="wkSlot">
     <strong>{tr('进度目标','Save target')}</strong>
     {[1,2,3].map(i=><button key={i} disabled={busy||!state?.slots?.[i]} aria-pressed={slot===i} onClick={()=>{choose(i);edit({...values})}}>
        {tr('槽位','Slot')} {i}{!state?.slots?.[i]?tr(' · 空',' · Empty'):''}
     </button>)}
     <small>{scoped&&!validSlot?tr('请先选择已有槽位。没有存档时，先在游戏中建档并退出。','Choose an existing save. If empty, create one in game and quit.'):tr('仅进度和补给需要选档','Only for progress and supplies')}</small>
   </div>}
   <div className="wkHead"><Sparkles size={17}/>{tr('推荐搭配','Recommended builds')}<small>{tr('点选加入方案，可继续微调','Select a preset, then fine-tune')}</small></div>
   <div className="wkKits">{spec.kits.map((kit,i)=><button key={i} disabled={busy} aria-pressed={Object.entries(kit.edits).every(([k,v])=>values[k]===v)}
     onClick={()=>patch(kit.edits)}><strong>{t(kit.name)}<ChevronRight size={16}/></strong><small>{t(kit.description)}</small></button>)}</div>
   <div className="wkTabs">{spec.groups.map((g,i)=><button key={i} aria-pressed={tab===i} onClick={()=>select(i)}>{t(g.title)} <small>{g.fields.filter(f=>f.key in values).length||''}</small></button>)}</div>
   {group===progress&&<div className="wkLine"><ShieldCheck size={17}/>{tr('只选择本页支持的解锁项，仍需确认。','Select supported upgrades for review.')}<button className="refresh" disabled={busy} onClick={()=>patch(Object.fromEntries(group.fields.filter(f=>!excluded(f.key)).map(f=>[f.key,1])))}>{tr('全选可用项','Select all available')}</button></div>}
   <div className="wkGrid">{group.fields.map(f=>{
     const k=f.key,on=k in values,numeric=f.kind==='number'||f.kind==='rate'
     return <div key={k} data-on={on}>
       <button aria-pressed={on} disabled={busy||(excluded(k)&&!on)} onClick={()=>patch({[k]:on?0:f.initial})}>
         <span className="wkCheck">{on&&<Check size={13}/>}</span>
         <span>{t(f.title)}<small>{f.tip?t(f.tip):f.kind==='once'||f.kind==='number'?tr('一次性','One-time'):tr('持续生效','Continuous')}</small></span>
       </button>
       {numeric&&<input type="number" min="1" max={f.max} placeholder={String(f.initial)} aria-label={t(f.title)} disabled={busy}
         value={on?(Number.isNaN(values[k])?'':values[k]):''} onChange={e=>{
           const n=e.target.valueAsNumber
           patch({[k]:n===0?NaN:n})
         }}/>}
     </div>
   })}</div>
   <div className="wkFoot">
    {state?.lastBackup&&<details><summary>{tr('本地备份','Local backup')}</summary><small>{state.lastBackup}</small></details>}
    {message&&<p role="status">{t(notes[message]||notes.failed)}</p>}
    <div className="wkLine"><b>{tr('方案','Selected')} · {selected}</b>
      <button className="refresh" disabled={busy||!draft} onClick={()=>{edit(undefined);choose(undefined);notify('')}}><RotateCcw size={14}/>{tr('撤销','Undo')}</button>
      <button className="secondary" disabled={busy||!selected} onClick={()=>patch({},true)}>{tr('清空','Clear')}</button>
      <button className="primary" disabled={busy||!dirty||!validSlot||!!state?.reason||!state||(!start&&!state.ready)} onClick={()=>{
        try{checkValues(spec,values);generation.current++;dialog.current?.showModal()}catch{notify('invalid')}
      }}>{tr('核对变更','Review')} · {changed.length||Number(!!dirty)}</button>
    </div>
   </div>
   <dialog ref={dialog}>
     <h2>{applyTitle}</h2>
     {scoped&&<strong>{tr('目标槽位','Target slot')} {slot}</strong>}
     {values.collection===1&&<p className="wkWarn">{tr('此操作会在进入牌局时永久标记当前档案为全解锁，并停用该档案成就。','This permanently marks the active profile as fully unlocked during a run and disables achievements for that profile.')}</p>}
     <p>{scoped?t(spec.start):start?tr('下次启动时备份本地存档。只载入目标槽位，使用后请清空并保存。','Local saves are backed up at launch. Load only the intended slot. Clear and save after use.'):tr('先在游戏中保存。自动备份只包含本地已存盘进度，无法撤销云存档或尚未保存的进度。','Save in game first. Backups cover local files, excluding cloud or unsaved changes.')}</p>
     {changed.map(f=><div className="wkLine" key={f.key}>{t(f.title)}<b>{saved[f.key]??'—'} → {values[f.key]??tr('关','Off')}</b></div>)}
     <div className="wkLine"><button className="secondary" disabled={busy} onClick={()=>dialog.current?.close()}>{tr('返回','Back')}</button>
     <button className="primary" disabled={busy} onClick={()=>send('apply')}>{applyTitle}</button></div>
   </dialog>
 </div>
}
