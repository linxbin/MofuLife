import type { Action } from './PetAnimator'

export interface StoragePort {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

type SavedNeeds = { version: 1, satiety: number, updatedAt: number }
const SAVE_KEY = 'mofu-life.pet-needs.v1'
const STARTING_SATIETY = 72
const DECAY_PER_MINUTE = 0.025
const HUNGER_THRESHOLD = 25
// Extra satiety points per second of active play.
const ACTIVITY_COST: Partial<Record<Action, number>> = {
  run: 0.45, jump: 0.6, play: 0.4,
}
const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export class PetNeeds {
  satiety = STARTING_SATIETY
  private saveElapsed = 0

  constructor(private storage?: StoragePort, private now: () => number = Date.now) {
    this.restore()
  }

  get hungry() { return this.satiety < HUNGER_THRESHOLD }

  update(dt: number, action: Action = 'idle') {
    const elapsed = Math.max(0, dt)
    const base = DECAY_PER_MINUTE / 60 * (action === 'sleep' ? 0.5 : 1)
    const cost = base + (ACTIVITY_COST[action] ?? 0)
    this.satiety = clamp(this.satiety - elapsed / 1000 * cost, 0, 100)
    this.saveElapsed += elapsed
    if (this.saveElapsed >= 15_000) this.save()
  }

  feed(amount = 30) {
    if (this.satiety >= 98) return false
    this.satiety = clamp(this.satiety + amount, 0, 100)
    this.save()
    return true
  }

  save() {
    this.saveElapsed = 0
    if (!this.storage) return
    try {
      const value: SavedNeeds = { version: 1, satiety: this.satiety, updatedAt: this.now() }
      this.storage.setItem(SAVE_KEY, JSON.stringify(value))
    } catch {
      // Storage can be unavailable in private browsing. The pet still works for this session.
    }
  }

  private restore() {
    if (!this.storage) return
    try {
      const raw = this.storage.getItem(SAVE_KEY)
      if (!raw) return
      const value = JSON.parse(raw) as Partial<SavedNeeds>
      if (value.version !== 1 || !Number.isFinite(value.satiety) || !Number.isFinite(value.updatedAt)) return
      const offlineMs = clamp(this.now() - value.updatedAt!, 0, OFFLINE_CAP_MS)
      this.satiety = clamp(value.satiety! - offlineMs / 60_000 * DECAY_PER_MINUTE, 0, 100)
      this.save()
    } catch {
      this.satiety = STARTING_SATIETY
    }
  }
}
