// Build 23600457. IDs are the English keys in the game's localization tables.
// Stats are preset targets, not the game's natural caps, in its serialized order.
const loadouts = {
  wall: ['AdamantiteShield', 'MythriliumLightcraftHelm', 'AmuletOfCrimsonVitality', 'SpikedChestplate', 'BookOfHolyLight', 'BookOfInvincibleShield'],
  melee: ['MythriliumSword', 'MythriliumGloves', 'Whetstone', 'KnockoutGloves', 'AmuletOfCrimsonVitality', 'BookOfMagicalShield'],
  flanker: ['MythriliumBoots', 'MythriliumDagger', 'MythriliumSword', 'Whetstone', 'KnockoutGloves', 'AmuletOfCrimsonEndurance'],
  bow: ['SunfireLongbow', 'MythriliumDagger', 'MythriliumSpear', 'ArrowheadOfFire', 'RingOfFire', 'BookOfInvincibleShield'],
  fire: ['AzureMageScepter', 'VioletSpellbinderRing', 'ShadowweaveMageRobe', 'OrbOfFireAoE', 'RingOfFire', 'AmuletOfCrimsonEndurance'],
  ice: ['AzureMageScepter', 'ShadowweaveMageRobe', 'MythriliumDagger', 'OrbOfFrostAoE', 'RingOfFrost', 'BookOfMagicalShield'],
  support: ['AzureMageScepter', 'ShadowweaveMageRobe', 'VioletSpellbinderRing', 'AmuletOfCrimsonEndurance', 'BookOfHolyLight', 'BookOfInvincibleShield'],
  summon: ['AzureMageScepter', 'ShadowweaveMageRobe', 'AmuletOfCrimsonEndurance', 'BestFriend', 'UndergrowthPet', 'BookOfHolyLight'],
  area: ['AzureMageScepter', 'VioletSpellbinderRing', 'ShadowweaveMageRobe', 'AmuletOfCrimsonEndurance', 'OrbOfFrostAoE', 'BookOfInvincibleShield'],
  hybrid: ['MythriliumSword', 'AzureMageScepter', 'MythriliumLightcraftHelm', 'BookOfHolyLight', 'AmuletOfCrimsonVitality', 'BookOfInvincibleShield'],
}
type Kit = keyof typeof loadouts

const profiles = {
  wall: ['前排承伤', [550, 270, 120, 42000, 3800, 48], 'FirmAsARock GuardiansVeil VitalityEchoes Unyielding', '分担队友伤害，需搭配治疗。'],
  melee: ['近战输出', [650, 420, 120, 30000, 3800, 60], 'FirmAsARock OldVampire KnockoutArtist HealthyAndPowerful', '需要尽快接敌，提防远程集火。'],
  flanker: ['突袭后排', [420, 680, 180, 22500, 3900, 75], 'Swift FastAndPowerful CriticallyLucky OldVampire', '绕后会脱离保护，避免率先承伤。'],
  bow: ['远程输出', [380, 690, 140, 18000, 4000, 55], 'AdaptiveMarksman CriticallyLucky KnockoutArtist BossSlayer', '火焰组合遇到点燃免疫时收益较低。'],
  fire: ['法术爆发', [120, 390, 700, 17000, 4500, 50], 'LongArms FitAndPowerful CriticallyLucky BossSlayer', '需要稳定前排，火环会牺牲部分溅射范围。'],
  ice: ['后排控制', [120, 480, 630, 19000, 4200, 50], 'LongArms FitAndPowerful KnockoutArtist FirmAsARock', '冻结限制移动，无法阻止所有远程攻击。'],
  support: ['团队支援', [150, 430, 650, 24500, 4800, 54], 'LongArms LifeforceAlchemist VigorAlchemist FirmAsARock', '优先保护队友，单独作战输出有限。'],
  summon: ['召唤支援', [160, 405, 660, 23500, 4800, 55], 'AscendingSummoner VigorSummoner RegenerativeSummoner FirmAsARock', '依赖召唤节奏，需要队友争取启动时间。'],
  area: ['范围压制', [150, 465, 645, 20000, 4300, 55], 'LongArms KnockoutArtist ToxicPersonality FitAndPowerful', '适合集中站位的敌群，注意保护侧翼。'],
  hybrid: ['前排支援', [410, 300, 530, 33500, 4200, 55], 'FirmAsARock HealthyAndPowerful VitalityEchoes RevitalizingEcho', '要在前排覆盖队友，集中承伤能力弱于纯坦克。'],
} as const

function recipe(job: string, building: string, kit: Kit, name: string, description: string, traits?: string) {
  const [role, stats, preferred, tradeoff] = profiles[kit]
  return {
    id: job.toLowerCase().replaceAll(' ', '-'), job, building, kit, name, description, role: String(role),
    stats: [...stats] as number[], tradeoff: String(tradeoff), gear: loadouts[kit],
    traits: (traits ?? preferred).split(' ').map(s => 'AB' + s),
  }
}
export type Recipe = ReturnType<typeof recipe>

// One recruitable class for every regular guild recruitment building, plus alternative routes.
export const builds: Recipe[] = [
  recipe('Knight', 'Barrack', 'wall', '铁誓壁垒', '盾牌阻挡近战、远程与范围攻击，扛住首轮后用反伤和治疗稳住防线。', 'FirmAsARock GuardiansVeil HealingShieldbearer Unyielding'),
  recipe('Berserker', 'Berserker Hut', 'melee', '裂地狂锋', '用击倒创造输出窗口，借近战增伤与吸血维持攻势。'),
  recipe('Archer', 'Archery Rage', 'bow', '逐日穿心', '火箭点燃、火环追伤，灵活射手缓解最短射程限制。'),
  recipe('Priest', 'Temple Of Light', 'support', '晨星祈愿', '治疗和魔法护盾保护脆弱队友，增益同时补充生命与耐力。'),
  { ...recipe('Hunter', 'Hunter Cabin', 'bow', '焰矢猎阵', '用陷阱限制近战，连发射击击退敌人并点燃。'),
    stats: [545, 570, 120, 22000, 4100, 55] },
  recipe('Rhino', 'Rhino Cabin', 'wall', '震岳巨犀', '犀吼吸引周围火力，让反伤与生命复原持续生效。'),
  recipe('Pyromancer', 'Fire Tower', 'fire', '赤焰燎原', '范围点燃配合火戒集中清场，适合先聚怪再施法。'),
  recipe('Cryomancer', 'Frost Tower', 'ice', '凛冬禁域', '用群体冻结拖延进攻，给射手与法师争取第二轮输出。'),
  recipe('Worg', 'Taming Hall', 'flanker', '逐影狼牙', '利用高移速切入，优先撕开敌方射手和辅助的防线。'),
  recipe('Invigorator', 'Invigorator Temple', 'support', '长明祝祷', '用可叠加的增益提高队友主属性，适合多轮消耗。'),
  recipe('Necromancer', 'Necro Crypt', 'summon', '亡者归潮', '复活倒下的单位补充战线，前期没有尸体时靠召唤物争取时间。'),
  { ...recipe('Mana Assassin', 'Mana Assassin Temple', 'flanker', '隐刃断法', '开场潜行，绕过前排，用影袭击倒敌方施法者。'),
    stats: [230, 530, 625, 22500, 3900, 75],
    gear: ['MythriliumBoots', 'MythriliumDagger', 'AzureMageScepter', 'Whetstone', 'KnockoutGloves', 'AmuletOfCrimsonEndurance'] },
  { ...recipe('Purifier', 'Purifier Temple', 'area', '净界裁决', '直接攻击穿过前排并无视格挡，火环追击已点燃目标。'),
    gear: ['AzureMageScepter', 'VioletSpellbinderRing', 'ShadowweaveMageRobe', 'AmuletOfCrimsonEndurance', 'RingOfFire', 'BookOfInvincibleShield'] },
  recipe('Shaman', 'Shaman Hut', 'hybrid', '祖灵焰歌', '在前线放置火焰与治疗图腾，依靠召唤强化自身。', 'AscendingSummoner VigorSummoner HealingShieldbearer FirmAsARock'),
  { ...recipe('Storm Dwarf', 'Storm Gather House', 'area', '磁暴雷鸣', '雨天与腥红迷雾强化射击，大风天转入近战，兼顾力量与智力。'),
    role: '远近双修', tradeoff: '根据天气切换进攻距离，注意近战时的保护。',
    stats: [565, 315, 565, 26000, 4100, 55],
    gear: ['MythriliumSword', 'AzureMageScepter', 'Whetstone', 'ArrowheadOfFire', 'RingOfFire', 'BookOfInvincibleShield'] },
  recipe('Cleric', 'Cleric Fort', 'hybrid', '圣盾庇佑', '用盾牌格挡与范围治疗保持近战阵地。', 'FirmAsARock HealingShieldbearer VitalityEchoes HealthyAndPowerful'),
  recipe('Gladiator Orc', 'Gladiator Orc Hut', 'melee', '横扫千军', '借助战棍的范围击倒压制密集敌人，灵活射手消除最短攻击距离。', 'AdaptiveMarksman FirmAsARock HealthyAndPowerful OldVampire'),
  { ...recipe('Brigand', 'Tavern', 'bow', '缚影飞矛', '用撒网限制突进，投矛触发点燃、暴击和击晕。'),
    stats: [655, 410, 220, 24000, 4200, 55],
    gear: ['SunfireLongbow', 'MythriliumGloves', 'MythriliumSword', 'ArrowheadOfFire', 'RingOfFire', 'BookOfInvincibleShield'] },
  recipe('Warlock', 'Warlock Cabin', 'summon', '万界之门', '持续召唤小鬼，逐次恢复生命、耐力并增强主属性。'),
  { ...recipe('Lute Master', 'Metal Hut', 'hybrid', '断弦震响', '近身用音波减速成群目标，靠受击回馈给友军提供续航。'),
    stats: [555, 435, 140, 34500, 4100, 55],
    gear: ['MythriliumSword', 'MythriliumGloves', 'MythriliumLightcraftHelm', 'BookOfHolyLight', 'AmuletOfCrimsonVitality', 'OrbOfFrostAoE'] },
  recipe('Drummer', 'Rhythm House', 'wall', '战鼓不息', '靠鼓声吸引攻击，将受击压力转为团队的生命恢复。'),
  recipe('Druid', 'Druid Hub', 'support', '森灵回春', '利用藤蔓定身与持续治疗，拉长队友安全输出的时间。', 'LongArms AgileVitality FitAndPowerful FirmAsARock'),
  { ...recipe('Banshee', 'Cursed Keep', 'area', '惊魂哀歌', '以诅咒削弱主属性，尖啸打断敌方阵线，为队友争取集火时间。', 'LongArms FirmAsARock FitAndPowerful Unyielding'),
    stats: [490, 215, 620, 24000, 4200, 52],
    gear: ['AzureMageScepter', 'VioletSpellbinderRing', 'MythriliumGloves', 'AmuletOfCrimsonEndurance', 'BookOfHolyLight', 'BookOfInvincibleShield'] },
  recipe('Dark Mage', 'Shadow Tower', 'area', '黑潮引力', '以黑暗虚空聚集敌人，衔接火焰或炮击范围伤害。'),
  { ...recipe('Storm Bringer', 'Thunderdome Forge', 'melee', '雷霆震落', '潜行接敌，巨锤范围攻击触发吸血，非晴天还能击倒敌人。'),
    stats: [550, 220, 555, 30000, 3900, 60],
    gear: ['MythriliumSword', 'AzureMageScepter', 'OrbOfFrostAoE', 'RingOfFrost', 'AmuletOfCrimsonVitality', 'BookOfMagicalShield'] },
  recipe('Venomous Mortar', 'Toxic Arsenal', 'area', '蚀骨重炮', '从后排向密集目标投掷毒弹，压低敌群耐力。'),
  recipe('Metal Brute', 'Blacksteel Armory', 'wall', '玄铁重门', '以重甲减伤承受敌方集火，保护身后的脆弱单位。'),
  { ...recipe('Knight', 'Barrack', 'melee', '反击剑盾', '从分担伤害转为格挡反击，借格挡积累主属性。',
    'AccumulatingForce FirmAsARock OldVampire HealthyAndPowerful'), id: 'knight-riposte' },
  { ...recipe('Archer', 'Archery Rage', 'ice', '霜弦封路', '冰箭压制近战推进，配合冻结增伤，适合缺乏控制的队伍。',
    'AdaptiveMarksman LongArms KnockoutArtist CriticallyLucky'), id: 'archer-frost',
    stats: [350, 680, 175, 19000, 4100, 55], gear: ['SunfireLongbow', 'MythriliumDagger', 'MythriliumSpear', 'ArrowheadOfFrost', 'RingOfFrost', 'BookOfInvincibleShield'] },
]

export const squads = [
  { id: 'vanguard', name: '锋矢突击', description: '新公会三人组。骑士挡线，狂暴战士破阵，弓箭手集火。', ids: ['knight', 'berserker', 'archer'] },
  { id: 'guard', name: '圣盾长弓', description: '持久战三人组。先让骑士吸引火力，再由女祭司保护射手。', ids: ['knight', 'archer', 'priest'] },
  { id: 'storm', name: '冰火潮汐', description: '四人控场。犀牛聚敌，冰霜术士定身，火术士点燃，德鲁伊续航。', ids: ['rhino', 'cryomancer', 'pyromancer', 'druid'] },
  { id: 'summon', name: '万灵战阵', description: '五人召唤。传教士护阵，萨满铺图腾，术士与死灵法师续兵，策士增益。', ids: ['cleric', 'shaman', 'warlock', 'necromancer', 'invigorator'] },
  { id: 'siege', name: '黑潮围猎', description: '六人攻坚。重甲扛线，刺客绕后，黑暗法师聚敌，毒炮与弓箭远程收割，女祭司保护后排。', ids: ['metal-brute', 'mana-assassin', 'dark-mage', 'venomous-mortar', 'archer', 'priest'] },
]
