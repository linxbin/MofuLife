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
