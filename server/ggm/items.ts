import type { Item } from '../../shared/ggm'

type Labels = Record<string, string>
type Effects = Record<string, number | number[]>

export const maxTraits = 4
export const maxGear = 6

// Build 23600457. Render the player's local descriptions with the values for
// this level. Tuples are ordered by trait level or basic / rare / epic quality.
const quirks: Record<string, [number, Effects]> = {
  ABDragonBlood: [1, {}],
  ABAccumulatingForce: [1, {mainStatPercantage_positive: [0.1, 0.125, 0.15], additionalStat_1_percentage: [0.5, 0.75, 1]}],
  ABFastWits: [1, {additionalStat_1_percentage: [0.12, 0.18, 0.24]}],
  ABSwift: [1, {additionalStat_1: [8, 12, 16], additionalStat_1_percentage: [0.5, 0.75, 1]}],
  ABConsumer: [1, {mainStatPercantage_positive: [0.2, 0.3, 0.4]}],
  ABAntiCapitalist: [1, {mainStatPercantage_starting: [0.25, 0.35, 0.45], additionalStat_1: 100, mainStatPercantage_negative: [0.01, 0.03, 0.06], additionalStat_1_percentage: [-0.2, -0.3, -0.4]}],
  ABYoungVampire: [1, {additionalStat_1_health_percentage: [0.25, 0.37, 0.5]}],
  ABExtrovert: [1, {additionalStat_1: [2, 2.5, 3], additionalStat_1_percentage: [0.075, 0.1, 0.125]}],
  ABIntrovert: [1, {additionalStat_1: 2, additionalStat_1_percentage: [0.3, 0.45, 0.6]}],
  ABChicken: [1, {additionalStat_1_percentage: [0.4, 0.6, 0.8], additionalStat_1: 3, additionalStat_2: 8}],
  ABFeelingAtHome: [1, {additionalStat_1: [2, 4, 6], additionalStat_1_percentage: [0.25, 0.35, 0.45]}],
  ABPracticalLearner: [1, {mainStatPercantage_starting: [-0.2, -0.3, -0.4], mainStatPercantage_positive: 0.05, additionalStat_1_percentage: [0.25, 0.37, 0.5]}],
  ABSerialKiller: [1, {mainStatPercantage_positive: [0.02, 0.015, 0.01], additionalStat_1_percentage: [0.3, 0.45, 0.6]}],
  ABWindRider: [1, {mainStatPercantage_positive: [0.6, 0.9, 1.2]}],
  ABCrimsonLungs: [1, {mainStatPercantage_positive: [0.5, 0.75, 1], additionalStat_1_percentage: [1, 1.5, 2]}],
  ABRainAbsorber: [1, {additionalStat_1: 2, additionalStat_1_percentage: [0.05, 0.075, 0.1]}],
  ABMagicEnthusiast: [1, {mainStatPercantage_positive: [0.01, 0.0075, 0.005], additionalStat_1_percentage: [0.2, 0.3, 0.4]}],
  ABAdaptiveMarksman: [1, {additionalStat_1_percentage: 0.05, additionalStat_2_percentage: [0.2, 0.3, 0.4]}],
  ABFadingAmbition: [1, {mainStatPercantage_positive: [0.35, 0.45, 0.55], mainStatPercantage_negative: [-0.1, -0.125, -0.15]}],
  ABFatigueSensitive: [1, {condittionStatPercentage_1_stamina: 0.5, mainStatPercantage_positive: [0.25, 0.35, 0.45], mainStatPercantage_negative: [-0.25, -0.35, -0.45]}],
  ABBattleScarred: [1, {additionalStat_1_percentage: [0.4, 0.6, 0.8], additionalStat_2_percentage: [0.6, 0.7, 0.8]}],
  ABFitnessAddict: [2, {additionalStat_1_stamina_percentage: [0.4, 0.6, 0.8]}],
  ABInstructor: [2, {additionalStat_1_percentage: [0.08, 0.12, 0.18]}],
  ABMightyBeastmaster: [2, {additionalStat_1_percentage: [0.1, 0.15, 0.2], additionalStat_1: 0.6, additionalStat_2_percentage: [0.7, 1.2, 1.7]}],
  ABFastAndPowerful: [2, {condittionStat_1_movement: 2, additionalStat_1: [1, 2, 3]}],
  ABHealingShieldbearer: [2, {additionalStat_1_percentage: [0.1, 0.15, 0.2], AOERadius: [1.5, 2, 2.5]}],
  ABEmberheart: [2, {additionalStat_1_percentage: [0.1, 0.15, 0.2], AOERadius: [1.5, 2, 2.5]}],
  ABAgileEmpowerment: [2, {additionalStat_1_percentage: [0.1, 0.2, 0.3], additionalStat_2_percentage: [0.6, 1, 1.4]}],
  ABAgileVitality: [2, {additionalStat_1_health_percentage: [0.05, 0.075, 0.1], additionalStat_1_stamina_percentage: [0.05, 0.075, 0.1]}],
  ABFoulMouth: [2, {AOERadius: [1.5, 1.75, 2], additionalStat_1: [3, 4, 5], additionalStat_2: [12, 10, 8]}],
  ABGuardiansVeil: [2, {additionalStat_1_percentage: [0.1, 0.15, 0.2]}],
  ABRevitalizingEcho: [2, {additionalStat_1_percentage: [0.1, 0.15, 0.2]}],
  ABLifeforceAlchemist: [2, {additionalStat_1: [10, 15, 20]}],
  ABVigorAlchemist: [2, {additionalStat_1: [10, 15, 20]}],
  ABRegenerativeSummoner: [2, {additionalStat_1_percentage: [0.2, 0.3, 0.4]}],
  ABVigorSummoner: [2, {additionalStat_1_percentage: [0.2, 0.3, 0.4]}],
  ABAscendingSummoner: [2, {additionalStat_1_percentage: [0.2, 0.3, 0.4], additionalStat_2_percentage: [0.6, 1, 1.4]}],
  ABVitalityEchoes: [2, {additionalStat_1_percentage: [0.1, 0.15, 0.2]}],
  ABChillheart: [2, {additionalStat_1: [2, 3, 4], additionalStat_2: [5, 3, 1]}],
  ABColossal: [2, {additionalStat_1_health_percentage: [0.3, 0.4, 0.5], additionalStat_1_movement_percentage: [-0.5, -0.6, -0.7]}],
  ABLifelineSurge: [2, {additionalStat_1_percentage: [0.1, 0.15, 0.2]}],
  ABCriticallyLucky: [2, {additionalStat_1_percentage: [0.3, 0.35, 0.4], additionalStat_3_percentage: [1, 1.25, 1.5]}],
  ABWildheart: [2, {additionalStat_1_percentage: [1, 1.4, 1.8]}],
  ABWoundSpecialist: [2, {additionalStat_2: 0.5, additionalStat_1: [4, 6, 8], additionalStat_3_percentage: 0.4, additionalStat_2_percentage: 0.6}],
  ABToxicPersonality: [2, {additionalStat_1: 5, additionalStat_1_stamina: [10, 15, 20], additionalStat_3_percentage: 0.4, additionalStat_2_percentage: 0.5}],
  ABFitAndPowerful: [3, {condittionStat_1_stamina: [70, 55, 40], additionalStat_1: 1}],
  ABFirmAsARock: [3, {}],
  ABBetterTogether: [3, {mainStatPercantage_positive: [0.2, 0.3, 0.35], additionalStat_1_percentage: [0.6, 0.9, 1.25]}],
  ABEnergyVampire: [3, {additionalStat_1_stamina_percentage: [0.05, 0.075, 0.1], additionalStat_2: [2, 1.5, 1]}],
  ABArsonist: [3, {additionalStat_2: 5, additionalStat_1: [50, 75, 100]}],
  ABBossSlayer: [3, {additionalStat_1_percentage: [0.5, 0.75, 1]}],
  ABGrateful: [3, {mainStatPercantage_positive: [0.1, 0.15, 0.2], additionalStat_1_percentage: [0.7, 1.1, 1.5]}],
  ABLastStand: [3, {condittionStatPercentage_1_health: 0.45, mainStatPercantage_positive: [1, 1.5, 2]}],
  ABHoldMyBeer: [3, {AOERadius: [1.5, 2, 2.5], additionalStat_2: [4, 6, 8]}],
  ABGlassCanon: [3, {mainStatPercantage_positive: [0.4, 0.6, 0.8], additionalStat_1_percentage: [-0.4, -0.5, -0.6]}],
  ABGreedIsGood: [3, {additionalStat_1: 100, mainStatPercantage_positive: 0.01, additionalStat_1_percentage: [0.6, 0.9, 1.2]}],
  ABMinimalist: [3, {mainStatPercantage_positive: [0.25, 0.37, 0.5]}],
  ABKnockoutArtist: [3, {additionalStat_1_percentage: [0.25, 0.37, 0.5], additionalStat_1: [1.5, 2, 2.5], additionalStat_2_percentage: [0.15, 0.2, 0.25], additionalStat_3_percentage: [0.15, 0.25, 0.35]}],
  ABLongArms: [3, {additionalStat_1: [1, 1.25, 1.5]}],
  ABMasterOfPoison: [3, {additionalStat_2: 5, additionalStat_1: [20, 30, 40]}],
  ABShadowSkin: [3, {additionalStat_1: [0.5, 0.75, 1], additionalStat_2: 3}],
  ABOldVampire: [4, {additionalStat_1_health_percentage: [0.05, 0.075, 0.1], additionalStat_2: [2, 1.5, 1]}],
  ABHealthyAndPowerful: [4, {condittionStat_1_health: [180, 135, 90], additionalStat_1: 1}],
  ABAbsoluteGuardiansVeil: [4, {additionalStat_1: [5, 7, 10], additionalStat_1_percentage: 1}],
  ABFeared: [4, {additionalStat_1: [8, 12, 16], additionalStat_2: [12, 9, 6]}],
  ABLoneWolf: [4, {additionalStat_1: 5, additionalStat_1_percentage: [2, 2.5, 3]}],
  ABUnyielding: [4, {additionalStat_2: 1, additionalStat_1_percentage: [1, 1.5, 2], additionalStat_1: [4, 6, 8]}],
  ABFrenzied: [4, {mainStatPercantage_positive: [0.3, 0.45, 0.6]}],
  ABReversalRift: [4, {additionalStat_1_percentage: [0.5, 0.75, 1], additionalStat_2: [6, 3, 0]}],
  ABCollector: [4, {mainStatPercantage_positive: [0.25, 0.37, 0.5]}],
  ABRaincallerMartyr: [4, {additionalStat_2: [30, 15, 3]}],
  ABWindbringerMartyr: [4, {additionalStat_2: [30, 15, 3]}],
  ABMistweaverMartyr: [4, {additionalStat_2: [30, 15, 3]}],
}

// Shop tier, base power and stat bonuses. These are single-tier items.
const ordinary: Record<string, [number, number, Effects]> = {
  BambooBow: [1, 1, {agility: 2}],
  ElderStuff: [1, 2, {magic: 3, stamina: 25}],
  LightLeatherChestpiece: [1, 1, {health: 160}],
  SoftlyEnhancedRing: [1, 1, {magic: 2}],
  WoodcuttingAxe: [1, 2, {strength: 4}],
  WornOutBoots: [1, 2, {movement: 2, stamina: 50}],
  BasicShield: [2, 3, {health: 320, strength: 2}],
  BlueGem: [2, 4, {magic: 6, agility: 2}],
  IronLongsword: [2, 3, {strength: 6}],
  LeatherCloak: [2, 4, {agility: 2, stamina: 150}],
  LeatherGloves: [2, 3, {health: 160, agility: 4}],
  LeatherHat: [2, 4, {health: 640}],
  SimpleMageRobe: [2, 5, {magic: 7, stamina: 75}],
  SoftlyEnhancedNecklace: [2, 4, {magic: 8}],
  CloakOfAssassin: [3, 7, {agility: 5, magic: 3, stamina: 75, movement: 3}],
  EnhancedNecklace: [3, 6, {magic: 8, stamina: 100}],
  EnhancedRing: [3, 7, {magic: 14}],
  IronDagger: [3, 6, {agility: 12}],
  IronSpear: [3, 7, {strength: 14}],
  LeatherChestpiece: [3, 6, {health: 640, strength: 4}],
  FineMageRobe: [4, 10, {magic: 15, health: 400}],
  HeavyLeatherGloves: [4, 9, {strength: 8, health: 800}],
  IronAxe: [4, 8, {strength: 8, agility: 8}],
  LeatherBoots: [4, 9, {agility: 5, stamina: 200, movement: 5}],
  RedOakBow: [4, 10, {agility: 20}],
  SteelDagger: [4, 10, {strength: 20}],
  YellowGem: [4, 9, {magic: 12, agility: 6}],
  AdvancedMageRobe: [5, 12, {magic: 19, stamina: 125}],
  AdvancedMageStaff: [5, 13, {magic: 20, agility: 6}],
  HeavyShield: [5, 12, {health: 1920}],
  IronHelmet: [5, 12, {strength: 5, health: 1520}],
  SteelSpear: [5, 11, {agility: 12, stamina: 250}],
  SteelSword: [5, 11, {strength: 12, agility: 10}],
  CloakOfWind: [6, 14, {stamina: 550, magic: 6}],
  GoldenGloves: [6, 15, {strength: 20, health: 800}],
  ManaNecklace: [6, 14, {magic: 14, stamina: 350}],
  MapleBow: [6, 15, {strength: 15, agility: 15}],
  RedGem: [6, 14, {magic: 14, agility: 14}],
  RingOfMana: [6, 15, {magic: 30}],
  HeavyLeatherHelmet: [7, 17, {health: 720, stamina: 625}],
  IronBoots: [7, 18, {agility: 15, health: 1200, movement: 6}],
  IronChestplate: [7, 16, {health: 1600, stamina: 300}],
  SilverAxe: [7, 17, {strength: 26, agility: 4, magic: 4}],
  SilverDagger: [7, 16, {agility: 28, magic: 4}],
  SilverSword: [7, 18, {agility: 20, stamina: 400}],
  SuperiorMageStuff: [7, 18, {magic: 30, agility: 6}],
  AdvancedManaNecklace: [8, 19, {magic: 20, agility: 18}],
  AdvancedRingOfMana: [8, 20, {magic: 40}],
  PlatinumChestpiece: [8, 20, {health: 2400, stamina: 250}],
  PlatinumGloves: [8, 20, {strength: 30, health: 800}],
  PlatinumShield: [8, 20, {health: 3360}],
  SupremeMageRobe: [8, 21, {magic: 35, stamina: 175}],
  ElvenMetalAxe: [9, 22, {agility: 4, strength: 40}],
  SilverBoots: [9, 24, {agility: 22, stamina: 500, movement: 6}],
  SwiftshootBow: [9, 24, {strength: 24, agility: 24}],
  LunarCrescentBlade: [9, 23, {agility: 46}],
  ForestEmerald: [9, 22, {agility: 22, magic: 22}],
  AdamantiteSpear: [9, 23, {agility: 30, stamina: 400}],
  AdamantiteSword: [10, 26, {agility: 26, strength: 14, stamina: 300}],
  ScepterOfTheHighMage: [10, 26, {agility: 10, magic: 42}],
  AdamantiteShield: [10, 25, {health: 4000}],
  ArcaneAmulet: [10, 25, {agility: 20, magic: 30}],
  ArcaneRobe: [10, 26, {agility: 6, magic: 40, stamina: 150}],
  AdamantiteHelm: [10, 25, {health: 3200, stamina: 250}],
  MythriliumSpear: [11, 28, {agility: 50, stamina: 150}],
  MythriliumGloves: [11, 28, {strength: 36, health: 1600}],
  VioletShardOfSorcery: [11, 27, {magic: 32, agility: 22}],
  ShadoweaveCloak: [11, 27, {agility: 30, stamina: 600}],
  MythriliumBoots: [11, 27, {agility: 25, movement: 4, health: 2000}],
  MythriliumAxe: [11, 28, {strength: 56}],
  MythriliumSword: [12, 30, {strength: 30, agility: 20, stamina: 250}],
  AzureMageScepter: [12, 30, {magic: 45, agility: 15}],
  VioletSpellbinderRing: [12, 29, {magic: 58}],
  ShadowweaveMageRobe: [12, 30, {magic: 45, agility: 5, stamina: 250}],
  MythriliumLightcraftHelm: [12, 30, {health: 2400, stamina: 625, movement: 5}],
  MythriliumDagger: [12, 29, {agility: 58}],
  SunfireLongbow: [12, 30, {strength: 30, agility: 30}],
}

const universal: Record<string, Effects> = {
  DamageStorageCrystal: {conditionalStat: 100, percentageStat: [0.1, 0.15, 0.2], conditionalStat_1: 0},
  EnergyAbsorbingHelm: {percentageStatCondition: [0.02, 0.025, 0.03], conditionalStat_percentage: [0.5, 0.75, 1], strength: 0},
  MalfunctioningMechanicalSuit: {conditionalStat_int: [7, 6, 5], percentageStat: [0.05, 0.075, 0.1], durationStat: 0.5},
  EmanatingBallOfHavoc: {AOEradius: [1.5, 1.75, 2], durationStat: [5, 4, 3], percentageStat: [0.025, 0.037, 0.05]},
  RingOfFire: {percentageStat: [0.7, 1.1, 1.5], percentageStat2: [0, 0, 0.4]},
  AmuletOfCrimsonEndurance: {durationStat: 4, percentageStat: [0.05, 0.08, 0.1]},
  AmuletOfCrimsonVitality: {durationStat: 4, percentageStat: [0.04, 0.06, 0.08]},
  RingOfFrost: {percentageStat: [0.7, 1.1, 1.5], percentageStat2: [0, 0, 0.4]},
  RingOfMalevolentWhispers: {percentageStat: [0.7, 1.1, 1.5], percentageStat2: [0, 0, 0.4]},
  UndergrowthPet: {conditionalStat_int: [5, 4, 3], conditionalStat_int2: 1},
  Whetstone: {percentageStat: [0.3, 0.45, 0.6]},
  SagesSacrificialDiadem: {magic_percentage: [1, 1.5, 2], durationStat: [3, 2, 1], percentageStat: [0.1, 0.125, 0.15]},
  SwiftfootShackle: {agility_percentage: [0.45, 0.6, 0.75], durationStat: 3, percentageStat: [0.15, 0.1, 0.025]},
  HerculeanAnchor: {strength_percentage: [0.25, 0.37, 0.5], movement_percentage: [-0.5, -0.6, -0.7]},
  HaresGambitGreaves: {agility_percentage: [0.4, 0.6, 0.8], percentageStat: 0.5},
  TitansBloodPactGauntlet: {strength_percentage: [0.5, 1, 1.5], percentageStat: [0.3, 0.6, 0.9]},
  ArrowheadOfFire: {damage: [35, 52, 70], durationStat: 5},
  ArrowheadOfFrost: {durationStat: [3, 4, 5]},
  FireBlades: {damage: [40, 60, 80], durationStat: 5},
  FrostBlades: {durationStat: [4, 6, 8]},
  OrbOfFire: {damage: [35, 52, 70], durationStat: 5},
  OrbOfFireAoE: {damage: [15, 22, 30], durationStat: 5},
  OrbOfFrost: {durationStat: [3, 4, 5]},
  OrbOfFrostAoE: {durationStat: [1.25, 1.75, 2.5]},
  SpikedChestplate: {percentageStat: [0.15, 0.225, 0.3]},
  KnockoutGloves: {durationStat: [3, 3.5, 4], cooldownStat: [12, 9, 6]},
  MantleOfInvisibility: {durationStat: [5, 10, 25]},
  BookOfHolyLight: {cooldownStat: 5, percentageStat: [0.1, 0.15, 0.2]},
  BookOfFire: {timeConditionStat: 2, AOEradius: [3.75, 2.25, 2.75], percentageStat: [0.15, 0.22, 0.3]},
  BladesOfTerror: {durationStat: [8, 12, 16]},
  BookOfMagicalShield: {conditionalStat: [100, 150, 200]},
  BookOfInvincibleShield: {durationStat: [4, 6, 8]},
  BookOfForce: {timeConditionStat: 0.5, AOEradius: [2, 3, 4], durationStat: [1.5, 2, 2.5]},
  BestFriend: {levelStat: [4, 3, 2], conditionalStat: 1},
  NecklaceOfRecklessness: {percentageStatPositive: [0.5, 0.6, 0.7], percentageStatNegative: 0.5},
}

const rarities = ['Universal Basic', 'Universal Rare', 'Universal Epic']
const statNames: Labels = { strength: '力量', agility: '敏捷', magic: '智力', stamina: '耐力', health: '生命', movement: '移速' }

function describe(text: string, values: Effects, level: number) {
  return text.replace(/\\n|\n/g, ' ').replace(/<[^>]*>|\*/g, '').replace(/\[([^\]]+)\]%?/g, (token, key: string) => {
    if (key === 'main_stat_text') return '主属性'
    const raw = values[key.replace(/_level_[23]$/, '')]
    const n = Array.isArray(raw) ? raw[level - 1] : raw
    if (typeof n !== 'number') return '动态值'
    const pct = /percent|percant/i.test(key) || token.endsWith('%')
    return pct ? Number((n * 100).toFixed(3)) + '%' : String(n)
  }).trim()
}

export function traitTier(id: string) {
  return Object.hasOwn(quirks, id) ? quirks[id][0] : 0
}

const blockTraits = ['ABAccumulatingForce', 'ABHealingShieldbearer', 'ABEmberheart']
const dodgeTraits = ['ABAgileEmpowerment', 'ABAgileVitality']

// The learn menu filters effects requiring an action that the class cannot use.
export function traitAllowed(id: string, job: string): boolean {
  if (blockTraits.includes(id)) return [
    'Knight', 'Berserker', 'Priest', 'Shaman', 'Marauder', 'Invigorator', 'Cleric', 'Witch',
    'Mana Assassin', 'Old Villager', 'Storm Dwarf', 'Tank Villager', 'Spearman', 'Guard',
    'Skeleton Assassin', 'Voulgier', 'Lizard', 'Lute Master', 'Storm Bringer',
  ].includes(job)
  if (dodgeTraits.includes(id)) return [
    'Archer', 'Worg', 'Rockimp', 'Clawimp', 'Hunter', 'Mana Assassin', 'Skeleton Assassin', 'Imp Minion',
    'Dog', 'Rat', 'Bat', 'Hobo', 'Druid', 'Phantom Seer', 'Stealth Bug',
  ].includes(job)
  return traitTier(id) > 0
}

function trait(id: string, labels: Labels, level: number): Item {
  const tier = traitTier(id)
  const key = id + '_Quirk_Description' + (level === 1 ? '' : '_level_' + level)
  const text = tier && labels[key] ? describe(labels[key], quirks[id][1], level) : ''
  return {
    id, name: (Object.hasOwn(labels, id) && labels[id]) || id,
    quality: (tier ? tier + ' 阶 · ' : '') + level + ' 级',
    detail: (blockTraits.includes(id) ? '需格挡 · ' : dodgeTraits.includes(id) ? '需闪避 · ' : '') +
      (text || (tier ? '第 ' + tier + ' 阶 · ' + level + ' 级' : '未知特质，保留原数据')),
  }
}

export function listTraits(labels: Labels): Item[] {
  return Object.keys(quirks).map(id => trait(id, labels, 3))
}

function records(raw: string) {
  return !raw || raw === 'none' ? [] : raw.split('-').filter(Boolean)
}

export function parseTraits(raw: string, labels: Labels): Item[] {
  return records(raw).map(part => {
    const [id, slot, level, extra] = part.split('.')
    if (!/^[A-Za-z0-9]+$/.test(id) || !/^[0-3]$/.test(slot) || !/^[123]$/.test(level) || extra !== undefined)
      throw Error('无法确认该角斗士的特质槽位或等级。')
    return { ...trait(id, labels, Number(level)), slot: Number(slot) }
  })
}

export function parseGear(raw: string, labels: Labels): Item[] {
  return records(raw).map(part => {
    const [id, slot, , , , type] = part.split('_')
    if (!/^[A-Za-z0-9]+$/.test(id) || !/^\d{1,5}$/.test(slot)) throw Error('无法确认装备名称或所在格。')
    const name = (Object.hasOwn(labels, id) && labels[id]) || id
    if (Object.hasOwn(ordinary, id)) {
      const [tier, , stats] = ordinary[id]
      const detail = Object.entries(stats).filter(([k]) => statNames[k])
        .map(([k, v]) => statNames[k] + ' +' + v).join(' · ')
      return { id, slot: Number(slot), name, detail, quality: '普通 · ' + tier + ' 阶' }
    }
    const rank = rarities.indexOf(type)
    const epic = rank >= 0 && Object.hasOwn(universal, id)
    const quality = epic ? ['通用 · 基础', '通用 · 稀有', '通用 · 史诗'][rank] : type === 'Consumable' ? '消耗品' : '其他'
    const source = labels[id + ' Description'] || ''
    const detail = epic ? describe(source, universal[id], rank + 1) : source.split(/\[|\\n/)[0]
    return { id, slot: Number(slot), name, quality, detail: detail || quality }
  })
}

export function makeTraits(ids: string[], _labels: Labels): string {
  if (ids.length > maxTraits || new Set(ids).size !== ids.length || ids.some(id => !traitTier(id)))
    throw Error('特质重复、超出四个槽位或不属于本版本。')
  return ids.map((id, slot) => id + '.' + slot + '.3-').join('')
}

export function gearCatalog(labels: Labels) {
  return [...Object.keys(universal), ...Object.keys(ordinary)].map(id =>
    parseGear(makeLoadout([id], labels), labels)[0])
}

export function makeLoadout(ids: string[], _labels: Labels): string {
  if (ids.length > maxGear || new Set(ids).size !== ids.length) throw Error('常规装备最多六件，同名装备不能重复。')
  return ids.map((id, slot) => {
    if (Object.hasOwn(universal, id)) return id + '_' + slot + '_275_0_0_Universal Epic'
    if (!Object.hasOwn(ordinary, id)) throw Error('不支持预设装备 ' + id)
    const price = Math.round(Math.floor(ordinary[id][1] * 35.5 + 35) / 5) * 5
    return id + '_' + slot + '_' + price + '_0_0_Ordinary'
  }).join('-')
}
