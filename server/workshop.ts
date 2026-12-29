import { execFileSync, spawn } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, statSync, renameSync, mkdirSync, writeFileSync, copyFileSync, cpSync, constants, mkdtempSync, realpathSync } from 'node:fs'
import {cp,rm} from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, sep } from 'node:path'
import { randomUUID,createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { scan } from './steam'
import {goalMask} from '../shared/balatroAchievements'
import { achievementReport, achievementStatus, balatroProfiles, collectionSession } from './balatroProfiles'
import {prepareLove} from './strategy'
import {prepareVengeance,saveVengeance} from './vengeance'
import { collectionQueue, specialDecks, specialAvailable, checkValues, needsSlot, slotFields, type Session, type Values, type Workshop } from '../shared/workshop'

const alliance='2849080',balatro='2379780',vengeance='1367550'
const hades='1145360', terraria='105600'
const practiceIdentity='Balatro-GameGod-Practice'
const apps:Record<string,string>={[alliance]:'Kingdom Rush Alliance',[balatro]:'Balatro',[vengeance]:'Kingdom Rush Vengeance',[hades]:'Game.macOS',[terraria]:'Terraria','1649950':'News Tower'}
const payloads:Record<string,string>={[alliance]:'Alliance.lua',[balatro]:'Balatro.lua',[vengeance]:'Vengeance.dylib',[hades]:'Hades.lua',[terraria]:'GameGod.exe','1649950':'GameGod.News.dll'}
const saves:Record<string,string>={[alliance]:'kingdom_rush_alliance',[balatro]:'Balatro',[hades]:'Supergiant Games/Hades',[terraria]:'Terraria','1649950':'com.Sparrow-Night.News-Tower'}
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
 const saveDir=id===vengeance?join(homedir(),'Documents/Kingdom Rush Vengeance'):join(homedir(),'Library/Application Support',saves[id])
 const practiceSaveDir=join(homedir(),'Library/Application Support',practiceIdentity)
 const slotPath=(i:number)=>join(saveDir,'slot_'+i+(id===alliance?'.lua':'.plist'))
 function slots(){
   const result:Record<string,string>={}
   if(id===alliance||id===vengeance)for(let i=1;i<=3;i++){
     const f=slotPath(i)
     if(existsSync(f)&&realpathSync(f)===f){
       const st=statSync(f)
       if(st.isFile())result[i]=st.size+'-'+st.mtimeMs
     }
   }
   return result
 }
 function plan(){
   if(!game.plan||!existsSync(config))return {saved:{},target:0,stamp:''}
   const {slot,stamp,...values}=JSON.parse(readFileSync(config,'utf8'))
   if(id===balatro)delete values.collection // Older plans must never replay Unlock All.
   const saved=checkValues(game,values)
   if(needsSlot(game,saved) && (![1,2,3].includes(slot)||typeof stamp!=='string'||!stamp))throw Error('stale')
   return {saved,target:needsSlot(game,saved)?slot:0,stamp:stamp||''}
 }
 const processes=()=>execFileSync('/bin/ps',['-axo','comm='],{encoding:'utf8'}).split('\n')
 const steamRunning=(ps:string[])=>ps.some(x=>/\bsteam_osx$/i.test(x))
 const gameRunning=(ps:string[])=>ps.some(x=>x.endsWith('/'+apps[id])||id===terraria&&/(Terraria|GameGod)\.bin\.osx$/.test(x)||
     (id===balatro||id===alliance)&&x.endsWith('/'+apps[id]+'.app/Contents/MacOS/love'))
 function idle(){
   const ps=processes()
   if(starting||gameRunning(ps))throw Error('running')
   return ps
 }
 let lastBackup='',starting=false,launchedSession=''
 function install(){
   let dir='',flags=0
   const info=scan((which,path,status)=>{if(which===id){dir=path;flags=status}}).get(id)
   const source=join(dir,apps[id]+'.app')
   const reason=!info || !existsSync(source)?'missing':flags!==4||info.build!==game.build?'version':
     !existsSync(payload)||!existsSync(join(root,'.gamegod-ready'))?'setup':''
   return {source,reason}
 }
 function snapshot(){
   if(!game.plan && existsSync(state) && Date.now()-statSync(state).mtimeMs<4000){
     const [key,ready,receipt,result,active,stats]=readFileSync(state,'utf8').split('\n')
     if(/^[a-f0-9]{32}$/.test(key)) return {key,ready:ready==='1',receipt,result,active:pairs(active),stats:pairs(stats)}
   }
 }
 function status():Session{
   const {reason}=install()
   const live=snapshot()
   const {saved,target}=plan()
   const ps=id===balatro&&!reason?processes():[]
   const running=id===balatro&&(starting||gameRunning(ps))
   const launchBlock=id!==balatro||reason?undefined:running?'running':!steamRunning(ps)?'steam':undefined
   const collection=running?collectionSession(root):undefined
   const profiles=id===balatro?balatroProfiles(saveDir):undefined
   return {key:live?.key||'',online:!!live,ready:!!live?.ready&&!reason,active:live?.active||{},stats:live?.stats||{},
     launchable:!reason&&!live&&!starting&&!launchBlock,reason,launchBlock,saved,target,slots:slots(),lastBackup,
     balatroProfiles:profiles,
     achievements:profiles&&achievementStatus(saveDir,root,profiles,collection),
     collection}
 }
 function backup(source=saveDir,name=game.folder){
   if(!existsSync(source)){lastBackup='';return}
   const base=join(builds,'Backups',name)
   mkdirSync(base,{recursive:true,mode:0o700})
   const target=mkdtempSync(join(base,new Date().toISOString().replace(/:/g,'-')+'-'))
   cpSync(source,target,{recursive:true,mode:constants.COPYFILE_FICLONE})
   lastBackup=target
 }
 async function launch(source:string,practice=false,request=''){
   const env={...process.env,SteamAppId:id,SteamGameId:id,GG_WORKSHOP:root}
   let cwd=root,exe='',args:string[]=[]
   {
     const love=id===alliance||id===balatro
     const {saved,target,stamp}=plan()
     const revision=love?createHash('sha256').update(readFileSync(payload)).update(id===balatro?practiceIdentity:'').digest('hex').slice(0,12):''
     const directory=join(root,game.build,revision)
     const app=join(directory,apps[id]+'.app')
     const resources='Contents/Resources/'
     if(!existsSync(app)){
       mkdirSync(directory,{recursive:true})
       const temp=mkdtempSync(join(root,'.clone-'))
       try{
         await cp(source,join(temp,'copy.app'),{recursive:true,mode:constants.COPYFILE_FICLONE,verbatimSymlinks:true})
         if(install().reason || install().source!==source)throw Error('version')
         if(love){
           const rel=resources+(id===alliance?'game.love':'Balatro.love')
           const path=join(temp,'copy.app',rel)
           if(!realpathSync(path).startsWith(realpathSync(temp)+sep))throw Error('unsafe')
           await prepareLove(join(source,rel),path,root,payload,id===balatro?practiceIdentity:undefined)
           if(id===alliance)execFileSync('/usr/bin/codesign',['--force','--sign','-',join(temp,'copy.app')])
         }
         renameSync(join(temp,'copy.app'),app)
       }finally{await rm(temp,{recursive:true,force:true})}
     }
     function safe(relative:string){
       const file=join(app,relative)
       if(!realpathSync(file).startsWith(realpathSync(root)+sep)) throw Error('unsafe')
       return file
     }
     cwd=safe('Contents/MacOS')
     if(love){
       if(needsSlot(game,saved)&&(!target||slots()[target]!==stamp))throw Error('stale')
       const options=target?{...saved,slot:target}:saved
       Object.assign(env,{GAMEGOD_PLAN:Object.entries(options).map(([k,v])=>k+'='+v).join(',')})
       if(id===balatro)Object.assign(env,{
         GAMEGOD_BALATRO_PRACTICE:practice?'1':'0', GAMEGOD_BALATRO_SESSION:(launchedSession=randomUUID().replaceAll('-','')),
         GAMEGOD_BALATRO_REQUEST:request,
       })
       exe=safe('Contents/MacOS/love')
     }else if(id===vengeance){
       prepareVengeance(source,saved,(file,buf)=>atomic(safe(file),buf))
       exe=safe('Contents/MacOS/Kingdom Rush Vengeance')
       if(saved.speed>1){
         if(process.arch!=='arm64'||realpathSync(payload)!==join(realpathSync(root),'Vengeance.dylib')||payload.includes(':'))throw Error('setup')
         Object.assign(env,{GAMEGOD_KR4_SPEED:String(saved.speed),DYLD_INSERT_LIBRARIES:payload})
       }
     }else if(id===hades){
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
 async function unlock(source:string,body:BalatroRequest){
   const current=status()
   const live=current.collection
   const special=body.action==='special'
   const practice=special?!!live?.practice:body.action==='practice'
   let selection:string
   if(special){
     const key=specialDecks.find(k=>k===body.category)
     if(!key||body.confirmSpecial!==true)throw Error('invalid')
     if(!live?.table||live.profile!==body.slot||live.table.revision!==body.revision)throw Error('stale')
     if(!specialAvailable(live.table,key))throw Error('loading')
     selection='special|'+key+'|'+live.table.revision
   }else{
     const queue=collectionQueue(body.category)
     if(queue.includes('stakes')&&live&&!live.stakes)throw Error('old-mod')
     if(body.nextStake===true&&(!queue.includes('stakes')||body.category==='all'))throw Error('invalid')
     selection=queue.map(k=>k==='stakes'&&body.nextStake===true?'stakesnext':k).join(',')
     if(practice?body.confirmPractice!==true:body.confirmProfile!==true)throw Error('confirm-practice')
   }
   if((live?.key??'')!==body.key||live&&live.practice!==practice)throw Error('stale')
   if(live?.phase==='working')throw Error('busy')
   if(!live&&!current.launchable)throw Error(current.launchBlock||'running')
   const folder=practice?practiceSaveDir:saveDir
   const dir=lstatSync(folder,{throwIfNoEntry:false})
   if(dir&&!dir.isDirectory())throw Error('unsafe')
   const profiles=balatroProfiles(folder)
   const slot=live?.profile??profiles.current??(practice?1:undefined)
   if(!slot||(!practice&&body.slot!==slot)||profiles.slots[slot-1].status==='unknown')throw Error('stale')
   const ticket=randomUUID().replaceAll('-','')
   const request=[ticket,slot,selection].join('|')
   backup(folder,practice?practiceIdentity:game.folder)
   if(live){
     atomic(join(root,'collection-request'),[live.key,Math.floor(Date.now()/1000)+5,request].join('|'))
   }else{
     if(!steamRunning(idle()))throw Error('steam')
     starting=true
     try{await launch(source,practice,request)}catch(error){starting=false;throw error}
   }
   // A successful spawn alone does not mean the game accepted the request.
   for(let i=0;i<(live?65:200);i++){
     await sleep(100)
     const reply=collectionSession(root)
     if(reply?.ticket===ticket){
       if(special&&(reply.key!==live?.key||reply.profile!==slot))throw Error('stale')
       if(reply.phase==='stale'||reply.phase==='failed')throw Error(reply.phase)
       if(special&&reply.phase!=='done')continue
       return {...status(),spawned:!live}
     }
   }
   throw Error('timeout')
 }
 // Commands expire and are bound to both the active mod and the reviewed save.
 async function automate(source:string,body:BalatroRequest){
   let current=status()
   const before=current.achievements
   if(!before||body.slot!==before.slot||body.key!==(current.collection?.key??''))throw Error('stale')
   const stop=body.action==='stopAchievements'
   const ticket=randomUUID().replaceAll('-','')
   let selection:string
   if(stop){
     if(before.live?.phase!=='running'||body.ticket!==before.live.ticket)throw Error('stale')
     selection='stop:'+before.live.ticket
   }else{
     if(body.confirmProfile!==true||body.stamp!==before.stamp||before.resume&&body.replaceRun!==true)throw Error('stale')
     if(current.collection?.phase==='working'||before.live?.phase==='running')throw Error('busy')
     selection=goalMask(body.goals,before.progress)
     if(current.collection){
       if(!before.live?.menu||!before.live.earned)throw Error('menu')
       backup()
     }else{
       if(!current.launchable||!steamRunning(idle()))throw Error(current.launchBlock||'running')
       starting=true
       try{backup();await launch(source)}catch(error){starting=false;throw error}
       for(let i=0;i<150;i++){
         await sleep(100)
         const live=collectionSession(root)
         if(live&&live.key===launchedSession&&achievementStatus(saveDir,root,balatroProfiles(saveDir),live)?.live?.menu)break
       }
       current=status()
       const a=current.achievements
       if(current.collection?.key!==launchedSession||!a?.live?.menu||!a.live.earned||
          a.slot!==before.slot||a.stamp!==before.stamp)throw Error('menu')
     }
   }
   const live=current.collection!
   atomic(join(root,'achievement-request'),[live.key,Math.floor(Date.now()/1000)+5,ticket,before.slot,selection].join('|'))
   for(let i=0;i<65;i++){
     await sleep(100)
     const reply=collectionSession(root)
     if(!reply||reply.key!==live.key||reply.profile!==before.slot)throw Error('stale')
     if(achievementReport(root,reply)?.ticket===ticket)return {...status(),spawned:!body.key}
   }
   throw Error('timeout')
 }
 type BalatroRequest={goals?:number[];ticket?:string;replaceRun?:boolean;stamp?:string;action:string;key:string;slot?:number;category?:string;confirmPractice?:boolean;confirmProfile?:boolean;confirmSpecial?:boolean;revision?:number;nextStake?:boolean}
 async function command(body:BalatroRequest & {values:Values;stamp?:string;saveLoadout?:boolean}){
   const {reason,source}=install()
   if(reason)throw Error(reason)
   if(id===balatro){
     if(body.action==='achievements'||body.action==='stopAchievements')return automate(source,body)
     if(status().achievements?.live?.phase==='running')throw Error('busy')
   }
   if(id===balatro&&['practice','collection','special'].includes(body.action))return unlock(source,body)
   if(body.action==='launch'){
     const draft=id===balatro&&body.saveLoadout===true?checkValues(game,body.values):undefined
     if(!game.plan&&!status().launchable)throw Error('running')
     if(!steamRunning(idle()))throw Error('steam')
     starting=true
     try{
       backup()
       if(draft)atomic(config,JSON.stringify(draft))
       await launch(source)
       if(id===alliance && plan().target){
         const {saved}=plan()
         for(const k of slotFields)delete saved[k]
         atomic(config,JSON.stringify(saved))
       }
     }catch(err){starting=false;throw err}
     return {...status(),spawned:!!game.plan}
   }
   if(body.action!=='apply')throw Error('invalid')
   const values=checkValues(game,body.values)
   if(game.plan){
     if(id===balatro){
       const live=status().collection
       if((live?.key??'')!==body.key||live&&body.slot!==live.profile)throw Error('stale')
       if(live){
         const ticket=randomUUID().replaceAll('-','')
         const options=Object.entries(values).map(([k,v])=>k+'='+v).join(',')
         atomic(join(root,'loadout-request'),[live.key,Math.floor(Date.now()/1000)+5,ticket,live.profile,options].join('|'))
         for(let i=0;i<65;i++){
           await sleep(100)
           const reply=collectionSession(root)
           if(!reply||reply.key!==live.key||reply.profile!==live.profile)throw Error('stale')
           if(reply.loadoutTicket===ticket){
             atomic(config,JSON.stringify(values))
             return {...status(),appliedLive:true}
           }
         }
         throw Error('timeout')
       }
       // Vanilla or disconnected games only pick up the plan on next mod launch.
       atomic(config,JSON.stringify(values))
       return status()
     }
     if(id!==hades)idle()
     if(needsSlot(game,values)){
       const {slot,stamp}=body
       if(!slot||![1,2,3].includes(slot)||!stamp||slots()[slot]!==stamp)throw Error('stale')
       if(id===vengeance){
         const file=slotPath(slot)
         const data=saveVengeance(file,values)
         backup()
         idle()
         if(slots()[slot]!==stamp)throw Error('stale')
         atomic(file,data)
         for(const key of slotFields)delete values[key]
       }else{
         atomic(config,JSON.stringify({...values,slot,stamp}))
         return status()
       }
     }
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
