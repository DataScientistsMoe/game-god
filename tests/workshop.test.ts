import test from 'node:test'
import assert from 'node:assert/strict'
import { balatroPracticeCategories, collectionQueue, workshops,checkValues } from '../shared/workshop'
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

import {needsSlot} from '../shared/workshop'
import {upgradeSlot,tune} from '../server/vengeance'

test('Joker sets are exclusive and require an active build for Polychrome',()=>{
 const game=workshops['2379780']
 assert.throws(()=>checkValues(game,{kings:1,flush:1}))
 assert.throws(()=>checkValues(game,{foil:1}))
 assert.deepEqual(checkValues(game,{foil:1,twos:1}),{foil:1,twos:1})
 for(const kit of game.kits)assert.equal(kit.edits.collection,undefined)
})
test('Balatro collection practice cannot enter a regular launch loadout',()=>{
 const game=workshops['2379780']
 assert.throws(()=>checkValues(game,{collection:1}))
 assert.deepEqual(balatroPracticeCategories.map(category=>category.key),['decks','stakes','jokers','tarot','spectral','vouchers','extras'])
 for(const {key} of balatroPracticeCategories)assert.throws(()=>checkValues(game,{[key]:1}))
})
test('Balatro queues selected categories in display order and bounds shop settings',()=>{
 const game=workshops['2379780']
 assert.deepEqual(collectionQueue('vouchers,decks,spectral'),['decks','spectral','vouchers'])
 assert.deepEqual(collectionQueue('all'),balatroPracticeCategories.map(c=>c.key))
 assert.deepEqual(collectionQueue('stakes,decks'),['decks','stakes'])
 for(const invalid of [undefined,'','decks,','jokers,jokers','all,extras','collection',true]){
   assert.throws(()=>collectionQueue(invalid))
 }
 assert.throws(()=>checkValues(game,{shop:6}))
 assert.deepEqual(checkValues(game,{shop:5,pack:1}),{shop:5,pack:1})
})
for(const id of ['1367550','2849080'])test(id+' separates battle plans from targeted progress',()=>{
 const g=workshops[id]
 assert.equal(needsSlot(g,{gold:2500,hearts:1}),false)
 assert.equal(needsSlot(g,{gems:500}),true)
 assert.equal(checkValues(g,{trials:1}).campaign,1)
 assert.throws(()=>checkValues(g,{wall:1,siege:1}))
 const lineup=checkValues(g,{wall:1})
 assert.equal(needsSlot(g,lineup),true)
 assert.equal(lineup.heroes,1)
 assert.equal(lineup.campaign,1)
 assert.equal(lineup.towers,id==='1367550'?1:undefined)
 for(const kit of g.kits)assert.equal(needsSlot(g,kit.edits),false)
})
test('Alliance disallows conflicting enemy HP rules',()=>{
 assert.throws(()=>checkValues(workshops['2849080'],{one:1,fragile:2}))
})
function baseSave(){
 const towers=['SHADOW_ARCHERS','DARK_KNIGHTS','ORC_DENTS','INFERNAL_ACOLYTE','ROCKET_RIDERS','BONE_FLINGERS','SPIRIT_MAUSOLEUM','TREMOR','OGRES']
 const hero=()=>({level:1,xp:0,skills:[{level:0}],purchased:false,selected:false})
 return {save_version:6,veznan:{gems:5},campaign:{dlc_purchased:{a:false},levels:Array.from({length:42},(_,i)=>({level_index:i,dif_campaign:3,stars:0,status:0}))},
 heroes:{KR4_HERO_VERUK:hero(),KR4_HERO_ASRA:hero(),KR4_HERO_LUCERNA:hero(),KR4_HERO_ISFET:hero()},
 towers:Object.fromEntries(towers.map(k=>['KR4_TOWER_'+k,{available:false,selected:false,purchased:false,position:0}]))}
}
test('Vengeance lineups keep DLC ownership and stage progress untouched',()=>{
 for(const kit of ['wall','siege']){
   const s=baseSave()
   const v=checkValues(workshops['1367550'],{[kit]:1,gems:2})
   upgradeSlot(s,v)
   assert.equal(s.veznan.gems,5)
   assert.equal(s.campaign.levels[31].dif_campaign,3)
   assert.equal(s.campaign.levels[31].stars,3)
   assert.equal(s.campaign.levels[31].status,3)
   assert.equal((s as any).tutorial_viewed,true)
   assert.equal(s.campaign.levels[32].stars,0)
   assert.equal(s.heroes.KR4_HERO_LUCERNA.level,1)
   assert.equal(s.heroes.KR4_HERO_VERUK.level,10)
   assert.equal(s.heroes.KR4_HERO_ASRA.selected,kit==='siege')
   assert.equal(s.towers.KR4_TOWER_TREMOR.available,false)
   assert.deepEqual(Object.values(s.towers).filter(t=>t.selected).map(t=>t.position).sort(),[0,1,2,3,4])
   assert.ok(Object.values(s.towers).every(t=>!t.purchased))
   assert.deepEqual(s.campaign.dlc_purchased,{a:false})
   const snapshot=structuredClone(s)
   assert.deepEqual(upgradeSlot(s,v),snapshot)
 }
 assert.throws(()=>upgradeSlot({save_version:7},{campaign:1}))
})
test('Vengeance keeps bosses intact, buffs friendly hits and preserves spawn ordering',()=>{
 const enemies={minion:{info:{type:'enemy'},skulls:1,health:31,gold:5},boss_a:{info:{type:'enemy'},health:300}}
 const hero={is_hero:true,health:[10,20],skills:[{damage_min:6,xp_multiplier:5}]}
 tune('units',{a:enemies,b:{hero}},{one:1,hearts:1,bounty:2,xp:3,guard:1,damage:4})
 assert.deepEqual(enemies.minion,{info:{type:'enemy'},skulls:0,health:1,gold:10})
 assert.equal(enemies.boss_a.health,300)
 assert.deepEqual(hero.skills[0],{damage_min:24,xp_multiplier:15})
 assert.deepEqual(hero.health,[100000,100000])
 const level={gold:500,waves:[{interval:20,spawns:[{interval:0},{interval:1}]}]}
 assert.deepEqual(tune('level',level,{gold:200,tempo:4}),{gold:500,waves:[{interval:5,spawns:[{interval:0},{interval:1}]}]})
})

import {editLoadout} from '../shared/workshop'
test('Vengeance keeps speed independent of waves, protection independent of HP and victory',()=>{
 const g=workshops['1367550']
 assert.deepEqual(checkValues(g,{speed:3,immune:1}),{speed:3,immune:1})
 assert.throws(()=>checkValues(g,{speed:4}))
 assert.throws(()=>checkValues(g,{guard:1,immune:1}))
 assert.deepEqual(editLoadout(g,{guard:1},{immune:1}),{immune:1})
 assert.deepEqual(editLoadout(g,{immune:1},{guard:1}),{guard:1})
 const level={waves:[{interval:30}]}
 assert.deepEqual(tune('level',level,{speed:3}),{waves:[{interval:30}]})
 const skill={key:'melee_instakill',chance:1,life_activation:0.2,bullet:{damage_min:[5,10],damage_max:20,damage_type:1,damage_over_time:2}}
 const units={enemy:{info:{type:'enemy'},skulls:3,health:50,skills:[skill]},archer:{skills:[{damage:25}]},hero:{is_hero:true,health:100},viking_boss:{skills:[{damage:55}]}}
 tune('units',{units},{immune:1})
 assert.deepEqual(skill.bullet,{damage_min:[0,0],damage_max:0,damage_type:1,damage_over_time:0})
 assert.equal(skill.chance,0)
 assert.equal(units.enemy.skulls,3)
 assert.equal(units.hero.health,100)
 assert.equal(units.archer.skills[0].damage,25)
 assert.equal(units.viking_boss.skills[0].damage,0)
})
test('Loadout drafts respect game-specific conflicts and dependencies',()=>{
 const by=(folder:string)=>Object.values(workshops).find(g=>g.folder===folder)!
 assert.deepEqual(editLoadout(by('Balatro'),{flush:1,foil:1},{kings:1}),{kings:1,foil:1})
 assert.deepEqual(editLoadout(by('Balatro'),{flush:1,foil:1},{flush:0}),{})
 assert.deepEqual(editLoadout(by('Hades'),{storm:1},{hunt:1}),{hunt:1})
 assert.deepEqual(editLoadout(by('NewsTower'),{instant:1},{newsTime:4}),{newsTime:4})
 assert.deepEqual(editLoadout(by('Terraria'),{item:1,count:5},{item:0}),{})
 assert.deepEqual(editLoadout(by('Alliance'),{wall:1,campaign:1,tree:1,heroes:1},{campaign:0}),{heroes:1})
 for(const game of Object.values(workshops))for(const kit of game.kits)
   assert.deepEqual(checkValues(game,editLoadout(game,{},kit.edits)),kit.edits)
})
