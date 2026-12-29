import {useRef,useState} from 'react'
import {Trophy,Check,Square,Play} from 'lucide-react'
import {achievements,missingGoals,type AchievementLive} from '../shared/balatroAchievements'
import type {Session,Pair} from '../shared/workshop'

const reasons:Record<string,Pair>={
  menu:['回到游戏主菜单后再开始。','Return to the main menu first.'],
  steam:['等待 Steam 同步，请确认已经登录。','Waiting for Steam. Check that you are signed in.'],
  run:['当前对局已切换，自动操作已停止。','The run changed. Autoplay stopped.'],
  profile:['档案已切换，自动操作已停止。','Profile changed. Autoplay stopped.'],
  timeout:['等待游戏响应超时，请检查游戏画面。','Timed out. Check the game window.'],
  lost:['本局未通关，请返回主菜单重试。','Run lost. Return to the main menu to retry.'],
  stakes:['请先在图鉴开放牌组和金注。','Open decks and Gold Stake under Collection first.'],
  challenge:['请先开放挑战模式。','Unlock Challenge mode first.'],
  save:['尚未确认存盘，请检查图鉴。','Save unconfirmed. Check your collection.'],
  progress:['进度未更新，请核对 Steam 和存档后重试。','Progress stalled. Check Steam and your profile before retrying.'],
  error:['自动操作已停止，请检查游戏和备份。','Autoplay stopped. Check the game and backup.'],
}
const groups:[Pair,number[]][]=[
  [['金注与挑战','Gold & challenges'],[30,31,21,22,23]],
  [['对局与累计','Runs & career'],[7,8,1,2,3,4,5,6,9,11,12]],
  [['牌型与得分','Hands & scores'],[10,13,14,15,16,17,18,19,20,24]],
  [['图鉴','Collection'],[25,26,27,28,29]],
]
const descriptions:Pair[]=[
  ['到达底注 4','Reach Ante 4'],['到达底注 8','Reach Ante 8'],['赢一局','Win a run'],
  ['红注或更高难度获胜','Win on Red Stake or higher'],['黑注或更高难度获胜','Win on Black Stake or higher'],['赢一局金注','Win on Gold Stake'],
  ['累计打出 2,500 张','Play 2,500 cards'],['累计弃掉 2,500 张','Discard 2,500 cards'],
  ['持有 $400','Hold $400'],['五张万能牌打同花','Flush with five Wild Cards'],['12 回合内获胜','Win within 12 rounds'],
  ['最晚在底注 4 兑换 5 张优惠券','Redeem 5 vouchers by Ante 4'],['一手打碎两张玻璃牌','Break two Glass Cards in one hand'],
  ['打出皇家同花顺','Play a Royal Flush'],['任意牌型升至 10 级','Level a hand to 10'],
  ['单手 1 万筹码','Score 10K in one hand'],['单手 100 万筹码','Score 1M in one hand'],['单手 1 亿筹码','Score 100M in one hand'],
  ['牌组减至 20 张','Reduce the deck to 20 cards'],['牌组增至 80 张','Grow the deck to 80 cards'],
  ['不重掷商店赢一局','Win without rerolling'],['赢一场挑战','Win a challenge'],['完成全部 20 场挑战','Win all 20 challenges'],
  ['用灵魂召唤传奇小丑','Summon a Legendary Joker with The Soul'],['发现全部星球牌','Discover all Planets'],
  ['发现全部塔罗牌','Discover all Tarots'],['发现全部幻灵牌','Discover all Spectral cards'],
  ['发现全部优惠券','Discover all vouchers'],['补齐全部图鉴','Complete the collection'],
  ['每副牌赢一次金注','Win Gold Stake with every deck'],['带每张小丑赢金注','Earn a gold sticker on every Joker'],
]

export type GoalCommand={action:'achievements'|'stopAchievements';key:string;slot:number;goals?:number[];stamp?:string;confirmProfile?:boolean;replaceRun?:boolean;ticket?:string}
type Props={state?:Session;busy:boolean;t:(p:Pair)=>string;send:(command:GoalCommand)=>Promise<void>}
export function AchievementPanel({state,busy,t,send}:Props){
  const [chosen,choose]=useState<number[]>([])
  const [showAll,toggle]=useState(false)
  const [review,setReview]=useState<GoalCommand>()
  const dialog=useRef<HTMLDialogElement>(null)
  const a=state?.achievements
  const live=a?.live
  const key=state?.collection?.key??''
  const running=live?.phase==='running'
  const selected=review?.goals??[]
  const title=(id:number)=>t([achievements[id-1][1],achievements[id-1][2]])
  const slot=t(['档案 ','Profile '])+(a?.slot??state?.collection?.profile??state?.balatroProfiles?.current??'—')
  if(!a)return <div className="wkSlot"><b>{slot}</b><span className="wkWarn">{state?.collection?.practice?
    t(['练习档停用成就。请退出后启动正式档案。','Achievements are off in practice. Exit and launch a regular profile.']):
    state?.balatroProfiles?.slots.find(s=>s.slot===(state.collection?.profile??state.balatroProfiles?.current))?.status==='disabled'?
    t(['这个档案已停用成就，请在游戏里换档。','Achievements disabled on this profile. Switch profiles in game.']):
    t(['请在游戏中选择已有档案，等待存盘后刷新。','Select an existing profile in the game and refresh after saving.'])}</span></div>
  const p=a.progress
  const missing=missingGoals(p)
  const available=missingGoals(p,true)
  const picked=chosen.filter(n=>available.includes(n))
  const ready=!busy&&!running&&state?.collection?.phase!=='working'&&(live?live.menu&&!!live.earned:state?.launchable)
  const all=showAll||!available.length
  function confirm(goals:number[]){
    if(!a||!ready||!goals.length)return
    setReview({action:'achievements',key,slot:a.slot,goals,stamp:a.stamp,replaceRun:a.resume,confirmProfile:true})
    dialog.current?.showModal()
  }
  const display=(l:AchievementLive)=>l.target.startsWith('c_')?
    t(['挑战','Challenge'])+' '+Math.min(20,l.challenges+1)+'/20':l.target.startsWith('b_')?
    t(['自动对局','Autoplay']):t(['准备中','Preparing'])
  return <section className="wkGoals">
    <div className="wkMetrics">
      {[[t([live?'Steam 成就':'本地成就记录',live?'Steam achievements':'Local records']),p.earned?31-missing.length:'—',31],
        [t(['金注通关','Gold decks']),p.decks,15],[t(['金色标贴','Gold stickers']),p.stickers,150],
        [t(['挑战胜利','Challenges']),p.challenges,20]].map(([label,n,total])=>
        <div key={label}><small>{label}</small><strong>{n}<small> / {total}</small></strong>
          <progress max={Number(total)} value={Number(n)||0}/></div>)}
    </div>
    <div className="wkLine"><strong>{slot}</strong><small>{!live?
      t(['离线显示本机记录。启动模组后按 Steam 账号核对。','Local snapshot. Launch the mod to verify with Steam.']):
      t(['Steam 成就跨档共享，牌组、标贴和挑战按档案统计。','Steam achievements span profiles. Decks, stickers and challenges belong to this profile.'])}</small></div>
    {live&&!running&&live.phase!=='idle'&&<div role="status" className="wkSlot">
      {live.phase==='done'?t(['目标已完成','Goals complete']):live.phase==='stopped'?t(['已停止，当前对局可手动继续。','Stopped. Continue the run manually.']):t(reasons[live.reason]||reasons.error)}
      <small>{t(['本次胜利','Wins this session'])} · {live.wins}</small></div>}
    {running?<div className="wkSlot" role="status"><Trophy size={18}/><strong>{display(live)}{live.ante>0&&live.ante<=8?' · '+t(['底注','Ante'])+' '+live.ante+' / 8':''}</strong>
      <span>{t(['已赢','Wins'])} {live.wins}</span><small>{t(['请勿操作游戏或切换档案。','Leave the game and profile untouched.'])}</small>
      <button className="secondary" disabled={busy} onClick={()=>send({action:'stopAchievements',slot:a.slot,key,ticket:live.ticket})}>
        <Square size={14}/>{t(['停止自动对局','Stop autoplay'])}</button></div>:
      <div className="wkTarget">
       <button aria-pressed={!all} disabled={!available.length} onClick={()=>toggle(false)}>{t(['待完成','Remaining'])} · {available.length}</button>
       <button aria-pressed={all} onClick={()=>toggle(true)}>{t(['全部','All'])} · 31</button>
       {!available.length&&p.earned&&<small><Trophy size={14}/> {t(['全部达成','All complete'])}</small>}
       {available.length>0&&<button disabled={busy} onClick={()=>choose(picked.length===available.length?[]:available)}>{picked.length===available.length?t(['清空选择','Clear']):t(['全选待完成','Select remaining'])}</button>}
      </div>}
    {groups.map(([label,ids])=>{
      const visible=ids.filter(n=>running?live.goals[n-1]==='1':all||available.includes(n))
      if(!visible.length)return null
      return <div key={label[1]}><div className="wkHead">{t(label)}</div>
      <div className="wkGrid">{visible.map(n=>{
        const checked=running||picked.includes(n),earned=p.earned?.[n-1]==='1',can=available.includes(n)
        return <div key={n} data-on={checked&&can}>
          <button disabled={busy||running||!can} aria-pressed={checked&&can} onClick={()=>choose(checked?picked.filter(i=>i!==n):[...picked,n])}>
            {earned&&!can?<Trophy size={18} color="#f5cd78"/>:<span className="wkCheck">{checked&&<Check size={14}/>}</span>}
            <span>{title(n)}<small>{t(descriptions[n-1])}{n===7?' · '+p.played:n===8?' · '+p.discarded:''}
             {earned&&can?' · '+t(['账号已达成，此档待补','Account earned, profile incomplete']):''}</small></span>
          </button>
        </div>
      })}</div></div>
    })}
    {!running&&<div className="wkFoot wkLine">
      <small>{!available.length&&p.earned?t(['当前没有待完成目标。','No remaining goals.']):live&&!live.earned?t(reasons.steam):live&&!live.menu?t(reasons.menu):!live&&state?.launchBlock==='running'?
        t(['等待新版模组连接，原版请退出后重开。','Waiting for the updated mod. Quit vanilla first.']):
        t(['跳过小盲和大盲，自动打 Boss。','Skip both blinds and play Bosses automatically.'])}</small>
      {p.earned&&<button className="primary" disabled={!ready||!available.length} onClick={()=>confirm(picked.length?picked:available)}>
        <Play size={15}/>{!available.length?t(['全部达成','All complete']):picked.length?t(['完成所选','Complete selected'])+' · '+picked.length:t(['一键完成剩余','Complete remaining'])}</button>}
    </div>}
    <dialog ref={dialog} onClose={()=>setReview(undefined)}>
      <h2>{slot} · {t(['自动对局','Autoplay'])}</h2>
      <p>{selected.map(title).join(' · ')}</p>
      <p>{t(['先备份，再自动开新局。临时使用 15 级牌型和配牌，金注接力最多带 20 张小丑。游戏可能同时解锁其他成就。','Backs up before new runs. Uses level 15 hands, prepared cards and up to 20 Jokers on Gold. Other achievements can unlock during play.'])}</p>
      {selected.some(n=>[4,5,6,22,23,30,31].includes(n))&&<p>{t(['按需开放牌组和赌注，挑战未开放时先赢下不同牌组。','Opens decks and stakes as needed. Wins with different decks first if challenges are locked.'])}</p>}
      {selected.some(n=>n===7||n===8)&&<p>{t(['所选累计计数不足时先调至 2,499，再实际出牌或弃牌。','Selected career counts below 2,499 will be raised to 2,499 before playing or discarding.'])}</p>}
      {selected.some(n=>n>=25&&n<=29)&&<p>{t(['对应图鉴会逐项写入此档案。','The selected collection entries will be saved to this profile.'])}</p>}
      {selected.includes(12)&&<p>{t(['本局会自动兑换 5 张优惠券。','Five vouchers will be redeemed during the run.'])}</p>}
      <p className="wkWarn">{review?.replaceRun?t(['将替换已有续局。','Your existing run will be replaced. ']):''}
        {t(['存档备份无法撤销 Steam 成就。','Restoring a backup cannot undo Steam achievements.'])}</p>
      <div className="wkLine"><button className="secondary" onClick={()=>dialog.current?.close()}>{t(['返回','Back'])}</button>
        <button className="primary" disabled={!ready||!review||review.stamp!==a.stamp} onClick={()=>{dialog.current?.close();if(review)void send(review)}}>
          {t(['备份并开始','Back up & start'])}</button></div>
    </dialog>
  </section>
}
