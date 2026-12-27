import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

test('both languages, featured previews and Wiki navigation follow the recorded Steam ranking',()=>{
  const read=(f:string)=>readFileSync(f,'utf8')
  const ranks=read('docs/wiki/Popularity.md').split('## English')
  const home=read('docs/wiki/Home.md').split('## English')
  const side=read('docs/wiki/_Sidebar.md').split('\n').filter(line=>line.startsWith('- ['))
  for (const lang of [0,1]){
    const entries=[...ranks[lang].matchAll(/\/wiki\/([\w-]+)(?:#english)?\) \| \[([\d.,]+)\]\(https:\/\/steamcharts\.com\/app\/(\d+)\)/g)]
    const ids=entries.map(m=>m[3])
    assert.equal(new Set(ids).size,side.length)
    assert(ids.length>=3)
    const counts=entries.map(m=>Number(m[2].replaceAll(',','')))
    assert.deepEqual(counts,[...counts].sort((a,b)=>b-a))
    entries.forEach((m,i)=>assert(side[i].endsWith('/'+m[1]+')')))
    for(const [page,featured] of [[read(lang?'README.en.md':'README.md'),ids],[home[lang],ids.slice(0,3)]] as const){
      const icons=[...page.matchAll(/icons\/(\d+)\.jpg/g)].map(m=>m[1])
      assert.deepEqual(icons,[...ids,...featured])
      const rows=page.split('\n').filter(line=>line.startsWith('| [<img'))
      assert.equal(rows.length,ids.length)
      rows.forEach((row,i)=>{
        const wiki=read('docs/wiki/'+entries[i][1]+'.md')
        const stamp=wiki.match(/Added \*\*([\d-]+)\*\* · 更新 \/ Updated \*\*([\d-]+)\*\*/)
        assert(stamp)
        assert(row.includes('/wiki/'+entries[i][1]+(lang?'#english':'')+')'))
        assert(row.includes('<sub>'+[...new Set(stamp.slice(1))].join('<br>')+'</sub>'))
      })
      const dates=[...page.matchAll(/<sub>(?:Added|添加) ([\d-]+) · (?:Updated|维护) ([\d-]+)/g)]
      assert.equal(dates.length,featured.length)
      dates.forEach((m,i)=>{
        const wiki=read('docs/wiki/'+entries[i][1]+'.md')
        assert(wiki.includes('Added **'+m[1]+'** · 更新 / Updated **'+m[2]+'**'))
      })
    }
  }
})
