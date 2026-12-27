import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { battleChannel } from '../server/ggm/battle'
import { validSettings } from '../shared/battle'

test('battle bridge scopes writes to a live process, validates speeds and waits for matching acknowledgement',async t=>{
  const base=mkdtempSync(join(tmpdir(),'gg-battle-'))
  t.after(()=>rmSync(base,{recursive:true,force:true}))
  const dir=join(base,'GladiatorManager','GameGodControl')
  mkdirSync(dir,{recursive:true})
  const io=battleChannel(base)
  const run='1'.repeat(32)
  const request=join(dir,'request')
  const status=join(dir,'status')
  const input={op:'apply',run,ack:'-',flags:15,speed:4}
  assert.equal(await io({op:'read'}),null)
  await assert.rejects(io(input))
  writeFileSync(status,run+'|-|0|0|1')
  for(const args of [{speed:3},{flags:16},{speed:Infinity},{flags:1.5},{ack:'bad'},{run:'old'}])
    await assert.rejects(io({...input,...args}))
  assert.equal(existsSync(request),false)
  const pending=io(input)
  const [token,key,deadline,mask,speed]=readFileSync(request,'utf8').split('|')
  assert.equal(token,run)
  assert.ok(+deadline>Date.now())
  await assert.rejects(io(input))
  writeFileSync(status,[run,key,mask,speed,'1'].join('|'))
  assert.deepEqual(await pending,{run,ack:key,flags:15,speed:4,fighting:true})
  await assert.rejects(io(input))
  assert.equal(validSettings(0,0),true)
})
