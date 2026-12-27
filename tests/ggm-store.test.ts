import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { guildCommand } from '../server/ggm'
import { catalog, commit, inspect, migrate } from '../server/ggm/store'
import type { Command, Snapshot } from '../shared/ggm'

// Minimal flat game records. No game installation, user saves or .NET runtime required.
function record(name:string, fields:Record<string,string|number|boolean>) {
  const values = Object.values(fields)
  const byte = (...v:number[]) => Buffer.from(v)
  function i(n:number) { const b=Buffer.alloc(4); b.writeInt32LE(n); return b }
  function str(s:string) {
    assert.ok(Buffer.byteLength(s)<128)
    return Buffer.concat([byte(Buffer.byteLength(s)), Buffer.from(s)])
  }
  return Buffer.concat([
    byte(0),i(1),i(-1),i(1),i(0),byte(12),i(2),str('Assembly-CSharp'),
    byte(5),i(1),str(name),i(values.length),...Object.keys(fields).map(str),
    byte(...values.map(v=>typeof v==='string'?1:0)),
    byte(...values.filter(v=>typeof v!=='string').map(v=>typeof v==='number'?8:1)),i(2),
    ...values.map((v,k)=>typeof v==='string'?Buffer.concat([byte(6),i(3+k),str(v)]):typeof v==='number'?i(v):byte(+v)),
    byte(11),
  ])
}

function fixture(t:TestContext) {
  const base = mkdtempSync(join(tmpdir(),'ggm-test-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const paths={current:join(base,'current'),legacy:join(base,'legacy'),backups:join(base,'backups')}
  const index=(second:string='')=>record('SaveFiles',{saveFile_0:'one',saveFile_0_Quest:'quest',saveFile_1:second,saveFile_1_Quest:'other'})
  const blanks=Object.fromEntries(Array.from({length:6},(_,k)=>[k+1]).flatMap(([n])=>[
    ['gladiatorMarket_ShopUnits_'+n,''],['itemMarket_ShopGlyphs_'+n,''],
  ]))
  const data={
    inventoryUnits:'',inventoryGlyphs:'',totalDays:1,gold:100,
    specialGuildBuildings:'Unit Storage,2/Item Storage,3',guildBuildingsOwned:'Tavern,1',
    returnedFromFirstBattle:'none',updatedSaveGame_01:'not',...blanks,
  }
  for (const dir of [paths.current,paths.legacy]) {
    const old=dir===paths.legacy
    mkdirSync(dir)
    writeFileSync(join(dir,'Save_File_Names_V1.ggm'),index())
    writeFileSync(join(dir,'one.ggm'),record('PLayerData',old?{...data,totalDays:12}:{...data,gloryMode:false}))
    writeFileSync(join(dir,'quest.ggm'),record('PLayerDataDialogueSystemVariables',{visited:old}))
  }
  const state={build:'23600457',running:false}
  const call=(cmd:Command)=>guildCommand({paths,state:()=>state,labels:()=>({})},cmd)
  const get=(slot='slot-1')=>catalog(paths).records.get(slot)!
  const run=(s:Snapshot,cmd:Command)=>call({slot:s.slot,token:s.token,...cmd})
  return {paths,call,get,run,state,index,data}
}

test('old guild import, reversible edits and paired backups survive a fresh read',t=>{
  const {call,get,run,paths}=fixture(t)
  const old=call({op:'read'})
  assert.equal(old.slot,'old-1')
  const empty=get().raw
  const original=get('old-1').raw
  const edit:Command={op:'apply',changes:[{kind:'resource',id:'gold',value:1234}]}
  assert.throws(()=>run(old,edit),/旧版/)
  const imported=run(old,{op:'import',destination:'slot-1'})
  assert.equal(get().data.gloryMode,false)
  assert.deepEqual(get().raw.quest,original.quest)
  assert.throws(()=>run(call({op:'read',slot:'old-1'}),{op:'import',destination:'slot-1'}),/空档/)
  const preview=run(imported,{...edit,op:'preview'})
  assert.equal(preview.resources[0].value,1234)
  assert.equal(get().data.gold,100)
  const updated=run(imported,edit)
  assert.equal(get().data.gold,1234)
  assert.throws(()=>run(imported,edit),/变化/)
  assert.throws(()=>run(updated,{op:'restore',backup:'../quest'}),/备份/)
  const restored=run(updated,{op:'restore',backup:imported.backups[0].id})
  assert.deepEqual(get().raw,empty)
  assert.deepEqual(get('old-1').raw,original)
  assert.equal(restored.backups.length,3)
  const damaged=join(paths.backups,'slot-1',imported.backups[0].id,'quest.ggm')
  writeFileSync(damaged,readFileSync(damaged).subarray(0,10))
  assert.throws(()=>run(restored,{op:'restore',backup:imported.backups[0].id}),/不完整/)
  assert.deepEqual(get().raw,empty)
})

test('game startup, mismatched build and progress changed during backup cancel writes',t=>{
  const {call,get,run,state,paths}=fixture(t)
  const old=call({op:'read'})
  const dest=get()
  const action:Command={op:'import',destination:'slot-1'}
  state.running=true
  assert.throws(()=>run(old,action),/退出/)
  state.running=false
  state.build='unknown'
  assert.throws(()=>run(old,action),/版本/)
  let checks=0
  const next=migrate(get('old-1'),dest)
  assert.throws(()=>commit(paths,dest,next,'导入',()=>{
    if(++checks===2)writeFileSync(dest.paths.quest,next.quest)
  }),/变化/)
  assert.equal(checks,2)
  assert.deepEqual(get().raw,{main:dest.raw.main,quest:next.quest})
})

test('first-day market activity and aliased file names cannot be imported over',t=>{
  const {paths,index,get,data}=fixture(t)
  const first=get()
  const main=record('PLayerData',{...data,itemMarket_ShopGlyphs_6:'busy'})
  assert.equal(inspect({...first.raw,main}).empty,false)
  for(const alias of ['ONE','quest']){
    writeFileSync(join(paths.current,'Save_File_Names_V1.ggm'),index(alias))
    assert.ok(!get('slot-1')&&!get('slot-2'))
  }
})

test('progress previews do not write, apply refreshes capacity, and restore returns both files',t=>{
  const {call,get,run}=fixture(t)
  const imported=run(call({op:'read'}),{op:'import',destination:'slot-1'})
  const original=get().raw
  const changes:Command['changes']=[{kind:'progress',id:'Unit Storage'},{kind:'progress',id:'Tavern'}]
  const preview=run(imported,{op:'preview',changes})
  assert.equal(preview.guild?.capacity,36)
  assert.equal(preview.changes?.length,2)
  assert.deepEqual(get().raw,original)
  const updated=run(imported,{op:'apply',changes})
  assert.equal(updated.guild?.capacity,36)
  assert.equal(get().data.guildBuildingsOwned,'Tavern,3')
  assert.deepEqual(get().raw.quest,original.quest)
  assert.throws(()=>run(imported,{op:'apply',changes}),/变化/)
  const backup=updated.backups.find(b=>!imported.backups.some(old=>old.id===b.id))!
  run(updated,{op:'restore',backup:backup.id})
  assert.deepEqual(get().raw,original)
})
