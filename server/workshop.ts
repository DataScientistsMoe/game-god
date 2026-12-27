import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync, statSync, renameSync, mkdirSync, writeFileSync, copyFileSync, cpSync, constants, mkdtempSync, realpathSync } from 'node:fs'
import {cp,rm} from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { scan } from './steam'
import { checkValues, type Session, type Values, type Workshop } from '../shared/workshop'

const hades='1145360', terraria='105600'
const apps:Record<string,string>={[hades]:'Game.macOS',[terraria]:'Terraria','1649950':'News Tower'}
const payloads:Record<string,string>={[hades]:'Hades.lua',[terraria]:'GameGod.exe','1649950':'GameGod.News.dll'}
const saves:Record<string,string>={[hades]:'Supergiant Games/Hades',[terraria]:'Terraria','1649950':'com.Sparrow-Night.News-Tower'}
function pairs(s=''):Values {
  const values:Values={}
  for(const field of s.split(',')){
    const [key,v]=field.split('=')
    if(/^[a-zA-Z]+$/.test(key) && Number.isSafeInteger(Number(v)))values[key]=Number(v)
  }
  return values
}
function atomic(path:string,text:string|Buffer){
  const tmp=path+'.'+randomUUID()
  writeFileSync(tmp,text,{mode:0o600,flag:'wx'})
  renameSync(tmp,path)
}
export function roomScript(game:Workshop,values:Values,source:string){
  const fields=Object.entries(checkValues(game,values)).map(([k,v])=>k+'='+v)
  return source.replace('GAMEGOD_OPTIONS','{'+fields.join(',')+'}')
}
export function workshop(builds:string,game:Workshop){
 const id=game.id, root=join(builds,game.folder), state=join(root,'state'), config=join(root,'loadout.json')
 const payload=join(root,payloads[id])
 let lastBackup='',starting=false
 function install(){
   let dir='',flags=0
   const info=scan((which,path,status)=>{if(which===id){dir=path;flags=status}}).get(id)
   const source=join(dir,apps[id]+'.app')
   const reason=!info || !existsSync(source)?'missing':flags!==4||info.build!==game.build?'version':
     !existsSync(payload)||!existsSync(join(root,'.gamegod-ready'))?'setup':''
   return {source,reason}
 }
 function snapshot(){
   if(id!==hades && existsSync(state) && Date.now()-statSync(state).mtimeMs<4000){
     const [key,ready,receipt,result,active,stats]=readFileSync(state,'utf8').split('\n')
     if(/^[a-f0-9]{32}$/.test(key)) return {key,ready:ready==='1',receipt,result,active:pairs(active),stats:pairs(stats)}
   }
 }
 function status():Session{
   const {reason}=install()
   const live=snapshot()
   const saved=id===hades&&existsSync(config)?checkValues(game,JSON.parse(readFileSync(config,'utf8'))):{}
   return {key:live?.key||'',online:!!live,ready:!!live?.ready&&!reason,active:live?.active||{},stats:live?.stats||{},
     launchable:!reason&&!live&&!starting,reason,saved,lastBackup}
 }
 function backup(){
   const source=join(homedir(),'Library/Application Support',saves[id])
   if(!existsSync(source)){lastBackup='';return}
   const base=join(builds,'Backups',game.folder)
   mkdirSync(base,{recursive:true,mode:0o700})
   const target=mkdtempSync(join(base,new Date().toISOString().replace(/:/g,'-')+'-'))
   cpSync(source,target,{recursive:true,mode:constants.COPYFILE_FICLONE})
   lastBackup=target
 }
 async function launch(source:string){
   const env={...process.env,SteamAppId:id,SteamGameId:id,GG_WORKSHOP:root}
   let cwd=root,exe='',args:string[]=[]
   {
     const app=join(root,game.build,apps[id]+'.app')
     if(!existsSync(app)){
       mkdirSync(join(root,game.build),{recursive:true})
       const temp=mkdtempSync(join(root,'.clone-'))
       try{
         await cp(source,join(temp,'copy.app'),{recursive:true,mode:constants.COPYFILE_FICLONE,verbatimSymlinks:true})
         if(install().reason || install().source!==source)throw Error('version')
         renameSync(join(temp,'copy.app'),app)
       }finally{await rm(temp,{recursive:true,force:true})}
     }
     const resources='Contents/Resources/'
     function safe(relative:string){
       const file=join(app,relative)
       if(!realpathSync(file).startsWith(realpathSync(root)+sep)) throw Error('unsafe')
       return file
     }
     cwd=safe('Contents/MacOS')
     if(id===hades){
       const file=resources+'Content/Scripts/RoomManager.lua'
       const script=roomScript(game,status().saved||{},readFileSync(payload,'utf8'))
       atomic(safe(file),readFileSync(join(source,file),'utf8')+'\n'+script)
       exe=safe('Contents/MacOS/Game.macOS')
       args=[]
     }else if(id===terraria){
       exe=join(cwd,'GameGod.bin.osx')
       if(!existsSync(exe))copyFileSync(safe('Contents/MacOS/Terraria.bin.osx'),exe,constants.COPYFILE_EXCL)
       safe('Contents/MacOS/GameGod.bin.osx')
       atomic(join(safe(resources),'GameGod.exe'),readFileSync(payload))
       Object.assign(env,{DYLD_LIBRARY_PATH:join(cwd,'osx')})
       args=[]
     }else{
       // Register an ordinary Unity managed component in the local mod copy.
       const data=resources+'Data/'
       const managed=safe(data+'Managed')
       atomic(join(managed,'GameGod.News.dll'),readFileSync(payload))
       const assemblies=JSON.parse(readFileSync(join(source,data,'ScriptingAssemblies.json'),'utf8'))
       const loads=JSON.parse(readFileSync(join(source,data,'RuntimeInitializeOnLoads.json'),'utf8'))
       const index=assemblies.names.indexOf('NewsTower.dll')
       if(index<0 || assemblies.names.length!==assemblies.types.length)throw Error('version')
       assemblies.names.push('GameGod.News.dll')
       assemblies.types.push(assemblies.types[index])
       loads.root.push({assemblyName:'GameGod.News',nameSpace:'',className:'NewsMod',methodName:'Load',loadTypes:0,isUnityClass:false})
       atomic(safe(data+'ScriptingAssemblies.json'),JSON.stringify(assemblies))
       atomic(safe(data+'RuntimeInitializeOnLoads.json'),JSON.stringify(loads))
       exe=safe('Contents/MacOS/News Tower')
     }
   }
   const child=spawn(exe,args,{cwd,env,detached:true,stdio:'ignore'})
   child.once('exit',()=>{starting=false})
   await new Promise<void>((resolve,reject)=>{
     child.once('error',reject)
     child.once('spawn',()=>{child.unref();resolve()})
   })
 }
 async function command(body:{action:string;key:string;values:Values}){
   const {reason,source}=install()
   if(reason)throw Error(reason)
   if(body.action==='launch'){
     if(!status().launchable)throw Error('running')
     const processes=execFileSync('/bin/ps',['-axo','comm='],{encoding:'utf8'}).split('\n')
     if(!processes.some(x=>/\bsteam_osx$/i.test(x))) throw Error('steam')
     if(processes.some(x=>x.endsWith('/'+apps[id])||id===terraria&&/(Terraria|GameGod)\.bin\.osx$/.test(x)))throw Error('running')
     starting=true
     try{backup();await launch(source)}catch(err){starting=false;throw err}
     return status()
   }
   if(body.action!=='apply')throw Error('invalid')
   const values=checkValues(game,body.values)
   if(id===hades){
     atomic(config,JSON.stringify(values))
     return status()
   }
   const live=snapshot()
   if(!live?.ready || live.key!==body.key) throw Error('stale')
   if(values.journey&&live.stats.difficulty!==3)throw Error('journey')
   backup()
   if(snapshot()?.key!==body.key) throw Error('stale')
   const ticket=randomUUID()
   atomic(join(root,'request'),[body.key,ticket,Date.now()+6000,...Object.entries(values).map(([k,v])=>k+'='+v)].join('\n'))
   for(let i=0;i<70;i++){
     await sleep(100)
     const reply=snapshot()
     if(reply?.receipt===ticket){
       if(reply.result!=='ok') throw Error(reply.result || 'failed')
       return status()
     }
   }
   throw Error('timeout')
 }
 return {status,command}
}
