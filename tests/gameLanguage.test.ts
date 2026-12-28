import assert from 'node:assert/strict'
import test, {type TestContext} from 'node:test'
import { existsSync, realpathSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { deflateRawSync, gzipSync, gunzipSync, inflateRawSync } from 'node:zlib'
import { gameLanguages } from '../server/gameLanguage'
import { preference } from '../server/languageFormats'

const farm = '413150'
const xml = '\uFEFF<StartupPreferences><timesPlayed>9</timesPlayed><languageCode>en</languageCode></StartupPreferences>'
const cases = [
  [farm, xml, '>en<', '>zh<'],
  ['535930','{"_languagePreferences":{"_selectedLanguage":"English","_selectedAudioLanguage":"English"}}','English','SimplifiedChinese'],
  ['105600','{"Language": "en-US","FullScreen":false}', 'en-US','zh-Hans'],
  ['1145360','{\n  Language = "en"\n  WindowWidth = 1234\n}', '"en"','"zh-CN"'],
  ['2849080','local obj1 = {\n["locale"] = "en"; ["volume_fx"] = 0.5; }\nreturn obj1', '"en"','"zh-Hans"'],
  ['1367550','<plist version="1.0"><dict><key>language</key><integer>0</integer></dict></plist>','>0<','>10<'],
]
for (const [id,original,from,to] of cases) {
  test(id+' changes only the text language and round-trips', () => {
    const settings = preference(id,Buffer.from(original))
    assert.equal(settings.current,'en')
    const updated = settings.patch('zh')
    assert.equal(updated.toString(),original.replace(from,to))
    assert.equal(preference(id,updated).patch('en').toString(),original)
  })
}

test('compressed settings preserve ES3 numeric dictionary keys and Lua payload', () => {
  const idle = '{"NativeData_3":{"value":{"l10nIndex" : 1, "hotKeyDict":{0:13,1:2},"season":4}}}'
  const data = preference('4243990',gzipSync(idle))
  assert.equal(data.current,'zh')
  assert.equal(gunzipSync(data.patch('en')).toString(),idle.replace(': 1,',': 0,'))
  const lua = 'return {["volume"]=8,["language"]="zh_TW",}'
  const cards = preference('2379780',deflateRawSync(lua))
  assert.equal(cards.current,'other')
  assert.equal(inflateRawSync(cards.patch('zh')).toString(),lua.replace('zh_TW','zh_CN'))
})

test('gladiator edits the active NRBF preferences and leaves the legacy directory untouched', t => {
  const b = (...bytes:number[])=>Buffer.from(bytes)
  const i = (n:number)=>{const a=Buffer.alloc(4); a.writeInt32LE(n); return a}
  const s = (v:string)=>Buffer.concat([b(v.length),Buffer.from(v)])
  const data = Buffer.concat([b(0),i(1),i(-1),i(1),i(0),b(12),i(2),s('Assembly-CSharp'),
    b(5),i(1),s('GeneralSaveData'),i(2),s('selectedLanguage_GeneralSave'),s('difficulty'),
    b(1,0,8),i(2),b(6),i(3),s('en'),i(7),b(11)])
  const updated = preference('1043260',data).patch('zh')
  assert.equal(preference('1043260',updated).current,'zh')
  assert.deepEqual(preference('1043260',updated).patch('en'),data)
  const {app,access,change}=fixture(t)
  const old=join(app,'com.EntertainmentForge.GladiatorManager/Save_General_V1.ggm')
  const live=join(app,'com.Company.ProductName/Save_General_V1.ggm')
  mkdirSync(dirname(old),{recursive:true})
  writeFileSync(old,data)
  assert.equal(access('1043260').issue,'missing')
  mkdirSync(dirname(live),{recursive:true})
  writeFileSync(live,data)
  assert.equal(change('1043260','zh').current,'zh')
  assert.deepEqual(readFileSync(live),updated)
  assert.deepEqual(readFileSync(old),data)
})

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()),'GameGod languages '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const home = join(dir,'Test Home')
  const builds = join(dir,'Game-God-Builds')
  const app = join(home,'Library/Application Support')
  const prefs = join(home,'.config/StardewValley/startup_preferences')
  mkdirSync(dirname(prefs),{recursive:true})
  writeFileSync(prefs,xml)
  let index: number|null = null
  const buildsByID: Record<string,string> = {
    '1043260':'23600457','413150':'16826371','535930':'20226401','1649950':'26082946','1145360':'10929685',
    '2379780':'17459173','1367550':'22944017','105600':'27049944',
  }
  const platform = {
    build:(id:string)=>buildsByID[id], processes:():string[]=>[],
    readNews:():number|null=>index, setNews:(n:number|null)=>{index=n},
  }
  const access = gameLanguages(builds,home,platform)
  const change = (id:string, language:'zh'|'en')=>access(id,{language,revision:access(id).revision!})
  return {builds,prefs,app,platform,access,change}
}

test('one recoverable copy, no change on stale request, no backup churn on no-op', t=>{
  const {builds,prefs,access,change}=fixture(t)
  const revision=access(farm).revision!
  assert.equal(change(farm,'zh').current,'zh')
  const backup=join(builds,'Backups/GameLanguage',farm,'startup_preferences')
  assert.equal(readFileSync(backup,'utf8'),xml)
  assert.equal(access(farm,{language:'en',revision}).issue,'changed')
  assert.equal(change(farm,'zh').current,'zh')
  assert.equal(readFileSync(backup,'utf8'),xml)
  assert.equal(change(farm,'en').current,'en')
  assert.equal(readFileSync(prefs,'utf8'),xml)
  assert.equal(readdirSync(dirname(backup)).length,1)
})

test('refuse game start mid-write, changed build, unsupported IDs, invalid language and links', t=>{
  const {access,platform,prefs,builds}=fixture(t)
  const revision = access(farm).revision!
  assert.equal(access(farm,{language:'fr' as 'zh',revision}).issue,'invalid')
  assert.equal(access('__proto__').issue,'unsupported')
  let checks=0
  platform.processes=()=>++checks>1?['./StardewModdingAPI']:[]
  assert.equal(access(farm,{language:'zh',revision}).issue,'busy')
  assert.equal(readFileSync(prefs,'utf8'),xml)
  platform.processes=()=>['StardewValley']
  assert.equal(access(farm).running,true)
  platform.processes=()=>[]
  rmSync(prefs)
  symlinkSync(join(builds,'Backups/GameLanguage',farm,'startup_preferences'),prefs)
  assert.equal(access(farm).issue,'invalid')
  platform.build=()=>'future'
  assert.equal(access(farm).issue,'unsupported')
})

test('missing progress, multiple users and duplicate language settings are never guessed',t=>{
  const {app,prefs,access,change}=fixture(t)
  assert.equal(access('535930').issue,'missing')
  for (const n of ['1','2']) mkdirSync(join(app,'com.twopointstudios.twopointhospital/Cloud',n),{recursive:true})
  assert.equal(access('535930').issue,'multiple')
  writeFileSync(prefs,xml+xml)
  assert.equal(change(farm,'zh').issue,'invalid')
  assert.equal(readFileSync(prefs,'utf8'),xml+xml)
})

test('News Tower uses one-based PlayerPrefs indices, with zero reserved for Steam',t=>{
  const {access,platform,change}=fixture(t)
  assert.equal(access('1649950').current,'default')
  assert.equal(change('1649950','zh').current,'zh')
  assert.equal(platform.readNews(),8)
  assert.equal(change('1649950','en').current,'en')
  assert.equal(platform.readNews(),1)
})

test('existing active Hades profile is preferred and first-launch settings contain no saves',t=>{
  const {app,access,change}=fixture(t)
  const dir=join(app,'Supergiant Games/Hades')
  mkdirSync(dir,{recursive:true})
  writeFileSync(join(dir,'activeProfile'),Buffer.from('SGB1\x08\x00\x00\x00Profile2'))
  for(const id of ['1145360','1367550','2379780','105600']) {
    assert.equal(access(id).current,'default')
    assert.equal(change(id,'zh').current,'zh')
    assert.equal(change(id,'en').current,'en')
  }
  assert(!existsSync(join(dir,'Profile1.sjson')))
  assert.deepEqual(readdirSync(dir).sort(),['Profile2.sjson','activeProfile'])
})

test('a cloud sync during backup prevents publishing stale preferences', t=>{
  const {access,prefs,platform}=fixture(t)
  const revision = access(farm).revision!
  let checks=0
  const synced = xml.replace('>9<','>10<')
  platform.processes=()=>{
    if (++checks===3) writeFileSync(prefs,synced)
    return []
  }
  assert.equal(access(farm,{language:'zh',revision}).issue,'changed')
  assert.equal(readFileSync(prefs,'utf8'),synced)
})

test('LÖVE launched via a relative path cannot bypass the running-game guard', t=>{
  const {access,platform}=fixture(t)
  platform.processes=()=>['./love']
  assert.equal(access('2379780').running,true)
})
