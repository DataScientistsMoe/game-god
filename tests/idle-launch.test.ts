import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// Exercise the launcher's actual argument construction. Intercept exec in the
// test shell so this never starts Steam, the game, or a real loader.
test('Path of Idle disables ReadyToRun for both direct and Rosetta launches', {skip:process.platform !== 'darwin'}, () => {
  const root=realpathSync(mkdtempSync(join(tmpdir(),'idle launcher ')))
  try {
    const app=join(root,'PathOfIdle.app')
    const binary=join(app,'Contents/MacOS/PathOfIdle')
    mkdirSync(join(app,'Contents/MacOS'),{recursive:true})
    writeFileSync(binary,'',{mode:0o700})
    writeFileSync(join(app,'Contents/Info.plist'),'<plist version="1.0"><dict><key>CFBundleExecutable</key><string>PathOfIdle</string></dict></plist>')
    writeFileSync(join(root,'MelonLoader.Bootstrap.dylib'),'')
    copyFileSync('PathOfIdle/melonloader-launch.sh',join(root,'melonloader-launch.sh'))
    for(const arch of ['x86_64','universal']){
      const out=execFileSync('/bin/bash',['-c',`
        file(){ printf '%s\\n' "$TEST_ARCH"; }
        exec(){ printf '%s\\n' "$DOTNET_ReadyToRun" "$DOTNET_TieredCompilation" "$@"; exit 0; }
        source ./melonloader-launch.sh
      `,'test',app,'--melonloader.basedir',root],{
        cwd:root, encoding:'utf8',
        env:{...process.env,TEST_ARCH:arch,MELONLOADER_NO_TERMINAL:'1',DOTNET_ReadyToRun:'1'}
      }).trim().split('\n')
      assert.deepEqual(out.slice(0,2),['0','0'])
      assert.deepEqual(out.slice(-3),[binary,'--melonloader.basedir',root])
      if(arch==='x86_64'){
        assert.deepEqual(out.slice(2,4),['/usr/bin/arch','-x86_64'])
        assert(out.includes('DOTNET_ReadyToRun=0'))
      }else assert.equal(out.length,5)
    }
  } finally { rmSync(root,{recursive:true,force:true}) }
})
