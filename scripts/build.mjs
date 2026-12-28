import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, symlinkSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { buildOnce } from './publish.mjs'

process.chdir(resolve(import.meta.dirname, '..'))
const root = resolve('../Game-God-Builds')
const [mode, ...args] = process.argv.slice(2)
const run = (exe, ...argv) => execFileSync(exe,argv,{stdio:'inherit'})
const mac = mode === 'mac' || mode === 'release'
const packaging = mode === 'release' || mode === 'package'
const releaseFiles = ['Releases/GameGod-macOS-arm64.zip','Releases/SHA256SUMS.txt']
const runners = {
  battle: ['GladiatorManager','battle','BepInEx/plugins/GameGod.Battle.dll','启动角斗士模组版.command'],
  hospital: ['TwoPointHospital','hospital','BepInEx/plugins/GameGod.Hospital.dll','启动双点医院模组版.command'],
  farm: ['StardewValley','farm','Contents/MacOS/Mods/GameGod/GameGod.Farm.dll',
    'Contents/MacOS/Mods/GameGod/manifest.json','启动星露谷模组版.command']
}
const workshop = {
  Hades:'Hades.lua', Terraria:'GameGod.exe', NewsTower:'GameGod.News.dll',
  Alliance:'Alliance.lua', Balatro:'Balatro.lua', Vengeance:'Vengeance.dylib'
}

// On updates leave player settings, loadouts and private game copies in place.
function runner(stage, name, marker, ...files) {
  const dest = join(root,name)
  if (!lstatSync(dest,{throwIfNoEntry:false})) {
    if (process.platform === 'darwin') run('chflags','hidden',join(stage,name))
    return [name]
  }
  if (!lstatSync(dest).isDirectory() || !lstatSync(join(dest,'.gamegod-'+marker),{throwIfNoEntry:false})?.isFile())
    throw Error('Unrecognized runner, left intact: ' + dest)
  return files.map(file => name+'/'+file)
}

function prepare(stage) {
  const script = file => run('/bin/bash', file, '--stage', stage, ...args)
  if (mode === 'package') {
    script('release/package.sh')
    return releaseFiles
  }
  if (Object.hasOwn(runners,mode)) {
    const spec = runners[mode]
    script(spec[0]+'/build.sh')
    return runner(stage,...spec)
  }
  if (mode === 'workshop') {
    script('Workshop/build.sh')
    return Object.entries(workshop).flatMap(([name,file]) => runner(stage,name,'ready',file))
  }
  if (mode === 'idle') {
    script('PathOfIdle/build.sh')
    return ['PathOfIdle/Mods/PathOfIdleGameEditor.dll','PathOfIdle/melonloader-launch.sh','PathOfIdle/启动放置之路模组版.command']
  }
  if (mode !== 'web' && !mac) throw Error('Unknown build: '+mode)
  const app = join(stage,'GameGod')
  mkdirSync(app)
  const bin = name => resolve('node_modules/.bin',name)
  run(bin('tsc'),'--noEmit')
  run(bin('vite'),'build','web','--outDir',join(app,'web'),'--emptyOutDir')
  run(bin('esbuild'),'server/index.ts','--bundle','--platform=node','--format=esm','--outfile='+join(app,'server.mjs'))
  run('cp','启动GameGod.command',app)
  const files = ['GameGod/web','GameGod/server.mjs','GameGod/启动GameGod.command']
  if (mac) {
    script('macOS/build.sh')
    // Keep the .app directory identity for existing desktop Finder aliases.
    files.push('GameGod/GameGod.app/Contents')
  }
  if (mode === 'release') {
    script('release/package.sh')
    files.push(...releaseFiles)
  }
  return files
}

function shortcut(name, path) {
  if (process.platform !== 'darwin') return
  const link = join(root,name)
  if (!lstatSync(link,{throwIfNoEntry:false})) symlinkSync(path,link)
}

buildOnce(root, prepare, () => {
  if (mac) run('codesign','--verify','--strict',join(root,'GameGod/GameGod.app'))
  if (packaging) execFileSync('shasum',['-a','256','-c','SHA256SUMS.txt'],{cwd:join(root,'Releases'),stdio:'inherit'})
})
if (mac) shortcut('00 启动 GameGod','GameGod/GameGod.app')
if (packaging) shortcut('01 安装包 GameGod','Releases')
console.log(packaging ? join(root,'Releases/GameGod-macOS-arm64.zip') : root)
