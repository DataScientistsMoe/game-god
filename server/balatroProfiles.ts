import {createHash} from 'node:crypto'
import {achievements,type AchievementStatus,type AchievementLive} from '../shared/balatroAchievements'
import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import {specialDecks, type BalatroProfiles, type BalatroSession} from '../shared/workshop'

export function collectionSession(root:string):BalatroSession|undefined {
  const path=join(root,'collection-state')
  const info=lstatSync(path,{throwIfNoEntry:false})
  if(!info?.isFile()||info.size>256||Date.now()-info.mtimeMs>4000)return
  // Ignore older adapters that unlock entire categories and lack live loadouts.
  const parts=readFileSync(path,'utf8').split('|')
  const fields=/^([a-f0-9]{32})\|([01])\|([123])\|([a-f0-9]{32}|)\|(idle|working|done|failed|stale)\|(\d{1,4})\|(\d{1,4})\|([a-z]*)\|([a-f0-9]{32}|)$/.exec(parts.slice(0,9).join('|'))
  if(!fields)return
  const [,key,mode,slot,ticket,phase,completed,total,category,loadoutTicket]=fields
  if(Number(completed)>Number(total))return
  let table,stakes
  if(parts.length>9){
    if(![16,18].includes(parts.length)||!parts.slice(9,14).every(v=>/^\d{1,9}$/.test(v))||!/^([01])$/.test(parts[15]))return
    const [revision,hand,deck,gold,jokers]=parts.slice(9,14).map(Number)
    const effect=parts[14]
    if(hand>deck||gold>jokers||effect&&!specialDecks.some(k=>k===effect))return
    table={revision,hand,deck,gold,jokers,effect,goldRun:parts[15]==='1'}
    if(parts.length===18){
      if(!parts.slice(16).every(v=>/^\d{1,3}$/.test(v)))return
      stakes={gold:Number(parts[16]),total:Number(parts[17])}
      if(stakes.gold>stakes.total)return
    }
  }
  return {key,practice:mode==='1',profile:Number(slot),ticket,phase:phase as BalatroSession['phase'],
    completed:Number(completed),total:Number(total),category,loadoutTicket,...(table?{table}:{}),...(stakes?{stakes}:{})}
}

const maxBytes = 1024 * 1024

// Balatro stores preferences as compressed Lua table literals. Read only the
// known fields and never evaluate a save file.
function readTable(file: string): string | null {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return null
  if (!stat.isFile() || stat.size > maxBytes) throw Error('Invalid profile')
  const bytes = inflateRawSync(readFileSync(file), { maxOutputLength: maxBytes })
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (!/^\s*return\s*\{[\s\S]*\}\s*$/.test(text)) throw Error('Invalid profile')
  return text
}

export function balatroProfiles(folder: string): BalatroProfiles {
  let current: number | undefined
  try {
    const settings = readTable(join(folder, 'settings.jkr'))
    const matches = settings?.matchAll(/[,{]\s*\["profile"\]\s*=\s*([123])\s*[,}]/g)
    const profiles = matches ? [...matches] : []
    if (profiles.length === 1) current = Number(profiles[0][1])
  } catch {
    // An unreadable settings file does not tell us which slot is selected.
  }

  const slots = [1, 2, 3].map((slot): BalatroProfiles['slots'][number] => {
    try {
      const dir = join(folder, String(slot))
      const stat = lstatSync(dir, { throwIfNoEntry: false })
      if (!stat) return { slot, status: 'empty' }
      if (!stat.isDirectory()) return { slot, status: 'unknown' }
      const profile = readTable(join(dir, 'profile.jkr'))
      if (!profile) {
        const hasProgress = ['save.jkr', 'meta.jkr'].some(file =>
          lstatSync(join(dir, file), { throwIfNoEntry: false }),
        )
        return { slot, status: hasProgress ? 'unknown' : 'empty' }
      }
      const flags = [...profile.matchAll(/\["all_unlocked"\]\s*=\s*([^,}\s]+)\s*[,}]/g)]
      if (flags.length > 1 || (flags.length === 1 && !['true', 'false'].includes(flags[0][1])))
        return { slot, status: 'unknown' }
      return { slot, status: flags[0]?.[1] === 'true' ? 'disabled' : 'unmarked' }
    } catch {
      return { slot, status: 'unknown' }
    }
  })
  return { current, slots }
}

// Extract compressed game tables without loading any player-provided Lua.
function section(text:string,name:string){
  const match=new RegExp('\\["'+name+'"\\]\\s*=\\s*\\{').exec(text)
  if(!match)return ''
  const start=match.index+match[0].length
  let depth=1,quoted=false
  for(let i=start;i<text.length;i++){
    if(quoted&&text[i]==='\\'){i++;continue}
    if(text[i]==='"')quoted=!quoted
    if(quoted)continue
    if(text[i]==='{')depth++
    if(text[i]==='}'&&!--depth)return text.slice(start,i)
  }
  throw Error('Invalid table')
}

function wins(text:string,name:string){
  const entries=section(text,name)
  let count=0
  for(const [,key] of entries.matchAll(/\["([bj]_\w+)"\]\s*=\s*\{/g)){
    if(/\[8\]\s*=\s*[1-9]/.test(section(section(entries,key),'wins')))count++
  }
  return count
}

export function achievementReport(root:string,live:BalatroSession):AchievementLive|undefined{
  const file=join(root,'achievement-state')
  const info=lstatSync(file,{throwIfNoEntry:false})
  if(!info?.isFile()||info.size>512||Date.now()-info.mtimeMs>4000||live.practice)return
  const parts=readFileSync(file,'utf8').split('|')
  const [key,slot,ticket,phase,reason,menu,earned,goals,target,...numbers]=parts
  if(key!==live.key||slot!==String(live.profile)||!/^(?:[a-f0-9]{32})?$/.test(ticket)||
     !/^(idle|running|done|blocked|failed|stopped)$/.test(phase)||!/^([a-z-]{0,24})$/.test(reason)||
     !/^[01]$/.test(menu)||!/^([01]{31})?$/.test(earned)||!/^([01]{31})?$/.test(goals)||
     !/^[a-z0-9_]{0,48}$/.test(target)||numbers.length!==7||numbers.some(n=>!/^\d{1,10}$/.test(n)))return
  const [decks,stickers,challenges,played,discarded,wins,ante]=numbers.map(Number)
  if(decks>15||stickers>150||challenges>20||phase==='running'&&(!ticket||!goals.includes('1')))return
  return {ticket,phase:phase as AchievementLive['phase'],reason,menu:menu==='1',earned:earned||undefined,
    goals,target,decks,stickers,challenges,played,discarded,wins,ante}
}

export function achievementStatus(folder:string,root:string,profiles:BalatroProfiles,session?:BalatroSession):AchievementStatus|undefined{
  const slot=session?.profile??profiles.current
  if(!slot||session?.practice||profiles.slots[slot-1].status!=='unmarked')return
  try{
    const directory=join(folder,String(slot))
    const save=join(directory,'save.jkr')
    const info=lstatSync(save,{throwIfNoEntry:false})
    if(info&&(!info.isFile()||info.size>maxBytes))return
    const stamp=createHash('sha256').update(String(slot)).update(info?readFileSync(save):'empty').digest('hex')
    const live=session&&achievementReport(root,session)
    if(live)return {slot,stamp,resume:!!info,live,progress:live}
    const profile=readTable(join(directory,'profile.jkr'))
    const settings=readTable(join(folder,'settings.jkr'))
    if(!profile||!settings)return
    const flags=section(settings,'ACHIEVEMENTS_EARNED')
    const earned=achievements.map(([id])=>new RegExp('\\["'+id+'"\\]\\s*=\\s*true').test(flags)?'1':'0').join('')
    const career=section(profile,'career_stats')
    const challenges=section(section(profile,'challenge_progress'),'completed')
    return {slot,stamp,resume:!!info,progress:{earned,
      decks:wins(profile,'deck_usage'),stickers:wins(profile,'joker_usage'),
      challenges:[...challenges.matchAll(/\["c_\w+"\]\s*=\s*true/g)].length,
      played:Number(career.match(/"c_cards_played"\]\s*=\s*(\d+)/)?.[1]||0),
      discarded:Number(career.match(/"c_cards_discarded"\]\s*=\s*(\d+)/)?.[1]||0)}}
  }catch{return}
}
