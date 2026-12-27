import test from 'node:test'
import assert from 'node:assert/strict'
import { workshops,checkValues } from '../shared/workshop'
import { roomScript } from '../server/workshop'
import { farmOptions } from '../shared/farmRules'
import type { FarmSnapshot } from '../shared/farm'

for (const game of Object.values(workshops)) test(game.name[1]+' uses bounded bilingual controls and complete presets',()=>{
 const keys=new Set()
 for(const group of game.groups){
   for (const f of group.fields) {
     assert(!keys.has(f.key))
     keys.add(f.key)
     assert.match(f.title[0],/[一-龥]/)
     assert.doesNotMatch(f.title[1],/[一-龥]/)
     for(const n of [-1,0,NaN,1.1,f.max+1,'1',null,true])assert.throws(()=>checkValues(game,{[f.key]:n}))
     assert(f.initial>0 && f.initial<=f.max)
   }
 }
 for(const k of game.kits)assert.deepEqual(checkValues(game,k.edits),k.edits)
 for(const value of [[],null,{foo:1},{constructor:1},JSON.parse('{"__proto__":1}')])assert.throws(()=>checkValues(game,value))
})
test('Hades generates data only and enforces mutually exclusive boons',()=>{
 const h=workshops['1145360']
 assert.throws(()=>roomScript(h,{['gold=1}']:1},'GAMEGOD_OPTIONS'))
 assert.throws(()=>checkValues(h,{storm:1,hunt:1}))
 assert.equal(roomScript(h,{aspects:1},'local cfg = GAMEGOD_OPTIONS'),'local cfg = {aspects=1,weapons=1}')
})
test('Terraria item quantities cannot run without a type',()=>{
 const game=workshops['105600']
 assert.throws(()=>checkValues(game,{count:1}))
 assert.deepEqual(checkValues(game,{item:1}),{item:1,count:1})
})
test('farm controls negotiate pre-1.4 capabilities',()=>{
 const options=(x:Partial<FarmSnapshot>)=>farmOptions(x as FarmSnapshot)
 assert.equal(Object.keys(options({})).length,4)
 assert.equal(Object.keys(options({farmTools:true})).length,7)
 assert.equal(Object.keys(options({workshopTools:true})).length,17)
})
test('reporting time and instant reporting are alternatives',()=>{
 assert.throws(()=>checkValues(workshops['1649950'],{newsTime:25,instant:1}))
})
