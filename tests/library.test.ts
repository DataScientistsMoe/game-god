import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import type {Game} from '../shared/model'
import {libraryRows, popularity, type Options} from '../web/library'
const now = Date.now()
const games:Game[] = popularity.map((id,i)=>({id,title:['星露谷物语','泰拉瑞亚','小丑牌'][i] ?? 'Game '+i,name:'Game '+i,installed:true,art:{},build:''}))
const base:Options = {shelf:'all',order:'smart',language:'zh',favorites:[],history:{},search:'',supportedOnly:false,installedOnly:false}
const ids=(data:Game[],options:Partial<Options>={})=>libraryRows(data,{...base,...options},now).map(r=>r.game.id)
test('default matches bilingual Steam snapshot, including when no history exists',()=>{
  const ranks=[...readFileSync('docs/wiki/Popularity.md','utf8').split('## English')[0].matchAll(/steamcharts.com\/app\/(\d+)/g)]
  assert.deepEqual(ids([...games].reverse()),ranks.map(m=>m[1]))
})
test('three recent sessions, remaining favorites and popularity never duplicate a game',()=>{
  const data=games.map((g,i)=>({...g,lastPlayed:i>4?now-i:0}))
  const options={history:{[popularity[9]]:now},favorites:[popularity[9],popularity[3]]}
  assert.deepEqual(ids(data,options),[9,5,6,3,0,1,2,4,7,8].map(i=>popularity[i]))
  assert.deepEqual(ids(data,{...options,order:'popular'}),popularity)
  assert.deepEqual(ids(data,{...options,shelf:'recent'}),[9,5,6,7,8].map(i=>popularity[i]))
  assert.deepEqual(ids(data,{...options,shelf:'favorites'}),[popularity[3],popularity[9]])
})
test('discard future, stale and uninstalled history, preserve unsupported titles',()=>{
  const other={...games[0],id:'999',installed:false,lastPlayed:now}
  const data=[other,{...games[1],lastPlayed:now+100},{...games[0],lastPlayed:now-31*86400000}]
  assert.deepEqual(ids(data,{shelf:'recent'}),[])
  assert.deepEqual(ids(data,{installedOnly:true}),popularity.slice(0,2))
  assert.deepEqual(ids(data),[...popularity.slice(0,2),'999'])
  assert.deepEqual(ids(data,{supportedOnly:true}),[])
})
test('search across scripts, abbreviations, punctuation and App IDs in either language',()=>{
  for(const search of ['星露','xinglugu','XLG','Stardew VAL','ＳＤＶ','413150'])
    assert.deepEqual(ids(games,{search,language:'en'}),['413150'])
  assert.deepEqual(ids(games,{search:'kingdom vengeance'}),['1367550'])
  assert.deepEqual(ids(games,{search:'王国 5'}),['2849080'])
})

test('only a live session or a confirmed launch-only plan updates play history', async () => {
  const {api}=await import('../web/api')
  const events = new EventTarget()
  const originalFetch=globalThis.fetch
  const seen:string[]=[]
  events.addEventListener('gamegod:playing',e=>seen.push((e as CustomEvent<string>).detail))
  Object.defineProperty(globalThis,'window',{value:events,configurable:true})
  try {
    const reply=async (path:string, data:object, body?:object, status=200)=>{
      globalThis.fetch=async ()=>Response.json(data,{status})
      await api(path,body)
    }
    await reply('library',[])
    await reply('413150/status',{run:'',launching:true})
    await reply('2379780/workshop',{spawned:true},{action:'apply'})
    await assert.rejects(reply('2379780/workshop',{error:'running'},{action:'launch'},400))
    assert.deepEqual(seen,[])
    await reply('413150/status',{run:'a'})
    await reply('413150/status',{run:'a'})
    await reply('413150/status',{run:'b'})
    await reply('105600/status',{online:true,key:'live'})
    await reply('2379780/workshop',{spawned:true},{action:'launch'})
    assert.deepEqual(seen,['413150','413150','105600','2379780'])
  } finally {
    globalThis.fetch=originalFetch
    Reflect.deleteProperty(globalThis,'window')
  }
})
