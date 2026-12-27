import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Adapter } from '../adapter'
import { scan } from '../steam'
import type { Change, Command, Diff, GuildChange, Snapshot, Stat } from '../../shared/ggm'
import { applyProgress } from './progress'
import { describe, mutate } from './rules'
import { clone, encode } from './nrbf'
import { catalog, commit, fingerprint, history, inspect, migrate, recover, type Paths } from './store'

const id = '1043260'
const supported = '23600457'
const resourceNames = {
  gold:'金币', wood:'木材', iron:'铁矿', stone:'石料', manaCristals:'法力水晶',
  quirkRecipe:'特性图纸', itemRecipe:'锻造工具',
}
type Data = Parameters<typeof describe>[0] & Record<string,any>
type Environment = {
  paths: Paths
  state(): { running:boolean; build:string; blocked?:string }
  labels(): Record<string,string>
}

function resources(data:Data):Stat[] {
  return Object.entries(resourceNames).flatMap(([id,name])=>{
    const value=data[id]
    return Number.isInteger(value)?[{id,name,value,min:Math.min(value,0),max:Math.max(value,999999999)}]:[]
  })
}

export function edit(original:Data,changes:Change[],labels:Record<string,string>) {
  if (!Array.isArray(changes) || !changes.length || changes.length>128) throw Error('一次请选择 1 到 128 项修改。')
  const data={...original}
  const progress:string[]=[]
  const stats=resources(data)
  const changed=new Set<string>()
  const guild: GuildChange[]=[]
  const diffs: Diff[]=[]
  for (const change of changes) {
    if (!change || typeof change!=='object') throw Error('修改指令无效。')
    if(change.kind==='progress') progress.push(change.id)
    else if(change.kind==='resource') {
      const field=stats.find(f=>f.id===change.id)
      const value=change.value
      if (!field || changed.has(field.id) || !Number.isInteger(value) || value<field.min || value>field.max)
        throw Error('资源项目重复、无效或超过允许范围。')
      changed.add(field.id)
      if (field.value!==value) {
        diffs.push({label:field.name,before:String(field.value),after:String(value)})
        data[field.id]=value
      }
    } else {
      if(!['refine','stock','edit','equip','trait','build','squad'].includes(change.kind)) throw Error('未知的公会操作。')
      guild.push(change)
    }
  }
  if(guild.some(c=>c.kind==='squad') && changes.length!==1) throw Error('编队会改变名册顺序，请单独提交。')
  if(progress.length) diffs.push(...applyProgress(data,progress,labels))
  if(guild.length) diffs.push(...mutate(data,guild,labels))
  if(!diffs.length) throw Error('没有可应用的变化。')
  Object.assign(original,data)
  return diffs
}

export function guildCommand(env: Environment, cmd: Command): Snapshot {
  if (!cmd || !['read','preview','apply','import','restore'].includes(cmd.op)) throw Error('无效的存档指令。')
  const state=env.state()
  const blocked=state.blocked || (state.build!==supported?'此游戏版本未经验证，仅开放读取。':undefined)
  const {slots,records,revision}=catalog(env.paths)
  const selected=cmd.slot===undefined ? slots.find(s=>!s.blocked&&!s.empty) ?? slots.find(s=>!s.blocked) ?? slots[0] :
    slots.find(s=>s.id===cmd.slot)
  if (!selected && cmd.slot!==undefined) throw Error('存档列表已变化，请刷新。')
  const token=fingerprint(revision,state.build,selected?.id||'')
  const output:Snapshot={slots,...state,blocked,token,slot:selected?.id,resources:[],backups:[]}
  const source=records.get(selected?.id||'')
  if (!source) {
    if (cmd.op!=='read') throw Error('未找到可用的公会存档。')
    return {...output,message:selected?.blocked || '先通过 Steam 新建一个公会，保存退出后刷新。'}
  }
  const labels=env.labels()
  output.backups=history(env.paths,source)
  if (cmd.op==='read') {
    if (!source.slot.empty) {
      try {
        output.guild=describe(source.data as Data,labels)
        output.resources=resources(source.data as Data)
      } catch(e) {
        output.blocked=e instanceof Error?e.message:'无法识别当前公会，请先用游戏重新保存。'
      }
    }
    return output
  }
  if (blocked) throw Error(blocked)
  if (state.running) throw Error('请先正常退出游戏，等待 Steam 同步完成后刷新。')
  if (cmd.slot!==source.slot.id || token!==cmd.token) throw Error('进度或存档已变化，请刷新后重新选择。')
  let dest=source
  let pair=source.raw
  let reason='修改'
  if (cmd.op==='import') {
    const target=records.get(cmd.destination||'')
    if (!target) throw Error('找不到目标空档。')
    pair=migrate(source,target)
    dest=target
    reason='导入'
  } else if(cmd.op==='restore') {
    pair=recover(env.paths,dest,cmd.backup||'')
    reason='恢复'
  } else {
    if (source.slot.empty) throw Error('请先在游戏内创建公会。')
    if (cmd.op==='apply' && source.slot.legacy) throw Error('旧版进度只供预览，请先导入空档。')
    const next=clone(source.data) as Data
    const diffs=edit(next,cmd.changes||[],labels)
    pair={main:encode(next),quest:source.raw.quest}
    const roundtrip=inspect(pair).data as Data
    const guild=describe(roundtrip,labels)
    if (cmd.op==='preview') return {...output,guild,resources:resources(roundtrip),changes:diffs}
  }
  const check=inspect(pair)
  if (!check.empty) describe(check.data as Data,labels)
  commit(env.paths,dest,pair,reason,()=>{
    const now=env.state()
    if(now.running || now.blocked || now.build!==supported || catalog(env.paths).revision!==revision)
      throw Error('游戏已启动、正在更新或存档已变化，未写入。请刷新。')
  })
  return {...guildCommand(env,{op:'read',slot:dest.slot.id}),message:'已'+reason+'并校验「'+dest.slot.name+'」，原档已备份。'}
}

function running() {
  const result=spawnSync('/usr/bin/pgrep',['-f','(^|/)(Gladiator Manager[.]app/Contents/MacOS/)?Gladiator Manager( |$)'],{timeout:1800})
  // Refuse a write if process inspection itself failed.
  return result.status!==1
}

export function localEnvironment(builds:string):Environment {
  const base=join(homedir(),'Library/Application Support')
  let install=''
  return {
    paths:{current:join(base,'com.Company.ProductName'),legacy:join(base,'com.EntertainmentForge.GladiatorManager'),
      backups:join(builds,'Backups',id)},
    state(){
      let flags=0
      install=''
      const game=scan((app,dir,state)=>{if(app===id){install=dir;flags=state}}).get(id)
      const blocked=!game?'未找到 Steam 安装目录。':flags!==4?'游戏正在更新或安装不完整，请检查 Steam。':undefined
      return {running:running(),build:game?.build||'',blocked}
    },
    labels(){
      try {
        const file=join(install,'Gladiator Manager.app/Contents/Resources/Data/StreamingAssets/localizedText_zh.json')
        const table=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,'')) as {items:{key:string;value:string}[]}
        return Object.fromEntries(table.items.map(x=>[x.key,x.value]))
      } catch { throw Error('无法读取本机游戏的中文资料，请确认游戏安装完整。') }
    },
  }
}

export function gladiator(builds:string): Adapter & {command(input:unknown):Snapshot} {
  const env=localEnvironment(builds)
  let until=0
  const state=env.state
  env.state=()=>{const s=state();return {...s,running:s.running||Date.now()<until}}
  return {
    id, title:'角斗士公会经理',name:'Gladiator Guild Manager',
    trainer:{version:'1.3.0',categories:[{id:'guild',title:'角斗士',description:'离线编辑公会、流派与编队，模组版可用战斗与消费辅助。'}]},
    status(){
      const active=running()
      if(active)until=0
      return {run:active?'playing':'',launching:Date.now()<until,error:''}
    },
    launch(){
      if(this.status().run || Date.now()<until) throw Error('游戏已在运行或启动中。')
      const game=state()
      if(game.blocked || game.build!==supported)throw Error(game.blocked || '当前版本不支持战斗模组。')
      const script=join(builds,'GladiatorManager','启动角斗士模组版.command')
      const check=spawnSync('/bin/bash',[script,'--check-install',join(builds,'GladiatorManager','Gladiator Manager.app')],{encoding:'utf8',timeout:5000})
      if(check.status!==0)throw Error(check.stderr?.trim()||'请检查角斗士模组安装。')
      if(spawnSync('/usr/bin/pgrep',['-ix','steam_osx|Steam']).status!==0)throw Error('请先打开 Steam 并登录。')
      const child=spawn('/bin/bash',[script],{detached:true,stdio:'ignore'})
      child.on('error',()=>{until=0})
      child.on('exit',()=>{until=0})
      child.unref()
      until=Date.now()+30000
    },
    command: input=>guildCommand(env,input as Command),
    async request(){throw Error('请通过离线公会编辑器操作。')},
  }
}
