import { ref } from 'vue'
const key = 'everpine.persona.v1'
export const faces = ['松枝','月亮','雪花','铃铛','雪屋','星星']
export const persona = ref({ name: '', face: 0 })
export function updatePersona(name: string, face: number) {
  const clean = {name: name.trim().slice(0,24), face: Number.isInteger(face) && faces[face] ? face : 0}
  try {
    if(!clean.name && !clean.face) localStorage.removeItem(key)
    else localStorage.setItem(key,JSON.stringify(clean))
    persona.value=clean
    return true
  } catch { return false }
}
function load() {
  try {
    const { name,face } = JSON.parse(localStorage.getItem(key) || '{}')
    persona.value={ name: typeof name==='string' ? name.slice(0,24) : '', face: Number.isInteger(face) && faces[face] ? face : 0 }
  } catch { persona.value={name:'',face:0} }
}
load()
window.addEventListener('storage',e=>{ if(e.key===key || !e.key) load() })
