import { defineConfig } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue(), {
    name: 'everpine-version-shell',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) return
      const path=resolve(options.dir,'sw.js')
      const source=readFileSync(path,'utf8')
      const version=createHash('sha256').update(readFileSync(resolve(options.dir,'index.html'))).update(source).digest('hex').slice(0,16)
      const worker=source.replace(/everpine-static-v3-shell-[a-f0-9]+(?=['"])/,'everpine-static-v3-shell-'+version)
      if(!worker.includes('everpine-static-v3-shell-'+version)) throw new Error('Missing service worker cache version')
      writeFileSync(path,worker)
    },
  }],
  server: { host:'127.0.0.1', proxy:{'/api':'http://127.0.0.1:8787'} }
})
