// GGM's single-class NRBF subset. Inspect data records only, never load a .NET
// assembly, instantiate a serialized type or run serialization callbacks.
const MAX_BYTES = 16 * 1024 * 1024
const MAX_FIELDS = 4096
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const classes = new Set(['PLayerData', 'PLayerDataDialogueSystemVariables', 'SaveFiles', 'GeneralSaveData', 'OptionsData'])
const Bool = 1, Int32 = 8, Single = 11, Text = 18
type Field = { name: string; kind: number; stringID?: number }
type Schema = { header: Buffer; fields: Field[]; lastID: number }
const schemas = new WeakMap<object, Schema>()

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('角斗士存档格式、字段或数值不受支持。请确认游戏版本和存档完整性。')
}

function int(value: number) {
  check(Number.isInteger(value) && value >= -2147483648 && value <= 2147483647)
  const b = Buffer.alloc(4)
  b.writeInt32LE(value)
  return b
}

export function decode(data: Buffer, expectedClass?: string): Record<string, any> {
  check(data.length <= MAX_BYTES)
  let at = 0
  function byte() {
    check(at < data.length)
    return data[at++]
  }
  function number(float = false) {
    check(at + 4 <= data.length)
    at += 4
    const n = float ? data.readFloatLE(at - 4) : data.readInt32LE(at - 4)
    check(Number.isFinite(n))
    return n
  }
  function str(max = MAX_BYTES) {
    // BinaryWriter prefixes a UTF-8 byte count in 7-bit groups.
    let n = 0
    for (let shift = 0; ; shift += 7) {
      check(shift <= 21)
      const b = byte()
      n += (b & 127) << shift
      if (b < 128) {
        check(!shift || b !== 0)
        break
      }
    }
    check(n <= max && at + n <= data.length)
    const start = at
    at += n
    return utf8.decode(data.subarray(start, at))
  }
  check(byte() === 0 && number() === 1 && number() === -1 && number() === 1 && number() === 0)
  check(byte() === 12 && number() === 2 && str(128) === 'Assembly-CSharp')
  check(byte() === 5 && number() === 1)
  const name = str(128)
  check(classes.has(name) && (expectedClass === undefined || name === expectedClass))
  const count = number()
  check(count > 0 && count <= MAX_FIELDS)
  const names = Array.from({ length: count }, () => str(256))
  check(new Set(names).size === count && names.every(n => /^[A-Za-z_]\w*$/.test(n) && !Object.hasOwn(Object.prototype, n)))
  const fields: Field[] = names.map(name => ({ name, kind: byte() }))
  for (const f of fields) {
    check(f.kind === 0 || f.kind === 1)
    if (f.kind === 1) f.kind = Text
    else {
      f.kind = byte()
      check([Bool, Int32, Single].includes(f.kind))
    }
  }
  check(number() === 2)
  const headerEnd = at
  const root: Record<string, any> = {}
  const strings = new Map<number, string>()
  let lastID = 2
  let expanded = 0
  for (const f of fields) {
    if (f.kind === Bool) {
      const value = byte()
      check(value <= 1)
      root[f.name] = !!value
    } else if (f.kind === Int32 || f.kind === Single) {
      root[f.name] = number(f.kind === Single)
    } else {
      const tag = byte()
      if (tag === 10) {
        root[f.name] = null
        continue
      }
      check(tag === 6 || tag === 9)
      const id = number()
      check(id > 2 && id <= MAX_BYTES)
      if (tag === 6) {
        check(!strings.has(id))
        strings.set(id, str())
        lastID = Math.max(lastID, id)
      }
      const value = strings.get(id)
      check(value !== undefined)
      expanded += value.length
      check(expanded <= MAX_BYTES * 2)
      f.stringID = id
      root[f.name] = value
    }
  }
  check(byte() === 11 && at === data.length)
  schemas.set(root, { header: Buffer.from(data.subarray(0, headerEnd)), fields, lastID })
  return root
}

export function clone<T>(obj: T): T {
  check(obj !== null && typeof obj === 'object')
  const schema = schemas.get(obj)
  check(schema)
  const copy = { ...obj }
  schemas.set(copy, schema)
  return copy
}

export function encode(root: Record<string, any>): Buffer {
  const schema = schemas.get(root)
  check(schema && Object.keys(root).length === schema.fields.length)
  let nextID = schema.lastID
  const parts = [schema.header]
  let total = schema.header.length
  const groups = new Map<number, Map<string, number>>()
  function add(part: Buffer) {
    total += part.length
    check(total <= MAX_BYTES)
    parts.push(part)
  }
  for (const f of schema.fields) {
    check(Object.hasOwn(root, f.name))
    const value = root[f.name]
    if (f.kind === Bool) {
      check(typeof value === 'boolean')
      add(Buffer.from([Number(value)]))
    } else if (f.kind === Int32) {
      add(int(value))
    } else if (f.kind === Single) {
      check(Number.isFinite(value) && Number.isFinite(Math.fround(value)))
      const b = Buffer.alloc(4)
      b.writeFloatLE(value)
      add(b)
    } else if (value === null) {
      add(Buffer.from([10]))
    } else {
      check(typeof value === 'string' && value.length <= MAX_BYTES)
      // References share the original string definition until a field diverges.
      // A changed definition must not implicitly change a later reference.
      const group = f.stringID && groups.get(f.stringID)
      const existing = group && group.get(value)
      if (existing) {
        add(Buffer.from([9]))
        add(int(existing))
        continue
      }
      const id = f.stringID && !group ? f.stringID : ++nextID
      check(id <= MAX_BYTES)
      if (f.stringID) {
        if (group) group.set(value, id)
        else groups.set(f.stringID, new Map([[value, id]]))
      }
      add(Buffer.from([6]))
      add(int(id))
      let n = Buffer.byteLength(value)
      check(total + n <= MAX_BYTES)
      const prefix: number[] = []
      while (n >= 128) {
        prefix.push((n & 127) | 128)
        n >>>= 7
      }
      add(Buffer.from([...prefix, n]))
      const bytes = Buffer.from(value)
      check(utf8.decode(bytes) === value)
      add(bytes)
    }
  }
  add(Buffer.from([11]))
  return Buffer.concat(parts, total)
}
