import { chapters, type Chapter } from '../catalog'

export class Trail {
  readonly size: number
  readonly tiles: string
  readonly path: number[]
  private paid = false

  constructor(readonly index: number, readonly chapter: Chapter = 'meadow') {
    const config = chapters[chapter]
    if (config.game !== 'trail') throw new Error('章节与玩法不匹配')
    const { rows } = config.levels[index]
    this.size = rows.length
    this.tiles = rows.join('')
    this.path = [this.tiles.indexOf('S')]
  }

  get end() { return this.path[this.path.length - 1] }
  get home() { return this.tiles[this.end] === 'H' }
  get stars() { return this.path.filter(i => this.tiles[i] === '*').length + Number(this.home) }

  adjacent(a: number, b: number) {
    const n = this.size
    return Math.abs(a % n - b % n) + Math.abs(Math.floor(a / n) - Math.floor(b / n)) === 1
  }

  options(limit = 1) {
    const cells: number[] = []
    if (this.home) return cells
    for (const stride of [1, -this.size, -1, this.size]) {
      for (let d = 1; d <= limit; d++) {
        const i = this.end + stride * d
        if (!this.tiles[i] || this.tiles[i] === '#' || this.path.includes(i) || !this.adjacent(i - stride, i)) break
        cells.push(i)
        if (this.tiles[i] === 'H') break
      }
    }
    return cells
  }

  // A tap or a fast swipe can cover several cells, but never chooses a turn.
  moveTo(i: number) {
    if (this.paid || this.home || i === this.end) return false
    const delta = i - this.end
    const stride = Math.sign(delta) * (delta % this.size === 0 ? this.size : 1)
    const back = this.path.indexOf(i)
    if (back >= 0) {
      for (let j = this.path.length - 1; j > back; j--) {
        if (this.path[j - 1] - this.path[j] !== stride) return false
      }
      this.path.length = back + 1
      return true
    }
    if (!this.options(this.size).includes(i)) return false
    while (this.end !== i) this.path.push(this.end + stride)
    return true
  }

  step(i: number) {
    if (this.paid || !this.options().includes(i)) return false
    this.path.push(i)
    return true
  }

  undo() {
    if (!this.paid && this.path.length > 1) this.path.pop()
  }

  // Prefer a three-star continuation. If the player missed a star, still help them get home.
  hint() {
    const route = new Trail(this.index, this.chapter)
    route.path.splice(0, 1, ...this.path)
    const next = route.path.length
    let score = 0
    let tile: number | undefined
    function explore() {
      if (route.home && route.stars > score) {
        score = route.stars
        tile = route.path[next]
      }
      for (const i of route.options()) {
        route.step(i)
        explore()
        route.undo()
        if (score === 3) break
      }
    }
    explore()
    return tile
  }

  finish() {
    if (!this.home || this.paid) return
    this.paid = true
    return this.stars
  }
}
