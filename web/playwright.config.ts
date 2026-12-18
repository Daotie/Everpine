import {defineConfig} from '@playwright/test'
const port = process.env.EVERPINE_TEST_PORT || '8787'
if(!/^\d{4,5}$/.test(port)) throw Error('Invalid loopback test port')
export default defineConfig({
  testDir:'tests',
  workers:1,
  timeout:240000,
  expect:{timeout:30000},
  use:{baseURL:'http://127.0.0.1:'+port,channel:'msedge',headless:true,reducedMotion:'reduce',viewport:{width:1366,height:820},actionTimeout:35000,navigationTimeout:60000},
  reporter:'list'
})
