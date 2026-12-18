import {dot,g,line,oval,path,sparkle} from './art'

// Tree crowns share a 112-unit square, centred on the original tree tip.
// The same vectors are used for the picker, live tree and exported invitation.
export const topperNames=['金色罗盘','月牙铃','丝绒结','极光晶簇','信鸽','绒帽熊','琉璃雪花','星灯'] as const
export const foregroundNames=['原景','流星星图','冬夜飞灯','雪地小客'] as const

const ivory='#fff8da', pearl='#fffdf3', gold='#ffc85d', copper='#d87b37', ink='#233953'
const ice='#a2d6ef', pine='#1f6c63', red='#c43f43'
const n=(value:number)=>Number(value.toFixed(2))
const move=(x:number,y:number,body:string,scale=1,angle=0)=>
  g('translate('+n(x)+' '+n(y)+') rotate('+angle+') scale('+Number(scale.toFixed(4))+')',body)
const mirror=(body:string)=>body+g('scale(-1 1)',body)
const around=(count:number,shape:(i:number)=>string)=>Array.from({length:count},(_,i)=>g('rotate('+360*i/count+')',shape(i))).join('')
const fade=(opacity:number,shape:string)=>'<g opacity="'+opacity+'">'+shape+'</g>'
function gradient(id:string,colors:string[],radial=false){
  const tag=radial?'radialGradient':'linearGradient'
  const stops=colors.map((color,i)=>'<stop offset="'+n(100*i/(colors.length-1))+'%" stop-color="'+color+'"/>').join('')
  return '<'+tag+' id="'+id+'" '+(radial?'':'x2="0" y2="1"')+'>'+stops+'</'+tag+'>'
}
function svg(body:string,width:number,height:number,defs='',x=0,y=0){
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="'+x+' '+y+' '+width+' '+height+'" stroke-linecap="round" stroke-linejoin="round"><defs>'+defs+'</defs>'+body+'</svg>'
}

function compass(){
  const beam=path('M-9-9L0-49L9-9L0 0Z','#f2aa41',ivory,2.1)
    +path('M0-47V0L-8-10Z','#fff4b0')
  return dot(0,0,31,'#b96033')+dot(0,0,29,ivory)+dot(0,0,26,'#366478')
    +around(24,()=>line('M0-21V-24',gold,1.4))
    +around(8,i=>i%2?g('scale(.82)',beam):beam)
    +dot(0,0,12,'#b46133')+dot(0,0,10,ivory)+dot(0,0,7,'#328985')+sparkle(-2,-1,5,pearl)
}

function moon(){
  return '<defs>'+gradient('ep-moon',['#fff6c1','#ffce6b','#df8735'])+'</defs>'
    +path('M5-42C-47-47-62 20-16 37C8 46 32 34 41 13C1 29-21-12 5-42Z','url(#ep-moon)',ivory,2.5)
    +path('M-35 14Q-19 38 12 24Q31 29 40 14Q16 54-24 31Z','#e5893870')
    +line('M-33-11Q-27-30-12-34',pearl,3)
    +oval(-28,6,4.3,5,'#df9640')+dot(-18,15,2.5,'#eea742')
    +line('M3-42Q20-41 21-24',gold,1.8)
    +dot(13,-38,2.5,pearl)
    +dot(21,-6,4.6,copper)
    +path('M7-7Q11-10 11-17C11-30 31-30 31-17Q31-10 35-7Z',gold,ivory,2)
    +line('M15-17Q15-21 18-22',pearl,2.5)
    +line('M8-7H34',ivory,3)
    +sparkle(39,-31,7,pearl)+sparkle(1,-16,4.6,ivory)
}

function velvet(){
  const half=path('M3-5Q22 17 40 30L26 32L23 44Q8 31 1 10Z',red,'#ffcb81',2.1)
    +path('M7 5Q20 17 32 28L26 28L16 23Z','#fe7052')
    +path('M0-4C18-33 42-40 46-26C54 0 45 30 9 8L0 5Z','#e64946','#ffdc96',2.2)
    +path('M45-26C43-17 37-15 32-10Q14-10 9-1Q14-20 35-25Z','#fe8068')
    +path('M8 3C29-15 50-4 44 10C40 19 20 13 8 3Z','#901c39')
    +line('M14 4Q38-6 43 5','#e87a56',1.8)
    +line('M26-24Q33-29 39-28','#ffbb87',2.8)
  return mirror(half)+dot(0,0,12,'#ac482f')+dot(0,0,10.5,gold)
    +dot(0,0,7.5,ivory)+dot(-2,-2,3.4,pearl)
    +sparkle(49,-10,5,ivory)
}

function geode(){
  const shard=path('M0-46L18-21L12 22L0 36L-13 22L-19-20Z','#95d6e2','#e3ffff',2.1)
    +path('M0-45L5-14L-18-20Z','#f4f8ff')+path('M0-45L17-21L5-14Z','#98f9de')
    +path('M-18-19L5-14L0 34L-12 21Z','#81e4fc')
    +path('M5-14L17-21L11 22L0 34Z','#5498d7')
    +path('M5-14L12 7L0 34Z','#6a71b4')
    +path('M-18-19L0 30L-12 21Z','#baabf4')
    +line('M-17-20L5-14L16-20M5-14L1 22',ivory,1.25)
  return mirror(move(21,11,shard,.72,32))
    +move(0,-3,shard)
    +path('M-28 19L-12 26L0 23L13 26L28 19L16 33L0 39L-16 33Z',gold,ivory,2)
    +path('M0 22L8 31L0 43L-8 31Z','#9860aa',ivory,1.8)
    +sparkle(17,-24,9,pearl)+sparkle(-37,-15,5.5,ivory)+sparkle(-7,8,6,pearl)
}

function dove(){
  return path('M-14 7Q-35-7-15-40Q-10-27 12-17L19-2Z','#b1cee5',ivory,2)
    +path('M-10 10Q1-12 15-16C17-34 39-35 40-18Q41-6 26-1Q12 22-9 21L-33 34L-34 26L-46 25L-43 18L-50 13L-28 11Z',pearl,'#c8e5ef',1.9)
    +path('M-42 24L-16 15Q9 18 22-1Q14 17-9 20L-32 32L-33 25Z','#c5dfec')
    +path('M13-5Q-5-17-44-30Q-43-23-36-18Q-48-18-45-13Q-43-7-34-3C-44 4-23 18 0 9Q15 6 13-5Z',pearl,'#c8e5ef',2)
    +line('M-36-18L-17-10M-34-3L-18 0','#bad5e5',2)
    +dot(32,-21,2.6,ink)+dot(31,-22,.85,pearl)
    +path('M39-21L50-16L39-14Z',gold)
    +line('M45-16Q45 2 33 11','#f7cb6a',1.8)
    +move(29,20,path('M-16-11H16V11H-16Z',ivory,'#d3904a',1.8)
      +line('M-15-10L0 2L15-10M-15 10L-4-1M15 10L4-1','#d3904a',1.4)
      +dot(0,0,4,red),1,12)
    +sparkle(-27,-35,5.5,gold)
}

function winterBear(){
  const ear=dot(27,-10,12,'#9e503c')+dot(27,-11,11,'#d7854f')+dot(27,-10,6.5,'#904536')
  const eyes=oval(14,7,3.2,4,ink)+dot(13,5.6,1,pearl)+oval(23,14,4.5,2.6,'#ef836a')
  return path('M-22 24Q1 29 26 22L35 42L23 40L18 48L3 33L-22 36Z','#c1323c',ivory,1.8)
    +path('M-26 22Q6 28 24 21L29 31Q5 43-28 34Z','#de3d46','#8b3a32',1.6)
    +line('M-19 27L-20 34M-13 28L-14 35M12 28L13 34M18 26L20 32',gold,2)
    +mirror(ear)+oval(0,6,33,25,'#eeaa68')+oval(0,18,15,11,'#ffeacc')+mirror(eyes)
    +oval(0,14,6,4.2,'#4e3940')+line('M0 18V20M0 20Q-4 25-7 21M0 20Q4 25 7 21','#4e3940',1.8)
    +path('M-27-11Q-25-46 4-41Q21-40 33-30L22-24L27-6Z','#e34449','#9a323c',2)
    +line('M-16-24Q-10-35 0-35','#ff9984',3)
    +dot(32,-31,9,ivory)+dot(34,-33,6,pearl)
    +path('M-26-16Q-10-22 25-14Q34-10 26-4Q0-9-26-5Q-34-10-26-16Z',pearl,'#b5d6e7',1.7)
    +sparkle(-6,-28,5,ivory)
}

function flake(){
  const arm='M0 0V-43M-11-32L0-22L11-32M-6-39L0-33L6-39'
  return around(6,()=>line(arm,'#72b7df',6.4)+dot(0,-45,5,ice))
    +around(6,()=>line(arm,pearl,4.5)+dot(0,-45,3.6,ivory))
    +around(6,()=>g('rotate(30)',path('M-5-15L0-26L5-15Z','#b8edff',pearl,1.5)))
    +path('M0-16L14-8L14 8L0 16L-14 8L-14-8Z',gold,ivory,1.8)
    +dot(0,0,9,'#4d91c9')+dot(0,-1,7,'#6ec9dc')+sparkle(-1,-1,5,pearl)
}

function nightLamp(){
  const sprig=move(9,32,line('M0 0Q13 1 31-9','#21594c',2)
    +path('M13-2Q9-17 26-19Q25-7 13-2M17-3Q33-12 39-7Q29 4 17-3M10 0Q17-2 23 8Q13 11 10 0','#41a780')
    +dot(8,-2,5,'#a12b3b')+dot(7,-3,4.3,'#f15a4d')+dot(12,4,3.8,red)+dot(6,-5,1.3,ivory))
  return '<defs>'+gradient('ep-window',['#ffb242','#ffe78e','#fff4c5','#ffab30'])+'</defs>'
    +dot(0,-33,12,gold)+dot(0,-33,9,ink)
    +path('M-27-15H27L21 30H-21Z','url(#ep-window)',ink,4)
    +line('M-26-13L-20 27M26-13L20 27M-14-13L-10 27M14-13L10 27',copper,2)
    +line('M0-13V-7',copper,1.7)+path('M0-7L4 1L13 3L6 9L8 18L0 14L-8 18L-6 9L-13 3L-4 1Z',pearl,'#e5952c',1.5)
    +path('M-32-12L-8-30H8L32-12Z',pine,ivory,2)
    +path('M-31-13L-10-29H10Q11-18 2-20Q-3-14-9-19Q-17-11-31-13Z',pearl)
    +path('M-21 26H21L27 37H-27Z',ink,ivory,2)
    +line('M-12 32H12',gold,2.5)+mirror(sprig)+sparkle(34,-24,7,ivory)
}
const designs=[compass,moon,velvet,geode,dove,winterBear,flake,nightLamp]
export const topperArt=(id:number)=>designs[id]?.()??''
export const topperIcon=(id:number)=>svg(topperArt(id),112,112,'',-56,-56)

// Motifs are positioned independently so portrait and landscape layouts can
// share the drawings without stretching them or obscuring a letter.
export type SceneFrame='wide'|'tall'|'mini'|'poster'
function skyDefs(id:number){
  if(id===1)return gradient('ep-stardust',['#fff4c48f','#f9c3742f','#ffecca00'],true)
    +'<linearGradient id="ep-flight"><stop stop-color="#fff7c6"/><stop offset="1" stop-color="#9dd8ff00"/></linearGradient>'
  if(id===2)return gradient('ep-ember',['#fff8afbb','#ff893a55','#ed503300'],true)
    +gradient('ep-lantern',['#ff7451','#ffb046','#fff49b','#ffca74'])
  return ''
}
function littleStar(x:number,y:number,size:number){
  return dot(x,y,size*2.7,'url(#ep-stardust)')+dot(x,y,size*.35,ivory)+sparkle(x,y,size,pearl)
}
function starMap(){
  const points=[
    [-88,22],[-56,10],[-47,-9],[-22,-25],[2,-11],[24,13],[55,4],[62,-25],[93,-34]
  ]
  const route='M'+points.map(pair=>pair.join(' ')).join('L')
  return '<ellipse transform="rotate(-15)" cx="0" cy="0" rx="102" ry="44" fill="none" stroke="#b8dfea64" stroke-width="1.3" stroke-dasharray="2 6"/>'
    +line(route+'L77 7L55 4M-47-9L-24 16L-56 10M24 13L11 37','#b2dfffbe',1.6)
    +points.map(([x,y],i)=>littleStar(x,y,i%3===1?9:5)).join('')
    +littleStar(-24,16,5.5)+littleStar(11,37,6)+littleStar(77,7,4)+sparkle(29,-31,5,gold)
    +dot(-13,40,2,ivory)+dot(7,-47,1.8,ivory)
}
function comet(){
  return path('M-80 25Q-13-10 102-43L-79 29Z','url(#ep-flight)')
    +line('M-60 32Q5 5 102-26M-87 17Q-4-21 67-42','url(#ep-flight)',1.6)
    +littleStar(-78,27,15)+littleStar(-44,30,5)+littleStar(15,-22,6)
    +dot(-30,-1,2,pearl)+dot(49,-18,1.7,ivory)
}
function skyLantern(){
  return dot(0,0,80,'url(#ep-ember)')
    +path('M-29-32Q-1-43 29-32Q38-6 22 24Q0 34-22 24Q-37-6-29-32Z','url(#ep-lantern)','#ffd891',1.6)
    +path('M-29-32Q-35-3-22 24L-11 27Q-23-9-15-36Z M29-32Q37-5 22 24L13 27Q27-6 18-35Z','#ec4e336a')
    +line('M-14-35Q-21-8-11 26M12-35Q21-12 12 26M-31-16Q3-8 31-16M-26 13Q0 20 25 13','#e06a39a0',1.55)
    +oval(0,24,22,5.3,'#c65a30')+oval(0,24,18,3.5,'#fff7b8')
    +sparkle(0,1,11,pearl)
    +line('M-9 27Q-2 37-10 47M7 27Q16 33 10 41','#ec985b',2.4)
    +dot(-10,48,2.7,ivory)+dot(10,42,2.3,ivory)
}

const branchBerry=dot(0,0,5.4,'#af3635')+dot(-1,-1,4.5,'#e96942')+dot(-2,-3,1.7,ivory)
function robin(){
  return line('M-8 7Q66-17 127 1M37-4Q58-22 52-39M48-1Q111 13 142-12','#482f3b',5)
    +path('M-8-1Q8-15 17-9Q33-22 46-13Q68-20 77-10Q98-14 110-5Q116 2 102 3Q92-1 84 2Q72 2 58-1Q22-6-8 11Z','#e5f6ff','#accbe1',1.7)
    +path('M10-18Q-3-42 22-38Q26-25 10-18M24-10Q21-38 38-45Q48-27 24-10M116-4Q130-31 151-23Q145-6 116-4',pine)
    +line('M30-18L12-32M120-6L141-18','#8bbd95',2)
    +move(17,-13,branchBerry)+move(28,-19,branchBerry,1.15)+move(31,-10,branchBerry)
    +move(126,-8,branchBerry)+move(140,-7,branchBerry,.85)
    +line('M74-19L71-8M85-19L83-8',ink,3)
    +path('M76-41L36-48Q33-44 48-38L36-39Q41-29 70-23Z','#30516d')
    +path('M50-36Q57-57 77-58Q99-78 110-53Q122-20 84-13Q57-12 50-36Z','#284864','#b4d8e8',1.6)
    +path('M68-19Q76-45 90-50Q113-56 112-42Q112-17 84-13Q74-13 68-19Z','#ef7445')
    +path('M70-21Q90-26 104-20Q85-7 70-21Z',ivory)
    +path('M87-42Q68-55 44-37Q45-33 52-30Q77-24 87-42Z','#537da0')
    +line('M55-37Q65-43 76-42','#c1edfa',3)
    +dot(99,-52,4.1,ivory)+dot(100,-52,3,ink)+dot(101,-53,1,pearl)
    +path('M111-52L124-46L112-44Z',gold)
}

function fox(){
  return oval(0,-1,92,9,'#09223d40')
    +path('M-97 0Q-85-12-64-9Q-42-17-14-8Q16-19 53-10Q77-15 89 2Q25 13-97 0Z','#e4f4fe')
    +path('M-58-10Q-54-65-29-74Q12-83 32-50Q57-11 35-6L-36-4Z','#ce5f32','#853d2c',2)
    +oval(4,-24,21,19,'#ffeccd')
    +path('M-11-44L-36-25L-31-22L-36-16Q-23-16-1-33Z','#227880')
    +line('M-26-28L-21-22M-21-31L-15-24','#ffc776',2.9)
    +path('M-19-53Q11-42 35-53L37-41Q15-31-16-41Z','#218691',ink,1.4)
    +line('M-15-47Q9-38 34-47','#8cede0',2.2)
    +move(6,-72,path('M-29-10L-27-41Q-22-44-9-22Q4-27 19-20L40-35L36-5L42 0Q28 28 3 26Q-25 26-38 0Z','#ed8a45','#9e482e',2.2)
      +path('M-25-31L-22-14L-13-21ZM34-26L23-16L31-11Z','#723730')
      +path('M-36 0Q-15-7 1 10Q17-7 41 0Q25 28 4 25Q-23 23-36 0Z','#fff2d7')
      +line('M-19-3Q-14 3-9-3M12-3Q18 2 23-4',ink,2.9)
      +oval(-18,7,5.8,3,'#f6b18b')+oval(22,7,5.8,3,'#f6b18b')
      +oval(3,11,5,3.8,ink)
      +line('M3 14Q4 19 8 16',ink,1.8),1,9)
    +oval(20,-10,14,7,ivory)
    +path('M-46-58C-86-60-94-12-62-5C-28 4 1-6 14-21C-22-14-22-50-46-58Z','#ef883d','#983d2b',2)
    +path('M-12-27Q1-19 15-21Q-1-4-28-5L-22-11L-30-10L-23-19L-29-20Z','#ffedd0')
    +line('M-65-36Q-61-49-46-48','#ffcb7d',3)
    +line('M58-4Q50-28 71-38M55-17L42-23','#4a5448',2.8)
    +path('M59-30Q52-38 54-49Q65-43 59-30M57-14Q67-25 80-19Q74-8 57-14',pine)
    +move(68,-37,branchBerry,1.12)+move(60,-32,branchBerry)+move(72,-27,branchBerry,.9)
}

// Each pair is a fraction of the scene's width and height. Choose the
// smaller limit for each motif to avoid cropping on panoramic previews.
const layouts={
  wide:{
    left:[.516,.215],right:[.895,.298],map:[.19,.31],lamp:[.045,.076],
    fox:[.304,.948],snow:[.172,.231],branch:[.109,.495],fromRight:true
  },
  tall:{
    left:[.167,.412],right:[.855,.364],map:[.31,.4],lamp:[.091,.121],
    fox:[.895,.803],snow:[.19,.31],branch:[.229,.51],fromRight:false
  },
  mini:{
    left:[.166,.235],right:[.836,.362],map:[.27,.4],lamp:[.085,.121],
    fox:[.155,.899],snow:[.246,.31],branch:[.214,.515],fromRight:true
  },
  poster:{
    left:[.166,.206],right:[.836,.29],map:[.27,.4],lamp:[.085,.121],
    fox:[.895,.962],snow:[.19,.31],branch:[.229,.5],fromRight:false
  }
} as const
export function foregroundArt(id:number,width:number,height:number,frame:SceneFrame='poster'){
  if(!id || width<=0 || height<=0 || !Number.isFinite(width+height))return ''
  const layout=layouts[frame]
  const [left,low]=layout.left,[right,high]=layout.right
  const fit=([w,h]:readonly [number,number])=>Math.min(w*width,h*height)
  const wide=frame==='wide'
  let body=''
  if(id===1){
    const span=fit(layout.map)
    body=move(width*left,height*low,starMap(),span/220,-9)
      +move(width*right,height*high,comet(),span/238,-4)
    if(wide)body+=fade(.63,move(width*.326,height*.12,comet(),span/510,-5))
  }else if(id===2){
    const form=skyLantern(),size=fit(layout.lamp)/65
    const lantern=(cx:number,cy:number,ratio:number,tilt:number,opacity:number)=>
      fade(opacity,move(width*cx,height*cy,form,size*ratio,tilt))
    body=lantern(left,low+.025,1,-10,.96)
      +lantern(left+(wide ? .047 : .109),low-.075,.42,6,.82)
      +lantern(left-(wide ? .05 : .085),low-.051,.3,-12,.78)
      +lantern(right,high,.77,12,.94)
      +lantern(right-(wide ? .067 : .093),high+.078,.41,-6,.8)
      +lantern(right+(wide ? .045 : .091),high-.059,.32,6,.72)
  }else if(id===3){
    const [cx,cy]=layout.fox,[branchWidth,branchY]=layout.branch
    const branchSize=fit([branchWidth,.29])/152
    const fromRight=layout.fromRight
    body=move(width*cx,height*cy,fromRight?fox():g('scale(-1 1)',fox()),fit(layout.snow)/188)
      +move(fromRight?width:0,height*branchY,fromRight?g('scale(-1 1)',robin()):robin(),branchSize)
  }else return ''
  return svg(body,width,height,skyDefs(id))
}

export function foregroundIcon(id:number){
  const hill=path('M-5 57L24 21L44 47L64 31L101 60V75H-5Z','#458d94')
    +path('M8 41L24 21L40 42L28 35L24 40L19 33Z M52 42L64 31L76 41L65 38L62 41L60 38Z',pearl)
    +path('M-4 47Q19 49 46 57Q68 44 103 46V75H-4Z','#a6d4e2')
    +sparkle(50,16,8,gold)+sparkle(81,19,4,pearl)
  const motif=id===1?move(48,37,comet(),.44):id===2?move(48,32,skyLantern(),.64,-5):id===3?move(48,61,fox(),.47):hill
  return svg(motif,96,68,skyDefs(id))
}

