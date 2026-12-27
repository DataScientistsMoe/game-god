import { toggleAssist, type AssistList } from '../shared/assists'
import './assists.css'

export function Assists({options, current, target, disabled, change, note}: {
  options: AssistList; current?: string[]; target?: string[]; disabled?: boolean
  change: (next?: string[])=>void; note: string
}) {
  if (!current) return <p>更新到 1.3.0 模组后可使用局内辅助。</p>
  const next = target ?? current
  return <div className="sessionAssists">
    <div className="assistHead"><h2>局内辅助</h2><small>已开启 {current.length} 项</small>
      <button className="refresh" disabled={disabled || !next.length}
        onClick={()=>change(current.length ? [] : undefined)}>全部关闭</button>
    </div>
    <small>{note} 关闭后停止补充，已产生的效果会保留。</small>
    <div className="assistGrid">
      {Object.entries(options).map(([id,[name,desc]])=>{
        const active=current.includes(id), on=next.includes(id)
        return <button type="button" key={id} aria-pressed={on} disabled={disabled}
          onClick={()=>change(toggleAssist(current,target,id))}>
          <span><b>{name}</b><em>{active===on ? on?'已开启':'已关闭' : on?'待开启':'待关闭'}</em></span>
          <small>{desc}</small>
        </button>
      })}
    </div>
  </div>
}
