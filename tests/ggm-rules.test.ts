import assert from 'node:assert/strict'
import test from 'node:test'
import { describe, mutate } from '../server/ggm/rules'
import { builds, squads } from '../server/ggm/builds'
import type { GuildChange } from '../shared/ggm'

function player() {
  return {
    inventoryUnits: '', inventoryGlyphs: '', totalDays: 5,
    specialGuildBuildings: 'Item Storage,7/Unit Storage,2/Trait Crucible,2',
    guildBuildingsOwned: [...new Set(builds.map(b => b.building))].map(b => b + ',1').join('/'),
  }
}
function recruit(...ids: string[]) {
  const root = player()
  for (const build of ids) mutate(root, [{kind:'build',build}], {})
  return root
}
function reject(root: ReturnType<typeof player>, ...changes: GuildChange[]) {
  const before = {...root}
  assert.throws(()=>mutate(root, changes, {}))
  assert.deepEqual(root,before)
}

test('every build produces six distinct items and four legal tier-3 traits', () => {
  assert.equal(new Set(builds.map(b=>b.job)).size,27)
  assert.equal(new Set(builds.map(b=>b.id)).size,builds.length)
  for (const b of builds) {
    const root = recruit(b.id)
    const [unit] = describe(root,{}).fighters
    assert.equal(unit.job,b.job)
    assert.equal(unit.level,31)
    assert.equal(new Set(unit.gear.filter(i=>i.id).map(i=>i.id)).size,6)
    assert.equal(new Set(unit.traits.map(t=>t.id)).size,4)
    for (const t of unit.traits) {
      assert.ok(unit.allowedTraits?.includes(t.id), b.job+' / '+t.id)
      assert.match(t.quality || '', /3 级$/)
    }
    assert.equal(root.inventoryUnits.split(',').length,47)
    assert.deepEqual(mutate(root,[{kind:'build',build:b.id,target:unit.id}],{}),[])
  }
})

test('complete preset teams match the native Friendly layout and can be applied twice', () => {
  for (const team of squads) {
    const root = player()
    const {code} = describe(root,{}).squads.find(t=>t.id===team.id)!
    const plan: GuildChange = {kind:'squad',squad:team.id}
    mutate(root,[plan],{})
    assert.equal(code,'Graveyard!Friendly!'+root.inventoryUnits.slice(0,-1))
    assert.equal(new Set(describe(root,{}).fighters.map(f=>f.position)).size,team.ids.length)
    assert.deepEqual(mutate(root,[plan],{}),[])
  }
})

test('campaign team reuses matching members, keeps edits, and moves displaced units safely', () => {
  const root = recruit('worg','archer','knight')
  mutate(root,[{kind:'edit',id:'slot-1',name:'射手',stats:{strength:999,points:400}}],{})
  mutate(root,[{kind:'squad',squad:'vanguard'}],{})
  const units = describe(root,{}).fighters
  assert.deepEqual(units.map(f=>f.job),['Knight','Berserker','Archer','Worg'])
  assert.equal(units[2].name,'射手')
  assert.equal(units[2].stats.find(s=>s.id==='strength')?.value,999)
  mutate(root,[{kind:'squad',squad:'custom',members:['slot-3','slot-2']}],{})
  assert.deepEqual(describe(root,{}).fighters.map(f=>f.job),['Worg','Archer','Berserker','Knight'])
  reject(root,{kind:'squad',squad:'custom',members:['slot-0','slot-0']})
})

test('equipment is moved once, never copied or silently discarded', () => {
  const root = recruit('knight','knight')
  const before = root.inventoryUnits
  mutate(root,[{kind:'equip',id:'slot-0',item:'',slot:0}],{})
  const [piece] = describe(root,{}).inventory
  const equip = {kind:'equip',id:'slot-0',item:piece.id,slot:0} as const
  reject(root,equip,{...equip,id:'slot-1'})
  mutate(root,[equip],{})
  assert.equal(root.inventoryGlyphs,'')
  assert.equal(root.inventoryUnits,before)
  root.specialGuildBuildings='Item Storage,1/Unit Storage,2'
  root.inventoryGlyphs = [0,1,2].map(i=>'MythriliumSpear_'+i+'_10_0_0_Ordinary').join('-')
  reject(root,{kind:'equip',id:'slot-0',item:'',slot:1})
})

test('upgrading preserves original identity, history, consumables, superior stats and displaced gear', () => {
  const root = recruit('knight')
  const fields = root.inventoryUnits.split(',')
  fields[1]='39.6500000'
  fields[2]='1350.1.1.1.1.1'
  fields[6]='MythriliumDagger_0_100_0_0_Ordinary-WholeChicken_6_50_0_0_Consumable'
  fields[14]='3'
  root.inventoryUnits=fields.join(',')
  mutate(root,[{kind:'build',target:'slot-0',build:'knight'}],{})
  const after=root.inventoryUnits.split(',')
  for(const i of [0,1,14]) assert.equal(after[i],fields[i])
  assert.match(after[2],/^1350\./)
  assert.match(after[6],/WholeChicken_6_50_0_0_Consumable/)
  assert.equal(root.inventoryGlyphs,'MythriliumDagger_0_100_0_0_Ordinary')
})

test('invalid batches, inaccessible buildings, casualties and full barracks cannot write', () => {
  const root = recruit('knight')
  root.guildBuildingsOwned='Barrack,1/'
  assert.ok(describe(root,{}).squads.find(s=>s.id==='vanguard')?.blocked)
  const edit = {kind:'edit',id:'slot-0',name:'前锋'} as const
  reject(root,edit,{kind:'build',build:'archer'})
  reject(root,edit,{kind:'build',build:'knight',target:'slot-0'})
  reject(root,edit,{kind:'trait',id:'slot-0',trait:'unknown',slot:0})
  reject(root,{...edit,name:'bad|entry'})
  reject(root,{...edit,stats:{strength:-1}})
  reject(root,{...edit,stats:{movement:9999}})
  reject(root,{kind:'squad',squad:'vanguard'})
  const fields=root.inventoryUnits.split(',')
  fields[17]='1'
  root.inventoryUnits=fields.join(',')
  reject(root,edit)
  reject(root,{kind:'squad',squad:'custom',members:['slot-0']})
  const full=recruit('knight','knight','knight','knight')
  full.specialGuildBuildings='Item Storage,1/Unit Storage,1'
  reject(full,{kind:'build',build:'knight'})
  reject(full,{kind:'squad',squad:'vanguard'})
})
test('all-new formation recruits full loadouts without upgrading, dropping or splitting existing members', () => {
  const root = recruit('knight','berserker','archer')
  mutate(root,[{kind:'edit',id:'slot-1',name:'原有成员',stats:{strength:2}}],{})
  const old = root.inventoryUnits.split('|').filter(Boolean)
  const team = () => describe(root,{}).squads.find(t=>t.id==='vanguard')!
  const plan = {kind:'squad',squad:'vanguard',allNew:true} as const
  assert.equal(team().allNewBlocked,undefined)
  assert.equal(team().newMembers?.length,3)
  mutate(root,[plan],{})
  const units = describe(root,{}).fighters
  assert.equal(units.length,6)
  assert.notEqual(units[1].name,'原有成员')
  assert.equal(units[4].name,'原有成员')
  const kept = root.inventoryUnits.split('|').slice(3,6)
  for (let i=0;i<old.length;i++) {
    const fields=old[i].split(',')
    fields[3]=String(i+3)
    assert.equal(kept[i],fields.join(','))
  }
  assert.equal(team().blocked,undefined)
  assert.match(team().allNewBlocked!,/宿舍/)
  reject(root,plan)
  reject(root,{kind:'squad',squad:'custom',members:['slot-0'],allNew:true})
  root.specialGuildBuildings='Item Storage,1/Unit Storage,3'
  root.guildBuildingsOwned='Barrack,1'
  assert.equal(team().blocked,undefined)
  assert.match(team().allNewBlocked!,/建造/)
  reject(root,plan)
})
test('junior fighters unlock gear and traits with their level, respecting class checks', () => {
  const root=recruit('archer')
  const fields=root.inventoryUnits.split(',')
  fields[1]='1.0'
  fields[6]=''
  fields[46]='|'
  root.inventoryUnits=fields.join(',')
  const inspect=()=>describe(root,{}).fighters[0]
  assert.equal(inspect().gear.length,2)
  assert.equal(inspect().traits.length,1)
  const learn = {kind:'trait',id:'slot-0',slot:3,trait:'ABAgileVitality'} as const
  reject(root,learn)
  mutate(root,[{kind:'edit',id:'slot-0',stats:{level:20}},learn],{})
  assert.equal(inspect().gear.length,6)
  assert.equal(inspect().traits[3].id,learn.trait)
  assert.ok(inspect().allowedTraits?.includes(learn.trait))
  assert.equal(inspect().allowedTraits?.includes('ABHealingShieldbearer'),false)
  reject(root,{...learn,trait:'ABHealingShieldbearer'})
  reject(root,{...learn,slot:2})
  mutate(root,[{...learn,trait:''}],{})
  assert.equal(inspect().traits[3].id,'')
})
