import { join } from 'node:path'
import type { Adapter } from './adapter'
import { JsonEditor } from './jsonEditor'

export function pathOfIdle(builds: string): Adapter {
  const editor = new JsonEditor(join(builds, 'PathOfIdle'), '启动放置之路模组版.command')
  return {
    id: '4243990',
    title: '放置之路：古神复苏',
    name: 'Path of Idle: Old Gods Rising',
    trainer: {
      version: '2.1.0',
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
        { id: 'currency', title: '货币', description: '设置金币、血液和白骨数量，或补到游戏上限。' },
        { id: 'inventory', title: '背包', description: '查看背包中的资源、符文和奇物，调整堆叠数量。' },
        { id: 'items', title: '物品库', description: '按名称或 ID 查找物品并加入背包。' },
        { id: 'gear', title: '已有装备', description: '调整装备等级、锻造和稀有词条。' },
        { id: 'equipment', title: '装备库', description: '选择装备模板、等级和品级，生成装备。' },
        { id: 'heroes', title: '角色与天赋', description: '调整角色经验、天赋点、技能、属性与品级。' },
        { id: 'lord', title: '崇拜者与魔偶', description: '增加崇拜者经验，升级魔偶或分配属性点。' },
      ],
    },
    status: () => editor.status(),
    launch: () => editor.launch(),
    request: (category, edit) => editor.request(category, edit),
  }
}
