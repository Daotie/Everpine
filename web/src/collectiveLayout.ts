/**
 * Triangular layered layout engine & spatial hash index for The Everpine Collective (共生之树).
 *
 * Guarantees:
 * - Slots 0..N-1 map deterministically to triangular Christmas tree tiers (row r has r+1 slots).
 * - Adding new trees appends to vacant slots without reshuffling existing trees.
 * - O(1) spatial cell culling & hit-testing so 10,000+ trees stay smooth at interactive frame rates.
 */

export interface CollectiveTreeItem {
  slot: number
  share: string
  fingerprint: string
  nickname: string | null
  greeting: string | null
  style: number
  scene: number
  lights: number
  topper: number | null
  foreground: number
  growth: string
  growthStage: 0 | 1 | 2 | 3 | 4
  wishCount: number
  ornaments: number[]
  ornamentSlots?: number[]
  year?: number
  accepting: boolean
  joinedAt: number
  updatedAt: string
}

export interface PlacedNode {
  slot: number
  row: number
  col: number
  x: number
  y: number
  radius: number
  tree?: CollectiveTreeItem
}

export const SPACING_X = 83
export const SPACING_Y = 82

/** Compute row and column for a 0-based triangular slot index. */
export function slotToRowCol(slot: number): { row: number; col: number } {
  const row = Math.floor((Math.sqrt(8 * slot + 1) - 1) / 2)
  const start = (row * (row + 1)) / 2
  return { row, col: slot - start }
}

/** Deterministic world coordinates forming an organic evergreen silhouette with subtle tier flare. */
export function slotToWorld(slot: number): { row: number; col: number; x: number; y: number } {
  const { row, col } = slotToRowCol(slot)
  // Fill each tier from its centre out so partially filled lower tiers stay balanced.
  const middle = Math.floor(row / 2)
  const position = col % 2 ? middle + (col + 1) / 2 : middle - col / 2
  const spread = (position - row / 2) * SPACING_X
  const flare = Math.sin(row * Math.PI / 2 - 1.6) * Math.min(.09, row / 40)
  const x = spread * (1 + flare) + Math.sin(slot * 1.91) * 2.8
  const y = row * SPACING_Y - 15 * (spread / ((row + 1) * SPACING_X * .5)) ** 2 + Math.sin(slot * 1.37) * 3
  return { row, col: position, x, y }
}

export interface TreeBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
  width: number
  height: number
  centerX: number
  centerY: number
  rows: number
}

export function computeOutlineBounds(outlineRows: number): TreeBounds {
  const rows = Math.max(5, outlineRows)
  const halfW = ((rows - 1) / 2) * SPACING_X * 1.09 + 64
  const minY = -92
  const maxY = (rows - 1) * SPACING_Y + 80
  return {
    minX: -halfW,
    maxX: halfW,
    minY,
    maxY,
    width: halfW * 2,
    height: maxY - minY,
    centerX: 0,
    centerY: (minY + maxY) / 2,
    rows,
  }
}

export class SpatialGrid {
  private readonly cellSize: number
  private readonly padding: number
  private readonly cells = new Map<number, PlacedNode[]>()
  public readonly nodes: PlacedNode[]

  private static cellKey(cx: number, cy: number): number {
    return ((cx + 32768) * 65536) + (cy + 32768)
  }

  constructor(nodes: PlacedNode[], cellSize = 180) {
    this.cellSize = cellSize
    this.nodes = nodes
    this.padding = nodes.reduce((r, n) => Math.max(r, n.radius), 0)
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i]
      const key = SpatialGrid.cellKey(Math.floor(n.x / cellSize), Math.floor(n.y / cellSize))
      let bucket = this.cells.get(key)
      if (!bucket) {
        bucket = []
        this.cells.set(key, bucket)
      }
      bucket.push(n)
    }
  }

  queryRect(minX: number, minY: number, maxX: number, maxY: number): PlacedNode[] {
    const x0 = Math.floor((minX - this.padding) / this.cellSize)
    const x1 = Math.floor((maxX + this.padding) / this.cellSize)
    const y0 = Math.floor((minY - this.padding) / this.cellSize)
    const y1 = Math.floor((maxY + this.padding) / this.cellSize)
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > this.nodes.length * 3) {
      return this.nodes.filter(n => n.x + n.radius >= minX && n.x - n.radius <= maxX && n.y + n.radius >= minY && n.y - n.radius <= maxY)
    }
    const out: PlacedNode[] = []
    for (let cx = x0; cx <= x1; cx++) {
      const rowKeyBase = (cx + 32768) * 65536
      for (let cy = y0; cy <= y1; cy++) {
        const bucket = this.cells.get(rowKeyBase + (cy + 32768))
        if (!bucket) continue
        for (let i = 0; i < bucket.length; i++) {
          const n = bucket[i]
          if (n.x + n.radius >= minX && n.x - n.radius <= maxX && n.y + n.radius >= minY && n.y - n.radius <= maxY) {
            out.push(n)
          }
        }
      }
    }
    return out
  }

  hitTest(worldX: number, worldY: number, maxDist = 48): PlacedNode | null {
    const candidates = this.queryRect(worldX - maxDist, worldY - maxDist, worldX + maxDist, worldY + maxDist)
    let best: PlacedNode | null = null
    let bestD2 = maxDist * maxDist
    for (const n of candidates) {
      if (!n.tree) continue
      const dx = n.x - worldX
      const dy = n.y - worldY
      const d2 = dx * dx + dy * dy
      if (d2 < bestD2) {
        bestD2 = d2
        best = n
      }
    }
    return best
  }
}

export function buildCollectiveLayout(
  trees: CollectiveTreeItem[],
  outlineRows: number
): { grid: SpatialGrid; bySlot: Map<number, PlacedNode>; bounds: TreeBounds } {
  const treeBySlot = new Map<number, CollectiveTreeItem>()
  let maxOccupied = -1
  for (const t of trees) {
    treeBySlot.set(t.slot, t)
    if (t.slot > maxOccupied) maxOccupied = t.slot
  }
  const minRows = maxOccupied >= 0 ? slotToRowCol(maxOccupied).row + 1 : 5
  const rows = Math.max(5, outlineRows, minRows)
  const totalSlots = (rows * (rows + 1)) / 2

  const nodes: PlacedNode[] = new Array(totalSlots)
  const bySlot = new Map<number, PlacedNode>()
  for (let s = 0; s < totalSlots; s++) {
    const pos = slotToWorld(s)
    const node: PlacedNode = {
      slot: s,
      row: pos.row,
      col: pos.col,
      x: pos.x,
      y: pos.y,
      radius: 59,
      tree: treeBySlot.get(s),
    }
    nodes[s] = node
    bySlot.set(s, node)
  }

  return {
    grid: new SpatialGrid(nodes, 180),
    bySlot,
    bounds: computeOutlineBounds(rows),
  }
}
