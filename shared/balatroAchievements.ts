// Build 17459173. Order is Steam's BAL_01 … BAL_31, independent of locale.
export const achievements = [
  ['ante_up','底注上升！','Ante Up!'], ['ante_upper','底注再上升！','Ante Upper!'],
  ['heads_up','注意','Heads Up'], ['low_stakes','低赌注','Low Stakes'],
  ['mid_stakes','中赌注','Mid Stakes'], ['high_stakes','高赌注','High Stakes'],
  ['card_player','玩牌能手','Card Player'], ['card_discarder','弃牌能手','Card Discarder'],
  ['nest_egg','储备金','Nest Egg'], ['flushed','同花','Flushed'],
  ['speedrunner','速通大神','Speedrunner'], ['roi','投资回报率','ROI'],
  ['shattered','破碎','Shattered'], ['royale','皇家','Royale'], ['retrograde','逆行','Retrograde'],
  ['_10k','1万','10K'], ['_1000k','100万','1,000K'], ['_100000k','1亿','100,000K'],
  ['tiny_hands','小手','Tiny Hands'], ['big_hands','大手','Big Hands'],
  ['you_get_what_you_get','有什么选什么','You Get What You Get'],
  ['rule_bender','规则篡改者','Rule Bender'], ['rule_breaker','规则破坏者','Rule Breaker'],
  ['legendary','传奇','Legendary'], ['astronomy','天文','Astronomy'],
  ['cartomancy','纸牌卜卦','Cartomancy'], ['clairvoyance','未卜先知','Clairvoyance'],
  ['extreme_couponer','优惠券重度使用者','Extreme Couponer'], ['completionist','完美主义者','Completionist'],
  ['completionist_plus','完美主义者+','Completionist+'], ['completionist_plus_plus','完美主义者++','Completionist++'],
] as const

export type AchievementProgress = {
  earned?:string; decks:number; stickers:number; challenges:number; played:number; discarded:number
}
export type AchievementLive = AchievementProgress & {
  phase:'idle'|'running'|'done'|'stopped'|'blocked'|'failed'
  ticket:string; goals:string; reason:string; menu:boolean; wins:number; ante:number; target:string
}
export type AchievementStatus = {slot:number; stamp:string; resume:boolean; progress:AchievementProgress; live?:AchievementLive}

// These profile milestones can be finished again on another save, even when
// the Steam account already has the achievement.
export function missingGoals(p:AchievementProgress, profile=false) {
  return achievements.flatMap((_,i)=>{
    const n=i+1
    const remaining=profile && (n===30 && p.decks<15 || n===31 && p.stickers<150 ||
      n===22 && p.challenges<1 || n===23 && p.challenges<20)
    return p.earned?.[i]==='0'||remaining?[n]:[]
  })
}

export function goalMask(goals:unknown,p:AchievementProgress){
  const allowed=missingGoals(p,true)
  if(!Array.isArray(goals)||!goals.length||goals.length>31||new Set(goals).size!==goals.length||
    goals.some(n=>!allowed.includes(n)))throw Error('stale')
  return achievements.map((_,i)=>goals.includes(i+1)?'1':'0').join('')
}
