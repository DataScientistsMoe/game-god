// Runs from an unpacked release. Never copy files into a Steam installation.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, readFileSync, mkdirSync, mkdtempSync, cpSync, symlinkSync, renameSync, rmSync, chmodSync, openSync, closeSync, lstatSync } from 'node:fs'

const base=dirname(fileURLToPath(import.meta.url))
const steam=join(homedir(),'Library/Application Support/Steam')
const libraries=new Set([steam])
const vdf=join(steam,'steamapps/libraryfolders.vdf')
if(existsSync(vdf)) for(const m of readFileSync(vdf,'utf8').matchAll(/"path"\s+"(\/[^"]+)"/g)) libraries.add(m[1])

const standalone=new Set(['Hades','Terraria','NewsTower','Balatro','Vengeance','Alliance'])
const games=[
  ['2379780','17459173','Balatro','Balatro','Balatro.app'],
  ['2849080','22337238','Alliance','Kingdom Rush Alliance','Kingdom Rush Alliance.app'],
  ['1367550','22944017','Vengeance','Kingdom Rush Vengeance','Kingdom Rush Vengeance.app'],
  ['1145360','10929685','Hades','Hades','Game.macOS.app'],
  ['105600','27049944','Terraria','Terraria','Terraria.app'],
  ['1649950','26082946','NewsTower','News Tower','News Tower.app'],
  ['4243990','27492202','PathOfIdle','PathOfIdle','PathOfIdle.app'],
  ['1043260','23600457','GladiatorManager','Gladiator Guild Manager','Gladiator Manager.app'],
  ['413150','16826371','StardewValley','Stardew Valley',''],
  ['535930','20226401','TwoPointHospital','TPH','TPH.app'],
]
const work=mkdtempSync(join(base,'.setup-'))
const run=(cmd,...args)=>execFileSync('/usr/bin/'+cmd,args,{stdio:'inherit'})
function get(file,url,hash){
  const path=join(work,file)
  if(!existsSync(path))run('curl','-fsSL','--retry','2','--proto','=https',url,'-o',path)
  const actual=createHash(hash.length===64?'sha256':'sha512').update(readFileSync(path)).digest('hex')
  if(actual!==hash)throw Error('校验失败 / Checksum mismatch '+file)
  return path
}
function configure(id,build,name,dir,app){
  const target=join(base,name)
  const root=[...libraries].map(lib=>join(lib,'steamapps')).find(a=>existsSync(join(a,'appmanifest_'+id+'.acf')))
  if(!root){console.log(name,'· 未安装，跳过 / Not installed, skipped');return}
  const acf=readFileSync(join(root,'appmanifest_'+id+'.acf'),'utf8')
  const fields=Object.fromEntries([...acf.matchAll(/"(\w+)"\s+"([^"]*)"/g)].map(m=>[m[1].toLowerCase(),m[2]]))
  const game=join(root,'common',dir,app)
  if(fields.appid!==id||fields.installdir!==dir||fields.buildid!==build||fields.stateflags!=='4'||!existsSync(join(game,'Contents')))
    throw Error('请确认安装和版本 / Check installation. Required Steam build '+build)
  if(existsSync(target)){
    if(lstatSync(target).isSymbolicLink()||!existsSync(join(target,'.gamegod-ready')))throw Error('目录已存在，未替换 / Existing folder left intact')
    console.log(name,'· 已设置 / Already configured')
    return
  }
  const dest=join(work,name)
  mkdirSync(dest)
  console.log(name,'· 正在配置 / Setting up')
  if(app && !standalone.has(name))symlinkSync(game,join(dest,app))
  if(name==='PathOfIdle'){
    const zip=get('melon.zip','https://github.com/LavaGang/MelonLoader/releases/download/v0.7.5/MelonLoader.MacOS.x64.zip','8ac5112f34475063df12922c6d4321cc3452aae14ba4799a5e421a589de8ac25')
    run('unzip','-q',zip,'MelonLoader/*','MelonLoader.Bootstrap.dylib','-d',dest)
    const runtime=join(dest,'runtime')
    mkdirSync(runtime)
    const dotnet=get('runtime.tgz','https://builds.dotnet.microsoft.com/dotnet/Runtime/6.0.36/dotnet-runtime-6.0.36-osx-x64.tar.gz','8121a98ac7bc936074c2eb82aa45dae1ba8745c8808870ffb400302a267df71bfaf394e5c6273ad6c7a2ec408740ab369a03ac80aff2d49621ae131f7490ad50')
    run('tar','-xzf',dotnet,'-C',runtime)
  }else if(name==='StardewValley'){
    const source=join(game,'Contents/MacOS')
    if(existsSync(join(source,'Mods'))||existsSync(join(source,'StardewModdingAPI')))
      throw Error('需要原版星露谷 / A clean Steam install is required')
    const bin=join(dest,'Contents/MacOS')
    cpSync(source,bin,{recursive:true,verbatimSymlinks:true})
    cpSync(join(game,'Contents/Info.plist'),join(dest,'Contents/Info.plist'))
    symlinkSync(join(game,'Contents/Resources'),join(dest,'Contents/Resources'))
    const zip=get('farm.zip','https://github.com/Pathoschild/SMAPI/releases/download/4.5.2/SMAPI-4.5.2-installer.zip','dd01ddca7b566bfe0d3b3d2d03833496abc56c53da976241f2ab443f5484acc4')
    const data=join(work,'smapi.zip')
    const fd=openSync(data,'wx')
    try{execFileSync('/usr/bin/unzip',['-p',zip,'*/internal/macOS/install.dat'],{stdio:['ignore',fd,'inherit']})}
    finally{closeSync(fd)}
    run('unzip','-oq',data,'-d',bin)
    cpSync(join(bin,'Stardew Valley.deps.json'),join(bin,'StardewModdingAPI.deps.json'))
    chmodSync(join(bin,'StardewModdingAPI'),0o755)
  }else if(!standalone.has(name)){
    const zip=get('bep.zip','https://github.com/BepInEx/BepInEx/releases/download/v5.4.23.6/BepInEx_macos_universal_5.4.23.6.zip','2e711e21f6570da964fce4654b1976500dbe043f61778bce0008500078564638')
    run('unzip','-q',zip,'-d',dest)
    chmodSync(join(dest,'run_bepinex.sh'),0o755)
  }
  if(name!=='Vengeance')cpSync(join(base,'Adapters',name),dest,{recursive:true})
  closeSync(openSync(join(dest,'.gamegod-ready'),'wx'))
  renameSync(dest,target)
  console.log(name,'· 就绪 / Ready')
}
try{
  for(const g of games){
    try {configure(...g)}
    catch(e){console.error(g[2],e.message);process.exitCode=1}
  }
}finally{rmSync(work,{recursive:true,force:true})}
console.log('打开 / Open GameGod/GameGod.app')
