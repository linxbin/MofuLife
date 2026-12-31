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

  options() {
    if (this.home) return []
    return [this.end + 1, this.end - this.size, this.end - 1, this.end + this.size].filter(i =>
      this.tiles[i] && this.tiles[i] !== '#' && !this.path.includes(i) && this.adjacent(this.end, i))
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
