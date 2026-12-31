export type CareAction = 'pet' | 'food' | 'snack' | 'play'
export type Reunion = 'look' | 'wag' | 'run' | 'jump' | 'cuddle'
export type FeelingsSave = {
  mood: number
  bond: number
  earnedToday: number
  day: number
  lastPet?: number
}

const minute = 60_000
const hour = 60 * minute
const calm = 65
const moodGain = { pet: 3, food: 5, snack: 15, play: 10 }
const bondGain = { pet: 3, food: 5, snack: 5, play: 5 }
const relations = ['初次相识', '渐渐熟悉', '好朋友', '形影不离', '家人']
const thresholds = [100, 300, 600, 1000]
const unlocks = ['摇尾巴迎接你', '主动跑来求摸摸', '和你说晚安悄悄话', '在长按时说出家人的悄悄话']
const emotions = ['委屈', '低落', '平静', '开心', '兴奋']
const dayKey = (now: number) => {
  const date = new Date(now)
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
}
const valid = (n: number) => Number.isSafeInteger(n) && n >= 0
const bounded = (n: number) => Math.max(0, Math.min(100, n))

export class PetFeelings {
  private state: FeelingsSave = { mood: 80, bond: 0, earnedToday: 0, day: 0 }

  get mood() { return this.state.mood }
  get emotion() { return emotions[[20, 40, 70, 90].filter(t => this.mood >= t).length] }
  get hearts() { return 1 + thresholds.filter(t => this.state.bond >= t).length }
  get bond() { return this.state.bond }
  get nextBond() {
    const i = this.hearts - 1
    if (i < thresholds.length) return { goal: thresholds[i], name: relations[i + 1], unlock: unlocks[i] }
  }
  get relation() { return relations[this.hearts - 1] }
  get subdued() { return this.mood < 40 }

  save(): FeelingsSave { return { ...this.state } }

  restore(saved?: FeelingsSave) {
    if (!saved) return
    if (Number.isFinite(saved.mood)) this.state.mood = bounded(saved.mood)
    if (valid(saved.bond)) this.state.bond = saved.bond
    if (valid(saved.day) && valid(saved.earnedToday)) {
      this.state.day = saved.day
      this.state.earnedToday = Math.min(25, saved.earnedToday)
    }
    if (saved.lastPet !== undefined && valid(saved.lastPet)) this.state.lastPet = saved.lastPet
  }

  care(action: CareAction, now: number) {
    const s = this.state
    if (action === 'pet') {
      if (s.lastPet !== undefined && now >= s.lastPet && now - s.lastPet < 60_000) return false
      s.lastPet = now
    }
    this.addBond(bondGain[action], now)
    s.mood = bounded(s.mood + moodGain[action])
    return true
  }

  addBond(amount: number, now: number) {
    const s = this.state
    const today = dayKey(now)
    if (!valid(amount) || today < s.day) return 0
    if (today > s.day) {
      s.day = today
      s.earnedToday = 0
    }
    const gain = Math.min(amount, 25 - s.earnedToday)
    s.bond += gain
    s.earnedToday += gain
    return gain
  }

  update(dt: number, hungry: boolean, resting: boolean) {
    // An exponential approach avoids overshooting when frames are far apart.
    const target = hungry ? 12 : resting ? 80 : calm
    const duration = hungry ? 35 * minute : resting ? 2 * minute : 90 * minute
    this.state.mood += (target - this.mood) * -Math.expm1(-dt / duration)
  }

  away(ms: number): Reunion {
    const hours = ms / hour
    const settled = calm + (this.mood - calm) * Math.exp(-hours / 12)
    this.state.mood = bounded(settled - Math.min(18, hours / 4) + (hours >= 6 ? 15 : 0))
    if (hours >= 72) return 'cuddle'
    if (hours >= 24) return 'jump'
    if (hours >= 6) return 'run'
    if (hours >= 0.5 || this.hearts >= 2) return 'wag'
    return 'look'
  }
}
