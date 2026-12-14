import { rm, readFile, readdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { build } from 'esbuild'
import { resolve } from 'node:path'

if (!(await readdir('test')).some(x => x.endsWith('.test.mjs'))) throw Error('未找到離線測試。')
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
await rm('lib', { recursive: true, force: true })
const check = spawnSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '-p', '.'], { stdio: 'inherit' })
if (check.status !== 0) process.exit(check.status || 1)
const shared = { format: 'esm', target: 'es2022', bundle: true, define: { __VERSION__: JSON.stringify(pkg.version) } }
await build({ ...shared, platform:'node', packages:'external', entryPoints:['src/index.ts'], outfile:'lib/index.js' })
await rm('lib/webui', { recursive: true, force: true })
await build({ ...shared, platform:'browser', loader:{'.css':'text'}, entryPoints:['src/webui/index.ts'],
  external:['react', 'react/jsx-runtime', 'react-dom', '@luckylillia-dev/plugin-sdk/webui'], outfile:'lib/webui/index.js' })
