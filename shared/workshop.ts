import type {AchievementStatus} from "./balatroAchievements"
export type Pair = [string,string]
export type Values = Record<string,number>
export type Feature = {
  key:string; title:Pair; kind:'toggle'|'once'|'number'|'rate'
  max:number; initial:number; tip?:Pair
}
export type Section = {title:Pair; fields:Feature[]}
export type Kit = {name:Pair; description:Pair; edits:Values}
export type Workshop = {
  plan?:boolean; id:string; build:string; folder:string; name:Pair; start:Pair
  kits:Kit[]; groups:Section[]
}
export type BalatroProfiles = {
  current?: number
  slots: { slot: number; status: 'disabled' | 'unmarked' | 'empty' | 'unknown' }[]
}
export type Session = {
  slots?:Record<string,string>; target?:number; key:string; online:boolean; ready:boolean; active:Values; stats:Values
  launchable:boolean; reason?:string; launchBlock?:'running'|'steam'; saved?:Values; lastBackup?:string; balatroProfiles?:BalatroProfiles
  achievements?:AchievementStatus; collection?:BalatroSession; appliedLive?:boolean
}
export type BalatroSession = {
  key:string; profile:number; practice:boolean; ticket:string
  phase:'idle'|'working'|'done'|'failed'|'stale'
  completed:number; total:number; category:string; loadoutTicket:string
  stakes?:{gold:number;total:number}
  table?:BalatroTable
}
export const specialDecks=['hearts','rainbow','soul','relay','wild','glass','tiny','gold'] as const
export type SpecialDeck=typeof specialDecks[number]
export type BalatroTable={revision:number;hand:number;deck:number;gold:number;jokers:number;effect:string;goldRun:boolean}
export function specialAvailable(table:BalatroTable,key:SpecialDeck){
  if(key==='gold')return table.gold<table.jokers
  if(!table.hand)return false
  if(key==='relay')return table.goldRun&&table.gold<table.jokers
  if(key==='tiny')return table.deck>20
  return table.hand>=(key==='wild'?5:key==='glass'?2:1)
}
const flag=(key:string,zh:string,en:string,once=false,tip?:Pair):Feature=>({key,title:[zh,en],kind:once?'once':'toggle',max:1,initial:1,tip})
const num=(key:string,zh:string,en:string,max:number,initial:number,rate=false,tip?:Pair):Feature=>({key,title:[zh,en],kind:rate?'rate':'number',max,initial,tip})
const group=(a:string,b:string,...fields:Feature[]):Section=>({title:[a,b],fields})
const kit=(a:string,b:string,c:string,d:string,edits:Values):Kit=>({name:[a,b],description:[c,d],edits})
export const balatroPracticeCategories = [
  {key:'decks', title:['牌组','Decks'], tip:['开放开局可选牌组。','Open starting deck choices.']},
  {key:'stakes', title:['赌注','Stakes'], tip:['按牌组逐级开放，跳过已开放的等级。','Advance each deck in order, skipping available stakes.']},
  {key:'jokers', title:['小丑牌','Jokers'], tip:['开放小丑牌图鉴及牌池。','Open the Joker collection and pool.']},
  {key:'tarot', title:['塔罗牌与星球牌','Tarot & Planet cards'], tip:['补齐这两类消耗牌的图鉴。','Complete the collection for both consumable types.']},
  {key:'spectral', title:['幻灵牌','Spectral cards'], tip:['补齐幻灵牌图鉴。','Complete the Spectral card collection.']},
  {key:'vouchers', title:['优惠券','Vouchers'], tip:['开放优惠券图鉴及牌池。','Open the Voucher collection and pool.']},
  {key:'extras', title:['卡包与其他图鉴','Packs & other collection entries'], tip:['补齐卡包、版本、强化、蜡封、标签和盲注。','Complete packs, editions, enhancements, seals, tags and blinds.']},
] satisfies {key:string; title:Pair; tip:Pair}[]
export function collectionQueue(selection:unknown):string[] {
  const order=balatroPracticeCategories.map(category=>category.key)
  if(selection==='all')return order
  if(typeof selection!=='string')throw Error('invalid')
  const requested=selection.split(',')
  const queue=order.filter(key=>requested.includes(key))
  if(!queue.length||queue.length!==requested.length)throw Error('invalid')
  return queue
}
const hades:Workshop={
 id:'1145360',plan:true,build:'10929685',folder:'Hades',name:['哈迪斯','Hades'],
 start:['退出游戏，保存启动方案，再启动模组版。只载入打算修改的槽位。进房时生效，重开前可清空。','Quit first. Save the loadout and launch with mods. Load only the intended slot. Effects apply on room entry. Clear before relaunching.'],
 kits:[
  kit('雷霆连击','Storm flurry','双拳或弩炮 · 宙斯普攻、暴击特攻与反弹冲刺。','Fists or rail · Lightning on attack, critical special and deflecting dash.',{storm:1,damage:2}),
  kit('猎神破甲','Hunter strike','弓或剑 · 普攻暴击、特攻虚弱、潮汐击退。','Bow or blade · Critical attack, Weak special and knockback dash.',{hunt:1,damage:3}),
  kit('初见冥界','First escape','保命、金币和温和增伤，保留自己选祝福的乐趣。','Stay safe and fund shops while choosing your own boons.',{health:1,gold:1500,damage:2}),
 ],
 groups:[
 group('逃脱与祝福','Escape & boons',
 flag('refund','消费返还','Refund purchases'),flag('heal','进战斗房回血','Heal on chamber entry'),flag('health','免受伤害','Prevent damage'),flag('kill','快速击杀','Fast kills'),num('damage','伤害倍率','Damage multiplier',50,2,true),num('gold','每房金币保底','Gold floor per room',99999,2500,true),
 flag('storm','雷霆连击','Storm flurry',false,['只填空祝福位，保留原有选择。','Fills empty boon slots only.']),flag('hunt','猎神破甲','Hunter strike',false,['与雷霆连击二选一。','Choose a single boon build.'])),
 group('资源补足','Stock up',...([['MetaPoints','黑暗','Darkness'],['LockKeys','冥府钥匙','Chthonic keys'],['Gems','宝石','Gemstones'],['GiftPoints','蜜露','Nectar'],['SuperGiftPoints','仙酒','Ambrosia'],['SuperLockKeys','泰坦之血','Titan blood'],['SuperGems','钻石','Diamonds']] as const).map(([key,z,e])=>num(key,z,e,999999,key==='MetaPoints'?30000:500))),
 group('进度解锁','Progress',flag('weapons','六件武器','All six arms',true),flag('aspects','武器形态满级','Max weapon aspects',true),flag('mirror','夜之圣镜与双面天赋','Max both mirror paths',true))]}
const terraria:Workshop={
 id:'105600',build:'27049944',folder:'Terraria',name:['泰拉瑞亚','Terraria'],
 start:['用本地角色进入本地单人世界，云端角色和世界不可用。套装送入背包空格，穿戴由你决定。','Use a local player and world in single player. Cloud saves are excluded. Kits go into empty slots. Equip them yourself.'],
 kits:[
 kit('地下勘探','Cave survey','标记宝藏和陷阱，加快采矿，自动吸取掉落。','Reveal treasure and traps, mine faster and attract drops.',{scout:1,mine:1,magnet:1,light:1}),
 kit('天顶战士','Zenith warrior','日耀套装、天顶剑与近战强化。','Solar armor, Zenith and melee damage.',{solar:1,melee:3,health:1}),
 kit('星云法师','Nebula mage','星云套装、终极棱镜与持续魔力。','Nebula armor, Last Prism and sustained mana.',{nebula:1,magic:3,mana:1}),
 kit('星旋射手','Vortex ranger','星旋套装、幻影弓与月亮箭。','Vortex armor, Phantasm and Luminite arrows.',{vortex:1,ranged:3,items:1}),
 kit('星尘召唤','Stardust summoner','星尘套装、星尘龙与召唤强化。','Stardust armor, Dragon staff and summon damage.',{stardust:1,summon:3}),
 ],
 groups:[
 group('战斗与探索','Combat & exploration',flag('health','保持生命','Keep health full'),flag('mana','保持魔力','Keep mana full'),flag('air','水下呼吸','Water breathing'),flag('fast','高速移动','Fast movement'),flag('jump','高跳与飞行续航','High jump & flight'),flag('ghost','穿墙移动','Phase movement',false,['方向键移动。请在空地关闭。','Move with direction keys. Disable in open space.']),flag('items','补足可堆叠物品','Refill stacks',false,['仅补背包中的现有堆叠，跳过钱币。','Existing backpack stacks only, excluding coins.']),flag('light','洞穴照明','Cave light'),flag('safe','免疫摔伤与熔岩','Fall & lava protection'),
 flag('scout','宝藏、陷阱与生物感知','Treasure, traps & creatures'),flag('mine','快速挖矿','Faster mining'),flag('magnet','扩大拾取范围','Treasure magnet'),flag('steady','自动连用与免击退','Auto reuse & knockback immunity')),
 group('伤害倍率','Damage',num('melee','近战','Melee',100,3,true),num('magic','魔法','Magic',100,3,true),num('ranged','远程','Ranged',100,3,true),num('summon','召唤','Summoning',100,3,true)),
 group('装备与物品','Equipment & items',flag('solar','日耀战士包','Solar kit',true),flag('nebula','星云法师包','Nebula kit',true),flag('vortex','星旋射手包','Vortex kit',true),flag('stardust','星尘召唤包','Stardust kit',true),num('item','物品编号','Item ID',6000,9),num('count','追加数量','Quantity to add',9999,1)),
 group('进度解锁','Progress',flag('max','生命 500 · 魔力 200','500 health · 200 mana',true),flag('boost','永久增益','Permanent upgrades',true),flag('journey','旅行模式全物品研究','Research all Journey items',true,['仅限旅行人物。不会替你击杀首领。','Journey characters only. No boss kills.']))]}
const news:Workshop={
 id:'1649950',build:'26082946',folder:'NewsTower',name:['新闻大厦','News Tower'],
 start:['启动模组版进入报社，先存盘。培训按员工已学技能提升。','Launch with mods, load a tower and save first. Training follows each employee’s existing skills.'],
 kits:[
 kit('金牌编辑部','Veteran newsroom','培养现有技能，保持专注、舒适和温饱。','Develop current skills and maintain focus and well-being.',{train:1,focus:1,comfort:1,food:1,toilet:1}),
 kit('截稿冲刺','Deadline rush','缩短采访，提升制作速度，维护设备。','Shorten reporting, speed up production and maintain machines.',{newsTime:25,speed:3,durability:1,lit:1}),
 kit('扩建基金','Expansion fund','补充现金和影响力，开放建造。','Fund expansion and unlock construction.',{money:500000,influence:5000,build:1})],
 groups:[
 group('经营','Business',num('money','现金余额','Set cash',99999999,500000),num('influence','影响力','Influence',999999,5000),num('subscribers','订阅人数','Subscribers',9999999,10000,false,['调整订阅统计，地图数字可能在周结算后刷新。','Updates the stat. Map totals may refresh at week end.']),flag('cash','消费后补回现金','Refill spent cash'),num('income','收入倍率','Income multiplier',20,2,true)),
 group('员工与招聘','Staff & hiring',flag('focus','保持专注','Stay focused'),flag('food','保持饱足','Full nutrition'),flag('toilet','满足如厕需求','Toilet satisfaction'),flag('comfort','保持舒适','Comfort'),num('xp','技能经验倍率','Skill XP multiplier',20,2,true),flag('reroll','补充应聘刷新次数','Refill applicant rerolls'),flag('train','全员已学技能进阶','Max learned staff skills',true)),
 group('采编与设备','Production',flag('items','补满现有物料','Refill supplies'),flag('durability','设备耐久','Maintain equipment'),flag('lit','工位照明','Light workstations'),flag('instant','即时采访','Instant reporting'),num('newsTime','采访耗时 %','Reporting time %',100,25,true),num('speed','工序速度倍率','Production speed',20,3,true)),
 group('进度解锁','Progress',flag('build','开放建造目录','Unlock build catalog',true),flag('map','开放地图区域','Unlock map districts',true),flag('upgrades','开放地图升级','Unlock map upgrades',true))]}
const balatro:Workshop={
 id:'2379780',build:'17459173',folder:'Balatro',name:['小丑牌','Balatro'],plan:true,
 start:['流派每局发放一次。','Builds are dealt once per run.'],
 kits:[
 kit('王者留手','Kings in hand','蓝图复制男爵，默剧演员重触发。留 K 打高牌。','Blueprint copies Baron. Mime retriggers Kings held while playing High Card.',{kings:1,size:11,slots:8}),
 kit('小牌成长','Little giants','蓝图复制斐波那契，配合烂脱口秀演员和小小丑反复打 2。','Copy Fibonacci with Blueprint. Hack retriggers 2s to grow Wee Joker.',{twos:1,slots:9,discards:1}),
 kit('顺同花','Easy straights','四指、捷径和模糊小丑，放宽顺子与同花条件。','Four Fingers, Shortcut and Smeared Joker make straights and flushes easier.',{flush:1,slots:8,size:10}),
 kit('慢慢选牌','Take your time','补回出牌和弃牌次数。','Refill hands and discards.',{hands:1,discards:1}),
 kit('逛遍商店','Shop spree','免费刷新、五个货架，卡包可全选。','Free rerolls, five shop slots and every pack choice.',{free:1,shop:5,pack:1,money:100})],
 groups:[
 group('局内辅助','Run assists',flag('hands','无限出牌','Unlimited hands'),flag('discards','无限弃牌','Unlimited discards'),num('size','手牌上限保底','Minimum hand size',20,11,true),num('slots','小丑槽位保底','Minimum Joker slots',20,8,true),num('pockets','消耗牌槽位保底','Minimum consumable slots',12,5,true),num('blind','目标分数降至 %','Blind target %',100,50,true)),
 group('商店与卡包','Shop & packs',
   num('money','资金保底','Cash floor',999999,500,true,['出牌和购物时自动补足','Refill at the table and in the shop']),
   flag('free','商店免费刷新','Free shop rerolls'),
   num('shop','商店货架保底','Minimum shop slots',5,5,true,['最多 5 格，保留已有的额外货架','Up to 5 slots. Keep any extra slots.']),
   flag('pack','卡包可全选','Choose every card',false,['增加新卡包的可选次数，仍可跳过','More picks in new packs. Skip anytime.'])),
 group('流派与成长','Builds & growth',flag('kings','王者留手','Kings in hand',true),flag('twos','小牌成长','Little giants',true),flag('flush','顺同花','Easy straights',true),num('levels','全部牌型等级保底','Minimum hand level',100,10,true),flag('foil','新发小丑带多彩','Polychrome build Jokers',true,['仅限本次流派新增的卡。','Only newly dealt build cards.']))]}
const alliance:Workshop={
 id:'2849080',build:'22337238',folder:'Alliance',name:['王国保卫战 5：联盟','Kingdom Rush 5: Alliance TD'],plan:true,
 start:['保存后启动模组版。战斗辅助适用于本次启动，进度仅写入指定的已有槽位。','Save and launch with mods. Battle assists last for this session. Progress targets only the selected existing slot.'],
 kits:[
 kit('双龙守线','Twin dragon defense','推荐光龙与宝石龙，频繁释放大招，前线持续恢复。','Try Lumenir and Kosmyr. Reuse powers and keep your front line healthy.',{powers:1,heal:1,gold:1800}),
 kit('箭塔速推','Fast siege','推荐维斯珀搭配蕾琳，前排拦截，箭塔集火。','Pair Vesper with Raelyn. Hold lanes while archers focus weakened enemies.',{gold:2600,fragile:4,speed:2}),
 kit('无漏练习','No leaks','保住生命和金币，自由试塔，不改地图进度。','Protect lives and refill gold while testing towers. No map edits.',{hearts:1,gold:5000})],
 groups:[
 group('战斗','Battle',num('gold','金币保底','Gold floor',999999,3000,true),flag('hearts','锁定初始生命','Protect starting lives'),flag('powers','立即刷新主动技能','Refresh active powers'),flag('heal','英雄与士兵回血','Heal heroes & soldiers'),num('fragile','普通敌人生命除数','Regular enemy HP divisor',100,4,true),flag('one','普通敌人仅剩 1 血','Regular enemies at 1 HP'),num('speed','战斗速度倍率','Battle speed',3,2,true)),
 group('一键编队','Lineups',
 flag('wall','双龙守线','Twin dragons',true,['光龙与宝石龙 · 树灵、幽魂、奥术、射线与弩炮。含主线三星和满级英雄。','Lumenir & Kosmyr · Emissary, Ghost, Arcane, Channeler & Ballista. Includes campaign stars and max heroes.']),
 flag('siege','王国先锋','Royal vanguard',true,['维斯珀与蕾琳 · 圣骑士挡路，射手、奥术、弩炮和喷火塔输出。含主线三星和满级英雄。','Vesper & Raelyn · Paladins, Archers, Arcane, Ballista & Flamespitter. Includes campaign stars and max heroes.'])),
 group('补给','Supplies',num('gems','宝石保底','Gem floor',999999,10000),num('stock','已有道具数量保底','Minimum stock per item',999,30)),
 group('进度解锁','Progress',flag('campaign','主线 16 关三星','Three stars on 16 campaign stages',true),flag('trials','主线英雄与钢铁挑战','Campaign Heroic & Iron',true),flag('heroes','现有英雄满级满技能','Max roster levels & skills',true),flag('tree','主线升级搭配','Campaign upgrade build',true,['含主线三星，保留援军互斥分支。','Includes campaign stars. Keeps a single reinforcement path.']))]}
const vengeance:Workshop={
 id:'1367550',build:'22944017',folder:'Vengeance',name:['王国保卫战：复仇','Kingdom Rush Vengeance'],plan:true,
 start:['退出游戏后保存。战斗设置下次启动生效，指定槽位的进度会在确认时立即备份并写入。','Quit before saving. Battle settings apply at launch. Reviewed slot changes are backed up and written immediately.'],
 kits:[
 kit('快速守线','Fast defense','全局 2 倍速，友军免伤，普通漏怪不扣心。','2× global speed, ally protection and no hearts lost to normal leaks.',{immune:1,hearts:1,speed:2}),
 kit('弓塔速攻','Archer rush','阿斯拉搭配暗影弓手，配合增伤与击杀赏金。','Asra and Shadow Archers pair with higher damage and bounties.',{damage:4,bounty:3,tempo:2}),
 kit('自由建造','Free building','高额初始资金和低造价，方便对比塔位与组合。','Experiment with tower positions using a large budget and cheap construction.',{gold:99999,cheap:1,hearts:1}),
 kit('英雄训练','Hero training','快速获得经验，提高友方生命，不更改通关记录。','Boost XP and ally health without editing completed stages.',{xp:20,guard:1})],
 groups:[
 group('布防','Defense',num('gold','开局金币保底','Minimum starting gold',999999,5000,true),num('bounty','击杀金币倍率','Bounty multiplier',100,5,true),flag('cheap','建塔与升级 1 金','Build & upgrade for 1 gold'),flag('hearts','常规漏怪不扣心','No hearts lost to normal leaks'),flag('powers','增援与灵魂冲击快速冷却','Fast reinforcements & Soul Impact'),num('speed','全局倍速','Global speed',3,2,true,['1× 原速，2–3× 同步加快移动、攻击和冷却。','1× normal, 2–3× for movement, attacks and cooldowns.']),num('tempo','刷怪间隔除数','Wave interval divisor',4,2,true)),
 group('战力','Combat',flag('immune','友军无敌','Ally invulnerability',false,['免疫敌军常规伤害与配置内处决。限时召唤和剧情移除除外。','Blocks enemy damage and configured executions, excluding expiry and scripted removals.']),flag('guard','英雄与士兵高生命','High hero & soldier HP'),num('damage','塔与友军伤害倍率','Tower & ally damage',100,5,true),flag('one','普通敌人 1 血','Regular enemies at 1 HP'),num('xp','英雄技能经验倍率','Hero skill XP multiplier',100,10,true),flag('points','技能与科技免点数','Free skills & upgrades')),
 group('一键编队','Lineups',
 flag('wall','兽人铁壁','Orc bulwark',true,['维鲁克 · 兽人、黑骑士、暗影弓手、炼狱法师和火箭。含基础战役三星、解锁塔与满级英雄。','Veruk · Orcs, Dark Knights, Archers, Infernal Mage & Rockets. Includes base campaign stars, towers and max heroes.']),
 flag('siege','暗影猎场','Shadow hunt',true,['阿斯拉 · 暗影弓手、掷骨者、陵墓、火箭和黑骑士。含基础战役三星、解锁塔与满级英雄。','Asra · Shadow Archers, Bone Flingers, Mausoleum, Rockets & Dark Knights. Includes base campaign stars, towers and max heroes.'])),
 group('存档补给','Save supplies',num('gems','宝石保底','Gem floor',999999,10000),num('stock','全部道具数量保底','Minimum stock per item',999,30)),
 group('进度解锁','Progress',flag('campaign','基础战役三星','Base campaign three stars',true),flag('trials','英雄与钢铁挑战','Heroic & Iron challenges',true),flag('heroes','基础英雄满级满技能','Max base heroes & skills',true),flag('towers','基础防御塔与战役三星','Base towers & campaign stars',true),flag('tree','点亮科技树','Activate upgrades',true),flag('expert','开放不可能难度','Enable Impossible difficulty',true))]}
export const buildsExclusive=['kings','twos','flush']
export const slotFields=['wall','siege','campaign','trials','heroes','tree','gems','stock','towers','expert']
export const needsSlot=(g:Workshop,v:Values)=>['Alliance','Vengeance'].includes(g.folder)&&slotFields.some(k=>v[k])
export const workshops: Record<string,Workshop>=Object.fromEntries([hades,terraria,news,balatro,alliance,vengeance].map(game=>[game.id,game]))
export function checkValues(game:Workshop,raw:unknown):Values{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid settings')
 const allowed=new Map(game.groups.flatMap(g=>g.fields.map(f=>[f.key,f] as const)))
 const result:Values={}
 for(const [k,v] of Object.entries(raw)){
  const f=allowed.get(k)
  if(!f||!Number.isSafeInteger(v)||v<1||v>f.max)throw Error('Invalid option: '+k)
  result[k]=v
 }
 if(buildsExclusive.filter(k=>result[k]).length>1 || (result.foil&&!buildsExclusive.some(k=>result[k])))throw Error('Choose one Joker build')
 if(game.folder==='Vengeance' && result.immune && result.guard)throw Error('Choose one protection mode')
 if(result.one && result.fragile)throw Error('Choose one enemy health rule')
 if(result.wall&&result.siege)throw Error('Choose one lineup')
 if(result.wall||result.siege){
   result.campaign=result.heroes=1
   if(game.folder==='Vengeance')result.towers=1
 }
 if(result.towers || result.trials || game.id==='2849080' && result.tree)result.campaign=1
 if(result.instant&&result.newsTime)throw Error('Choose one reporting speed')
 if(result.storm&&result.hunt)throw Error('Choose one boon build')
 if(result.count&&!result.item)throw Error('Choose an item first')
 if(result.item&&!result.count)result.count=1
 if(result.aspects)result.weapons=1
 return result
}


// Apply a single edit to a draft. The server still validates the final plan.
export function editLoadout(spec:Workshop,values:Values,changes:Values):Values{
   const next={...values}
   for(const [key,n] of Object.entries(changes)){
     if(n===0) delete next[key]
     else next[key]=n
   }
   if(changes.wall||changes.siege){
     delete next[changes.wall?'siege':'wall']
     next.campaign=next.heroes=1
     if(spec.folder==='Vengeance')next.towers=1
   }
   if(changes.campaign===0||changes.heroes===0||changes.towers===0){delete next.wall;delete next.siege}
   if(spec.folder==='Vengeance'){
     if(changes.immune)delete next.guard
     if(changes.guard)delete next.immune
   }
   if(changes.one)delete next.fragile
   if(changes.fragile)delete next.one
   if(changes.towers || changes.trials || (changes.tree&&spec.folder==='Alliance'))next.campaign=1
   if(changes.campaign===0){delete next.trials;delete next.towers;if(spec.folder==='Alliance')delete next.tree}
   const build=buildsExclusive.find(k=>changes[k])
   if(build)for(const k of buildsExclusive)if(k!==build)delete next[k]
   if(!buildsExclusive.some(k=>next[k]))delete next.foil
   if(changes.instant)delete next.newsTime
   if(changes.newsTime)delete next.instant
   if(changes.storm)delete next.hunt
   if(changes.hunt)delete next.storm
   if(changes.aspects)next.weapons=1
   if(changes.weapons===0)delete next.aspects
   if(changes.item===0)delete next.count
   if(next.item && next.count===undefined)next.count=1
   if(changes.count && next.item===undefined)next.item=9
   return next
}
