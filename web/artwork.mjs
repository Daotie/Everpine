// Original project artwork. Run from web/ with node artwork.mjs.
import sharp from 'sharp'
import {readFile} from 'node:fs/promises'
const mark = await readFile('public/pine.svg')
for(const size of [180,192,512]){
  const glyph=await sharp(mark,{density:800}).resize(Math.round(size*.71)).png().toBuffer()
  const sky=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'"><defs><radialGradient id="sky" cx="47%" cy="37%" r="65%"><stop stop-color="#214469"/><stop offset="1" stop-color="#0b1c34"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#sky)"/></svg>')
  await sharp(sky).composite([{input:glyph,gravity:'center'}]).png({palette:true}).toFile('public/pine-'+size+'.png')
}
