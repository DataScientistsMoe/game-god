import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import type {Values} from '../shared/workshop'

// Property lists come from the installed Mac build. Keep unknown keys and DLC flags.
type Dict=Record<string,any>
function read(file:string):Dict{
 return JSON.parse(execFileSync('/usr/bin/plutil',['-convert','json','-o','-',file],{encoding:'utf8',maxBuffer:8*1024*1024}))
}
function xml(data:Dict){
 return execFileSync('/usr/bin/plutil',['-convert','xml1','-o','-','--','-'],{input:JSON.stringify(data),maxBuffer:12*1024*1024})
}
export function upgradeSlot(data:Dict,v:Values){
 if(data.save_version!==6 || !Array.isArray(data.campaign?.levels) || data.campaign.levels.length<32)throw Error('version')
 if(v.gems)data.veznan.gems=Math.max(v.gems,data.veznan.gems)
 if(v.stock)for(const item of Object.values<Dict>(data.power_ups))item.amount=Math.max(v.stock,item.amount)
 if(v.expert)data.difficulty.impossible_difficulty_enabled=true
 if(v.tree)for(const perk of Object.values<Dict>(data.upgrades))perk.active=true
 if(v.campaign){
   data.tutorial_viewed=true
   for(const stage of data.campaign.levels){
     if(!Number.isInteger(stage.level_index)||stage.level_index<0||stage.level_index>=32)continue
     stage.status=Math.max(stage.status,3)
     stage.stars=3
     stage.dif_campaign=Math.max(stage.dif_campaign,1)
     if(v.trials && stage.level_index>0){
       stage.heroic=stage.iron=true
       stage.dif_heroic=Math.max(stage.dif_heroic,1)
       stage.dif_iron=Math.max(stage.dif_iron,1)
     }
   }
 }
 if(v.towers)for(const [key,tower] of Object.entries<Dict>(data.towers)){
   if(!['KR4_TOWER_OGRES','KR4_TOWER_TREMOR'].includes(key))tower.available=true
 }
 if(v.heroes)for(const [key,hero] of Object.entries<Dict>(data.heroes)){
   if(['KR4_HERO_ISFET','KR4_HERO_LUCERNA'].includes(key))continue
   hero.level=10
   hero.xp=Math.max(hero.xp,400000)
   for(const skill of hero.skills)skill.level=3
 }
 if(v.wall||v.siege){
   const hero=v.wall?'KR4_HERO_VERUK':'KR4_HERO_ASRA'
   const kit=v.wall?['ORC_DENTS','DARK_KNIGHTS','SHADOW_ARCHERS','INFERNAL_ACOLYTE','ROCKET_RIDERS']:
     ['SHADOW_ARCHERS','BONE_FLINGERS','SPIRIT_MAUSOLEUM','ROCKET_RIDERS','DARK_KNIGHTS']
   if(!data.heroes[hero]||kit.some(k=>!data.towers['KR4_TOWER_'+k]))throw Error('version')
   for(const [key,h] of Object.entries<Dict>(data.heroes))h.selected=key===hero
   for(const [key,tower] of Object.entries<Dict>(data.towers)){
     const i=kit.indexOf(key.replace(/^KR4_TOWER_/,''))
     tower.selected=i!==-1
     if(i!==-1)tower.position=i
   }
 }
 return data
}
export function saveVengeance(file:string,v:Values){
 return xml(upgradeSlot(read(file),v))
}
function transform(x:Dict,fields:string[],fn:(n:number)=>number){
 for(const k of Object.keys(x)){
   const val=x[k]
   if(fields.includes(k) && typeof val==='number')x[k]=fn(val)
   else if(fields.includes(k) && Array.isArray(val) && val.every(n=>typeof n==='number'))x[k]=val.map(fn)
   else if(val && typeof val==='object')transform(val,fields,fn)
 }
}
// These attackers in build 22944017 have skills but no info.type. Never
// blanket-zero untyped units: that group also contains friendly tower crews.
const extraAttackers=new Set([
 'carnivorous_plant','viking_boss','viking_boss_backup','viking_boss_dragon_rider','mega_boss_dragon',
 'griffin_bombardier_rider','elf_hole_archer','denas_archer','hammerhold_archer_shooter','elephant_lancer_unit',
 'mirage_clon','hammerhold_roof_archer','pirate_ship','pirate_ship_heroic','blackthorne_waves',
 'blackthorne_waves_heroic_iron','macaque_unit','macaque_unit_last_stage'
])
export function tune(name:string,data:Dict,v:Values){
 const damage=['damage_min','damage_max']
 const hit=(n:number)=>Math.round(n*v.damage)
 if(name==='units'){
   for(const group of Object.values<Dict>(data)){
    for(const [name,unit] of Object.entries<Dict>(group)){
     if(v.immune && (unit?.info?.type==='enemy'||(!unit?.info && extraAttackers.has(name)))){
         // Suppress hits at the source. Do not change HP, resistance, death
         // scripts, wave timing, or the indices of the unit's existing skills.
         transform(unit,['damage_min','damage_max','damage','damage_tick','damage_over_time','instakill_chance'],()=>0)
         for(const skill of unit.skills??[]){
           if(skill.key==='melee_instakill'||skill.animation_start==='instakill' && typeof skill.chance==='number'){
             skill.chance=0
             skill.life_activation=0
           }
         }
       }
     if(unit?.info?.type==='enemy'){
       if(v.bounty && unit.gold>0)unit.gold*=v.bounty
       if(!name.includes('boss') && !unit.is_boss){
         if(v.hearts && unit.skulls>0)unit.skulls=0
         if(v.one && typeof unit.health==='number' && unit.health>0)unit.health=1
       }
     }else if(unit?.info?.type==='soldier'||unit?.is_hero){
       if(v.guard)transform(unit,['health'],n=>n>0?Math.max(100000,n):n)
       if(v.damage)transform(unit,damage,hit)
       if(v.xp && unit.is_hero)transform(unit,['xp_multiplier'],n=>n*v.xp)
     }
    }
   }
 }else if(name==='towers'){
   if(v.cheap)transform(data,['cost'],n=>n>0?1:n)
   if(v.damage)transform(data,damage,hit)
 }else if(name==='power' && v.powers){
   for(const [k,p] of Object.entries(data))if(k.startsWith('reinforcement_')||k==='power_soul_impact')p.cooldown=1
 }else if(name==='metagame' && v.points){
   transform(data.upgrades.upgrades,['cost'],()=>0)
   for(const hero of data.heroes.characters)if(hero.upgradable_skills)transform(hero.upgradable_skills,['cost'],()=>0)
 }else if(name==='level'){
   if(v.gold && typeof data.gold==='number')data.gold=Math.max(v.gold,data.gold)
   if(v.tempo && data.waves)transform(data.waves,['interval','interval_next_spawn'],n=>n>0?Math.max(1,Math.round(n/v.tempo)):n)
 }
 return data
}
// Always rebuild from the pristine source. A cleared plan also restores prior edits.
export function prepareVengeance(source:string,v:Values,write:(relative:string,b:Buffer)=>void){
 const base='Contents/Resources/KR4/'
 function change(name:string,path:string,selected:boolean){
   const file=join(source,base,path)
   write(base+path,selected?xml(tune(name,read(file),v)):readFileSync(file))
 }
 for(const [name,selected] of Object.entries({units:v.immune||v.bounty||v.hearts||v.one||v.guard||v.xp||v.damage,towers:v.cheap||v.damage,power:v.powers,metagame:v.points})){
   change(name,'Settings/'+name+'_settings.plist',!!selected)
 }
 for(const mode of ['Campaign','Heroic','Iron']){
   const dir='LevelModes/'+mode+'/'
   for(const file of readdirSync(join(source,base,dir))){
     if(/^level\d+_\w+\.plist$/.test(file))change('level',dir+file,!!(v.gold||v.tempo))
   }
 }
}
