import assert from 'node:assert/strict'
import test from 'node:test'
import { edit } from '../server/ggm'
import { describe } from '../server/ggm/rules'
import { progress } from '../server/ggm/progress'
import type { Change } from '../shared/ggm'

function player() {
  return {
    totalDays:5, gold:10, inventoryUnits:'', inventoryGlyphs:'',
    guildBuildingsOwned:'Tavern,1/Barrack,1/',
    guildBuildingsAvailable:'Fire Tower/Frost Tower/',
    guildBuildingsDamageDealers:'Hunter Cabin/Mana Assassin Temple/',
    guildBuildingsSupports:'Temple Of Light/',
    guildBuildingsTanks:'Rhino Cabin/',
    specialGuildBuildings:'Item Workshop,0/Trait Crucible,0/Altar Of Respec,0/Reviving Temple,1/Item Storage,7/Unit Storage,1/',
    Max_number_of_gladiators:2, unlockAllGladiatorsAtStart:1, unlockAllQuirksAtStart:1,
  }
}
const change = (id:string): Change => ({kind:'progress',id})

test('all progress options respect native levels, campaign pools and existing records',()=>{
  const root = player()
  const before = progress(root,{})
  assert.equal(before.length,16)
  assert.equal(edit(root,before.map(o=>change(o.id)),{}).length,16)
  assert.equal(root.specialGuildBuildings,'Item Workshop,2/Trait Crucible,2/Altar Of Respec,2/Reviving Temple,5/Item Storage,12/Unit Storage,9/')
  assert.equal(root.Max_number_of_gladiators,2)
  assert.equal(root.gold,10)
  assert.equal(root.unlockAllGladiatorsAtStart,2)
  assert.equal(root.unlockAllQuirksAtStart,2)
  assert.equal(root.guildBuildingsAvailable+root.guildBuildingsDamageDealers+root.guildBuildingsSupports+root.guildBuildingsTanks,'')
  const after = describe(root,{})
  assert.equal(after.capacity,36)
  assert.equal(after.progress.length,before.length)
  assert.ok(after.progress.every(o=>o.done))
  assert.equal(after.builds.find(b=>b.id==='pyromancer')?.canAdd,true)
  assert.equal(after.builds.find(b=>b.id==='lute-master')?.canAdd,false)
  assert.throws(()=>edit(root,[change('Unit Storage')],{}),/已完成/)
})

test('partial progress removes only claimed buildings and can enable same-batch recruitment',()=>{
  const root = player()
  const original = {...root}
  const diffs = edit(root,[{kind:'build',build:'pyromancer'},change('Fire Tower'),change('Hunter Cabin')],{'Fire Tower':'火塔'})
  assert.equal(diffs[0].label,'招募建筑 · 火塔')
  assert.equal(diffs[0].before,'可建造')
  assert.equal(root.guildBuildingsAvailable,'Frost Tower/')
  assert.equal(root.guildBuildingsDamageDealers,'Mana Assassin Temple/')
  assert.equal(root.guildBuildingsSupports,original.guildBuildingsSupports)
  assert.equal(root.specialGuildBuildings,original.specialGuildBuildings)
  assert.equal(root.unlockAllGladiatorsAtStart,1)
  assert.equal(describe(root,{}).fighters[0].job,'Pyromancer')
})

test('invalid, duplicate or conflicting progress requests reject the whole batch',()=>{
  const root = player()
  const original = {...root}
  for(const other of [change('Unit Storage'),change('__proto__'),change('Metal Hut'),
    {kind:'squad',squad:'vanguard'} as const,{kind:'build',build:'priest'} as const]){
    assert.throws(()=>edit(root,[{kind:'resource',id:'gold',value:1000},change('Unit Storage'),other],{}))
    assert.deepEqual(root,original)
  }
  root.guildBuildingsAvailable='Tavern/Fire Tower/'
  assert.throws(()=>edit(root,[change('Fire Tower')],{}))
  root.specialGuildBuildings+='Unit Storage,2/'
  assert.throws(()=>edit(root,[change('Unit Storage')],{}))
  root.unlockAllQuirksAtStart=9
  assert.throws(()=>edit(root,[change('unlockAllQuirksAtStart')],{}))
})
