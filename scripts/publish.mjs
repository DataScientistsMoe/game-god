import { lstatSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'

const stat = path => lstatSync(path, { throwIfNoEntry: false })

// Only replace explicitly managed outputs. Never descend through a link, or
// let a compile step publish anything to the save archive.
function target(root, relative) {
  const parts = relative.split('/')
  if (parts.some(p => !p || p === '..' || p === '.') || ['backups','.building','.previous'].includes(parts[0].toLowerCase()))
    throw Error('Invalid output: ' + relative)
  let path = root
  for (const part of parts) {
    path = join(path, part)
    if (stat(path)?.isSymbolicLink()) throw Error('Refusing linked output: ' + path)
  }
  return path
}

// The staging directory also serializes builds. Old files stay on this volume
// until the entire batch (including the ZIP and its checksum) has passed checks.
export function buildOnce(root, prepare, verify = () => {}) {
  mkdirSync(root, {recursive:true})
  if (!stat(root).isDirectory()) throw Error('Invalid build root: ' + root)
  const stage = join(root, '.building')
  mkdirSync(stage, {mode:0o700})
  let cleanup = true
  try {
    const outputs = prepare(stage)
    const moves = outputs.map(relative => {
      const from = target(stage, relative)
      const to = target(root, relative)
      const source = stat(from), existing = stat(to)
      if (!source || (source.isFile() && !source.size) ||
          (existing && existing.isDirectory() !== source.isDirectory()))
        throw Error('Missing or incompatible output: ' + relative)
      return { from, to, old: existing && join(stage, '.previous', relative) }
    })
    const undo = []
    try {
      for (const {from, to, old} of moves) {
        mkdirSync(dirname(to), {recursive:true})
        if (old) {
          mkdirSync(dirname(old), {recursive:true})
          renameSync(to, old)
          undo.push(() => renameSync(old, to))
        }
        renameSync(from, to)
        undo.push(() => renameSync(to, from))
      }
      verify()
    } catch (error) {
      const errors = [error]
      for (const restore of undo.reverse()) {
        try { restore() } catch (e) { errors.push(e) }
      }
      if (errors.length > 1) {
        cleanup = false
        throw new AggregateError(errors, 'Rollback incomplete. Recovery files kept at ' + stage)
      }
      throw error
    }
  } finally {
    if (cleanup) rmSync(stage, {recursive:true,force:true})
  }
}
