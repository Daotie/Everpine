import type {Place} from './venues'
import {places} from './places'
import {book, games, coop, type Game} from './life'

export type Journal={route:Place[],done:Place[],stars:Place[]}
export type Entry={place:Place,game?:Game,title:string,prize:string}
export const stops=Object.keys(places) as Place[]
export const entries:Entry[]=games.map(game=>({
 place:book[game][0],game,title:book[game][1],prize:book[game][3]
}))
for(const place of Object.keys(coop) as (keyof typeof coop)[]){
 entries.push({place,title:coop[place][0],prize:coop[place][2]})
}

const fallback=new Map<string,string>()
export const journalKey=(slug:string,slot:number|null)=>'ep.journal.v1.'+slug+'.'+(slot??'guest')
function valid(list:unknown):Place[]{
 if(!Array.isArray(list))return []
 return Array.from(new Set(list.filter((p):p is Place=>stops.includes(p))))
}
export function readJournal(key:string):Journal{
 try{
  const raw=fallback.get(key)??localStorage.getItem(key)
  const data=raw&&JSON.parse(raw)
  const route=valid(data?.route)
  return {route,done:valid(data?.done).filter(s=>route.includes(s)),stars:valid(data?.stars)}
 }catch{return {route:[],done:[],stars:[]}}
}
export function writeJournal(key:string,data:Journal){
 const raw=JSON.stringify({route:data.route,done:data.done,stars:data.stars})
 try{localStorage.setItem(key,raw);fallback.delete(key);return true}
 catch{fallback.set(key,raw);return false}
}
export const temporary=(key:string)=>fallback.has(key)
// Only the actual arrival callback should mark a stop. A cancelled walk stays pending.
export function recordArrival(slug:string,slot:number|null,place:Place){
 const key=journalKey(slug,slot),data=readJournal(key)
 if(data.route.includes(place)&&!data.done.includes(place)){
  data.done.push(place)
  writeJournal(key,data)
 }
 return data
}
