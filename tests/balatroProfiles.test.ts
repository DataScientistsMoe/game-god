import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import { balatroProfiles, collectionSession } from '../server/balatroProfiles'
import { checkValues, collectionQueue, specialAvailable, specialDecks, workshops } from '../shared/workshop'

test('special decks bind to the table and never enter a saved plan or Unlock all',t=>{
  const dir=mkdtempSync(join(tmpdir(),'gamegod-cards-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'collection-state')
  const status=['a'.repeat(32),1,1,'','idle',0,0,'','',7,8,52,15,150,'hearts',0].join('|')
  writeFileSync(file,status)
  const table=collectionSession(dir)!.table!
  assert.deepEqual(table,{revision:7,hand:8,deck:52,gold:15,jokers:150,effect:'hearts',goldRun:false})
  writeFileSync(file,status+'|4|15')
  assert.deepEqual(collectionSession(dir)?.stakes,{gold:4,total:15})
  writeFileSync(file,status+'|16|15')
  assert.equal(collectionSession(dir),undefined)
  for(const key of specialDecks){
    assert.equal(specialAvailable(table,key),key!=='relay')
    assert.equal(specialAvailable({...table,hand:0},key),key==='gold')
    assert.throws(()=>checkValues(workshops['2379780'],{[key]:1}))
    assert.throws(()=>collectionQueue(key))
    assert(!collectionQueue('all').includes(key))
  }
  assert(specialAvailable({...table,goldRun:true},'relay'))
  assert(!specialAvailable({...table,deck:20},'tiny'))
  assert(!specialAvailable({...table,gold:150},'gold'))
  for(const invalid of ['hearts|2','unknown|0','hearts|1|0']){
    writeFileSync(file,status.replace('hearts|0',invalid))
    assert.equal(collectionSession(dir),undefined)
  }
})

test('Balatro live collection controls require a valid recent heartbeat', t => {
  const dir = mkdtempSync(join(tmpdir(), 'gamegod-balatro-'))
  t.after(() => rmSync(dir, {recursive:true,force:true}))
  const file = join(dir, 'collection-state')
  const key = 'a'.repeat(32), ticket = 'b'.repeat(32)
  const data = [key,0,2,ticket,'working',125,350,'jokers',''].join('|')
  assert.equal(collectionSession(dir), undefined)
  writeFileSync(file, data)
  assert.deepEqual(collectionSession(dir), {
    key, profile:2, practice:false, ticket, phase:'working', completed:125, total:350, category:'jokers', loadoutTicket:''
  })
  writeFileSync(file, data + key)
  assert.equal(collectionSession(dir)?.loadoutTicket, key)
  writeFileSync(file, [key,0,2,ticket,'working',1,2,'jokers'].join('|'))
  assert.equal(collectionSession(dir), undefined)
  writeFileSync(file, data)
  utimesSync(file, 1, 1)
  assert.equal(collectionSession(dir), undefined)
  writeFileSync(file, data.replace('working|1', 'working|4'))
  assert.equal(collectionSession(dir), undefined)
})

test('Balatro profile inspection reports only the stored flag and never modifies saves', t => {
  const root = mkdtempSync(join(tmpdir(), 'gamegod-balatro-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const settings = deflateRawSync('return {["profile"]=1,["language"]="en-us",}')
  const disabled = deflateRawSync('return {["all_unlocked"]=true,["name"]="Profile 1",}')
  const normal = deflateRawSync('return {["name"]="Profile 2",}')
  const first = join(root, '1', 'profile.jkr')
  const second = join(root, '2', 'profile.jkr')
  mkdirSync(join(root, '1'))
  mkdirSync(join(root, '2'))
  writeFileSync(join(root, 'settings.jkr'), settings)
  writeFileSync(first, disabled)
  writeFileSync(second, normal)
  assert.deepEqual(balatroProfiles(root), {
    current: 1,
    slots: [
      { slot: 1, status: 'disabled' },
      { slot: 2, status: 'unmarked' },
      { slot: 3, status: 'empty' },
    ],
  })
  assert.deepEqual(readFileSync(first), disabled)
  assert.deepEqual(readFileSync(second), normal)
  assert.deepEqual(readFileSync(join(root, 'settings.jkr')), settings)
})

test('Balatro does not infer eligibility from corrupted, ambiguous or linked profile data', t => {
  const root = mkdtempSync(join(tmpdir(), 'gamegod-balatro-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(join(root, 'settings.jkr'), 'invalid compression')
  mkdirSync(join(root, '1'))
  mkdirSync(join(root, '2'))
  writeFileSync(join(root, '1', 'profile.jkr'), deflateRawSync('return {["all_unlocked"]=true,["all_unlocked"]=false,}'))
  writeFileSync(join(root, '2', 'save.jkr'), 'progress without profile')
  symlinkSync(join(root, '1'), join(root, '3'), 'dir')
  const result = balatroProfiles(root)
  assert.equal(result.current, undefined)
  assert.deepEqual(result.slots.map(slot => slot.status), ['unknown', 'unknown', 'unknown'])
})
