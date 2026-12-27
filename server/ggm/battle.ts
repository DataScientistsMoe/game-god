import { randomUUID } from 'node:crypto'
import { readFileSync, statSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { validSettings, type BattleState } from '../../shared/battle'

export function battleChannel(builds:string) {
  const dir=join(builds,'GladiatorManager','GameGodControl')
  const status=join(dir,'status')
  const request=join(dir,'request')
  let busy=false
  function read():BattleState | null {
    try {
      if(Date.now()-statSync(status).mtimeMs>3500)return null
      const data=readFileSync(status,'utf8').trim()
      if(!/^[a-f0-9]{32}\|(-|[a-f0-9]{32})\|(?:[0-9]|1[0-5])\|[01249]\|[01]$/.test(data))return null
      const [run,ack,flags,speed,active]=data.split('|')
      return {run,ack,flags:+flags,speed:+speed,fighting:active==='1'}
    } catch {return null}
  }
  return async (input:unknown)=>{
    const current=read()
    const cmd=input as BattleState & {op:string}
    if(cmd?.op==='read')return current
    if(!current || cmd?.op!=='apply' || cmd.run!==current.run || cmd.ack!==current.ack ||
        !validSettings(cmd.flags,cmd.speed) || busy) throw Error('战斗设置已变化或不可用，请等待刷新。')
    busy=true
    try {
      const key=randomUUID().replaceAll('-','')
      const deadline=Date.now()+3000
      writeFileSync(request+'.tmp',[current.run,key,deadline,cmd.flags,cmd.speed].join('|'),{mode:0o600})
      renameSync(request+'.tmp',request)
      while(Date.now()<deadline+500){
        await sleep(100)
        const after=read()
        if(!after || after.run!==current.run)break
        if(after.ack===key && after.flags===cmd.flags && after.speed===cmd.speed)return after
      }
      throw Error('未收到游戏确认，请查看实际开关状态。')
    }finally{busy=false}
  }
}
