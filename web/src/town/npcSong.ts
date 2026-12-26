const motifs = [
  [0, 2, 5],
  [2, 4, 7],
  [4, 6, 1],
] as const

export function pianoSong(id: number): number[] {
  return [...motifs[((Math.trunc(id) % motifs.length) + motifs.length) % motifs.length]]
}

export function judgePianoNote(song: readonly number[], position: number, note: number) {
  if (!Number.isInteger(note) || song[position] !== note) return 'retry' as const
  return position + 1 === song.length ? 'complete' as const : 'continue' as const
}
