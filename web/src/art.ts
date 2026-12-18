// All artwork is assembled from local path data. No user input is interpolated.
const red='#ec5244', berry='#a92d3e', milk='#fff3d7', white='#fffdfa', gold='#ffc359', ochre='#d6813a',
  pine='#257b68', mint='#89d7bd', sky='#9fdeef', blue='#4789b9', ink='#3a2a34', rose='#ff9eae',
  cocoa='#915139', honey='#e89a53', lilac='#b5a1ea', plum='#78548c', night='#31496c'
export const path=(d:string,fill:string,stroke='none',w=2)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>'
export const line=(d:string,c:string,w=2)=>path(d,'none',c,w)
export const dot=(x:number,y:number,r:number,c:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
export const oval=(x:number,y:number,a:number,b:number,c:string)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+c+'"/>'
const rect=(x:number,y:number,w:number,h:number,r:number,c:string)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>'
export const g=(t:string,s:string)=>'<g transform="'+t+'">'+s+'</g>'
const rotate=(a:number,s:string)=>g('rotate('+a+' 32 32)',s)
const mirror=(s:string)=>s+g('translate(64 0) scale(-1 1)',s)
const repeat=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const sparkle=(x:number,y:number,r:number,c=white)=>g('translate('+x+' '+y+') scale('+r/10+')',path('M0-11Q1-1 8 0Q1 1 0 11Q-1 1-8 0Q-1-1 0-11Z',c))
const face=(y=35)=>mirror(dot(23,y,2.3,ink)+dot(22.5,y-.7,.7,white)+oval(17,y+4,3.5,2,rose))+line('M28 '+(y+4)+'q4 5 8 0',ink,1.9)
const nose=(y=38)=>oval(32,y,3.6,2.6,ink)+line('M32 '+(y+2)+'v2m0 0q-3 4-6 1m6-1q3 4 6 1',ink,1.6)
const eyePair=mirror(dot(22,34,2.5,ink)+dot(21.4,33.4,.8,white))
const bow=mirror(path('M32 28Q6 5 7 26T32 34L18 51L16 43L9 42Z',red,berry,1.4)+line('M30 29Q19 22 15 24',rose,2))+dot(32,31,6,berry)+dot(32,30,5,red)
const heart=path('M32 55C-17 26 15-1 32 19C49-1 81 26 32 55',red)+line('M14 24Q16 17 22 18',milk,3.5)
const snow=repeat(6,i=>rotate(i*60,line('M32 32V6M24 13L32 20L40 13M28 7L32 11L36 7',white,3.6)))+dot(32,32,6,sky)
const star=path('M32 4Q34 4 41 21L58 23Q62 24 59 28L46 40L49 56Q49 60 45 58L32 50L17 58Q13 59 14 55L17 39L4 27Q2 24 6 23L23 21Q30 4 32 4',gold,ochre,1.5)+path('M32 6L32 32L24 22L8 25L27 25Z',milk)
const gift=rect(9,25,46,33,4,red)+rect(9,27,46,7,0,berry)+rect(5,18,54,12,3,'#fc7357')+rect(27,18,10,40,0,gold)+mirror(line('M32 18Q9 17 15 8Q22 1 32 18',gold,4))
const cap=rect(25,6,14,12,3,gold)+line('M28 9V14M33 9V14M38 9V14',ochre,1.4)
const ball=cap+dot(32,36,23,berry)+dot(31,34,21.5,red)+line('M11 32Q32 39 53 32M12 41Q32 48 52 41',gold,2.7)+repeat(5,i=>sparkle(15+i*8.5,37+(i%4?3:0),3.7,milk))+line('M17 26Q20 20 25 20',milk,3)
const bell=dot(32,52,7,ochre)+dot(32,10,7,gold)+path('M9 47Q15 43 15 30C15 5 49 5 49 30Q49 43 55 47Z',gold)+path('M39 15Q46 35 36 46L54 47Q49 39 49 29Q48 19 39 15',ochre)+rect(7,45,50,8,4,gold)+line('M22 33Q22 24 27 22',milk,4)+g('translate(13 -5) scale(.6)',bow)
const sock=rotate(18,path('M21 14H49V44C49 61 26 59 14 56C2 53 5 39 15 38L21 36Z',red)+path('M15 38Q24 47 19 57Q-3 54 9 41M49 40Q37 40 38 56Q50 54 49 40',milk)+rect(15,6,39,13,5,white)+g('translate(22 16) scale(.38)',snow))
const cane=rotate(24,line('M17 25C15 3 43 3 43 21V55',milk,12)+line('M12 21L23 23M19 9L27 18M33 7L33 17M46 15L38 21M48 27L38 33M48 40L38 46M48 52L40 57',red,5))
const snowman=oval(32,45,19,15,white)+dot(32,24,15,milk)+rect(11,12,42,6,3,night)+rect(19,2,26,13,3,night)+rect(19,9,26,4,1,red)+rect(15,33,34,7,3,red)+path('M38 36L44 51L51 49L43 35',red)+mirror(dot(25,24,2,ink))+path('M31 26L44 29L31 31',ochre)+dot(32,45,2,ink)+dot(32,53,2,ink)
const ginger=dot(32,17,13,honey)+line('M13 28L32 34L51 28M22 53L32 36L43 53',honey,14)+face(15)+dot(32,31,2.8,red)+dot(32,39,2.8,pine)+mirror(line('M17 23l-3 4 2 3-3 3M19 45l4 3 4-1 2 4',milk,2.6))
const wreath=repeat(16,i=>rotate(i*22.5,oval(32,12,9,8,i%2?pine:'#46a477')+dot(32,10,2.6,i%3?red:gold)))+g('translate(8 26) scale(.75)',bow)
const hat=path('M11 42C12 9 51-9 56 25L44 21Q41 30 54 43',red)+path('M42 21Q30 30 35 43H51',berry)+rect(5,38,53,14,6,milk)+dot(54,26,8,white)
const bear=mirror(dot(15,19,11,honey)+dot(15,19,6,cocoa))+oval(32,35,24,22,honey)+oval(32,42,13,10,milk)+eyePair+nose()
const rabbit=mirror(oval(21,21,8,18,milk)+oval(21,19,4,12,rose))+oval(32,40,23,18,milk)+face(38)+dot(32,40,2,rose)
const cat=path('M10 32L9 9Q10 6 24 17Q32 14 40 17Q54 6 55 10L54 32C68 66-4 66 10 32',milk)+path('M9 31L9 9Q10 6 24 17L33 15Q33 31 9 31',honey)+path('M40 17L55 9L54 29Q42 28 40 17',night)+eyePair+nose()+mirror(line('M14 39L4 37M14 43L5 46',ink,1.8))
const fox=mirror(path('M7 6L26 21L32 17V56L6 35Z',honey)+path('M11 14L20 23L13 29',cocoa)+path('M6 32Q19 29 32 46L32 56L11 48Z',milk)+dot(22,34,2,ink))+oval(32,47,4,3,ink)
const penguin=oval(32,33,22,27,night)+mirror(oval(24,30,10,11,milk))+oval(32,43,16,14,milk)+mirror(dot(24,28,2.2,ink)+oval(21,56,8,4,gold))+path('M25 33L32 39L39 33L32 31',gold)+rect(11,39,42,6,3,red)
const deer=mirror(line('M23 26Q12 9 17 5M15 17L6 12',cocoa,5)+oval(14,26,10,6,honey))+oval(32,36,19,22,honey)+eyePair+oval(32,44,11,9,milk)+dot(32,42,6,red)+dot(30,40,1.6,white)
const owl=path('M10 8L25 15H39L54 8C54 20 69 58 32 58S10 24 10 8',cocoa)+oval(32,44,15,13,honey)+mirror(dot(21.5,28,11,milk)+dot(22,28,5,ink)+dot(21,27,1.8,white))+path('M26 35L32 42L38 35',gold)
const whale=path('M46 33Q49 21 60 19Q61 28 55 33Q63 39 59 44L48 40C43 60 4 56 4 36C4 16 33 13 46 33',blue)+path('M6 42Q25 49 48 39C43 59 14 56 6 42',sky)+dot(17,34,2.5,ink)+oval(22,38,4,2,rose)+line('M24 14Q23 4 16 9M27 13Q33 4 36 10',sky,3)
const paw=path('M32 26C23 26 6 45 13 53S26 53 32 53S49 61 53 51S41 26 32 26',rose)+mirror(oval(23,16,7,10,rose)+oval(9,29,6,8,rose))
const mushroom=rect(20,25,24,34,11,milk)+path('M5 34C-1-1 65-9 59 34Q56 41 32 37Q5 42 5 34',red)+dot(18,24,6,milk)+dot(34,14,5,milk)+dot(46,28,7,milk)+g('translate(10 20) scale(.7)',face(34))
const apple=line('M31 22L27 8',cocoa,5)+path('M31 15Q34 2 52 7Q48 19 31 15',pine)+path('M32 19C1 4 -4 54 21 57L32 55L43 57C68 54 63 4 32 19',red)+face(36)+line('M15 30Q17 24 21 24',milk,3)
const cherry=line('M17 40Q32 27 34 9Q46 18 47 39',pine,3.5)+path('M34 9Q16 2 11 19Q25 22 34 9',pine)+dot(17,41,13,red)+dot(46,44,13,berry)+dot(13,36,3,milk)+dot(42,39,3,milk)
const cake=rect(7,25,50,31,4,rose)+rect(7,38,50,8,0,milk)+path('M7 27L37 11L57 27V34Q49 40 45 32Q38 22 34 34Q26 44 22 33Q18 28 13 35Q5 40 7 27',milk)+dot(34,14,8,red)+dot(32,11,2,milk)
const cup=line('M43 26Q64 21 57 41Q54 47 44 46',milk,5)+path('M6 22H49V41Q49 57 28 57T6 41',red)+oval(27.5,22,21.5,6,milk)+oval(28,23,18,4,cocoa)+g('translate(15 27) scale(.4)',heart.replaceAll(red,milk))+line('M20 13C12 9 24 8 19 4M32 12Q28 7 33 4',white,3)
const candy=rotate(-30,mirror(path('M22 32L6 16Q1 32 6 48Z',sky))+dot(32,32,18,milk)+line('M32 32Q36 25 40 31T30 43Q17 41 19 28T42 19',red,5))
const donut=dot(32,34,25,honey)+dot(32,31,24,rose)+dot(32,33,10,cocoa)+dot(32,34,8,milk)+repeat(10,i=>rotate(i*36,line('M30 14l4 3',[blue,milk,gold,red][i%4],3)))
const berryFruit=path('M31 59C20 57-4 19 18 15H46Q62 23 45 46Q38 58 31 59',red)+path('M31 11Q18 5 11 14L22 17L16 25L32 19L42 26L42 17L54 14L38 10L33 3',pine)+repeat(3,i=>repeat(3-i,j=>dot(19+6*i+12*j,29+i*9,1.9,milk)))
const pear=line('M31 19L38 5',cocoa,4)+path('M35 11Q19 14 17 4Q27 1 35 11',pine)+path('M32 12C18 12 24 23 14 33C-7 66 71 67 50 33C40 23 46 12 32 12',gold)+face(38)
const toast=rect(12,23,40,34,5,honey)+rect(6,9,52,26,13,honey)+rect(16,20,32,33,4,milk)+rect(10,13,44,18,9,milk)+face(35)
const ice=path('M13 29L32 61L51 29',honey)+line('M25 43L32 52L40 41M21 35L35 49M29 33L41 43',milk,1.6)+dot(32,24,19,rose)+rect(10,25,44,10,5,rose)+dot(31,9,6,red)+line('M19 22l5-4M31 23l6 3M40 17l4 3',milk,3)
const moon=path('M37 5C-9 5 0 73 44 55Q55 51 59 38Q22 51 37 5',gold)+path('M29 9Q9 14 12 35Q12 16 29 9',milk)+dot(21,39,4,'#eaa34a')+dot(28,47,2.5,'#eaa34a')+sparkle(47,21,12,milk)
const planet=rotate(-24,dot(32,32,21,lilac)+line('M13 25Q30 34 51 25M17 44Q31 49 47 44',plum,4)+line('M10 29C-21 42 84 42 54 29',gold,4)+dot(24,20,3,milk))
const sun=repeat(10,i=>rotate(i*36,line('M32 5V10',gold,4)))+dot(32,32,18,gold)+g('translate(6 5) scale(.8)',face(32))
const cloud=rect(3,28,58,21,11,white)+dot(22,27,12,white)+dot(38,24,15,white)+face(32)+line('M14 53l-2 4M32 53l-2 4M50 53l-2 4',sky,4)
const rainbow=repeat(5,i=>line('M'+(6+i*4)+' 44a'+(26-i*4)+' '+(26-i*4)+' 0 0 1 '+(52-i*8)+' 0',[red,gold,mint,sky,lilac][i],5))+mirror(oval(14,46,12,8,milk))
const rocket=rotate(35,path('M22 38Q9 42 13 57L25 50H39L51 57Q55 42 42 38',red)+path('M25 48Q21 25 32 4Q47 22 39 48',white)+path('M26 18L32 4L40 18',red)+dot(33,30,7,blue)+dot(31,28,2,sky)+path('M27 50L32 61L37 50',gold))
const comet=path('M8 44Q17 14 60 6Q38 19 40 41',gold)+path('M21 40Q28 23 48 14L31 41',red)+g('translate(1 22) scale(.66)',star)+sparkle(49,43,9)
const crystal=path('M4 24L17 8H47L60 24L32 57',sky)+path('M4 24L32 57L19 24L32 8L46 24L32 57L60 24',blue)+path('M19 24L32 8L46 24',milk)+sparkle(50,12,10,white)
const balloon=path('M25 43L28 55H36L39 43',honey)+rect(25,52,14,8,2,cocoa)+path('M25 46C-25-8 89-8 39 46Z',red)+path('M29 46C7-9 57-9 35 46',milk)+rect(22,42,20,6,2,gold)
const letter=rect(5,14,54,38,5,milk)+line('M7 49L29 31H35L57 49M7 17L32 36L57 17',ochre,2)+g('translate(20 21) scale(.38)',heart)
const camera=rect(18,9,26,16,4,night)+rect(5,15,54,37,5,sky)+rect(5,24,54,19,0,blue)+dot(31,34,15,milk)+dot(31,34,11,night)+dot(27,31,4,sky)+dot(50,21,3,red)
const book=mirror(path('M32 17Q23 9 4 13V51Q20 48 32 55',red)+path('M31 15Q20 7 8 10V46Q20 43 31 51',milk)+line('M13 20Q18 19 26 23M13 27Q18 26 26 30M13 34Q18 33 26 37',honey,2))+path('M40 11L47 10V33L43 29L40 33',pine)
const note=rotate(7,path('M18 15L51 5V46H47V17L23 24V51H18Z',gold)+oval(13,51,10,7,gold)+oval(41,46,10,7,gold)+sparkle(32,33,8))
const house=rect(11,25,42,32,2,red)+rect(40,11,9,18,2,cocoa)+path('M3 29L32 5L61 29',cocoa)+line('M5 28L32 6L59 28',white,6)+rect(25,36,14,21,2,gold)+dot(32,23,5,milk)
const lantern=line('M22 15Q32-6 42 15',gold,3)+rect(14,15,36,37,7,red)+rect(19,17,26,30,5,gold)+line('M17 17L47 48M47 17L17 48',ochre,3)+rect(10,48,44,8,3,berry)+rect(10,11,44,8,3,berry)+sparkle(32,33,12,white)
const flower=repeat(8,i=>rotate(i*45,oval(32,17,8,13,milk)))+dot(32,32,12,gold)+dot(29,29,3,white)
const plane=path('M3 27L61 5L43 57L29 41L16 52L17 35Z',white)+path('M17 35L61 5L24 38L16 52Z',blue)+path('M61 5L24 38L43 57',sky)
const scarf=path('M17 23L8 53L23 59L31 29L37 56L52 51L44 21',red)+line('M12 46L25 51M37 47L49 42',milk,4)+rect(8,10,48,23,9,berry)+rect(7,12,50,16,7,red)+line('M18 14L13 24M30 14L24 26M42 14L36 26M53 15L48 25',gold,4)
// Warm drinks, snacks, tiny companions, flowers and travel souvenirs (IDs 50–99).
const compact=(s:string,x:number,y:number,k:number)=>g('translate('+x+' '+y+') scale('+k+')',s)
const straw=line('M36 25L44 5',cocoa,6)+line('M35 21L41 6',milk,1.4)
const pearls=repeat(5,i=>dot(21+i*5.5,52-(i%2)*5,3,ink)+dot(20+i*5.5,51-(i%2)*5,.8,honey))
const boba=straw+path('M11 17L17 56Q32 62 47 56L53 17',milk)+path('M14 25Q24 21 32 25T50 25L45 54Q32 59 19 54Z','#e6ad70')+rect(8,14,48,8,4,rose)+rect(11,14,42,3,1,'#ffdfda')+pearls+face(32)+line('M17 27L18 36',white,2.5)
const matcha=path('M12 23L18 57H46L52 23',milk)+path('M15 31L20 55H44L49 31Q38 36 28 33T15 31','#91ba64')+pearls+line('M38 20L49 5',pine,5)+path('M11 24Q8 15 18 15Q17 7 27 9L30 3Q38 3 39 12Q49 9 52 22',milk)+rect(8,20,48,7,3,pine)+dot(22,14,2,pine)+dot(33,10,1.8,pine)+compact(heart,24,30,.26)
const soda=rect(13,18,38,41,8,sky)+rect(16,21,32,34,6,'#54bfc6')+line('M29 30L22 7H9',rose,4)+dot(45,18,13,gold)+dot(45,18,10,milk)+repeat(6,i=>g('rotate('+i*60+' 45 18)',path('M45 18L41 10L49 10',gold)))+rect(10,18,42,5,2,white)+dot(24,34,4,white)+dot(37,43,3,sky)+dot(22,49,2,milk)+dot(42,29,2,milk)
const coffee=path('M11 19L17 57Q32 61 47 57L53 19',milk)+rect(13,10,38,9,3,cocoa)+rect(8,16,48,7,3,ink)+path('M12 29H52L49 48H15',pine)+oval(32,38,8,9,honey)+line('M33 31C26 39 38 37 31 45',cocoa,2)
const juice=rect(18,15,28,12,4,milk)+rect(12,21,40,38,10,milk)+rect(15,27,34,29,7,'#fe973f')+rect(18,8,28,10,3,pine)+dot(32,42,11,milk)+dot(32,42,8,gold)+path('M32 36Q32 27 44 31Q41 38 32 36',pine)+line('M18 31L18 39',milk,2)
const tea=line('M43 25Q64 23 56 37Q54 43 44 44',gold,5)+path('M6 23H49Q52 53 29 53T6 23',milk)+oval(28,24,21,6,white)+oval(28,25,17,4,'#b65e37')+rect(6,51,48,5,2,sky)+line('M28 25L39 26V37',pine,1.5)+rect(34,35,10,10,1,red)+path('M16 17Q19 9 9 7Q7 15 16 17M18 17Q28 18 28 7Q19 7 18 17',pine)
const milkBox=path('M11 22L22 9H43L53 22V57L39 61L11 57Z',white)+path('M11 22L21 9H43L39 22ZM11 47L39 50V61L11 57',sky)+path('M39 22L43 9L53 22V57L39 61',blue)+rect(20,5,24,6,2,sky)+dot(25,35,9,rose)+compact(heart.replaceAll(red,white),18,28,.22)+line('M43 32L49 30M43 37L49 35M43 42L49 40',milk,1.6)
const berryShake=straw+path('M12 23Q12 46 27 48V55H19V59H45V55H37V48Q52 46 52 23',milk)+path('M15 27H49Q48 45 32 46Q16 45 15 27',rose)+dot(22,22,10,'#ffd8cc')+dot(38,20,13,'#ffe5dc')+compact(berryFruit,15,1,.44)+compact(berryFruit,24,26,.32)+dot(18,22,2,red)
const coconut=path('M7 26Q32 5 57 26C68 65-4 65 7 26',pine)+oval(32,26,25,10,mint)+oval(32,26,18,6,milk)+line('M34 27L45 7L55 10',rose,4)+line('M22 26L14 12',cocoa,2)+path('M2 21Q5 4 18 6Q28 4 31 10Z',gold)+path('M10 18L15 6L24 13',red)+face(41)
const peachTea=path('M12 17L17 56Q32 62 47 56L52 17',white)+path('M15 24H49L45 53Q32 58 19 53',rose)+rect(9,14,46,7,3,berry)+line('M32 14L38 4',milk,5)+dot(27,40,9,milk)+dot(36,40,9,'#ffdad1')+path('M31 33Q20 33 21 24Q30 24 31 33M32 33Q30 23 42 24Q40 32 32 33',pine)
const burger=rect(7,35,50,20,10,honey)+rect(5,34,54,13,6,cocoa)+path('M7 34L48 45L56 33',gold)+rect(6,25,52,10,5,red)+line('M6 31Q10 26 16 30T28 30T40 30T52 30L58 31','#8bbb53',5)+path('M6 26Q6 7 32 7Q58 7 58 26Z',gold)+line('M18 18L21 16M30 12L33 12M42 15L45 17M30 21L33 21',milk,2.4)
const fries=repeat(6,i=>rotate(5*i-13.5,rect(13+6*i,6+(i%3)*5,7,35,2,i%2?gold:honey)))+path('M7 24Q32 35 57 24L50 58H14Z',red)+compact(star,21,32,.35)
const pizza=rotate(18,path('M9 17Q24 5 56 15L32 59',gold)+line('M9 17Q27 5 55 15',ochre,9)+dot(23,24,5,red)+dot(41,22,6,red)+dot(33,39,5,red)+line('M28 31L32 29M42 30L42 33',pine,3))
const rice=path('M5 44L22 12Q32-2 42 12L59 44Q65 56 51 56H13Q0 56 5 44',white)+rect(21,39,22,17,2,pine)+face(28)+line('M26 16L27 13M34 12L36 14',cocoa,1.7)
const sushi=rect(6,24,52,28,12,milk)+rect(3,12,58,23,9,'#fa7158')+line('M17 14L8 30M33 14L20 33M48 14L35 33M57 20L49 33','#ffd6a9',3)+rect(26,12,12,41,1,pine)
const ramen=line('M32 34L53 5M39 34L60 11',honey,4)+path('M5 29H59Q57 56 32 56Q7 56 5 29',red)+rect(20,52,24,6,2,milk)+oval(32,28,28,8,milk)+oval(32,28,24,6,cocoa)+dot(21,24,10,milk)+dot(21,24,5,gold)+line('M32 30Q30 20 37 25T48 25M33 32Q44 26 50 31',gold,3)+rect(5,32,54,5,2,milk)+line('M21 44Q32 49 43 44',milk,2)
const taco=rotate(-12,path('M5 46C8 0 53 0 58 46Z',honey)+repeat(5,i=>dot(12+i*10,28-Math.sin(i*Math.PI/4)*10,8,i%2?red:pine))+path('M5 49C8 15 53 11 59 49Z',gold)+face(35))
const pretzel=line('M14 50L45 29C65 11 39 0 33 20L27 38C25 52 3 43 8 23C14 6 29 11 34 26L39 40L48 51',ochre,9)+line('M12 18L16 17M44 13L48 15M23 40L23 42M39 30L42 28M12 31L13 33',milk,3)
const pudding=oval(32,51,29,7,milk)+path('M16 18H48L54 47Q32 58 10 47Z',gold)+path('M16 18Q32 12 48 18L50 27Q46 34 40 26Q36 25 34 34Q28 37 27 29Q25 24 14 30',cocoa)+dot(32,12,7,red)+dot(30,10,2,milk)+g('translate(10 16) scale(.68)',face(32))
const skewers=rotate(20,line('M32 6V60',gold,4)+repeat(3,i=>dot(32,14+16*i,10,berry)+dot(31,13+16*i,9,red)+dot(28,10+16*i,2,milk)))
const panda=mirror(dot(13,17,10,ink))+oval(32,34,26,22,white)+mirror(g('rotate(32 21 32)',oval(21,32,7,9,ink))+dot(23,30,2,white))+nose(39)
const pup=oval(32,34,23,22,milk)+mirror(oval(11,28,7,16,cocoa))+dot(40,30,10,honey)+eyePair+rect(28,42,8,10,4,rose)+nose(38)
const chick=mirror(oval(12,40,9,6,honey)+oval(22,55,7,4,ochre))+oval(32,35,21,22,gold)+path('M29 15Q18 4 31 7L35 11Q48 4 39 15',gold)+eyePair+oval(32,39,6,3,ochre)
const frog=oval(32,36,26,19,'#90c860')+mirror(dot(18,22,12,'#90c860')+dot(18,22,8,white)+dot(19,22,4,ink)+oval(14,37,4,2,rose))+line('M21 38Q32 48 43 38',pine,3)
const seal=oval(31,34,24,23,'#ccdeeb')+mirror(oval(13,48,9,5,sky)+line('M18 38L5 36M18 42L6 45',night,1.7)+dot(22,29,2.5,night))+oval(32,39,12,8,white)+nose(35)
const hamster=mirror(dot(14,20,10,honey)+dot(14,20,6,rose))+oval(32,33,25,21,honey)+mirror(oval(20,43,15,12,milk)+oval(13,42,4,2,rose))+rect(28,41,8,9,2,white)+eyePair+nose(36)
const sheep=mirror(oval(11,33,9,6,cocoa))+repeat(10,i=>rotate(i*36,dot(32,16,10,milk)))+oval(32,34,16,17,honey)+mirror(dot(25,33,2,ink))+nose(37)+dot(30,18,7,milk)
const koala=mirror(dot(13,23,12,'#98b4ca')+dot(13,23,8,milk))+oval(32,35,21,21,'#abc7dc')+eyePair+oval(32,39,6,8,night)+dot(31,35,1.6,white)
const bee=rotate(-18,mirror(oval(22,18,11,12,white))+oval(32,38,26,17,gold)+path('M19 23Q12 37 19 53L27 55Q20 37 27 21ZM34 21Q29 38 34 55L42 54Q36 38 42 22',ink)+dot(49,36,2,ink)+oval(48,42,4,2,rose))
const octo=repeat(5,i=>oval(12+i*10,47+(i%2)*4,6,7,'#f88083'))+oval(32,29,22,22,'#f88083')+mirror(dot(23,29,2.6,ink))+dot(32,36,5.5,milk)+dot(32,36,2.7,berry)+line('M18 21L23 16',milk,3)
const stem=line('M32 27V58',pine,4)+mirror(path('M32 54Q13 56 11 38Q27 37 32 54','#73b775'))
const tulip=stem+path('M11 10L23 18L32 5L42 18L53 10Q55 41 32 41Q9 41 11 10',rose)+path('M11 10Q28 19 39 40Q9 44 11 10',red)
const sunflower=stem+compact(repeat(12,i=>rotate(i*30,oval(32,14,6,12,gold)))+dot(32,32,15,cocoa)+compact(face(31),8,7,.75),6,1,.82)
const clover=line('M29 30Q46 39 35 59',pine,4)+g('translate(4 0) scale(.87)',repeat(4,i=>rotate(90*i,g('translate(16 3) scale(.5)',heart.replaceAll(red,i%2?pine:'#7ac163'))))+dot(32,32,4,gold))
const blossom=repeat(5,i=>rotate(72*i,path('M32 34C12 26 20 0 29 5L32 10L36 5C50 7 47 24 32 34',rose)+line('M32 26L29 18',milk,2)))+dot(32,32,8,'#ffe3ad')+dot(32,32,4,red)
const cactus=rect(23,5,18,41,9,pine)+line('M12 21V29Q12 35 28 35M51 14V23Q51 29 37 29','#65ad76',9)+path('M14 42H50L45 59H19',honey)+rect(11,38,42,8,4,'#f58c64')+compact(blossom,16,0,.32)+dot(32,24,2,mint)+dot(32,31,2,mint)
const acorn=rotate(21,path('M13 24Q8 45 32 59Q56 46 51 24',honey)+line('M32 18Q29 10 39 5',cocoa,5)+path('M8 26C8 5 56 5 56 26Q32 33 8 26',cocoa)+line('M18 18L23 22L27 17M34 17L39 22L44 18',ochre,2.6)+face(36))
const maple=path('M31 49L12 51L15 44L3 32L12 30L9 20L23 26L20 10L27 14L32 3L38 14L44 10L41 26L55 20L52 30L61 32L49 44L52 51Z','#f2793d')+line('M32 58V17M32 40L17 31M32 40L47 31',gold,2.4)
const grapes=repeat(4,i=>repeat(4-i,j=>dot(13+6*i+j*12,22+10*i,7,(i+j)%2?plum:lilac)))+path('M32 17Q10 12 15 4Q32 2 32 17Q41-2 54 8Q47 19 32 17',pine)+line('M32 15L30 5',cocoa,3)
const peach=path('M32 58C-11 37 6 7 32 18Q61 8 55 34Q51 48 32 58','#ffad98')+line('M31 18Q48 30 33 50','#f47e7e',2)+path('M32 18Q16 19 10 5Q31 3 32 18Q38 1 55 6Q52 17 32 18',pine)+oval(18,29,4,6,milk)
const windmill=rect(29,26,5,34,2,honey)+repeat(4,i=>g('rotate('+i*90+' 32 29)',path('M32 29L10 7H32Z',[gold,red,mint,sky][i])+path('M32 29L27 7H32Z',milk)))+dot(32,29,5,white)
const tent=path('M3 53L26 12H37L61 53',honey)+path('M3 53L26 12L49 53',gold)+path('M14 53L26 26L38 53',night)+line('M26 15V3L41 9L26 12',red,3)+line('M4 54H60',milk,3)
const boat=path('M4 40H60L47 55H17',red)+line('M32 40V6',honey,3)+path('M29 8V36H6Z',white)+path('M35 15L58 36H35',sky)+line('M6 56Q12 51 19 56T32 56T45 56T58 56',blue,4)
const luggage=rect(23,6,18,11,4,cocoa)+rect(26,9,12,7,1,sky)+rect(5,14,54,39,7,gold)+mirror(rect(15,14,6,39,1,cocoa)+dot(18,54,4,night))+compact(heart,23,25,.32)+rotate(12,rect(37,17,15,10,2,mint))
const train=rect(11,6,42,47,10,red)+rect(16,14,32,19,5,sky)+rect(29,14,5,19,1,red)+rect(9,34,46,5,2,white)+mirror(dot(21,45,4,gold)+line('M21 54L13 60',night,4))+rect(24,7,16,4,2,white)
const compass=dot(32,32,27,gold)+dot(32,32,22,milk)+repeat(8,i=>rotate(45*i,line('M32 12V15',cocoa,2)))+rotate(34,path('M32 10L40 32H24',red)+path('M32 54L40 32H24',blue))+dot(32,32,4,night)
const balloonAir=path('M27 43L37 43L32 50',red)+line('M32 49Q42 54 30 60',milk,2)+oval(32,25,19,21,red)+line('M20 20Q22 12 27 12',white,4)+compact(star,23,18,.37)
const van=rect(3,15,58,36,8,mint)+rect(3,15,58,22,6,milk)+rect(8,20,14,12,2,blue)+rect(25,20,14,12,2,blue)+rect(42,20,15,12,2,sky)+mirror(dot(17,51,8,night)+dot(17,51,3,milk))+rect(8,9,39,7,3,honey)
const lighthouse=path('M15 57L23 19H41L49 57',white)+path('M21 29L42 24L44 33L19 39ZM17 48L46 40L48 50L16 55',red)+rect(22,12,20,12,1,gold)+path('M15 13L32 3L49 13',red)+line('M17 24H47M17 56H48',night,4)+mirror(path('M19 16L3 10V23L19 20',milk))
const ski=rotate(26,rect(12,4,11,56,5,red)+rect(29,4,11,56,5,sky)+line('M12 16H23M29 16H40M12 45H23M29 45H40',milk,4)+line('M48 6V53M42 48H54',gold,3))
const postcard=rotate(-12,rect(4,12,56,40,4,milk)+rect(9,17,28,29,2,sky)+dot(27,24,5,gold)+path('M9 42L19 26L28 38L33 31L37 42V46H9',pine)+rect(45,16,10,11,1,red)+line('M42 34H55M42 39H53M42 44H50',honey,2))
export const groups = ['圣诞','森林','甜点','星空','日常','饮品','小吃','萌宠','花园','旅行']
export const names = ('冬青球 金铃铛 圣诞袜 拐杖糖 小雪人 姜饼人 冬日花环 红绒帽 礼物盒 雪花 '+
  '小熊 雪兔 三花猫 红狐狸 企鹅 驯鹿 猫头鹰 蓝鲸 肉垫 红蘑菇 '+
  '平安果 双樱桃 奶油蛋糕 热可可 水果糖 甜甜圈 草莓 雪梨 吐司 冰淇淋 '+
  '金星 月牙 土星 太阳 雨云 彩虹 火箭 彗星 水晶 热气球 '+
  '爱心 情书 相机 故事书 音符 小木屋 提灯 雏菊 纸飞机 围巾 '+
  '珍珠奶茶 抹茶奶茶 柠檬汽水 热咖啡 橙汁 红茶 草莓牛奶 草莓奶昔 椰子水 蜜桃茶 '+
  '汉堡 薯条 披萨 饭团 三文鱼寿司 拉面 玉米卷 蝴蝶饼 布丁 糖葫芦 '+
  '熊猫 小狗 小鸡 青蛙 海豹 仓鼠 绵羊 考拉 蜜蜂 章鱼 '+
  '郁金香 向日葵 四叶草 樱花 仙人掌 橡果 枫叶 葡萄 桃子 小风车 '+
  '帐篷 帆船 行李箱 小火车 指南针 气球 露营车 灯塔 滑雪板 明信片').split(' ')
// Translucent lacquer, stitch and glass details are paths, so they survive
// the standalone poster export as well as multiple inline copies in Vue.
const gloss='#fffdfa85', patina='#58203135'
const glass=line('M19 29L21 41M22 46L22.5 49',gloss,2.6)+
  path('M48 26L44 54Q38 57 31 56L40 51L45 26Z',patina)
const enamel=path('M51 26Q59 56 30 57Q48 50 51 26',patina)+
  path('M16 24Q26 9 43 19Q26 17 16 24',gloss)
const plush=path('M9 42Q29 60 55 40Q50 57 32 57Q14 56 9 42',patina)+
  mirror(oval(16,40,3.5,2,'#f0847875'))
const varnish:Record<number,string>={
  0:enamel+dot(16,30,1.5,white),
  1:line('M11 48H30M34 48H39',milk,1.6)+line('M13 52H51',patina,2),
  2:rotate(18,line('M21 9H40M44 9H48',gloss)+line('M25 19H47',patina,2.5)),
  4:path('M19 46Q29 65 50 42Q50 60 32 60Q20 60 19 46',patina),
  5:line('M24 11Q28 6 35 7M10 32L17 28M19 55L22 50',gloss,2.4),
  8:path('M47 34H55V54Q55 58 51 58H47Z',patina)+line('M9 21H22M30 21H34',gloss,2),
  10:plush,12:plush,70:plush,
  20:path('M54 25Q61 38 49 52L36 54Q57 45 54 25',patina)+dot(14,35,1.5,milk),
  23:line('M12 32Q12 45 16 46',gloss,3)+oval(23,22,6,1.4,'#f5c487'),
  41:path('M7 19L32 40L57 19L32 35Z',patina)+line('M10 16H41',white),
  50:glass,51:glass,53:glass,59:glass,
  52:line('M18 26V39M18 43V47',gloss,3)+line('M32 54Q46 56 46 48',patina,3)
}
export const art = [ball,bell,sock,cane,snowman,ginger,wreath,hat,gift,snow,
  bear,rabbit,cat,fox,penguin,deer,owl,whale,paw,mushroom,
  apple,cherry,cake,cup,candy,donut,berryFruit,pear,toast,ice,
  star,moon,planet,sun,cloud,rainbow,rocket,comet,crystal,balloon,
  heart,letter,camera,book,note,house,lantern,flower,plane,scarf,
  boba,matcha,soda,coffee,juice,tea,milkBox,berryShake,coconut,peachTea,
  burger,fries,pizza,rice,sushi,ramen,taco,pretzel,pudding,skewers,
  panda,pup,chick,frog,seal,hamster,sheep,koala,bee,octo,
  tulip,sunflower,clover,blossom,cactus,acorn,maple,grapes,peach,windmill,
  tent,boat,luggage,train,compass,balloonAir,van,lighthouse,ski,postcard]
  .map((drawing,i)=>drawing+(varnish[i]??''))
export function ornament(i:number){
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+art[i]+'</svg>'
}
export {bow,sparkle}
