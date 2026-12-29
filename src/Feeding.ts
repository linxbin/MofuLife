import type { Player } from './Player'
import type { PetNeeds } from './PetNeeds'
import { clamp, type Bounds, type Point } from './PetMovement'

export const foodBowl = { sprite: 'items/bowls/food-bowl', width: 44 }

// Project the grass by the doghouse through the scene's center 54% cover crop.
export function bowlPosition({ width, height }: Bounds): Point {
  const scale = Math.max(width / 1024, height / 1792)
  return {
    x: Math.round(clamp(width / 2 + (724 - 512) * scale, 110, width - 42)),
    y: Math.round(clamp(height * 0.54 + (998 - 1792 * 0.54) * scale, 115, height - 46)),
  }
}

export interface FeedingPose {
  approach: Point
}

export const shibaFeeding: FeedingPose = {
  approach: { x: -46, y: -4 },
}

export const pourTime = 720

// Quantities are measured in full portions. Only the visual level changes mid-pour.
export class FoodStation {
  private elapsed = 0
  pouring = false
  constructor(readonly player: Player, private needs: PetNeeds, private onMeal: () => void) {}

  get progress() { return this.pouring ? this.elapsed / pourTime : 0 }
  get level() {
    if (this.pouring && this.elapsed >= pourTime / 2 && !this.player.bowl) return 1
    return this.player.bowl
  }
  get bites() {
    if (this.pouring || this.needs.satiety > 85) return 0
    return Math.min(this.player.bowl, this.needs.satiety <= 70 ? 2 : 1)
  }

  startPour() {
    if (this.pouring || !this.player.refillAmount) return false
    this.elapsed = 0
    this.pouring = true
    return true
  }

  update(dt: number) {
    if (!this.pouring) return false
    this.elapsed += dt
    if (this.elapsed < pourTime) return false
    this.pouring = false
    return this.player.refill()
  }

  bite(first: boolean) {
    if (!this.bites || !this.player.takeBite(amount => this.needs.feed(amount))) return false
    if (first) {
      this.needs.care('food')
      this.onMeal()
    }
    return true
  }

  snack() {
    if (!this.player.finishMeal('snack', amount => this.needs.feed(amount))) return false
    this.needs.care('snack')
    this.onMeal()
    return true
  }
}
