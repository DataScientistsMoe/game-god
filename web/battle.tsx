import {useEffect,useState} from 'react'
import {battleOptions,speeds,type BattleState} from '../shared/battle'
import {api} from './api'

export function BattlePanel({running}:{running:boolean}) {
  const [state,show]=useState<BattleState|null>(null)
  const [busy,lock]=useState(false)
  const [error,warn]=useState('')
  useEffect(()=>{
    if(!running){show(null);warn('');return}
    if(busy)return
    let alive=true
    async function read(){
      try{
        const data=await api<BattleState|null>('1043260/battle',{op:'read'})
        if(alive)show(data)
      }catch{if(alive)show(null)}
    }
    void read()
    const timer=setInterval(read,1500)
    return ()=>{alive=false;clearInterval(timer)}
  },[running,busy])
  async function update(flags:number,speed:number){
    if(!state||busy)return
    lock(true);warn('')
    try{show(await api<BattleState>('1043260/battle',{op:'apply',run:state.run,ack:state.ack,flags,speed}))}
    catch(e){warn((e as Error).message)}
    finally{lock(false)}
  }
  return <section className="ggmBlock ggmBattle">
    <div className="ggmRow"><h2>战斗与消费辅助</h2>
      <small>{!running?'启动模组版后可用':!state?'等待模组连接':state.fighting?'战斗中':'已连接 · 等待开战'}</small>
    </div>
    <fieldset disabled={!state||busy} className="ggmWrap">
      {battleOptions.map((label,i)=><button className="secondary" key={label}
        aria-pressed={!!((state?.flags??0)&(1<<i))}
        onClick={()=>state&&update(state.flags^(1<<i),state.speed)}>{label}</button>)}
      <select aria-label="战斗速度" value={state?.speed??0} onChange={e=>state&&update(state.flags,+e.target.value)}>
        {speeds.map(n=><option key={n} value={n}>{n?'战斗 '+n+' 倍速':'跟随游戏速度'}</option>)}
      </select>
      <button className="refresh" onClick={()=>update(0,0)}>全部关闭</button>
    </fieldset>
    <small>点击立即生效，本次启动期间跨战斗保留。切出游戏仍会运行，请用游戏内暂停。金币返还包括工资，仍要有足够余额，保留支出记录。</small>
    {error && <p role="alert">{error}</p>}
  </section>
}
