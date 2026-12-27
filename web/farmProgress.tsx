import { searchable } from './i18n'
import { useState } from 'react'
import { Check, Hammer, KeyRound, Sprout, Heart, MapPin, CloudSun } from 'lucide-react'
import type { FarmDraft, FarmMilestone, FarmSnapshot } from '../shared/farm'
import { progressValue } from '../shared/farmRules'

const groups = [
  {id:'farmer',icon:Heart,title:'农夫强化',action:'提升本组至上限',text:'仅提高所选数值，生命与体力同时恢复。'},
  {id:'skill', icon:Sprout, title:'技能等级', action:'全部升到 10 级',
    text:'按目标补足经验。睡觉时按游戏提示领取配方、选择职业。一次提升多级会连续出现结算画面。'},
  {id:'building', icon:Hammer, title:'施工与升级', action:'加速全部订单',
    text:'仅处理已下单的工程。农场建筑立即完工，住宅和铁匠铺订单保留最后一晚，次日自行取工具。'},
  {id:'unlock', icon:KeyRound, title:'特殊物品与能力', action:'全选未解锁',
    text:'提前取得权限可能跳过相关剧情。不会补做任务、补发其他奖励或完成社区中心。想体验剧情时请保留对应项目。'},
] as const

export function FarmProgress({ farm, draft, change, daily=false }: {
  daily?:boolean;
  farm: FarmSnapshot; draft: FarmDraft; change: (draft: FarmDraft) => void
}) {
  const [query,search]=useState('')
  if (daily && !farm.farmTools) return <p>请从 GameGod 启动 1.3.0 版农场模组。</p>
  if (!farm.progress) return <section className="farmPanel">
    <h2>当前模组未提供进度数据</h2><p>请先在游戏内睡觉存盘并正常退出，更新到农场模组 1.1.0 后从 GameGod 启动模组版。</p>
  </section>
  const selected = new Map(draft.progress?.map(p => [p.id, p.target]))
  function set(items: FarmMilestone[], target?: number) {
    const next = new Map(selected)
    for (const item of items) {
      const n = target ?? item.max
      if (n === item.current || n < 0) next.delete(item.id)
      else next.set(item.id,n)
    }
    change({...draft, progress:Array.from(next, ([id,target]) => ({id,target}))})
  }
  function choose(item:FarmMilestone){
    const ids=new Set(farm.progress!.filter(m=>m.group===item.group).map(m=>m.id))
    const progress=(draft.progress??[]).filter(x=>!ids.has(x.id))
    if(!selected.has(item.id))progress.push({id:item.id,target:1})
    change({...draft,progress})
  }
  const shown=daily?[{id:'friend',title:'村民好感',icon:Heart,action:'筛选结果满心',text:'仅显示已结识的村民，按当前关系上限调整。只补足点数，保留关系状态。'}]:groups
  return <>
    {!daily && farm.workshopTools && <button className="secondary" onClick={()=>set(farm.progress!.filter(m=>['skill','unlock'].includes(m.group)&&!m.blocked&&m.current<m.max))}>一键提升技能与解锁</button>}
    {daily && (['warp','weather'] as const).map(group=>{
      const warp=group==='warp'
      const choices=farm.progress!.filter(item=>item.group===group)
      return <section key={group} className="farmPanel">
        <div className="farmRow">{warp?<MapPin size={17}/>:<CloudSun size={17}/>}<h2>{warp?'快速瞬移':'明日天气'}</h2></div>
        <p>{warp?'请下马、放下工具并单独提交。只提供固定公共地点和住所，落脚点被占用时自动避让。':'只影响主农场所在区域。节日、婚礼及特定日期沿用游戏规则。'}</p>
        <div className="farmPills">{choices.map(item=><button key={item.id} type="button"
          aria-pressed={selected.has(item.id)} disabled={!!item.blocked || !!item.current} title={item.blocked}
          onClick={()=>choose(item)}>{selected.has(item.id)?'✓ ':''}{item.name}{item.current?' · 当前预报':''}</button>)}</div>
        {!warp && choices.some(c=>c.blocked) && <small>不可选的天气受日期或活动限制。</small>}
      </section>
    })}
    {shown.map(({id,title,icon:Icon,text,action}) => {
    const items = farm.progress!.filter(x => x.group === id && (!daily || searchable((x.name+x.id)).toLowerCase().includes(query.trim().toLowerCase())))
    if(id==='farmer' && !items.length) return null
    const available = items.filter(x => !x.blocked && x.current !== x.max)
    const all = available.length > 0 && available.every(x => selected.get(x.id) === x.max)
    return <section key={id} className="farmPanel">
      <div className="farmRow">
        <Icon size={17}/><h2>{title}</h2>
        {!!items.length && <small>已选 {items.filter(x => selected.has(x.id)).length} / 可调整 {available.length}</small>}
        {!!available.length && <button className="refresh" onClick={() => set(available, all ? -1 : undefined)}>
          {all ? '撤销本组' : action}
        </button>}
      </div>
      <p>{text}</p>
      {daily && <input aria-label="筛选村民" placeholder="按姓名搜索" value={query} onChange={e=>search(e.target.value)}/>}
      {!items.length && <p>{daily?'没有匹配的已结识村民。':'当前没有施工或升级订单。在游戏里下单后，回到这里刷新。'}</p>}
      <div className="farmProgress">{items.map(item => {
        const target = selected.get(item.id)
        const ready = !item.blocked && item.current !== item.max
        return <div className="farmRow" key={item.id} data-picked={target !== undefined}>
          <div><b>{item.name}</b>　<em>{progressValue(item,item.current)}</em>
            <small className={item.blocked ? 'farmWarn' : ''}>{item.blocked || item.detail}</small>
          </div>
          {!ready ? <small>{item.blocked ? '不可调整' : item.group === 'friend' ? '已满心' : item.group === 'skill' ? '已满级' : item.group === 'building' ? '待过夜' : '已拥有'}</small>
            : item.group==='farmer' ? <input type="number" aria-label={item.name+' · 目标数值'} min={item.current} max={item.max} placeholder={String(item.max)}
                value={target??''} onChange={e=>set([item],e.target.value===''?item.current:Number(e.target.value))}/>
            : item.group === 'skill' || item.group === 'friend' ?
              <select aria-label={item.name + '目标等级'} value={target ?? item.current}
                onChange={e => set([item], Number(e.target.value))}>
                <option value={item.current}>保持当前</option>
                {Array.from({length:item.max-item.current},(_,i) => item.current+i+1).map(n =>
                  <option key={n} value={n}>升至 {progressValue(item,n)}</option>)}
              </select> :
              <button className="secondary" aria-pressed={target !== undefined} aria-label={item.name + ' · ' + item.detail}
                onClick={() => set([item], target !== undefined ? item.current : item.max)}>
                {target !== undefined && <Check size={15}/>}
                {id === 'unlock' ? (target === undefined ? '解锁' : '已选') : progressValue(item,item.max)}
              </button>}
        </div>
      })}</div>
    </section>
  })}</>
}
