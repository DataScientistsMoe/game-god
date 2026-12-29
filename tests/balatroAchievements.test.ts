import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,utimesSync} from 'node:fs'
import {deflateRawSync} from 'node:zlib'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {achievementReport,achievementStatus,balatroProfiles} from '../server/balatroProfiles'
import {achievements,goalMask,missingGoals} from '../shared/balatroAchievements'
import type {BalatroSession} from '../shared/workshop'

const full={decks:15,stickers:150,challenges:20,earned:'1'.repeat(31),played:3099,discarded:2500}
const live:BalatroSession={key:'a'.repeat(32),profile:2,practice:false,phase:'idle',ticket:'',loadoutTicket:'',completed:0,total:0,category:''}

test('Steam flags and per-profile replay goals are independent',()=>{
  assert.equal(achievements.length,31)
  assert.deepEqual(missingGoals(full,true),[])
  const other={...full,decks:1,stickers:19,challenges:0}
  assert.deepEqual(missingGoals(other),[])
  assert.deepEqual(missingGoals(other,true),[22,23,30,31])
  assert.equal(goalMask([23,31],other),'0'.repeat(22)+'1'+'0'.repeat(7)+'1')
  for(const v of [null,[],[0],[32],[23,23],['23'],[7]])assert.throws(()=>goalMask(v,other))
  assert.deepEqual(missingGoals({...full,earned:undefined}),[])
})

test('offline detection only counts actual Gold wins, not access, losses or other profiles',t=>{
  const dir=mkdtempSync(join(tmpdir(),'gg-goals-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'2'))
  const save=(name:string,data:string)=>writeFileSync(join(dir,name+'.jkr'),deflateRawSync('return {'+data+'}'))
  save('settings','["profile"]=2,["ACHIEVEMENTS_EARNED"]={["completionist_plus"]=true,["rule_breaker"]=false,},')
  save('2/profile','["deck_usage"]={["b_a"]={["wins"]={[8]=2}},["b_b"]={["losses"]={[8]=3}}},'+
    '["joker_usage"]={["j_joker"]={["wins"]={[8]=10}},["j_lucky_cat"]={["wins"]={[1]=1}}},'+
    '["gg_stakes"]={["b_b"]=8},["career_stats"]={["c_cards_played"]=289,["c_cards_discarded"]=9},'+
    '["challenge_progress"]={["completed"]={["c_a_1"]=true,["c_b_1"]=false}}')
  const read=()=>achievementStatus(dir,dir,balatroProfiles(dir))
  const first=read()!
  assert.equal(first.slot,2)
  assert.equal(first.resume,false)
  assert.deepEqual(first.progress,{decks:1,stickers:1,challenges:1,played:289,discarded:9,earned:'0'.repeat(29)+'10'})
  save('2/save','["GAME"]={}')
  assert.notEqual(read()!.stamp,first.stamp)
  assert.equal(read()!.resume,true)
  save('2/profile','["all_unlocked"]=true')
  assert.equal(read(),undefined)
})

test('live response must match this session and slot, and must be fresh and complete',t=>{
  const dir=mkdtempSync(join(tmpdir(),'gg-receipt-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'achievement-state')
  const data=[live.key,2,'b'.repeat(32),'running','',0,full.earned,'1'.repeat(31),'b_red',2,38,0,2539,2500,1,8]
  writeFileSync(path,data.join('|'))
  assert.equal(achievementReport(dir,live)?.stickers,38)
  assert.equal(achievementReport(dir,{...live,profile:1}),undefined)
  assert.equal(achievementReport(dir,{...live,practice:true}),undefined)
  assert.equal(achievementReport(dir,{...live,key:'c'.repeat(32)}),undefined)
  utimesSync(path,1,1)
  assert.equal(achievementReport(dir,live),undefined)
  for(const [i,v] of [[6,'1'],[7,'0'.repeat(31)],[9,16],[11,21]] as const){
    const invalid=data.slice()
    invalid[i]=v
    writeFileSync(path,invalid.join('|'))
    assert.equal(achievementReport(dir,live),undefined)
  }
})
