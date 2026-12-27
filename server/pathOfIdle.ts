import { join } from 'node:path'
import { runeSupply } from '../shared/progress'
import { scan } from './steam'
import type { Adapter } from './adapter'
import type { Row } from '../shared/model'
import { EditorRequestError, JsonEditor } from './jsonEditor'

export function pathOfIdle(builds: string): Adapter {
  const editor = new JsonEditor(join(builds, 'PathOfIdle'), '启动放置之路模组版.command')
  return {
    id: '4243990',
    title: '放置之路：古神复苏',
    name: 'Path of Idle: Old Gods Rising',
    trainer: {
      version: '2.7.1',
      categories: [
        {
          id: 'play',
          title: '玩法倍率',
          description: '调整速度、掉率、伤害和经验',
          scales: [
            {
              id: 'speed',
              title: '游戏速度',
              detail: '调整游戏整体运行速度',
              icon: 'speed',
              min: 0.5,
              max: 4,
              steps: [0.5, 1, 2, 3, 4],
            },
            {
              id: 'drop',
              title: '敌人掉率',
              detail: '调整敌人战利品掉落概率',
              icon: 'loot',
              min: 0.1,
              max: 10,
            },
            {
              id: 'damage',
              title: '己方伤害',
              detail: '调整冒险中己方的伤害加成',
              icon: 'damage',
              min: 0.1,
              max: 10,
            },
            {
              id: 'xp',
              title: '击杀经验',
              detail: '调整击败敌人和首领获得的经验',
              icon: 'xp',
              min: 0.1,
              max: 10,
            },
          ],
        },
        { id: 'progress', layout: 'progress', title: '进度解锁', description: '调整征程、探索和神塔，完成异界与终焉，升级城镇建筑。' },
        { id: 'currency', title: '货币', description: '设置金币、血液和白骨数量，或补到游戏上限。' },
        {
          id: 'inventory',
          layout: 'items',
          gearLink: 'gear',
          title: '背包',
          description: '查看背包中的资源、符文和奇物，调整堆叠数量。',
        },
        {
          id: 'items',
          layout: 'items',
          gearLink: 'equipment',
          title: '物品库',
          description: '按名称或 ID 查找物品并加入背包。',
        },
        { id: 'gear', layout: 'equipment', title: '已有装备', description: '调整装备等级、锻造和稀有词条。' },
        {
          id: 'equipment',
          layout: 'equipment',
          title: '装备库',
          description: '选择装备模板、等级和品级，生成装备。',
        },
        {
          id: 'heroes',
          layout: 'heroes',
          title: '角色与天赋',
          description: '调整角色经验、天赋点、技能、属性与品级。',
        },
        {
          id: 'perfect',
          layout: 'perfect',
          title: '完美佣兵',
          description: '随进度优化已有流派，补齐三至五人阵容。',
        },
        { id: 'lord', title: '崇拜者与魔偶', description: '一键升级所有魔偶、指定等级或分配属性点。' },
      ],
    },
    status: () => editor.status(),
    launch: () => editor.launch(),
    validate({ action, values: fields }, selected, snapshot) {
      if (action === 'progress.apply') {
        const view = selected.progress
        if (!view || Object.values(fields).some(v => !/^(0|[1-9]\d{0,4})$/.test(v)) ||
            +fields.chapters > view.names.length || +fields.stages > view.stageCap || +fields.lord > view.lordCap ||
            view.houses.some(h => +fields['h'+h.id] > 2)) throw Error('解锁目标无效，请刷新。')
        if (fields.outlandRunes && fields.outlandRunes !== '0' &&
            !runeSupply(view.runeSlots ?? [], +fields.outlandRunes, +fields.outlands > 0).valid)
          throw Error('异界符文目标无效或已备齐，请刷新。')
        for (const g of view.adventures ?? []) {
          const value = Number(fields[g.key])
          if (value === 0) continue
          const clear = g.key === 'outlands' || g.key === 'doom'
          if (g.block || !Number.isInteger(value) || value < 1 || value > g.max ||
              Math.max(view.chapters, +fields.chapters) < g.chapter ||
              (clear ? g.complete || value !== g.max : value === g.current))
            throw Error(g.name + ' · ' + (g.block || '请检查目标与章节前置。'))
        }
      }
      const parent =
        action === 'hero.talent' ? snapshot.rows?.find((r) => r.id === selected.id.split('/')[0]) : selected
      if (parent?.busy) throw Error('该角色正在冒险，请先返回城镇。')
      const operation = selected.actions.find((a) => a.id === action)!
      for (const f of operation.fields) {
        validateRange(action, f.id, f.label, fields[f.id], selected)
        if (action === 'lord.jobs' && (!/^[1-9]\d{0,2}$/.test(fields[f.id]) ||
            +fields[f.id] < (f.min ?? 1) || +fields[f.id] > (f.max ?? 100)))
          throw Error(f.label + '的魔偶目标等级无效。')
        if (action === 'hero.talent' && Number(fields[f.id]) < (f.min ?? 0))
          throw Error('不能低于启发专精的基础等级。')
      }
      if (action === 'lord.attributes') {
        const budget = Number(selected.detail.match(/属性点上限 (\d+)$/)?.[1])
        if (Object.values(fields).reduce((sum, value) => sum + Number(value), 0) > budget)
          throw Error(`三个属性的总和不能超过当前可用的 ${budget} 点。`)
      }
    },
    // A promotion or level-up can change the stats the user left untouched.
    rebase(change, snapshot, result) {
      if (change.action === 'hero.attributes') {
        const initial = snapshot?.rows?.find((row) => row.id === change.row)
        const current = result.rows?.find((row) => row.id === change.row)
        const defaults = initial?.actions.find((action) => action.id === change.action)?.fields ?? []
        const fields = current?.actions.find((action) => action.id === change.action)?.fields ?? []
        const values = { ...change.values }
        for (const field of fields) {
          const before = defaults.find((item) => item.id === field.id)?.defaultValue
          if (Number(values[field.id]) === Number(before)) values[field.id] = field.defaultValue
        }
        change = { ...change, values }
      }

      return change
    },
    checkResult(change, next) {
      if (change.action === 'hero.quality') {
        if (next.message.includes('未达到目标')) throw Error(next.message)
        const actual = next.message.match(/^当前品级 (\d+)。/)?.[1]
        if (actual === undefined) throw new EditorRequestError('无法确认实际品级，请刷新核对。', true)
        if (Number(actual) !== Number(change.values.quality)) throw Error(next.message + '未达到目标品级。')
      }
      if (change.action === 'hero.talent') {
        const actual = next.message.match(/^天赋实际等级：(\d+)。/)?.[1]
        if (actual === undefined) throw new EditorRequestError('无法确认实际天赋等级，请刷新核对。', true)
        if (Number(actual) !== Number(change.values.level)) throw Error(next.message + '未达到目标等级。')
      }
    },
    async request(category, edit) {
      if (category === 'progress' || edit?.action === 'perfect.optimize' || edit?.action === 'lord.jobs') {
        let flags = 0
        const game = scan((id, _, f) => { if (id === '4243990') flags = f }).get('4243990')
        if (game?.build !== '27492202' || flags !== 4)
          throw Error('游戏更新中或版本未验证，此操作仅支持 Build 27492202。')
      }
      return editor.request(category, edit)
    },
  }
}

const integerRanges: Record<string, [number, number]> = {
  'add/count': [1, 2147483647],
  'item.add/count': [1, 100000],
  'stack/count': [0, 100000],
  'gear.create/level': [1, 9999],
  'gear.level/level': [1, 9999],
  'hero.exp/count': [1, 1000000],
  'hero.points/count': [1, 1000],
  'hero.quality/quality': [1, 5],
  'hero.talent/level': [0, 2147483647],
  'lord.exp/count': [1, 1000000],
}

function validateRange(action: string, field: string, label: string, value: string, row: Row) {
  let range = integerRanges[action + '/' + field]
  if (action === 'set') {
    const cap = row.detail.match(/^上限 ([\d,]+)$/)?.[1]
    range = [0, cap ? Number(cap.replaceAll(',', '')) : 2147483647]
  }
  if (action === 'gear.affix') range = [1, Number(row.detail.match(/等级上限 (\d+)$/)?.[1] ?? 2147483647)]
  if (action === 'lord.attributes') range = [0, 100000]
  if (action === 'hero.name') {
    const name = value.trim()
    if (!name.length || name.length > 32 || /\p{Cc}/u.test(name))
      throw Error('请填写 1–32 个可显示字符的角色名。')
  }
  if (range) {
    const [min, max] = range
    if (!/^[+-]?\d+$/.test(value.trim()) || Number(value) < min || Number(value) > max)
      throw Error(`${label}须为 ${min} 到 ${max} 之间的整数。`)
  }
  if (field === 'multiplier' || action === 'hero.attributes') {
    const [min, max] = field === 'multiplier' ? [0.1, 10] : [0, 100000]
    const number = Number(value)
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()) || number < min || number > max)
      throw Error(`${label}须为 ${min} 到 ${max} 之间的数值。`)
  }
}
