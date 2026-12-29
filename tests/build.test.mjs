import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { buildOnce } from '../scripts/publish.mjs'
import { execFileSync } from 'node:child_process'

test('release includes lazy chunks absent from the HTML entry point', t=>{
  const {dir,write}=fixture(t)
  write(join(dir,'web/index.html'),'<script type="module" src="/assets/index-abcd.js"></script>')
  write(join(dir,'web/assets/index-abcd.js'),'import("./balatroAchievements-1234.js")')
  write(join(dir,'web/assets/balatroAchievements-1234.js'),'export const AchievementPanel = true')
  execFileSync('bash',['release/copy-web.sh',join(dir,'web'),join(dir,'dist')])
  assert.deepEqual(readdirSync(join(dir,'dist/assets')).sort(),['balatroAchievements-1234.js','index-abcd.js'])
})

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'GameGod build '))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  const write = (file,data) => {
    mkdirSync(dirname(file),{recursive:true})
    writeFileSync(file,data)
  }
  const tree = (root,tag) => {
    write(join(root,'GameGod/web/assets',tag+'.js'),tag)
    write(join(root,'Releases/latest.zip'),tag)
    write(join(root,'Releases/SHA256SUMS.txt'),tag)
    return ['GameGod/web','Releases/latest.zip','Releases/SHA256SUMS.txt']
  }
  write(join(dir,'Backups/slot/save'),'precious')
  tree(dir,'old')
  function check(tag) {
    assert.deepEqual(readdirSync(dir).sort(),['Backups','GameGod','Releases'])
    assert.deepEqual(readdirSync(join(dir,'GameGod/web/assets')),[tag+'.js'])
    for (const file of ['latest.zip','SHA256SUMS.txt'])
      assert.equal(readFileSync(join(dir,'Releases',file),'utf8'),tag)
    assert.equal(readFileSync(join(dir,'Backups/slot/save'),'utf8'),'precious')
  }
  return {dir,tree,check,write}
}

test('successive builds replace generated assets, keep one release pair and leave saves untouched', t=>{
  const {dir,tree,check}=fixture(t)
  for (const tag of ['one','two']) {
    buildOnce(dir,stage=>tree(stage,tag))
    check(tag)
  }
})
test('compile and preflight errors keep the previous build', t=>{
  const {dir,tree,check}=fixture(t)
  assert.throws(()=>buildOnce(dir,stage=>{tree(stage,'bad');throw Error('compiler failed')}),/compiler failed/)
  assert.throws(()=>buildOnce(dir,stage=>[...tree(stage,'bad'),'missing']),/Missing/)
  check('old')
})
test('failed final verification restores both executable assets and release files', t=>{
  const {dir,tree,check}=fixture(t)
  assert.throws(()=>buildOnce(dir,stage=>tree(stage,'bad'),()=>{throw Error('bad signature')}),/signature/)
  check('old')
})
test('a second build cannot clear the first workspace', t=>{
  const {dir,tree,check}=fixture(t)
  buildOnce(dir,stage=>{
    const list=tree(stage,'new')
    assert.throws(()=>buildOnce(dir,()=>[]),/EEXIST/)
    assert(existsSync(join(stage,'Releases/latest.zip')))
    return list
  })
  check('new')
})
test('refuses a direct or linked path into backups, including a dangling link', t=>{
  const {dir,check}=fixture(t)
  symlinkSync('../Backups',join(dir,'GameGod/redirect'))
  symlinkSync('../missing',join(dir,'GameGod/link'))
  for (const file of ['Backups/slot/save','BACKUPS/slot/save','.Building/file','.previous/file','GameGod/../Backups/slot/save','GameGod/redirect/slot/save','GameGod/link']){
    assert.throws(()=>buildOnce(dir,()=>[file]),/Invalid|linked/)
  }
  check('old')
})
