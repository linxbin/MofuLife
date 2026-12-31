export type Point = { x: number, y: number }
export type Bounds = { width: number, height: number, scale: number, bottomInset?: number, farmInset?: number }
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))

export class PetMovement {
  farm = false
  x = 0
  y = 0
  facing = 1
  running = false
  target?: Point
  bounds: Bounds = { width: 0, height: 0, scale: 1 }
  private hop?: { from: Point, to: Point, elapsed: number, duration: number }

  resize(bounds: Bounds) {
    const { width, height } = this.bounds
    this.bounds = bounds
    const remap = ({ x, y }: Point) => this.limit({ x: x * bounds.width / width, y: y * bounds.height / height })
    const pos = width ? remap(this) : this.limit({ x: bounds.width / 2, y: bounds.height * 0.73 })
    this.x = pos.x
    this.y = pos.y
    if (this.target) this.target = remap(this.target)
    if (this.hop) {
      this.hop.from = remap(this.hop.from)
      this.hop.to = remap(this.hop.to)
    }
  }

  limit(p: Point) {
    const { width, height, scale } = this.bounds
    const top = this.farm ? height * .71 + 78 : Math.max(99 * scale, height * .49)
    const inset = this.farm ? this.bounds.farmInset ?? 0 : Math.min(this.bounds.bottomInset ?? 0, height * .36)
    const bottom = height - 14 * scale - inset
    return { x: clamp(p.x, 64 * scale, width - 64 * scale), y: clamp(p.y, Math.min(top, bottom), bottom) }
  }

  go(point: Point, run = false) {
    this.hop = undefined
    const target = this.limit(point)
    const dx = target.x - this.x
    // Different clicks outside the grass can resolve to the same destination.
    if (Math.hypot(dx, target.y - this.y) <= 2 * this.bounds.scale) {
      this.stop()
      return false
    }
    this.target = target
    this.running = run
    if (Math.abs(dx) > 2) this.facing = Math.sign(dx)
    return true
  }

  stop() {
    this.target = undefined
    this.running = false
    this.hop = undefined
  }

  hopForward(distance = 48) {
    this.target = undefined
    this.running = false
    let to = this.limit({ x: this.x + this.facing * distance, y: this.y })
    if (Math.abs(to.x - this.x) < 2) {
      this.facing *= -1
      to = this.limit({ x: this.x + this.facing * distance, y: this.y })
    }
    this.hop = { from: { x: this.x, y: this.y }, to, elapsed: 0, duration: 820 }
    return Math.abs(to.x - this.x) >= 2
  }

  update(dt: number) {
    if (this.hop) {
      this.hop.elapsed = Math.min(this.hop.duration, this.hop.elapsed + dt)
      const t = this.hop.elapsed / this.hop.duration
      const progress = t * t * (3 - 2 * t)
      this.x = this.hop.from.x + (this.hop.to.x - this.hop.from.x) * progress
      this.y = this.hop.from.y + (this.hop.to.y - this.hop.from.y) * progress
      if (t === 1) this.hop = undefined
      return
    }
    if (!this.target) return
    const dx = this.target.x - this.x, dy = this.target.y - this.y
    const distance = Math.hypot(dx, dy)
    const speed = (this.running ? 195 : 88) * this.bounds.scale
    const step = dt / 1000 * Math.min(speed, 7 * distance + speed * 0.24)
    if (step >= distance) {
      this.x = this.target.x
      this.y = this.target.y
      this.stop()
    } else {
      this.x += dx * step / distance
      this.y += dy * step / distance
    }
  }
}
