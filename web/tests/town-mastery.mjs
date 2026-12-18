import assert from 'node:assert/strict'
import {masteryKey,readStamps,saveStamp} from '../src/town/mastery.ts'
import {games} from '../src/town/life.ts'

const guest=masteryKey('v-a',null)
const local=masteryKey('v-a',0)
const other=masteryKey('v-b',0)
const original=new Map([['ep.souvenirs.v-a.guest','["焦糖雪团"]'],['ep.journal.v1.v-a.guest','{"route":["fire"]}']])
const data=new Map(original)
const storage={
 getItem:key=>data.get(key)??null,
 setItem:(key,value)=>data.set(key,value)
}
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage})
// Practice souvenirs do not count as challenge wins.
assert.equal(readStamps(guest,games).size,0)
assert.equal(saveStamp(guest,'toast'),true)
assert.equal(saveStamp(guest,'toast'),true)
assert.equal(saveStamp(guest,'bakery'),true)
assert.equal(data.size,original.size+2)
assert.deepEqual(readStamps(guest,games),new Set(['toast','bakery']))
assert.equal(readStamps(local,games).size,0)
assert.equal(readStamps(other,games).size,0)
for(const id of games)assert.equal(saveStamp(local,id),true)
assert.deepEqual(readStamps(local,games),new Set(games))
assert.deepEqual(readStamps(guest,games),new Set(['toast','bakery']))
for(const [key,value] of original)assert.equal(data.get(key),value)
data.set(other+'fish','bad-data')
data.set(other+'unknown','1')
assert.equal(saveStamp(other,'fish'),false)
assert.equal(data.get(other+'fish'),'bad-data')
assert.equal(readStamps(other,games).size,0)
storage.setItem=()=>{throw Error('quota')}
assert.equal(saveStamp(other,'toast'),false)
assert.equal(saveStamp(guest,'toast'),true)
storage.getItem=()=>{throw Error('blocked')}
assert.equal(saveStamp(guest,'light'),false)
assert.equal(readStamps(guest,games).size,0)
console.log('PASS town mastery storage, all games, repeated wins, isolation, unknown values, unavailable storage')
