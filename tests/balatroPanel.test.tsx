import test from 'node:test'
import assert from 'node:assert/strict'
import {renderToStaticMarkup} from 'react-dom/server'
import {AchievementPanel} from '../web/balatroAchievements'
import type {Session} from '../shared/workshop'

const progress={earned:'1'.repeat(31),decks:15,stickers:150,challenges:20,played:3099,discarded:2500}
const a={slot:2,stamp:'x',resume:false,progress}
function render(state:Partial<Session>,lang=0){
  return renderToStaticMarkup(<AchievementPanel state={state as Session} t={pair=>pair[lang]} busy={false} send={async()=>{}}/>)
}
test('Chinese and English views separate account completion from the selected save',()=>{
 const done=render({achievements:a})
 assert.match(done,/档案 2/)
 assert.match(done,/全部达成/)
 assert.match(done,/规则破坏者/)
 const another=render({achievements:{...a,progress:{...progress,challenges:15}}},1)
 assert.match(another,/Rule Breaker/)
 assert.match(another,/Account earned, profile incomplete/)
 assert.doesNotMatch(another,/Completionist|[\u3400-\u9fff]/)
})
test('running task offers stop and disabled profiles never show start',()=>{
 const live={...progress,challenges:2,phase:'running' as const,goals:'0'.repeat(22)+'1'+'0'.repeat(8),reason:'',ticket:'x',wins:2,ante:5,target:'c_rich_1',menu:false}
 const view=render({achievements:{...a,live,progress:live}})
 assert.match(view,/停止自动对局/)
 assert.match(view,/挑战 3\/20/)
 assert.doesNotMatch(view,/一键完成剩余/)
 const disabled=render({balatroProfiles:{current:2,slots:[{slot:2,status:'disabled'}]}})
 assert.match(disabled,/已停用成就/)
 assert.doesNotMatch(disabled,/一键完成/)
})
