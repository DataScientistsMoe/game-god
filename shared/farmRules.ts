import { assistPlan, farmAssists } from './assists'
import type { FarmAdvance, FarmDraft, FarmMilestone, FarmSnapshot, Order, Product, Season } from './farm'

const seasons: Record<Season, string> = { spring: '春', summer: '夏', fall: '秋', winter: '冬' }
const next: Record<Season, Season> = { spring: 'summer', summer: 'fall', fall: 'winter', winter: 'spring' }
const qualities = new Map([[0, '普通'], [1, '银星'], [2, '金星'], [4, '铱星']])
const skills = new Map([['farming', '农耕'], ['mining', '采矿'], ['fishing', '钓鱼'], ['foraging', '采集'], ['combat', '战斗']])
export const qualityLabel = (quality: number) => qualities.get(quality) ?? String(quality)
export const seasonLabel = (season: string) => seasons[season as Season] ?? season
export const skillLabel = (skill: string) => skills.get(skill.toLowerCase()) ?? skill

export interface FarmLine {
  order: Order
  product?: Product
  owned: number
  delta: number
  merge: number
  slots: number
  error: string
}

export function progressValue(item: FarmMilestone, value: number) {
  if (item.group === 'action') return !value?'未选':item.max===1?'已选':String(value)
  if (item.group === 'stack' || item.group === 'farmer') return String(value)
  if (item.group === 'friend') return value+' 心'
  if (item.group === 'weather') return value?'明日预报':'未选'
  if (item.group === 'warp') return value?item.name:'当前地点'
  if (item.group === 'skill') return value + ' 级'
  if (item.group === 'building') return value ? '剩 ' + value + ' 晚' : '立即完工'
  return value ? '已解锁' : '未解锁'
}

function progressPlan(state: FarmSnapshot, changes: FarmAdvance[] = []) {
  const pool = new Map(state.progress?.map(x => [x.id,x]))
  const rows: { item: FarmMilestone; target: number }[] = []
  let error = ''
  if (!Array.isArray(changes) || changes.length > 64) error = '每批最多调整 64 项进度。'
  else for (const change of changes) {
    const item = pool.get(change?.id)
    if (!item || item.blocked || !Number.isInteger(change.target) ||
      (item.group==='action'||item.group==='stack'
        ? change.target<1 || change.target>item.max || change.target===item.current
        : item.group === 'farmer' || item.group === 'skill' || item.group === 'friend'
        ? change.target <= item.current || change.target > item.max
        : change.target !== item.max || item.current === item.max)) {
      error = item?.blocked || '进度项重复、已达成或目标无效，请刷新后重选。'
      break
    }
    pool.delete(change.id)
    rows.push({item,target:change.target})
  }
  if (rows.filter(r=>r.item.group==='weather').length>1) error='只能选择一种明日天气。'
  return {rows,error}
}

// Only the running game knows which stacks are compatible. Count all same-quality
// items toward a target, but use room reported by the bridge for merging.
export function farmOptions(state: FarmSnapshot) {
  return Object.fromEntries(Object.entries(farmAssists).filter(([id])=>state.workshopTools || ['health','stamina','water','clock'].includes(id) ||
    (state.farmTools && ['fishing','animals','machines'].includes(id))))
}

export function preview(state: FarmSnapshot, draft: FarmDraft) {
  const free = state.capacity - state.slots.length
  const seen = new Set<string>()
  const money = draft.money ?? state.money
  let error = ''
  if (draft.orders.length > 36) error = '每次最多调整 36 种物品和品质组合。'
  else if (draft.money !== undefined && (!Number.isInteger(draft.money) || money < 0 || money > 99999999))
    error = '金币目标须为 0 到 99,999,999 之间的整数。'
  else if ([draft.heal, draft.energy].some(v => v !== undefined && typeof v !== 'boolean'))
    error = '恢复选项无效，请重新选择。'

  let slots = 0, delta = 0
  const lines: FarmLine[] = draft.orders.map(order => {
    const { id, quality, count, mode } = order
    const key = JSON.stringify([id, quality])
    const product = state.catalog.find(p => p.id === id)
    const stacks = state.slots.filter(s => s.id === id && s.quality === quality)
    const owned = stacks.reduce((sum, s) => sum + s.count, 0)
    const line = { order, product, owned, delta: 0, merge: 0, slots: 0, error: '' }
    if (!product) line.error = '当前版本未提供该物品，请移除或选择替代品。'
    else if (seen.has(key)) line.error = '同物品、同品质只保留一项，请合并数量。'
    else if (!qualities.has(quality) || (quality !== 0 && !product.quality)) line.error = '该物品不支持所选品质。'
    else if (mode !== 'target' && mode !== 'add') line.error = '请选择增加或补至。'
    else if (!Number.isInteger(count) || count < 1 || count > 9999) line.error = '数量须为 1 到 9,999 之间的整数。'
    else {
      line.delta = mode === 'target' ? Math.max(0, count - owned) : count
      line.merge = Math.min(line.delta, stacks.reduce((sum, s) => sum + s.room, 0))
      line.slots = Math.ceil((line.delta - line.merge) / product.maxStack)
      slots += line.slots
      delta += line.delta
      if (slots > free && line.slots > 0) line.error = '背包还缺 ' + (slots - free) + ' 格，可减少数量或先整理背包。'
    }
    seen.add(key)
    return line
  })
  const invalid = lines.find(l => l.error)
  if (invalid && !error) error = (invalid.product?.name ?? invalid.order.id) + ' · ' + invalid.error
  const progress = progressPlan(state,draft.progress)
  error ||= progress.error
  if (progress.rows.some(r=>r.item.group==='warp') &&
    (progress.rows.length!==1 || draft.orders.length || draft.heal || draft.energy ||
     draft.money!==undefined || draft.assists!==undefined)) error ||= '瞬移请单独提交，先应用或撤销其他草稿。'
  if(progress.rows.some(r=>r.item.group==='action'||r.item.group==='stack') &&
    (progress.rows.length!==1 || draft.orders.length || draft.heal || draft.energy ||
    draft.money!==undefined || draft.assists!==undefined)) error ||= '快捷操作需单独提交。'
  const assists = assistPlan(farmOptions(state), state.assists, draft.assists)
  error ||= assists.error
  const changed = assists.changes.length > 0 || progress.rows.length > 0 || delta > 0 || money !== state.money ||
    (draft.heal === true && state.health < state.maxHealth) || (draft.energy === true && state.stamina < state.maxStamina)
  return { assists:assists.changes, lines, error, free, slots, delta, money, changed, progress: progress.rows }
}

export interface KitItem {
  order: Order
  note: string
  alternative: string
}
export interface FarmKit {
  id: string
  title: string
  stage: string
  reason: string
  tradeoff: string
  advice: string[]
  items: KitItem[]
}
function supply(id: number | string, count: number, note: string, alternative: string): KitItem {
  return { order: { id: '(O)' + id, quality: 0, count, mode: 'target' }, note, alternative }
}

// Days to first harvest (without speed bonuses), checked against 1.6.15 Data/Crops.
type Seed = [id: number | string, days: number, count: number, purpose: string]
const crops: Record<Season, Seed[]> = {
  spring: [[472, 4, 30, '早收回款'], [475, 6, 12, '有机会额外收获'], [474, 12, 9, '留出整块 3×3 田地']],
  summer: [[481, 13, 12, '多次采收'], [482, 5, 8, '快速结果'], [479, 12, 9, '集中收获'], [483, 4, 10, '可跨季留田']],
  fall: [[493, 7, 12, '连续结果'], [490, 13, 9, '集中收获'], [491, 4, 8, '短周期补种']],
  winter: [['PowdermelonSeeds', 7, 9, '冬季耕种'], [498, 7, 10, '随机收获冬季采集物']],
}
const level = (s: FarmSnapshot, name: string) => s.skills.find(k => skillLabel(k.name) === name)?.level ?? 0
const carries = (s: FarmSnapshot, tool: RegExp) => s.slots.some(slot => slot.id.startsWith('(T)') && tool.test(slot.id))

export function hints(s: FarmSnapshot) {
  const farm = level(s, '农耕'), mine = level(s, '采矿'), fish = level(s, '钓鱼')
  return [
    '农耕 · ' + (farm < 2 ? '先种浇得完的小块田，2 级可制作洒水器。' :
      farm < 6 ? '优先覆盖常种地块，6 级可制作优质洒水器。' : '优质洒水器能浇周围 8 格，播种当天记得补水。'),
    '采矿 · ' + (mine < 2 ? '先升级镐子，2 级可用 99 块石头制作楼梯。' : '带上镐子和备用楼梯，遇到难走的矿层可以节省时间。'),
    '钓鱼 · ' + (fish < 2 ? '先练抛竿，2 级可买玻璃纤维棒挂饵。' :
      fish < 6 ? '玻璃纤维棒可挂饵，6 级可买铱金鱼竿加装浮标。' : '用铱金鱼竿同时装饵和浮标，难钓的鱼优先用陷阱浮标。'),
    '采集 · ' + (level(s, '采集') < 1 ? '先采集野果、砍树，1 级可制作工作小食。' : '保留橡子、枫树种子和松果，出门前可制作工作小食。'),
    '战斗 · ' + (level(s, '战斗') < 5 ? '先在浅层练习，带回血食物，留好返程时间。' : '按武器的攻击范围安排走位，深入矿洞前检查生命和补给。'),
  ]
}

function planting(s: FarmSnapshot, tip: string): FarmKit {
  const left = 28 - s.day
  // Wheat survives from summer to fall. Other selected crops must mature by day 28.
  const ready = crops[s.season].filter(([id, days]) => days <= left || (id === 483 && s.season === 'summer'))
  const season = ready.length ? s.season : next[s.season]
  const reserve = season !== s.season
  const selected = reserve ? crops[season] : ready
  const backup = selected.map(([id]) => s.catalog.find(p => p.id === '(O)' + id)?.name)
  return {
    id: 'farm', title: '当季耕种',
    stage: reserve ? '季末备种 · ' + seasons[season] + '季再种' : seasons[season] + '季 · 第 ' + s.day + ' 天',
    reason: reserve ? '按普通生长速度，本季方案已来不及成熟。这里只备下季种子，请等换季后播种。' :
      '从今天起每天浇水，按首次收获时间筛选露天作物。只补随身背包里的种子。',
    tradeoff: '未计加速效果、温室和已播种的田地。地少时先选一两种。',
    advice: [tip, carries(s, /Hoe/) && carries(s, /WateringCan/) ? '已带锄头和喷壶，开垦后当天浇水。' : '先检查锄头和喷壶是否在背包内。'],
    items: selected.map(([id, days, count, purpose], i) => {
      const date = (reserve ? 1 : s.day) + days
      const harvest = date > 28 ? '秋 ' + (date - 28) : seasons[season] + ' ' + date
      const other = backup.find((v, j) => v && j !== i)
      return supply(id, count, purpose + ' · ' + (reserve ? '首日种，' : '') + harvest + ' 日可收',
        other ? '可换' + other : '可等下季再种')
    }),
  }
}

function mining(s: FarmSnapshot, tip: string): FarmKit {
  const deep = level(s, '采矿') >= 3
  const locked = s.year === 1 && s.season === 'spring' && s.day < 5
  return {
    id: 'mine', title: '矿洞远征', stage: locked ? '先备物资 · 春 5 日再出发' : deep ? '连续下层' : '初探矿洞',
    reason: '先吃矿工特供提升采矿与磁力，矿石集中时用炸弹开路。生命低时优先使用药水。',
    tradeoff: '炸弹会伤到自己，放置后及时退开。请给矿石和战利品留空格。',
    advice: [tip, carries(s, /Pickaxe/) ? '已带镐子，出发前再检查武器。' : '背包没找到镐子，建议先取回，再带武器出发。'],
    items: [
      supply(243, 2, '开矿前吃，提升采矿与磁力', '沙拉可补体力，没有采矿加成'),
      supply(deep ? 287 : 286, deep ? 10 : 5, '快速清理成片岩石', '空位少时只带镐子'),
      supply(773, deep ? 3 : 1, '紧急恢复生命', '可用奶酪少量多次恢复'),
      supply(688, 1, '留作返程，使用后消耗', '可提前乘矿井电梯回入口'),
    ],
  }
}

function fishing(s: FarmSnapshot, tip: string, plannedRod?: string): FarmKit {
  const rod = plannedRod && s.catalog.find(p => p.id === plannedRod && p.source === '鱼竿')
  const tackle = rod ? rod.id === '(T)IridiumRod' : carries(s, /IridiumRod/)
  const bait = tackle || (rod ? rod.id === '(T)FiberglassRod' : carries(s, /FiberglassRod/))
  const ready = !!rod || carries(s, /BambooPole|TrainingRod/) || bait
  const items = [supply(242, 2, '出发前吃，临时提升钓鱼等级', '可换鳟鱼汤，提升较少')]
  if (rod) items.unshift({
    order: { id: rod.id, quality: 0, count: 1, mode: 'target' },
    note: '自选鱼竿 · 只补缺，不替换旧竿',
    alternative: '也可改用背包已有的鱼竿',
  })
  if (bait) items.push(supply(685, 50, '缩短等待咬钩的时间', '可换高级鱼饵，兼顾钓鱼条长度'))
  if (tackle) items.push(supply(694, 1, '降低脱钩时的进度损失', '可换软木塞浮标，增加钓鱼条长度'))
  items.push(supply(196, 4, '长时间垂钓补充体力', '可换工作小食'))
  return {
    id: 'fish', title: '钓鱼出行', stage: tackle ? '鱼饵与浮标' : bait ? '挂饵练习' : '入门补给',
    reason: tackle ? '铱金鱼竿可同时装鱼饵和陷阱浮标，方便对付移动快的鱼。' :
      bait ? '玻璃纤维棒可挂饵，备鱼饵和补给，暂不占格带浮标。' :
        ready ? '当前鱼竿不能挂饵，先用料理提高钓鱼容错。' : '背包未找到鱼竿，先备料理，取回鱼竿后刷新搭配。',
    tradeoff: '食物增益会替换之前的食物增益。只统计背包，已装在竿上的配件不计入备用量。',
    advice: [tip, ready ? '请给鱼获留格，切换鱼竿后重新读取背包。' : '也可在物品库的钓具中单独添加一根鱼竿，原工具仍保留。'],
    items,
  }
}

// Only suggest a better rod when it is actually present in this catalog.
// A rod in the backpack or a manual selection always takes priority.
export function rodUpgrade(s: FarmSnapshot, draft: FarmDraft) {
  const rank = level(s,'钓鱼')
  const id = rank >= 6 ? '(T)IridiumRod' : rank >= 2 ? '(T)FiberglassRod' : ''
  if (!id || carries(s,/IridiumRod/) || (rank < 6 && carries(s,/FiberglassRod/)) ||
      draft.orders.some(o=>s.catalog.some(p=>p.id===o.id && p.source==='鱼竿'))) return
  const rod = s.catalog.find(p=>p.id===id && p.source==='鱼竿')
  if (!rod) return
  const extras = fishing(s,'',id).items.map(i=>i.order).filter(o=>
    !draft.orders.some(d=>d.id===o.id && d.quality===o.quality) &&
    preview(s,{orders:[o]}).lines[0]?.delta>0)
  if (!extras.some(o=>o.id===id)) return
  const next = {...draft,orders:[...draft.orders,...extras]}
  return {rod,next,error:preview(s,next).error}
}

export function kits(state: FarmSnapshot, plannedRod?: string): FarmKit[] {
  const tips = hints(state)
  return [planting(state, tips[0]), mining(state, tips[1]), fishing(state, tips[2], plannedRod)]
}
