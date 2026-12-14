import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { zipSync, unzipSync, strToU8 } from 'fflate'
import { build } from 'esbuild'
import { strict as assert } from 'node:assert'

const test = process.argv.includes('--test')
const { name, version, type, description, main, files, llbot, peerDependencies } = JSON.parse(await readFile('package.json','utf8'))
const manifest = { name, version, type, description, main, files, llbot, peerDependencies }
const { inject } = await import('../lib/index.js')
assert.deepEqual(inject, llbot.service.required)
const utf8 = new TextDecoder('utf-8', { fatal: true })
const poems = await readFile('assets/poem.txt')
assert(utf8.decode(poems).trim(), '詩句檔為空。')
const installer = utf8.decode(await readFile('安裝.cmd')).replace(/\r?\n/g,'\r\n')
const entry = test ? (await build({
  entryPoints:['src/index.ts'], platform:'node', format:'esm', bundle:true, packages:'external',
  target:'es2022', write:false, define:{ __VERSION__:JSON.stringify(version) },
  plugins:[{name:'simulation',setup(api){
    api.onResolve({filter:/^\.\/bot\/lillia\.js$/}, () => ({path: new URL('../test/desktop.mjs',import.meta.url).href,namespace:'sim'}))
    api.onLoad({filter:/.*/,namespace:'sim'},async arg=>({ contents:await readFile(new URL(arg.path),'utf8'),loader:'js' }))
  }}]
})).outputFiles[0].contents : await readFile(main)
const root = 'BNAuth_QQBot'
const archive = {
  [root+'/plugin/package.json']:strToU8(JSON.stringify(manifest,null,2)+'\n'),
  [root+'/plugin/'+main]:entry,
  [root+'/plugin/'+llbot.webui]:await readFile(llbot.webui),
  [root+'/poem.txt']:poems,
  [root+'/安裝.cmd']:strToU8(installer)
}
for (const data of Object.values(archive)) assert(data.length)
assert.equal(utf8.decode(entry).includes('QQBOT_SIMULATION'),test)
const zip = zipSync(archive, { level:9, mtime:new Date(2020,0,1) })
assert.deepEqual(Object.keys(unzipSync(zip)),Object.keys(archive))
await mkdir('dist',{recursive:true})
const out = 'dist/'+root+'-'+version+(test?'-test':'')+'.zip'
await writeFile(out,zip)
console.log(out)
