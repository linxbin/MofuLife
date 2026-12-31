import { chapters, type Chapter } from '../catalog'

type Point = { x: number, y: number }

// The extra ring of empty cells allows paths along the outside of the board.
export function connection(tiles: readonly number[], cols: number, a: number, b: number) {
  if (a === b || !tiles[a] || tiles[a] !== tiles[b]) return
  const rows = tiles.length / cols
  const point = (i: number) => ({ x: i % cols, y: Math.floor(i / cols) })
  const start = point(a), end = point(b)
  const open = ({ x, y }: Point) => x < 0 || y < 0 || x >= cols || y >= rows || !tiles[y * cols + x]
  function clear(p: Point, q: Point) {
    const dx = Math.sign(q.x - p.x), dy = Math.sign(q.y - p.y)
    for (let x = p.x + dx, y = p.y + dy; x !== q.x || y !== q.y; x += dx, y += dy)
      if (!open({ x, y })) return false
    return true
  }
  // Every path with up to two turns has a horizontal or vertical middle segment.
  let best: Point[] | undefined
  let distance = Infinity
  function consider(p: Point, q: Point) {
    const path = [start]
    if (p.x !== start.x || p.y !== start.y) path.push(p)
    if (q.x !== end.x || q.y !== end.y) path.push(q)
    path.push(end)
    if (!path.slice(1, -1).every(open)) return
    let length = 0
    for (let i = 1; i < path.length; i++) {
      const u = path[i - 1], v = path[i]
      if (!clear(u, v)) return
      length += Math.abs(u.x - v.x) + Math.abs(u.y - v.y)
    }
    if (length < distance || (length === distance && path.length < best!.length)) {
      best = path
      distance = length
    }
  }
  for (let x = -1; x <= cols; x++) consider({ x, y: start.y }, { x, y: end.y })
  for (let y = -1; y <= rows; y++) consider({ x: start.x, y }, { x: end.x, y })
  return best
}

export class Connect {
  readonly tiles: number[]
  readonly cols: number
  readonly pictures: readonly string[]
  mistakes = 0
  private paid = false

  constructor(readonly index: number, random = Math.random, readonly chapter: Chapter = 'picnic') {
    const config = chapters[chapter]
    if (config.game !== 'connect') throw new Error('章节与玩法不匹配')
    const { cols, rows, pictures } = config.levels[index]
    this.cols = cols
    this.pictures = pictures
    this.tiles = Array.from({ length: cols * rows }, (_, i) => 1 + Math.floor(i / 2) % pictures.length)
    for (let i = this.tiles.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      this.swap(i, j)
    }
    this.ensureMove()
  }

  get remaining() { return this.tiles.filter(Boolean).length / 2 }
  get stars() { return this.mistakes <= 2 ? 3 : this.mistakes <= 5 ? 2 : 1 }

  hint(): [number, number] | undefined {
    for (let a = 0; a < this.tiles.length; a++) {
      if (!this.tiles[a]) continue
      for (let b = a + 1; b < this.tiles.length; b++)
        if (connection(this.tiles, this.cols, a, b)) return [a, b]
    }
  }

  private swap(a: number, b: number) {
    const value = this.tiles[a]
    this.tiles[a] = this.tiles[b]
    this.tiles[b] = value
  }

  private ensureMove() {
    if (!this.remaining || this.hint()) return false
    // The first two occupied cells in reading order always have a clear L or straight path.
    const a = this.tiles.findIndex(Boolean)
    const b = this.tiles.findIndex((v, i) => i > a && v !== 0)
    this.swap(b, this.tiles.indexOf(this.tiles[a], a + 1))
    return true
  }

  match(a: number, b: number) {
    if (a === b || !this.tiles[a] || !this.tiles[b] || this.paid) return
    const path = connection(this.tiles, this.cols, a, b)
    if (!path) {
      this.mistakes++
      return
    }
    this.tiles[a] = this.tiles[b] = 0
    return { path, rearranged: this.ensureMove() }
  }

  finish() {
    if (this.remaining || this.paid) return
    this.paid = true
    return this.stars
  }
}
