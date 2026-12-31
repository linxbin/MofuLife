import { PetFeelings, type CareAction, type FeelingsSave, type Reunion } from './PetFeelings'
import type { Action } from './PetAnimator'

export interface StoragePort {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

type SavedNeeds = { version: 1, satiety: number, energy?: number, updatedAt: number, feelings?: FeelingsSave }
export const SAVE_KEY = 'mofu-life.pet-needs.v1'
const STARTING_SATIETY = 72
const DECAY_PER_MINUTE = 0.025
const HUNGER_THRESHOLD = 25
// Extra satiety points per second of active play.
const ACTIVITY_COST: Partial<Record<Action, number>> = {
  run: 0.45, jump: 0.6, play: 0.4, catch: 0.4,
}
const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export class PetNeeds {
  satiety = STARTING_SATIETY
  energy = 100
  readonly feelings = new PetFeelings()
  reunion: Reunion = 'idle'
  private awaySince?: number
  private saveElapsed = 0

  constructor(private storage?: StoragePort, private now: () => number = Date.now, private petId = 'shiba-1') {
    this.restore()
  }

  private get saveKey() {
    return this.petId === 'shiba-1' ? SAVE_KEY : SAVE_KEY + '.' + this.petId
  }
  get tired() { return this.energy < 20 }
  get hungry() { return this.satiety < HUNGER_THRESHOLD }

  update(dt: number, action: Action = 'idle') {
    const elapsed = Math.max(0, dt)
    const base = DECAY_PER_MINUTE / 60 * (action === 'sleep' ? 0.5 : 1)
    const cost = base + (ACTIVITY_COST[action] ?? 0)
    this.satiety = clamp(this.satiety - elapsed / 1000 * cost, 0, 100)
    const energyRate = action === 'sleep' ? 3 : action === 'lie' ? 1 :
      action === 'run' ? -2 : action === 'jump' ? -2.5 : action === 'play' || action === 'catch' ? -4 : action === 'walk' ? -0.25 : 0.08
    this.energy = clamp(this.energy + elapsed / 1000 * energyRate, 0, 100)
    this.feelings.update(elapsed, this.hungry, action === 'sleep' || action === 'lie')
    this.saveElapsed += elapsed
    if (this.saveElapsed >= 15_000) this.save()
  }

  care(action: CareAction) {
    if (this.feelings.care(action, this.now())) this.save()
  }

  leave() {
    if (this.awaySince !== undefined) return
    this.awaySince = this.now()
    this.save()
  }

  resume() {
    if (this.awaySince === undefined) return
    const elapsed = Math.max(0, this.now() - this.awaySince)
    this.awaySince = undefined
    this.applyAbsence(elapsed)
    return elapsed >= 30 * 60_000 ? this.reunion : undefined
  }

  private applyAbsence(ms: number) {
    const capped = Math.min(ms, OFFLINE_CAP_MS)
    this.energy = clamp(this.energy + capped / 60_000, 0, 100)
    this.satiety = clamp(this.satiety - capped / 60_000 * DECAY_PER_MINUTE, 0, 100)
    this.reunion = this.feelings.away(ms)
    this.save()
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
      const value: SavedNeeds = { version: 1, satiety: this.satiety, energy: this.energy, feelings: this.feelings.save(),
        updatedAt: this.awaySince ?? this.now() }
      this.storage.setItem(this.saveKey, JSON.stringify(value))
    } catch {
      // Storage can be unavailable in private browsing. The pet still works for this session.
    }
  }

  private restore() {
    if (!this.storage) return
    try {
      const raw = this.storage.getItem(this.saveKey)
      if (!raw) return
      const value = JSON.parse(raw) as Partial<SavedNeeds>
      if (value.version !== 1 || !Number.isFinite(value.satiety) || !Number.isFinite(value.updatedAt)) return
      this.feelings.restore(value.feelings)
      this.energy = Number.isFinite(value.energy) ? clamp(value.energy!, 0, 100) : 100
      this.satiety = clamp(value.satiety!, 0, 100)
      this.applyAbsence(Math.max(0, this.now() - value.updatedAt!))
    } catch {
      this.satiety = STARTING_SATIETY
    }
  }
}
