import {execFile} from 'node:child_process'
import {copyFile,mkdtemp,rename,rm,writeFile,readFile} from 'node:fs/promises'
import {constants} from 'node:fs'
import {join} from 'node:path'
import {promisify} from 'node:util'


const run=promisify(execFile)
export async function prepareLove(original:string,destination:string,root:string,script:string,practiceIdentity?:string){
 const work=await mkdtemp(join(root,'.love-'))
 try{
   const zip=join(work,'mod.zip')
   await copyFile(original,zip,constants.COPYFILE_FICLONE)
   const base=await run('/usr/bin/unzip',['-p',original,'main.lua'],{encoding:'buffer',maxBuffer:8*1024*1024})
   await writeFile(join(work,'ggBase.lua'),base.stdout)
   const opts='local options={}\nfor key,value in string.gmatch(os.getenv("GAMEGOD_PLAN") or "","(%a+)=(%d+)") do options[key]=tonumber(value) end\n'
   const adapter=opts+(await readFile(script,'utf8')).replace('GAMEGOD_OPTIONS','options')
   await writeFile(join(work,'main.lua'),'assert(love.filesystem.load("ggBase.lua"))()\n'+adapter)
   const files=['ggBase.lua','main.lua']
   if(practiceIdentity){
     const conf=await run('/usr/bin/unzip',['-p',original,'conf.lua'],{encoding:'utf8',maxBuffer:1024*1024})
     await writeFile(join(work,'conf.lua'),conf.stdout+`\nlocal baseConf = love.conf
function love.conf(t)
  baseConf(t)
  if os.getenv("GAMEGOD_BALATRO_PRACTICE") == "1" then
    t.identity = ${JSON.stringify(practiceIdentity)}
  end
end
`)
     files.push('conf.lua')
   }
   await run('/usr/bin/zip',['-q','-0',zip,...files],{cwd:work})
   await rename(zip,destination)
 }finally{await rm(work,{recursive:true,force:true})}
}
