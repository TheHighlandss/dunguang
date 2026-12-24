import { BufferGeometry, Mesh, Vector3, type Material, type Scene } from 'three'

// Distances are measured from each layer's existing visibility boundary.
// Even an immediate reversal has a full second of runway at 120 m/s.
const margin = 120
const ahead = 180
const retain = margin + ahead + 48
const maxBuilds = 4
const budgetMs = 1.25
const empty = new BufferGeometry()

export type Tile = {
  mesh: Mesh
  focus?: Vector3
  fallback?: Mesh
  center: Vector3
  reach: number
  build: () => BufferGeometry
  gap: number
  priority: number
}

export class ChunkStream {
  private tiles: Tile[] = []
  private queue: Tile[] = []
  private last = new Vector3(Infinity, 0, 0)
  private forward = new Vector3()
  private delta = new Vector3()
  readonly stats = { loaded: 0, total: 0, pending: 0, built: 0, released: 0, late: 0, cost: 0 }
  private scene: Scene

  constructor(scene: Scene) {
    this.scene = scene
  }

  // Each factory owns its geometry and buffer attributes. Materials, texture
  // atlases and the continuous low-detail terrain belong to the whole map.
  add(material: Material, center: Vector3, reach: number, build: Tile['build'],
    options: Pick<Tile, 'fallback' | 'focus'> = {}) {
    const mesh = new Mesh(empty, material)
    mesh.visible = false
    mesh.matrixAutoUpdate = false
    this.scene.add(mesh)
    const tile = { mesh, center, reach, build, ...options, gap: Infinity, priority: Infinity }
    this.tiles.push(tile)
    this.stats.total++
    return tile
  }

  update(eye: Vector3, heading: Vector3, speed: number) {
    const start = performance.now()
    const { stats, queue } = this
    const jump = this.last.distanceToSquared(eye) > 80 ** 2
    const urgent = jump ? 48 : 0
    this.last.copy(eye)
    this.forward.copy(heading).normalize()
    const lookahead = Math.min(ahead, Math.max(0, speed) * 1.5)
    queue.length = 0
    let releases = 0
    for (const tile of this.tiles) {
      const { mesh, center, reach, fallback } = tile
      const delta = this.delta.subVectors(center, tile.focus ?? eye)
      const gap = tile.gap = delta.length() - reach
      if (mesh.geometry !== empty) {
        if (gap > retain && releases < maxBuilds) {
          this.release(tile)
          releases++
          continue
        }
        if (!mesh.frustumCulled) {
          mesh.frustumCulled = true
          mesh.geometry.setDrawRange(0, Infinity)
        }
        mesh.visible = gap < 0
        if (fallback) fallback.visible = !mesh.visible
        continue
      }

      // Distance to the entire swept segment, including its starting point.
      const offset = Math.min(lookahead, Math.max(0, delta.dot(this.forward)))
      const predicted = delta.addScaledVector(this.forward, -offset).length() - reach
      if (predicted > margin) continue
      tile.priority = gap < 0 ? gap : Math.min(gap, Math.max(0, predicted) + 48)
      queue.push(tile)
    }

    queue.sort((a, b) => a.priority - b.priority)
    let built = 0
    for (const tile of queue) {
      // Entering the map and explicitly resetting to the gate have no preceding
      // frames to prefetch from. Include the entire launch run in that case.
      if (tile.gap >= urgent && built && (built >= maxBuilds || performance.now() - start >= budgetMs)) break
      const { mesh, fallback } = tile
      mesh.geometry = tile.build()
      mesh.visible = true
      if (tile.gap >= 0) {
        // One zero-count pass uploads buffers before the tile can be seen.
        mesh.frustumCulled = false
        mesh.geometry.setDrawRange(0, 0)
      } else {
        if (fallback) fallback.visible = false
        if (!jump) stats.late++
      }
      built++
      stats.loaded++
    }
    stats.built = built
    stats.pending = queue.length - built
    stats.cost = performance.now() - start
  }

  private release(tile: Tile) {
    const { mesh, fallback } = tile
    if (mesh.geometry === empty) return
    mesh.visible = false
    mesh.frustumCulled = true
    mesh.geometry.dispose()
    mesh.geometry = empty
    if (fallback) fallback.visible = true
    this.stats.loaded--
    this.stats.released++
  }

  dispose() {
    for (const tile of this.tiles) {
      this.release(tile)
      this.scene.remove(tile.mesh)
    }
    this.tiles.length = this.queue.length = 0
    this.stats.total = this.stats.pending = 0
  }
}
