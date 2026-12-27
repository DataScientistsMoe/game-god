export type Pair = [string,string]
export type Values = Record<string,number>
export type Feature = {
  key:string; title:Pair; kind:'toggle'|'once'|'number'|'rate'
  max:number; initial:number; tip?:Pair
}
export type Section = {title:Pair; fields:Feature[]}
export type Kit = {name:Pair; description:Pair; edits:Values}
export type Workshop = {
  id:string; build:string; folder:string; name:Pair; start:Pair
  kits:Kit[]; groups:Section[]
}
export type Session = {
  key:string; online:boolean; ready:boolean; active:Values; stats:Values
  launchable:boolean; reason?:string; saved?:Values; lastBackup?:string
}
const flag=(key:string,zh:string,en:string,once=false,tip?:Pair):Feature=>({key,title:[zh,en],kind:once?'once':'toggle',max:1,initial:1,tip})
const num=(key:string,zh:string,en:string,max:number,initial:number,rate=false,tip?:Pair):Feature=>({key,title:[zh,en],kind:rate?'rate':'number',max,initial,tip})
const group=(a:string,b:string,...fields:Feature[]):Section=>({title:[a,b],fields})
const kit=(a:string,b:string,c:string,d:string,edits:Values):Kit=>({name:[a,b],description:[c,d],edits})
const hades:Workshop={
 id:'1145360',build:'10929685',folder:'Hades',name:['哈迪斯','Hades'],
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
export const workshops: Record<string,Workshop>=Object.fromEntries([hades,terraria,news].map(game=>[game.id,game]))
export function checkValues(game:Workshop,raw:unknown):Values{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid settings')
 const allowed=new Map(game.groups.flatMap(g=>g.fields.map(f=>[f.key,f] as const)))
 const result:Values={}
 for(const [k,v] of Object.entries(raw)){
  const f=allowed.get(k)
  if(!f||!Number.isSafeInteger(v)||v<1||v>f.max)throw Error('Invalid option: '+k)
  result[k]=v
 }
 if(result.instant&&result.newsTime)throw Error('Choose one reporting speed')
 if(result.storm&&result.hunt)throw Error('Choose one boon build')
 if(result.count&&!result.item)throw Error('Choose an item first')
 if(result.item&&!result.count)result.count=1
 if(result.aspects)result.weapons=1
 return result
}
