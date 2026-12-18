import { synthesize, type Sound } from './soundPalette'

self.onmessage = ({ data }: MessageEvent<Sound>) => {
  const {left,right}=synthesize(data)
  self.postMessage({id:data,left,right},{transfer:[left.buffer,right.buffer]})
}
