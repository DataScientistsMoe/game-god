export type AssistList = Record<string, [string, string]>

export const farmAssists: AssistList = {
  fishing:['自动钓鱼','手动抛竿，咬钩后自动提竿并完成钓鱼条，收鱼和宝箱仍由你确认'],
  animals:['自动照料动物','主农场及畜舍自动抚摸、补饱食和心情，每天只自动抚摸一次'],
  machines:['机器加速','主农场、住宅和农场建筑内已投料的机器缩短到 10 游戏分钟，暂停时钟时需恢复走时'],
  health: ['持续回血','活动时补至生命上限，无法抵挡致命一击'],
  stamina: ['保持体力','劳动后自动补满，保留超出上限的体力'],
  clock: ['暂停时钟','自由活动时暂停自然走时，仍可睡觉过夜'],
  water: ['自动浇水','每秒浇灌主农场露天作物，不处理花盆和温室'],
}
export const hospitalAssists: AssistList = {
  diagnosis:['一次确诊','下一次实际诊断将确定度补到 100%'],
  cure:['必定治愈','标准治疗结算时转为治愈，候诊期间仍需照护'],
  maintenance:['保持机器耐久','定期清除运营中房间内设备的磨损'],
  upgrade:['开工即升级','仍需许可和费用，勤杂工开始升级即完成本级'],
  energy: ['员工精力','定期补满在职员工的精力'],
  morale: ['员工幸福感','维持在职员工幸福感，保留薪酬和岗位'],
  health: ['患者健康','补充在院患者生命，跳过濒死和离院患者'],
  mood: ['患者幸福感','定期改善在院患者的心情'],
  hygiene: ['保持卫生','定期补满员工和患者的个人卫生值'],
  meals: ['免饥渴','为员工和患者消除饥饿与口渴'],
  toilet: ['免如厕','为员工和患者清除如厕需求'],
}

export function assistPlan(options: AssistList, current?: string[], target?: string[]) {
  const changes: {id:string; name:string; on:boolean}[] = []
  if (target === undefined) return {changes, error:''}
  if (!Array.isArray(current) || !Array.isArray(target) || new Set(target).size !== target.length ||
    [...current,...target].some(id=>typeof id !== 'string' || !Object.hasOwn(options,id)))
    return {changes, error:'局内辅助选项无效，请更新模组并刷新。'}
  for (const [id,[name]] of Object.entries(options)) {
    const on = target.includes(id)
    if (on !== current.includes(id)) changes.push({id,name,on})
  }
  return {changes,error:''}
}

export function toggleAssist(current: string[], target: string[] | undefined, id: string) {
  const list = new Set(target ?? current)
  if (list.has(id)) list.delete(id)
  else list.add(id)
  return list.size === current.length && current.every(k=>list.has(k)) ? undefined : [...list]
}
