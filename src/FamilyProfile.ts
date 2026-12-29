import type { StoragePort } from './PetNeeds'

const key = 'mofu-life.family.v1'
const limits = { pet: 1, meal: 2, play: 3 }
const points = { pet: 5, meal: 10, play: 10 }
type Care = keyof typeof limits
type Pet = {
  id: string
  species: 'shiba'
  name: string
  adopted: string
  xp: number
  day: string
  counts: Record<Care, number>
}
type Family = { version: 1, owner: string, activePetId: string, pets: Pet[] }

const dateKey = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'),
  String(d.getDate()).padStart(2, '0')].join('-')
const validName = (name: string) => typeof name === 'string' && name.trim().length > 0 && name.length <= 12
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0
const empty = () => ({ pet: 0, meal: 0, play: 0 })

export class FamilyProfile {
  private data?: Family
  constructor(private storage?: StoragePort, private now = () => new Date()) {
    try {
      const raw = storage?.getItem(key)
      if (!raw) return
      const saved: Family = JSON.parse(raw)
      if (saved.version !== 1 || !validName(saved.owner) || !Array.isArray(saved.pets)) return
      const pet = saved.pets.find(p => p.id === saved.activePetId)
      if (!pet || pet.species !== 'shiba' || !validName(pet.name) || !natural(pet.xp)
        || !Number.isFinite(Date.parse(pet.adopted)) || typeof pet.day !== 'string'
        || !natural(pet.counts.pet) || !natural(pet.counts.meal) || !natural(pet.counts.play)) return
      this.data = saved
    } catch { /* A missing or unreadable profile starts at the welcome screen. */ }
  }

  get owner() { return this.data?.owner }
  get active() { return this.data?.pets.find(p => p.id === this.data?.activePetId) }
  get days() {
    const pet = this.active
    if (!pet) return 0
    // ISO calendar dates keep daylight-saving changes out of the day count.
    return Math.max(1, 1 + Math.floor((Date.parse(dateKey(this.now())) - Date.parse(pet.adopted)) / 86400000))
  }
  get progress() {
    let xp = this.active?.xp ?? 0
    // Total XP needed for level n + 1 is 5n² + 10n.
    const n = Math.floor(Math.sqrt(1 + xp / 5) - 1)
    xp -= 5 * n * n + 10 * n
    return { level: n + 1, xp, goal: 15 + n * 10 }
  }

  adopt(owner: string, name: string) {
    if (this.data || !validName(owner) || !validName(name)) return false
    const day = dateKey(this.now())
    const pet: Pet = { id: 'shiba-1', name: name.trim(), species: 'shiba', adopted: day, xp: 0, day, counts: empty() }
    this.data = { version: 1, owner: owner.trim(), activePetId: pet.id, pets: [pet] }
    this.save()
    return true
  }

  rename(name: string) {
    const pet = this.active
    if (!pet || !validName(name)) return false
    pet.name = name.trim()
    this.save()
    return true
  }

  reward(action: Care) {
    const pet = this.active
    if (!pet) return 0
    const day = dateKey(this.now())
    if (day > pet.day) {
      pet.day = day
      pet.counts = empty()
    }
    if (pet.counts[action] >= limits[action]) return 0
    pet.counts[action]++
    pet.xp += points[action]
    this.save()
    return points[action]
  }

  private save() {
    try { this.storage?.setItem(key, JSON.stringify(this.data)) }
    catch { /* Play continues in memory. */ }
  }
}
