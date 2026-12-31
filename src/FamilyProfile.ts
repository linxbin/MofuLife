import type { StoragePort } from './PetNeeds'
import { games } from './adventure/catalog'
import { crops, land } from './Farm'

const key = 'mofu-life.family.v1'
const limits = { pet: 1, meal: 2, play: 3 }
const points = { pet: 1, meal: 2, play: 2 }
const xpGoal = (level: number) => level * 50
export const unlocks = {
  frisbee: { level: 2, name: '飞盘和农场' },
  dailySnack: { level: land[1].level, name: '每日小零食与 6 格上限' },
  third: { level: land[2].level, name: '土地上限 9 格' },
  corn: { level: crops.corn.level, name: '玉米与 12 格上限' },
  fourth: { level: land[4].level, name: '土地上限 16 格' },
  pumpkin: { level: crops.pumpkin.level, name: '南瓜与 20 格上限' },
  berry: { level: crops.berry.level, name: '草莓与 25 格上限' },
}
const milestones = Object.values(unlocks).map(item => ({ ...item }))
for (const game of Object.values(games)) {
  const milestone = milestones.find(item => item.level === game.level)
  if (milestone) milestone.name += '、' + game.title
  else milestones.push({ level: game.level, name: game.title })
}
milestones.sort((a, b) => a.level - b.level)

type Care = keyof typeof limits
const actions = Object.keys(limits) as Care[]
const dailyMax = actions.reduce((sum, action) => sum + limits[action] * points[action], 0)
type Pet = {
  id: string
  species: 'shiba'
  name: string
  adopted: string
  level: number
  xp: number
  day: string
  counts: Record<Care, number>
}
type Family = { version: 2, owner: string, activePetId: string, pets: Pet[] }
type LegacyFamily = Omit<Family, 'version' | 'pets'> & { version: 1, pets: Omit<Pet, 'level'>[] }

function migrate(saved: LegacyFamily): Family {
  // The original save stored cumulative XP. Keep the level and fraction of the current bar.
  const pets = saved.pets.map(pet => {
    const n = Math.floor(Math.sqrt(1 + pet.xp / 5) - 1)
    const partial = pet.xp - (5 * n * n + 10 * n)
    const xp = Math.floor(partial * xpGoal(n + 1) / (15 + n * 10))
    return { ...pet, level: n + 1, xp }
  })
  return { ...saved, version: 2, pets }
}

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
      const saved: Family | LegacyFamily = JSON.parse(raw)
      if ((saved.version !== 1 && saved.version !== 2) || !validName(saved.owner) || !Array.isArray(saved.pets)) return
      if (!saved.pets.some(p => p.id === saved.activePetId) || !saved.pets.every(p =>
        p.species === 'shiba' && validName(p.name) && natural(p.xp) && Number.isFinite(Date.parse(p.adopted))
        && typeof p.day === 'string' && actions.every(a => natural(p.counts[a])))) return
      const data = saved.version === 1 ? migrate(saved) : saved
      if (data.pets.some(p => !natural(p.level) || !p.level || p.xp >= xpGoal(p.level))) return
      this.data = data
      if (saved.version === 1) this.save()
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
    const { level = 1, xp = 0 } = this.active ?? {}
    return { level, xp, goal: xpGoal(level) }
  }

  get dailyCare() {
    const pet = this.active
    const counts = pet && dateKey(this.now()) <= pet.day ? pet.counts : empty()
    const remaining = actions.reduce((sum, a) => sum + Math.max(0, limits[a] - counts[a]) * points[a], 0)
    return { remaining, max: dailyMax }
  }

  get nextUnlock() {
    const level = this.progress.level
    return milestones.find(item => item.level > level)
  }

  adopt(owner: string, name: string) {
    if (this.data || !validName(owner) || !validName(name)) return false
    const day = dateKey(this.now())
    const pet: Pet = { id: 'shiba-1', name: name.trim(), species: 'shiba', adopted: day, level: 1, xp: 0, day, counts: empty() }
    this.data = { version: 2, owner: owner.trim(), activePetId: pet.id, pets: [pet] }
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
    return this.addExperience(points[action])
  }

  addExperience(amount: number) {
    const pet = this.active
    if (!pet || !natural(amount) || !amount) return 0
    pet.xp += amount
    while (pet.xp >= xpGoal(pet.level)) {
      pet.xp -= xpGoal(pet.level)
      pet.level++
    }
    this.save()
    return amount
  }

  private save() {
    try { this.storage?.setItem(key, JSON.stringify(this.data)) }
    catch { /* Play continues in memory. */ }
  }
}
