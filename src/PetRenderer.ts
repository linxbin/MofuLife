import type { FoodStation } from './Feeding'
import { bowlPosition, foodBowl, type FeedingPose } from './Feeding'
import type { AssetManager } from './AssetManager'
import type { PetAnimator } from './PetAnimator'
import type { PetMovement, Point } from './PetMovement'

export class PetRenderer {
  private ctx: CanvasRenderingContext2D
  private blendLayer = document.createElement('canvas').getContext('2d')!
  private time = 0
  private lift = 0
  private direction = 1
  private lastDirection = 1
  private radius = 39
  private farmPose?: Point & { frame: string, time: number }

  constructor(private canvas: HTMLCanvasElement, private assets: AssetManager,
    private anim: PetAnimator, private pet: PetMovement, private feeding: FeedingPose) { this.ctx = canvas.getContext('2d')! }

  resize(dpr: number, bottomInset = 0, farmInset = 0) {
    const { width, height } = this.canvas.getBoundingClientRect()
    if (!width || !height) return
    const w = Math.round(width * dpr), h = Math.round(height * dpr)
    this.farmPose = undefined
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx.imageSmoothingQuality = 'medium'
    this.pet.resize({ width, height, scale: 1, bottomInset, farmInset })
  }

  hit(point: Point) {
    const sprite = this.assets.get(this.anim.frame)
    const px = Math.round((point.x - this.pet.x) * this.direction + sprite.x)
    const py = Math.round(point.y - this.pet.y + sprite.y + this.lift)
    const { width, height } = sprite.image
    for (let y = Math.max(0, py - 4); y <= Math.min(height - 1, py + 4); y++)
      for (let x = Math.max(0, px - 4); x <= Math.min(width - 1, px + 4); x++)
        if (sprite.alpha[y * width + x] > 80) return true
    return false
  }

  foodApproachPoint(): Point {
    const food = bowlPosition(this.pet.bounds)
    const { x, y } = this.feeding.approach
    return this.pet.limit({ x: food.x + x, y: food.y + y })
  }

  hitFood(point: Point) {
    if (this.pet.farm) return false
    const sprite = this.assets.get(foodBowl.sprite)
    const center = bowlPosition(this.pet.bounds)
    const px = Math.round((point.x - center.x) / sprite.scale + sprite.x)
    const py = Math.round((point.y - center.y) / sprite.scale + sprite.y)
    if (px < 0 || py < 0 || px >= sprite.image.width || py >= sprite.image.height) return false
    for (let y = Math.max(0, py - 3); y <= Math.min(sprite.image.height - 1, py + 3); y++)
      for (let x = Math.max(0, px - 3); x <= Math.min(sprite.image.width - 1, px + 3); x++)
        if (sprite.alpha[y * sprite.image.width + x] > 80) return true
    return false
  }

  draw(dt: number, target?: Point & { toy: 'ball' | 'frisbee', lift: number }, station?: FoodStation, snack = false) {
    this.time += dt
    const { ctx, anim, pet } = this
    const { width, height } = pet.bounds
    const { action, actionElapsed: elapsed, frame, blend } = anim
    const sprite = this.assets.get(frame)
    const jump = Math.max(0, Math.min(1, (elapsed - 150) / 520))
    const breath = 0.5 + 0.5 * Math.sin(this.time / (action === 'sleep' ? 770 : 525))
    this.lift = action === 'jump' ? Math.min(36, pet.y - 95) * 4 * jump * (1 - jump)
      : action === 'run' ? 5 * Math.sin(Math.PI * elapsed / 438) ** 2 : 0
    const dir = pet.facing * (action === 'rise' ? -1 : 1)
    this.radius += (sprite.image.width * 0.55 - this.radius) * (1 - Math.exp(-dt / 155))
    // Between identical poses only the faint breathing shadow changes.
    const still = pet.farm && !target && !snack && !station?.pouring &&
      action !== 'jump' && action !== 'run' && (blend === 1 || anim.previous === frame)
    const last = this.farmPose
    if (still && last?.frame === frame && this.direction === dir &&
        last.x === pet.x && last.y === pet.y && this.time - last.time < 100) return
    this.farmPose = still ? { frame, x: pet.x, y: pet.y, time: this.time } : undefined
    if (this.direction !== dir) {
      this.lastDirection = this.direction
      this.direction = dir
    }
    ctx.clearRect(0, 0, width, height)
    const food = bowlPosition(pet.bounds)
    if (!pet.farm) {
      const amount = station?.level ?? 0
      const bowl = this.assets.get(foodBowl.sprite + (amount === 2 ? '' : amount ? '-half' : '-empty'))
      ctx.fillStyle = '#43622c42'
      ctx.beginPath()
      ctx.ellipse(food.x, food.y - 2, foodBowl.width * 0.54, 4, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.drawImage(bowl.image, food.x - bowl.x * bowl.scale, food.y - bowl.y * bowl.scale,
        bowl.image.width * bowl.scale, bowl.image.height * bowl.scale)
    }
    if (station?.pouring) {
      for (let i = 0; i < 18; i++) {
        const t = (station.progress - i * .036) / .38
        if (t < 0 || t > 1) continue
        const x = food.x - 15 * (1 - t) + Math.sin(i * 2.4) * (3 + 7 * t)
        const y = food.y - 19 - 52 * (1 - t * t)
        ctx.fillStyle = i % 3 ? '#dc8943' : '#f3ba67'
        ctx.strokeStyle = '#864621'
        ctx.lineWidth = .8
        ctx.beginPath()
        ctx.ellipse(x, y, 2.6, 2, i + t * 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
    }
    if (snack && elapsed < 1060) {
      const bone = this.assets.get('items/toys/bone')
      const t = Math.min(1, elapsed / 500)
      ctx.drawImage(bone.image, pet.x + dir * (54 - t * 10) - 13, pet.y - 45 + t * 19,
        bone.image.width * bone.scale, bone.image.height * bone.scale)
    }
    if (target) {
      const toy = this.assets.get('items/toys/' + target.toy)
      const size = toy.image.height * toy.scale
      const bounce = action === 'play' && target.toy === 'ball' ? Math.abs(Math.sin(elapsed / 860 * Math.PI * 2)) * 16 : target.lift
      ctx.fillStyle = '#45652c55'
      ctx.beginPath()
      ctx.ellipse(target.x, target.y, 13, 3, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.drawImage(toy.image, target.x - toy.x * toy.scale, target.y - size - bounce, toy.image.width * toy.scale, size)
    }
    ctx.save()
    ctx.translate(pet.x, pet.y)
    ctx.fillStyle = 'rgba(179, 115, 53,' + (0.16 - this.lift * 0.0023 + breath * 0.012) + ')'
    ctx.beginPath()
    ctx.ellipse(0, -0.5, this.radius - this.lift * 0.32, 5 + breath * 0.22, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.translate(0, -this.lift)
    const pose = (target: CanvasRenderingContext2D, name: string, direction: number, opacity: number) => {
      const s = this.assets.get(name)
      target.save()
      target.globalAlpha = opacity
      target.scale(direction, 1)
      target.drawImage(s.image, -s.x, -s.y)
      target.restore()
    }
    if (anim.previous && anim.previous !== frame && blend < 1) {
      // Add only the two weighted poses. Scene pixels must never enter this blend.
      const layer = this.blendLayer
      const { a: dpr, e, f } = ctx.getTransform()
      const reach = (name: string) => {
        const s = this.assets.get(name)
        return Math.max(s.image.width, s.image.height)
      }
      const radius = Math.ceil(Math.max(reach(frame), reach(anim.previous)) * dpr) + 2
      if (layer.canvas.width < radius * 2 || layer.canvas.height < radius * 2) {
        layer.canvas.width = layer.canvas.height = radius * 2
      }
      // Keep the same physical pixel grid and fractional origin as the main canvas.
      const left = Math.floor(e) - radius, top = Math.floor(f) - radius
      layer.resetTransform()
      layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height)
      layer.setTransform(dpr, 0, 0, dpr, e - left, f - top)
      layer.globalCompositeOperation = 'source-over'
      pose(layer, anim.previous, this.lastDirection, 1 - blend)
      layer.globalCompositeOperation = 'lighter'
      pose(layer, frame, dir, blend)
      ctx.resetTransform()
      ctx.drawImage(layer.canvas, left, top)
    } else pose(ctx, frame, dir, 1)
    this.lastDirection = dir
    ctx.restore()
  }
}
