import type {GoalCommand} from './balatroAchievements'
import {effects,SpecialDecks} from './balatroSpecial'
import type {SpecialDeck} from '../shared/workshop'
import { GameLanguageSwitch } from './gameLanguage'
import {lazy,Suspense,useState,useContext,useEffect,useRef} from 'react'
import {Play,Heart,ShieldCheck,Check,ChevronRight,RotateCcw,Sparkles,RefreshCw} from 'lucide-react'
import {workshops,editLoadout,buildsExclusive,balatroPracticeCategories,needsSlot,checkValues,type Pair,type Session,type Values} from '../shared/workshop'
import type {Game} from '../shared/model'
import {api} from './api'
import {LanguageContext} from './i18n/render'
import './workshop.css'

const AchievementPanel=lazy(()=>import('./balatroAchievements').then(m=>({default:m.AchievementPanel})))
const notes:Record<string,Pair>={
 menu:['请回到游戏主菜单，等待 Steam 连接后重试。','Return to the main menu and wait for Steam before retrying.'],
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
 appliedLive:['模组已接收方案，已保存。','Loadout received by the mod and saved.'],
 preparing:['首次启动正在创建独立副本，请预留游戏大小的空间。','Preparing a local copy. Allow space for the game on first launch.'],
 launched:['已请求启动。请在游戏中选择目标存档。','Launch requested. Choose your intended save in game.'],
 invalid:['请检查数值、物品编号和数量。','Check values, item ID and quantity.'],
 'confirm-practice':['请核对目标档案。','Confirm the target profile.'],
 busy:['正在解锁，请稍候。','An unlock is in progress.'],
 'old-mod':['请退出游戏，从 GameGod 重启新版模组后再开放赌注。','Quit and launch the updated mod from GameGod to unlock stakes.'],
 connecting:['正在连接游戏…','Connecting to the game…'],
 disconnected:['游戏连接已断开，请核对图鉴后再试。','Game disconnected. Check your collection before retrying.'],
}
type Action='launch'|'apply'|'practice'|'collection'|'special'
const labels:Record<string,Pair>={hp:['生命','HP'],mp:['魔力','Mana'],free:['空位','Free slots'],money:['现金','Cash'],influence:['影响力','Influence'],subscribers:['订阅统计','Subscribers']}
interface Props{game:Game;applying:(v:boolean)=>void;favorite:()=>void;loved:boolean;offline:(v:boolean)=>void}
export function WorkshopTrainer({game,applying,favorite,loved,offline}:Props){
 const lang=useContext(LanguageContext)
 const tr=(z:string,e:string)=>lang==='zh'?z:e
 const t=(p:Pair)=>tr(...p)
 const spec=workshops[game.id],start=!!spec.plan,ven=spec.folder==='Vengeance',balatro=spec.folder==='Balatro'
 const [state,set]=useState<Session>()
 const [draft,edit]=useState<Values>()
 const [target,choose]=useState<number>()
 const [tab,select]=useState(0)
 const [busy,wait]=useState(false)
 const [msg,notify]=useState('')
 const dialog=useRef<HTMLDialogElement>(null)
 const [effect,pickEffect]=useState<SpecialDeck>('hearts')
 const [reviewAction,setReviewAction]=useState<Action>('apply')
 const [categories,chooseCategories]=useState<string[]>([])
 const [regular,chooseRegular]=useState(false)
 const [pendingTicket,setPendingTicket]=useState('')
 const [unlockAll,setUnlockAll]=useState(false)
 const [nextStake,setNextStake]=useState(false)
 const [unlockConfirmed,confirmUnlock]=useState(false)
 const preset=useRef<{index:number;base:Values}|undefined>(undefined)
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
 const specialTab=balatro&&tab===spec.groups.length
 const collectionTab=balatro&&tab===spec.groups.length+1
 const achievementTab=balatro&&tab===spec.groups.length+2
 const autoplay=state?.achievements?.live?.phase==='running'
 const live=state?.collection
 const profile=state?.balatroProfiles?.current
 const practice=live?.practice??!regular
 const profileLabel=tr('档案 ','Profile ')+(live?.profile??profile??'—')
 const targetLabel=practice?tr('独立练习档','Practice save'):profileLabel
 const currentCategory=balatroPracticeCategories.find(c=>c.key===live?.category)
 const unlocking=live?.phase==='working'
 const connected=!!live
 const profileDisabled=state?.balatroProfiles?.slots.find(item=>item.slot===(live?.profile??profile))?.status==='disabled'
 const canUnlock=!autoplay&&!busy&&!unlocking&&(connected||state?.launchable)&&(practice||!!profile||connected)
 const specialReview=reviewAction==='special'
 const permanent=specialReview&&(effect==='tiny'||effect==='gold')
 const reviewingUnlock=reviewAction==='practice'||reviewAction==='collection'
 const selection=balatroPracticeCategories.filter(c=>unlockAll||categories.includes(c.key))
 const includeStakes=selection.some(c=>c.key==='stakes')
 const stakeStep=includeStakes&&!unlockAll&&nextStake
 function review(action:Action,all=false){
   if(action==='launch'||action==='apply'){
     try{checkValues(spec,values)}catch{notify('invalid');return}
   }
   setReviewAction(action)
   setUnlockAll(all)
   confirmUnlock(false)
   generation.current++
   dialog.current?.showModal()
 }
 function receive(next:Session){
   if(session.current && next.key!==session.current){
     preset.current=undefined;edit(undefined);dialog.current?.close();notify('stale')
   }
   session.current=next.ready?next.key:''
   if(next.collection?.phase!=='working'&&next.collection?.ticket===pendingTicket)setPendingTicket('')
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
   const timer=setInterval(refresh,collectionTab||specialTab||achievementTab?(unlocking?250:600):balatro?2500:start?8000:2000)
   return ()=>{generation.current++;clearInterval(timer)}
 },[busy,collectionTab,specialTab,achievementTab,pendingTicket,unlocking])
 function patch(changes:Values,replace=false){
   if(replace){choose(0);preset.current=undefined}
   const next=editLoadout(spec,replace?{}:values,changes)
   // Replay manual edits on the pre-preset draft too. Switching builds then
   // removes only the preview and restores any displaced settings.
   if(preset.current)preset.current.base=editLoadout(spec,preset.current.base,changes)
   notify('');edit(next)
 }
 function preview(index:number){
   const base=preset.current?.base??values
   const undo=preset.current?.index===index
   preset.current=undo?undefined:{index,base}
   edit(undo?base:editLoadout(spec,base,spec.kits[index].edits))
   notify('')
 }
 async function sendGoals(command:GoalCommand){
   if(busy)return
   wait(true);applying(true);notify('connecting');generation.current++
   try{
     const result=await api<Session>(game.id+'/workshop',{...command,values:{}})
     receive(result);notify('')
   }catch(e){const code=(e as Error).message;notify(Object.hasOwn(notes,code)?code:'failed')}
   finally{wait(false);applying(false)}
 }
 async function send(action:Action){
   if(busy||!state)return
   const saveLoadout=balatro&&action==='launch'&&dirty
   const unlock=action==='practice'||action==='collection'
   wait(true);applying(true);notify(unlock?'connecting':action==='apply'?'':'preparing');generation.current++
   try{
     const next=await api<Session>(game.id+'/workshop',{
       action,values:action==='apply'||saveLoadout?checkValues(spec,values):{},
       key:balatro?live?.key??'':state.key,slot:balatro?live?.profile??profile:slot,stamp:state.slots?.[slot],
       confirmSpecial:action==='special'&&(!permanent||unlockConfirmed),revision:live?.table?.revision,
       saveLoadout,category:action==='special'?effect:unlock?(unlockAll?'all':selection.map(c=>c.key).join(',')):undefined,
       nextStake:unlock&&stakeStep,
       confirmPractice:action==='practice'&&unlockConfirmed,confirmProfile:action==='collection'&&unlockConfirmed,
     })
     receive(next)
     if(action==='special'){notify('');return}
     if(unlock){
       setPendingTicket(next.collection?.phase==='working'?next.collection.ticket:'')
       notify('')
       return
     }
     if(action==='apply'||saveLoadout||scoped){preset.current=undefined;edit(undefined);choose(undefined)}
     notify(action==='launch'?'launched':next.appliedLive?'appliedLive':ven&&scoped?'written':start?'saved':'ok')
   }catch(e){const text=(e as Error).message;notify(Object.hasOwn(notes,text)?text:'failed')}
   finally{wait(false);applying(false);dialog.current?.close()}
 }
 const feedback=(collectionTab||achievementTab)&&['saved','launched','appliedLive'].includes(msg)?'':msg
 const message=state?.reason||feedback||(balatro&&state?.launchBlock==='running'?'':state?.launchBlock)
 const unlockAction=practice?'practice':'collection'
 const unlockLabel=connected?tr('解锁所选','Unlock selected'):tr('启动并解锁所选','Launch & unlock selected')
 const allLabel=connected?tr('全部解锁','Unlock all'):tr('启动并全部解锁','Launch & unlock all')
 const progress=spec.groups.at(-1)!
 const excluded=(key:string)=>key==='journey' && state?.ready && state.stats.difficulty!==3 || key==='foil'&&!buildsExclusive.some(k=>values[k])
 const selected=Object.keys(values).length
 const applyTitle=connected?tr('应用并保存','Apply & save'):ven&&scoped?tr('备份并写入存档','Back up & update save'):start?tr('保存启动方案','Save loadout'):tr('确认应用','Apply changes')
 const launchTitle=balatro&&dirty?tr('核对并启动','Review & launch'):tr('启动模组版','Launch with mods')
 const launchLabel=state?.online||state?.launchBlock==='running'?tr('游戏运行中','Game running'):
   state?.launchBlock==='steam'?tr('请先打开 Steam','Open Steam first'):launchTitle
 const reviewTitle=specialReview?t(effects[effect].name)+' · '+targetLabel:reviewingUnlock?tr('解锁图鉴 · ','Unlock collection · ')+targetLabel:
   reviewAction==='launch'?tr('保存并启动','Save & launch'):applyTitle
 const tabs=<div className="wkTabs">
     {spec.groups.map((g,i)=><button key={i} aria-pressed={tab===i} onClick={()=>select(i)}>{t(g.title)} <small>{g.fields.filter(f=>f.key in values).length||''}</small></button>)}
     {balatro&&<><button aria-pressed={specialTab} onClick={()=>select(spec.groups.length)}>{tr('特殊牌组','Special decks')}</button>
     <button aria-pressed={collectionTab} onClick={()=>select(spec.groups.length+1)}>{tr('图鉴解锁','Collection')}</button>
     <button aria-pressed={achievementTab} onClick={()=>select(spec.groups.length+2)}>{tr('成就','Achievements')}{autoplay&&<small>●</small>}</button>
     <button className="refresh" onClick={refresh} disabled={busy} aria-label={tr('刷新','Refresh')}><RefreshCw size={15}/></button>
     </>}
   </div>
 return <div className="workshop">
   <section className="hero compact">
     {game.art.hero&&<img className="art" src={game.art.hero} alt=""/>}
     <div className="heroText">
       <div><h1>{game.art.icon&&<img src={game.art.icon} alt=""/>}{t(spec.name)}</h1>
         <div className="farmVersion">Steam · macOS　Build {game.build||spec.build}</div>
         {game.installed && game.trainer && <GameLanguageSwitch key={game.id} id={game.id}/>}
       </div>
       <div className="actions">{!collectionTab&&<button className="primary wkLaunch" disabled={busy||!state?.launchable||(!balatro&&start&&dirty)}
         title={state?.launchBlock?t(notes[state.launchBlock]):undefined} onClick={()=>balatro&&dirty?review('launch'):void send('launch')}>
         <Play size={15}/>{launchLabel}</button>}
         <button className="heart" onClick={favorite} aria-pressed={loved} aria-label={tr('收藏','Favorite')}><Heart size={17} fill={loved?'currentColor':'none'}/></button></div>
     </div>
   </section>
   {!balatro&&<>
   <div className="wkLine"><span className="status" data-on={!!state?.ready}><i/>{start?tr('启动方案','Launch loadout'):state?.ready?tr('单人已连接','Single player'):state?.online?tr('等待进档','Load a save'):tr('离线预设','Offline planning')}</span>
     {Object.entries(state?.stats||{}).map(([k,v])=>labels[k]&&<b key={k}>{t(labels[k])} {v.toLocaleString()}</b>)}
     <button className="refresh" onClick={refresh} disabled={busy}><RefreshCw size={14}/>{tr('刷新','Refresh')}</button>
   </div>
   <p>{t(spec.start)}</p>
   </>}
   {(ven||spec.folder==='Alliance')&&<div className="wkSlot">
     <strong>{tr('进度目标','Save target')}</strong>
     {[1,2,3].map(i=><button key={i} disabled={busy||!state?.slots?.[i]} aria-pressed={slot===i} onClick={()=>{choose(i);edit({...values})}}>
        {tr('槽位','Slot')} {i}{!state?.slots?.[i]?tr(' · 空',' · Empty'):''}
     </button>)}
     <small>{scoped&&!validSlot?tr('请先选择已有槽位。没有存档时，先在游戏中建档并退出。','Choose an existing save. If empty, create one in game and quit.'):tr('仅进度和补给需要选档','Only for progress and supplies')}</small>
   </div>}
   {balatro&&tabs}
   {autoplay&&!achievementTab&&<div className="wkSlot"><b>{tr('正在自动对局，其他辅助已暂停。','Autoplay running. Other assists paused.')}</b>
     <button onClick={()=>select(spec.groups.length+2)}>{tr('查看进度或停止','Progress & stop')}</button></div>}
   {achievementTab&&<Suspense fallback={<p>{tr("正在读取成就…","Reading achievements…")}</p>}><AchievementPanel key={String(live?.key)+profile+live?.profile} state={state} t={t} busy={busy} send={sendGoals}/></Suspense>}
   {(!balatro||tab===0)&&<><div className="wkHead"><Sparkles size={17}/>{tr('推荐搭配','Recommended builds')}{!balatro&&<small>{tr('切换搭配保留手动调整，再点一次撤销预览','Switch builds without stacking. Click again to undo the preview.')}</small>}</div>
   <div className="wkKits">{spec.kits.map((kit,i)=><button key={i} disabled={busy} aria-pressed={preset.current?.index===i}
     onClick={()=>preview(i)}><strong>{t(kit.name)}{preset.current?.index===i?<Check size={16}/>:<ChevronRight size={16}/>}</strong><small>{t(kit.description)}</small></button>)}</div></>}
   {!balatro&&tabs}
   {specialTab&&<>
     <div className="wkTarget">
       {live?.table?<><strong><i/>{targetLabel} · {tr('牌组','Deck')} {live.table.deck||'—'}</strong>
         <small>{unlocking?t(notes.busy):live.table.hand?tr('仅本局生效，直接补金标除外','Run only, except direct sticker edits'):
           tr('进入出牌阶段，关闭菜单，等待发牌完成。','Close menus and wait for a playable hand.')}</small></>:
         <small>{state?.launchBlock==='running'?tr('请退出旧版或原版游戏，再从这里启动模组版。','Quit the old or vanilla game and launch the mod here.'):
           tr('启动模组版，进入出牌阶段后选一套。','Launch with mods and pick a deck once you can play a hand.')}</small>}
     </div>
     <SpecialDecks table={live?.table} busy={busy||unlocking||autoplay} t={t} choose={key=>{pickEffect(key);review('special')}}/>
   </>}
   {collectionTab&&<>
     <div className="wkTarget">
       {connected?<strong><i/>{tr('已连接 · ','Connected · ')}{targetLabel}</strong>:<>
         <button aria-pressed={practice} disabled={busy} onClick={()=>chooseRegular(false)}>{tr('独立练习档','Practice save')}</button>
         <button aria-pressed={!practice} disabled={busy||!profile} onClick={()=>chooseRegular(true)}>{profileLabel}</button>
       </>}
       <small>{practice?tr('练习档停用成就','Achievements off in practice'):profileDisabled?
         tr('该档案已停用成就','Achievements disabled on this profile'):tr('写入当前档案，自动备份','Updates this profile after backup')}</small>
     </div>
     <div className="wkGrid">{balatroPracticeCategories.map(category=>{
       const on=categories.includes(category.key)
       return <div key={category.key} data-on={on}>
         <button aria-pressed={on} disabled={busy||unlocking} onClick={()=>{
           chooseCategories(on?categories.filter(k=>k!==category.key):[...categories,category.key])
           notify('')
         }}>
           <span className="wkCheck">{on&&<Check size={13}/>}</span>
         <span>{t(category.title)}<small>{t(category.tip)}</small>
           {category.key==='stakes'&&live?.stakes&&<small>{tr('可选金注的牌组','Decks with Gold available')} · {live.stakes.gold}/{live.stakes.total}</small>}
         </span>
         </button>
       </div>
     })}</div>
     {categories.includes('stakes')&&<div className="wkStakeOptions">
       <div className="wkTarget">
         <strong>{tr('赌注','Stakes')}</strong>
         <button disabled={busy||unlocking} aria-pressed={nextStake} onClick={()=>setNextStake(true)}>{tr('只升一级','Next stake only')}</button>
         <button disabled={busy||unlocking} aria-pressed={!nextStake} onClick={()=>setNextStake(false)}>{tr('逐级到金注','Step up to Gold')}</button>
       </div>
       <small>{tr('白 → 红 → 绿 → 黑 → 蓝 → 紫 → 橙 → 金','White → Red → Green → Black → Blue → Purple → Orange → Gold')}</small>
       <p>{tr('仅模组版生效，不改胜场。解锁后重新打开新游戏选牌页。','Mod only. Wins stay unchanged. Reopen New Run to see the new stakes.')}</p>
     </div>}
   </>}
   {!balatro&&group===progress&&<div className="wkLine"><ShieldCheck size={17}/>{tr('只选择本页支持的解锁项，仍需确认。','Select supported upgrades for review.')}<button className="refresh" disabled={busy} onClick={()=>patch(Object.fromEntries(group.fields.filter(f=>!excluded(f.key)).map(f=>[f.key,1])))}>{tr('全选可用项','Select all available')}</button></div>}
   {group&&<div className="wkGrid">{group.fields.map(f=>{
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
   })}</div>}
   <div className="wkFoot">
    {state?.lastBackup&&<details><summary>{tr('本地备份','Local backup')}</summary><small>{state.lastBackup}</small></details>}
    {message&&<p role="status">{t(notes[message]||notes.failed)}</p>}
    {collectionTab&&state?.launchBlock==='running'&&!connected&&<p role="status">{tr('等待模组连接。若使用原版或旧版，请退出游戏后从本页启动。','Waiting for the mod. For vanilla or an older mod, quit and launch from this tab.')}</p>}
    {collectionTab&&!live&&pendingTicket&&!busy&&!msg&&<p role="status">{t(notes.disconnected)}</p>}
    {achievementTab?null:specialTab?live?.table?.effect&&live.phase==='done'&&!message&&
      <p role="status">{t(effects[live.table.effect as SpecialDeck].result)}</p>:
    collectionTab?<div className="wkLine wkPracticeActions">
      {live&&!live.table?.effect&&live.phase!=='idle'&&<div className="wkPracticeProgress" role="status">
        <progress value={live.completed} max={live.total||1} aria-label={tr('图鉴解锁进度','Collection unlock progress')}/>
        <small>{live.completed}/{live.total} {live.phase==='done'?(live.total?tr('已保存','Saved'):tr('已全部拥有','Already complete')):
          unlocking&&live.completed===live.total?tr('正在保存…','Saving…'):
          unlocking&&currentCategory?t(currentCategory.title):live.phase==='stale'?tr('档案已切换，已停止','Profile changed. Stopped.'):tr('保存未确认，请检查图鉴','Save unconfirmed. Check collection.')}</small>
      </div>}
      <button className="secondary" disabled={!canUnlock||!categories.length} onClick={()=>review(unlockAction)}>{unlockLabel}{categories.length?' · '+categories.length:''}</button>
      <button className="primary" disabled={!canUnlock} onClick={()=>review(unlockAction,true)}>{allLabel}</button>
    </div>:<div className="wkLine"><b>{tr('方案','Selected')} · {selected}</b>
      <button className="refresh" disabled={busy||!draft} onClick={()=>{preset.current=undefined;edit(undefined);choose(undefined);notify('')}}><RotateCcw size={14}/>{tr('撤销','Undo')}</button>
      <button className="secondary" disabled={busy||!selected} onClick={()=>patch({},true)}>{tr('清空','Clear')}</button>
      <button className="primary" disabled={autoplay||busy||!dirty||!validSlot||!!state?.reason||!state||(!start&&!state.ready)} onClick={()=>review('apply')}>{tr('核对变更','Review')} · {changed.length||Number(!!dirty)}</button>
    </div>}
   </div>
   <dialog ref={dialog}>
     <h2>{reviewTitle}</h2>
     {specialReview?<>
       <p>{t(effects[effect].description)}</p>
       {!permanent&&<p>{t(effects[effect].result)}</p>}
       <p className="wkWarn">{tr('先备份本地存档，只执行一次。','Back up local saves, then apply once.')}
         {effect==='hearts'||effect==='rainbow'?tr('覆盖整副牌已有强化，保留现有小丑。',' Replaces enhancements across the deck. Keeps existing Jokers.'):null}</p>
       {permanent&&<label className="wkWarn wkConfirm"><input type="checkbox" checked={unlockConfirmed} disabled={busy} onChange={e=>confirmUnlock(e.target.checked)}/>
          {effect==='gold'?tr('确认修改此档案的金注胜场。','Update Gold Stake wins in this profile.'):
            tr('确认从本局移除 '+((live?.table?.deck||20)-20)+' 张牌。','Remove '+((live?.table?.deck||20)-20)+' cards from this run.')}</label>}
     </>:reviewingUnlock?<>
       <p>{selection.map(c=>t(c.title)).join(' → ')}</p>
       {includeStakes&&<p className="wkWarn">
         {stakeStep?tr('每副牌只开放下一级赌注。','Open one more stake per deck.'):tr('每副牌逐级开放到金注。','Open each stake through Gold for every deck.')}
         {tr('仅模组版生效，不改胜场。重新打开新游戏选牌页查看。',' Mod only. Wins stay unchanged. Reopen New Run to see the new stakes.')}
       </p>}
       <p>{tr('先备份，再按 5 毫秒间隔逐项解锁，跳过已有项。','Back up first, then unlock missing items one at a time at 5 ms intervals.')}</p>
       <label className="wkWarn wkConfirm">
         <input type="checkbox" checked={unlockConfirmed} disabled={busy} onChange={e=>confirmUnlock(e.target.checked)}/>
         {practice?tr('独立练习档停用 Steam 成就。','Steam achievements are disabled in practice.'):
           tr('确认写入'+profileLabel+'。这会改变收藏进度，可能影响成就。','Update '+profileLabel+'. This changes collection progress and may affect achievements.')}
       </label>
     </>:<>
       {scoped&&<strong>{tr('目标槽位','Target slot')} {slot}</strong>}
       <p>{connected?tr(targetLabel+' · 立即发送到模组。每局只发一套流派，已发过则下局生效。',targetLabel+' · Send to the mod now. If a build was already dealt, the new one starts next run.'):
         balatro&&state?.launchBlock==='running'?tr('未连接新版模组，仅保存到下次启动。','Mod disconnected. Save for the next mod launch only.'):
         balatro?tr('从 GameGod 启动模组版时会先备份本地存档。','GameGod backs up local saves before launching with mods.'):
         scoped?t(spec.start):start?tr('下次启动时备份本地存档。只载入目标槽位，使用后请清空并保存。','Local saves are backed up at launch. Load only the intended slot. Clear and save after use.'):tr('先在游戏中保存。自动备份只包含本地已存盘进度，无法撤销云存档或尚未保存的进度。','Save in game first. Backups cover local files, excluding cloud or unsaved changes.')}</p>
       {changed.map(f=><div className="wkLine" key={f.key}>{t(f.title)}<b>{saved[f.key]??'—'} → {values[f.key]??tr('关','Off')}</b></div>)}
     </>}
     {busy&&reviewingUnlock&&<p role="status">{t(notes.connecting)}</p>}
     <div className="wkLine"><button className="secondary" disabled={busy} onClick={()=>dialog.current?.close()}>{tr('返回','Back')}</button>
     <button className="primary" disabled={busy||((reviewingUnlock||permanent)&&!unlockConfirmed)} onClick={()=>send(reviewAction)}>
       {specialReview?tr('备份并应用','Back up & apply'):reviewingUnlock?(connected?tr('确认解锁','Unlock'):tr('启动并解锁','Launch & unlock')):reviewTitle}</button></div>
   </dialog>
 </div>
}
