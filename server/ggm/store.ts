import { createHash, randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Backup, Slot } from '../../shared/ggm'
import { clone, decode, encode } from './nrbf'

export type Paths = { current: string; legacy: string; backups: string }
export type Pair = { main: Buffer; quest: Buffer }
export type Campaign = {
  slot: Slot; paths: { main: string; quest: string }; raw: Pair
  data: Record<string, any>; identity: string
}

export function fingerprint(...parts: (string | Buffer)[]) {
  const hash = createHash('sha256')
  for (const p of parts) hash.update(String(Buffer.byteLength(p)) + '/').update(p)
  return hash.digest('hex')
}

function readFile(path: string) {
  const info = lstatSync(path)
  if (!info.isFile() || info.size > 16777216 || info.nlink !== 1) throw Error('不支持该存档文件。')
  return readFileSync(path)
}
function pairAt(files: Campaign['paths']): Pair {
  return { main: readFile(files.main), quest: readFile(files.quest) }
}
function pairId(pair: Pair) { return fingerprint(pair.main, pair.quest) }
function fileName(dir: string, name: unknown) {
  if (typeof name !== 'string' || !name.trim() || name.length > 160 || /[\\/:\p{Cc}]/u.test(name) ||
      name.startsWith('.') || /^Save_/i.test(name)) throw Error('游戏槽位名称无效。')
  return join(dir, name + '.ggm')
}
export function inspect(raw: Pair) {
  const data = decode(raw.main, 'PLayerData')
  const quest = decode(raw.quest, 'PLayerDataDialogueSystemVariables')
  if (typeof data.inventoryUnits !== 'string' || typeof data.inventoryGlyphs !== 'string' ||
      !Number.isInteger(data.totalDays) || !Number.isInteger(data.gold) || data.totalDays < 1)
    throw Error('存档结构与当前游戏版本不一致。')
  const empty = !data.inventoryUnits && !data.inventoryGlyphs && data.totalDays === 1 &&
    [1,2,3,4,5].every(i=>data['gladiatorMarket_ShopUnits_'+i]==='') &&
    [1,2,3,4,5,6].every(i=>data['itemMarket_ShopGlyphs_'+i]==='') &&
    Object.entries(data).every(([key,value])=>!key.includes('Market_Shop') || !value) &&
    !data.latestDateTimePlayed && !data.Gold_Earned && !data.Gold_spent && !data.Max_number_of_gladiators &&
    data.returnedFromFirstBattle === 'none' && data.updatedSaveGame_01 === 'not' &&
    !data.enemy_gladiators_killed && Object.values(quest).every(x => x === false || x === 'none')
  const count = data.inventoryUnits.split('|').filter(Boolean).length
  const detail = empty ? '空档' : '第 ' + data.totalDays + ' 天 · ' + count + ' 名角斗士'
  return { data, empty, detail }
}

// The directory and file names come only from the installed game and its
// campaign index. A request can select an enumerated slot, never a path.
export function catalog(paths: Paths) {
  const slots: Slot[] = []
  const records = new Map<string, Campaign>()
  const revisions: string[] = []
  for (const legacy of [false, true]) {
    const dir = legacy ? paths.legacy : paths.current
    const index = join(dir, 'Save_File_Names_V1.ggm')
    if (!existsSync(index)) continue
    let names: Record<string, any>
    try {
      if (!lstatSync(dir).isDirectory()) throw Error()
      const bytes = readFile(index)
      names = decode(bytes, 'SaveFiles')
      revisions.push(fingerprint(dir, bytes))
    } catch {
      slots.push({id: legacy?'oldIndex':'index', legacy, name: legacy?'旧版目录':'当前目录', detail:'无法读取索引', blocked:'存档索引损坏或版本不支持。'})
      continue
    }
    // Reject both sides of aliases, including case-insensitive APFS names.
    const references = new Map<string,number>()
    for (const [key, value] of Object.entries(names)) {
      if (!/^saveFile_\d+(_Quest)?$/.test(key) || typeof value !== 'string') continue
      const normalized = value.normalize().toLowerCase()
      references.set(normalized, (references.get(normalized) ?? 0) + 1)
    }
    for (let i=0;i<5;i++) {
      const key = 'saveFile_' + i
      const name = names[key]
      if (!name) continue
      const id = (legacy ? 'old-' : 'slot-') + (i+1)
      const slot: Slot = { id, name: String(name), detail:'', legacy }
      try {
        const files = { main: fileName(dir, name), quest:fileName(dir, names[key+'_Quest']) }
        if ([name, names[key+'_Quest']].some(v=>references.get(v.normalize().toLowerCase())!==1)) throw Error()
        const raw = pairAt(files)
        const { data, empty, detail } = inspect(raw)
        if (legacy && empty) continue
        slot.empty = empty
        slot.detail = detail
        const identity = fingerprint(id, files.main, files.quest)
        revisions.push(identity, pairId(raw))
        records.set(id, {slot, paths:files, data, raw, identity})
      } catch {
        slot.detail = '无法读取'
        slot.blocked = '主档或任务档缺失、重名或格式不兼容。'
      }
      slots.push(slot)
    }
  }
  return {slots, records, revision:fingerprint(...revisions)}
}

export function migrate(source: Campaign, target: Campaign): Pair {
  if (!source.slot.legacy || source.slot.empty || target.slot.legacy || !target.slot.empty)
    throw Error('只能将已有旧版进度导入当前版本的空档。')
  const data = clone(target.data)
  // The 2024 campaign schema predates the five Glory Mode fields.
  for (const key of Object.keys(data)) {
    if (Object.hasOwn(source.data,key)) data[key] = source.data[key]
    else if (!key.startsWith('gloryMode')) throw Error('旧版进度缺少必要字段，未导入。')
  }
  if (Object.keys(source.data).some(k=>!Object.hasOwn(data,k))) throw Error('当前版本缺少旧版字段，未导入。')
  const quest = decode(source.raw.quest, 'PLayerDataDialogueSystemVariables')
  const next = decode(target.raw.quest, 'PLayerDataDialogueSystemVariables')
  if (Object.keys(quest).sort().join() !== Object.keys(next).sort().join()) throw Error('任务进度版本不一致。')
  return {main:encode(data),quest:encode(Object.assign(next,quest))}
}

function backupPaths(root:string) {
  return {main:join(root,'campaign.ggm'),quest:join(root,'quest.ggm')}
}
function archiveRoot(paths: Paths,c: Campaign) {return join(paths.backups, c.slot.id)}
export function history(paths: Paths,c: Campaign): Backup[] {
  const root = archiveRoot(paths,c)
  if (c.slot.legacy || !existsSync(root)) return []
  return readdirSync(root,{withFileTypes:true}).filter(x=>x.isDirectory() && /^\d{13}-[\da-f-]{36}$/.test(x.name))
    .sort((a,b)=>b.name.localeCompare(a.name)).flatMap(({name:id})=>{
      try {
        const meta=JSON.parse(readFile(join(root,id,'backup.json')).toString())
        if (meta.identity!==c.identity) return []
        return [{id,date:new Date(Number(id.slice(0,13))).toISOString(),detail:meta.detail}]
      } catch { return [] }
    })
}
export function recover(paths:Paths,c:Campaign,id:string):Pair {
  if (!history(paths,c).some(b=>b.id===id)) throw Error('该备份不属于当前槽位，或已不可用。')
  const root=join(archiveRoot(paths,c),id)
  const meta=JSON.parse(readFile(join(root,'backup.json')).toString())
  const raw=pairAt(backupPaths(root))
  if (meta.digest!==pairId(raw)) throw Error('备份文件不完整，未执行恢复。')
  inspect(raw)
  return raw
}

function replace(path:string, data:Buffer) {
  const temp=path+'.gamegod-'+randomUUID()
  try {
    writeFileSync(temp,data,{flag:'wx',mode:0o600,flush:true})
    renameSync(temp,path)
  } finally {
    if (existsSync(temp)) unlinkSync(temp)
  }
}

// Commit the quest first and the campaign last. Ordinary edits leave the
// quest untouched. Keep a verified pair even if rollback is interrupted.
export function commit(paths:Paths,c:Campaign,next:Pair,reason:string,verify:()=>void) {
  if (c.slot.legacy) throw Error('旧版档案仅供读取。')
  inspect(next)
  if (pairId(c.raw)===pairId(next)) throw Error('数据没有变化。')
  verify()
  const dir=join(archiveRoot(paths,c), Date.now()+'-'+randomUUID())
  mkdirSync(dir,{recursive:true,mode:0o700})
  const files=backupPaths(dir)
  for (const key of ['main','quest'] as const)
    writeFileSync(files[key],c.raw[key],{mode:0o600,flag:'wx',flush:true})
  const digest=pairId(c.raw)
  if (digest!==pairId(pairAt(files))) throw Error('备份校验失败，未修改存档。')
  const meta={identity:c.identity,detail:reason+'前 · '+c.slot.detail,digest}
  writeFileSync(join(dir,'backup.json'),JSON.stringify(meta),{mode:0o600,flag:'wx',flush:true})
  verify()
  if (digest!==pairId(pairAt(c.paths))) throw Error('游戏进度已变化，请刷新。')
  const saved: ('main'|'quest')[]=[]
  try {
    for (const key of ['quest','main'] as const) {
      if (c.raw[key].equals(next[key])) continue
      replace(c.paths[key],next[key])
      saved.push(key)
    }
    const actual=pairAt(c.paths)
    if (pairId(actual)!==pairId(next)) throw Error()
    inspect(actual)
  } catch {
    try {
      for (const key of saved.reverse()) {
        if (!readFile(c.paths[key]).equals(next[key])) throw Error()
        replace(c.paths[key],c.raw[key])
      }
      if (pairId(pairAt(c.paths))!==digest) throw Error()
    } catch { throw Error('写入结果不确定，请停止操作并核对备份 '+dir) }
    throw Error('写入未完成，已核对原始存档。')
  }
}
