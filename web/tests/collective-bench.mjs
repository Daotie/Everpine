// Synthetic performance benchmark for The Everpine Collective layout & spatial culling (0 to 10,000 trees).
// Strictly test-only: never writes to production DB.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { buildCollectiveLayout } from '../src/collectiveLayout.ts'

function generateSyntheticTrees(count) {
  const arr = new Array(count)
  for (let i = 0; i < count; i++) {
    arr[i] = {
      slot: i,
      share: i.toString(16).padStart(32, '0'),
      fingerprint: 'a'.repeat(64),
      nickname: 'Bench' + i,
      greeting: null,
      style: i % 20,
      scene: i % 3,
      lights: i % 4,
      topper: i % 8,
      foreground: i % 4,
      growth: 'count',
      growthStage: (i % 5),
      wishCount: i % 100,
      ornaments: [i % 100, (i + 7) % 100],
      accepting: true,
      joinedAt: 1765800000 + i,
      updatedAt: '2026-12-15 12:00:00.000000',
    }
  }
  return arr
}

for (const count of [0, 1, 15, 50, 100, 1000, 10000]) {
  const trees = generateSyntheticTrees(count)
  const t0 = performance.now()
  const { grid, bounds, bySlot } = buildCollectiveLayout(trees, count < 15 ? 5 : count < 45 ? 9 : count < 120 ? 15 : count === 1000 ? 49 : 145)
  const buildMs = performance.now() - t0

  assert.equal(grid.nodes.filter(n => n.tree).length, count)
  for(const t of trees) {
    const n = bySlot.get(t.slot)
    assert.equal(grid.hitTest(n.x,n.y)?.tree,t)
    assert(n.x >= bounds.minX && n.x <= bounds.maxX && n.y >= bounds.minY && n.y <= bounds.maxY)
  }
  const sparse = buildCollectiveLayout(trees.filter(t=>t.slot%2),5)
  for(const n of sparse.grid.nodes.filter(n=>n.tree)){
    assert.equal(n.x,bySlot.get(n.slot).x)
    assert.equal(n.y,bySlot.get(n.slot).y)
  }
  // Simulate zoomed-in viewport query (e.g. 1440x900 at zoom=1.2 -> ~1200x750 world box)
  const q0 = performance.now()
  let visibleCount = 0
  for (let frame = 0; frame < 60; frame++) {
    const cx = (frame % 5 - 2) * 300
    const cy = bounds.centerY + (Math.floor(frame / 5) - 5) * 200
    visibleCount = grid.queryRect(cx - 600, cy - 375, cx + 600, cy + 375).length
  }
  const query60Ms = performance.now() - q0

  // Hit test 100 random points
  const h0 = performance.now()
  for (let k = 0; k < 100; k++) {
    grid.hitTest((k % 10 - 5) * 80, k * 35, 48)
  }
  const hit100Ms = performance.now() - h0

  console.log(
    `[Collective Bench] N=${count.toString().padStart(5)} | rows=${bounds.rows.toString().padStart(3)} | ` +
    `layout+index=${buildMs.toFixed(2)}ms | 60x viewport cull=${query60Ms.toFixed(2)}ms (avg ${(query60Ms / 60).toFixed(3)}ms, vis=${visibleCount}) | ` +
    `100x hitTest=${hit100Ms.toFixed(2)}ms`
  )

  assert(buildMs < 250, `Layout build too slow for ${count}: ${buildMs}ms`)
  assert(query60Ms / 60 < 2.0, `Viewport culling per frame too slow for ${count}: ${query60Ms / 60}ms`)
  assert(hit100Ms / 100 < 1.0, `Hit test too slow for ${count}`)
}
console.log('PASS: 0, 1, 15, 50, 100, 1,000, and 10,000 tree Collective spatial layout & culling benchmarks passed.')
