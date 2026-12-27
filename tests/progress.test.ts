import assert from 'node:assert/strict'
import test from 'node:test'
import { progressPlan, maxTown, type ProgressView } from '../shared/progress'
import { pathOfIdle } from '../server/pathOfIdle'
import { parseChange } from '../server/batch'

const h={id:101,name:'神殿',locked:true,chapter:2,lord:0,level:1,max:20,requiredStage:19,active:1,total:46,features:[]}
const view:ProgressView={
  chapters:0,names:Array.from({length:20},(_,i)=>String(i+1)),stages:0,stageCap:20,tasks:2,taskCap:224,
  lord:1,currentCap:5,lordCap:100,capacity:3,houses:[h,{...h,id:105,name:'市场',chapter:0,lord:2}]
}

test('opening town raises only the required story and lord thresholds',()=>{
  const plan=progressPlan(view,{open:1})
  assert.deepEqual(plan.fields,{chapters:'2',lord:'2',stages:'0',h101:'0',h105:'0'})
  assert.equal(plan.dependencies.length,2)
  assert.equal(progressPlan(view,{}).changes.length,0)
})

test('building level and optional improvements remain separate and their prerequisites are shown',()=>{
  const plan=progressPlan(view,{h101:1,stages:6})
  assert.equal(plan.fields.stages,'19')
  assert.equal(plan.fields.h105,'0')
  assert.equal(plan.dependencies.length,2)
  assert.deepEqual(maxTown(view,2),{h101:2,h105:2})
  const end={...view,houses:[{...h,level:20,locked:false}]}
  assert.equal(maxTown(end,1).h101,0)
  assert.equal(maxTown(end,2).h101,2)
  assert.equal(progressPlan(view,{stages:6}).fields.stages,'6')
})

test('lord levels preserve the current story whenever possible and never lower progress',()=>{
  assert.equal(progressPlan(view,{lord:5}).fields.chapters,'0')
  assert.equal(progressPlan(view,{lord:100}).fields.chapters,'20')
  const max={...view,chapters:20,lord:100,currentCap:100,stages:20}
  assert.equal(progressPlan(max,{lord:50,chapters:8,stages:19}).changes.length,0)
})

test('server rejects non-numeric values, unknown buildings, stale selections and invalid targets',()=>{
  const adapter=pathOfIdle('/unused')
  const values=progressPlan(view,{h101:2}).fields
  const fields=Object.keys(values).map(id=>({id,label:id,defaultValue:'0',options:[]}))
  const snapshot={token:'current',message:'',rows:[{id:'hash',title:'进度',detail:'',value:'',progress:view,
    actions:[{id:'progress.apply',label:'确认解锁',fields}]}]}
  const check=(delta:Record<string,string>,row='hash')=>parseChange({row,action:'progress.apply',values:{...values,...delta}},'current',snapshot,adapter)
  assert.deepEqual(check({}).values,values)
  for(const [key,value] of [['h105','3'],['stages','21'],['lord','-1'],['lord','101'],['chapters','1e1'],['h999','1']])
    assert.throws(()=>check({[key]:value}))
  assert.throws(()=>check({},'old'))
})

const adventures: NonNullable<ProgressView['adventures']> = [
  {key:'probe',name:'探索',chapter:3,current:6,max:24,highest:0,normalFloors:0,complete:false,block:''},
  {key:'tower',name:'神塔',chapter:8,current:207,max:9999,highest:305,normalFloors:100,complete:false,block:''},
  {key:'outlands',name:'异界',chapter:12,current:12,max:12,highest:0,normalFloors:0,complete:false,block:''},
  {key:'doom',name:'终焉',chapter:20,current:2,max:7,highest:0,normalFloors:0,complete:false,block:''},
]
test('adventure goals add only the relevant entrance, allow lower targets and finish the last active stage',()=>{
  const base={...view,adventures}
  const justProbe=progressPlan(base,{probe:2})
  assert.equal(justProbe.fields.chapters,'3')
  assert.equal(justProbe.fields.probe,'2')
  assert.equal(justProbe.fields.tower,'0')
  assert.equal(justProbe.dependencies.length,1)
  assert.equal(progressPlan(base,{tower:125}).fields.chapters,'8')
  assert.equal(progressPlan(base,{tower:207,probe:6}).changes.length,0)
  const all=progressPlan(base,{probe:24,tower:888,doom:7,outlands:12})
  assert.equal(all.fields.chapters,'20')
  assert.equal(all.fields.outlands,'12')
  assert.equal(all.changes.length,5)
  assert.equal(progressPlan({...base,adventures:adventures.map(a=>({...a,complete:true}))},{outlands:12,doom:7}).changes.length,0)
  assert.ok(progressPlan(base,{probe:25}).error)
})
test('adventure writes validate busy maps, exact completion levels, bounds and chapter gates',()=>{
  const progress={...view,adventures:adventures.map(a=>a.key==='tower'?{...a,block:'待结算'}:a)}
  const values=progressPlan(progress,{doom:7}).fields
  const fields=Object.keys(values).map(id=>({id,label:id,defaultValue:'0',options:[]}))
  const snapshot={token:'run',message:'',rows:[{id:'p',title:'',detail:'',value:'',progress,
    actions:[{id:'progress.apply',label:'',fields}]}]}
  const check=(delta:Record<string,string>)=>parseChange({row:'p',action:'progress.apply',values:{...values,...delta}},'run',snapshot,pathOfIdle('unused'))
  assert.equal(check({probe:'3'}).values.doom,'7')
  for(const [key,value] of [['probe','25'],['probe','6'],['tower','400'],['outlands','11'],['doom','5'],['chapters','19']])
    assert.throws(()=>check({[key]:value}))
})
test('job batch requires a fresh row and every target in range without lowering another job',()=>{
  const fields=[20,1].map((min,i)=>({id:'job'+i,label:'魔偶',defaultValue:String(min),min,max:100,options:[]}))
  const snapshot={token:'run',message:'',rows:[{id:'jobs/now',title:'',detail:'',value:'',
    actions:[{id:'lord.jobs',label:'',fields}]}]}
  const check=(values:Record<string,string>,row='jobs/now')=>parseChange({row,action:'lord.jobs',values},'run',snapshot,pathOfIdle('unused'))
  assert.equal(check({job0:'20',job1:'100'}).values.job1,'100')
  for(const v of ['0','19','101','1e2','20.5'])assert.throws(()=>check({job0:v,job1:'100'}))
  assert.throws(()=>check({job1:'100'}))
  assert.throws(()=>check({job0:'100',job1:'100'},'jobs/old'))
})

test('outland rune supply works after clearing and counts only missing choices for usable empty slots',()=>{
  const empty={index:0,quality:'精良',type:'攻击',locked:false,filled:false,choices:0,candidates:[1,2,3]}
  const progress={...view,adventures:adventures.map(g=>({...g,complete:true})),
    runeSlots:[empty,{...empty,index:1,choices:2},{...empty,index:2,filled:true},{...empty,index:3,locked:true}]}
  const one=progressPlan(progress,{outlandRunes:1})
  assert.equal(one.fields.outlands,'0')
  assert.equal(one.fields.chapters,'0')
  assert.match(one.changes[0],/加入背包 1 枚/)
  assert.match(progressPlan(progress,{outlandRunes:3}).changes[0],/加入背包 4 枚/)
  const both=progressPlan({...progress,adventures},{outlands:12,outlandRunes:3})
  assert.match(both.changes.join(''),/加入背包 7 枚/)
  assert.ok(progressPlan({...progress,runeSlots:progress.runeSlots.slice(1)},{outlandRunes:1}).error)
  assert.equal(progressPlan(view,{}).fields.outlandRunes,undefined)
  const fields=Object.keys(one.fields).map(id=>({id,label:id,defaultValue:'0',options:[]}))
  const snapshot={token:'run',message:'',rows:[{id:'p',title:'',detail:'',value:'',progress,
    actions:[{id:'progress.apply',label:'',fields}]}]}
  const check=(outlandRunes:string)=>parseChange({row:'p',action:'progress.apply',values:{...one.fields,outlandRunes}},'run',snapshot,pathOfIdle('unused'))
  assert.equal(check('3').values.outlandRunes,'3')
  for (const value of ['-1','2','4','1.5']) assert.throws(()=>check(value))
  progress.runeSlots=[]
  assert.throws(()=>check('1'))
})
