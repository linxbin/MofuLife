import type { StoragePort } from './PetNeeds'
import { unlocks } from './FamilyProfile'
import { meadow, type Trail } from './Adventure'
import { crops, land, restoreFarm, retiredCropCredit, type Farm, type Crop } from './Farm'

export const items = {
  food: { name: '普通狗粮', price: 5, satiety: 30, image: 'bowls/food-bowl' },
  snack: { name: '小零食', price: 10, satiety: 12, image: 'toys/bone' },
  ball: { name: '玩具球', price: 80, image: 'toys/ball' },
  hint: { name: '闯关提示', price: 5, image: 'hint' },
}
export type Item = keyof typeof items
export const catalog = Object.keys(items) as Item[]
export const daily = { plays: 3, reward: 10 }
export const week = [
  { coins: 30, xp: 1, food: 3, snack: 0 },
  { coins: 30, xp: 1, food: 3, snack: 0 },
  { coins: 40, xp: 2, food: 3, snack: 1 },
  { coins: 30, xp: 1, food: 3, snack: 0 },
  { coins: 30, xp: 1, food: 3, snack: 0 },
  { coins: 40, xp: 2, food: 3, snack: 1 },
  { coins: 60, xp: 3, food: 3, snack: 2 },
]

function localDay(date: Date) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
}

const key = 'mofu-life.player.v1'
type Save = {
  version: 1
  coins: number
  bowl?: number
  bag: Record<Item, number>
  day: number
  plays: number
  meadow?: number[]
  hintDay?: number
  farm: Farm
  stamp: { day: number, step: number, bonus: boolean }
}

function count(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

export class Player {
  private data: Save = {
    version: 1, coins: 200, bag: { food: 0, snack: 0, ball: 0, hint: 0 }, day: 0, plays: 0,
    stamp: { day: 0, step: 0, bonus: false },
    farm: restoreFarm(),
  }

  constructor(private storage?: StoragePort, private level = () => 1, today = new Date()) {
    try {
      const raw = storage?.getItem(key)
      if (!raw) return
      const saved: Save = JSON.parse(raw)
      if (saved?.version === 1 && count(saved.coins) && count(saved.day) && count(saved.plays)
        && saved.plays <= daily.plays && typeof saved.bag?.food === 'number' && count(saved.bag.food * 2)
        && count(saved.bag.snack) && count(saved.bag.ball) && saved.bag.ball <= 1) {
        this.data = saved
        const oldPlots = saved.farm?.version === undefined && Array.isArray(saved.farm?.plots) ? saved.farm.plots.length : 0
        if (oldPlots === 3 || oldPlots === 4) saved.coins += oldPlots === 3 ? 40 : 120
        const farm = restoreFarm(saved.farm)
        const credit = retiredCropCredit(saved.farm, farm)
        if (Number.isSafeInteger(saved.coins + credit)) saved.coins += credit
        saved.farm = farm
        if (!count(saved.bag.hint)) saved.bag.hint = 0
        if (!count(saved.hintDay ?? 0)) delete saved.hintDay
        if (saved.meadow && (!Array.isArray(saved.meadow) || saved.meadow.length > meadow.length
          || saved.meadow.some(n => !count(n) || n < 1 || n > 3))) delete saved.meadow
        if (saved.bowl !== 0.5 && saved.bowl !== 1) this.data.bowl = 0
        const stamp = saved.stamp
        if (!stamp || !count(stamp.day) || !count(stamp.step) || stamp.step > week.length
          || Boolean(stamp.day) !== Boolean(stamp.step) || typeof stamp.bonus !== 'boolean') {
          // Before manual check-in, visiting automatically paid that day's gift.
          const paid = saved.day === localDay(today)
          this.data.stamp = { day: paid ? saved.day : 0, step: paid ? 1 : 0, bonus: paid && this.dailySnack }
          this.save()
        }
        if (oldPlots || credit) this.save()
      }
    } catch { /* Keep the starting balance when storage is unavailable or invalid. */ }
  }

  // Bag and bowl share the same unit: one portion fills a whole bowl.
  get bowl() { return this.data.bowl ?? 0 }
  get refillAmount() { return Math.min(1 - this.bowl, this.quantity('food')) }

  refill() {
    const amount = this.refillAmount
    if (!amount) return false
    this.data.bag.food -= amount
    this.data.bowl = this.bowl + amount
    this.save()
    return true
  }

  takeBite(feed: (amount: number) => boolean) {
    if (!this.bowl || !feed(items.food.satiety / 2)) return false
    this.data.bowl = this.bowl - 0.5
    this.save()
    return true
  }

  get coins() { return this.data.coins }
  get farmOpen() { return this.level() >= land[0].level }
  get plots(): readonly (Farm['plots'][number])[] { return this.data.farm.plots }
  harvestCount(id: Crop) { return this.data.farm.produce[id] ?? 0 }

  get expansion() { return land.find(tier => tier.size > this.plots.length) }

  expand() {
    const next = this.expansion
    if (!next || this.level() < next.level || this.coins < next.cost) return false
    this.data.coins -= next.cost
    while (this.plots.length < next.size) this.data.farm.plots.push(null)
    this.save()
    return true
  }

  plant(index: number, id: Crop, now: number) {
    const crop = crops[id]
    if (!crop || this.plots[index] !== null || this.level() < crop.level || this.coins < crop.cost) return false
    this.data.coins -= crop.cost
    this.data.farm.plots[index] = { id, ready: now + crop.minutes * 60_000 }
    this.save()
    return true
  }

  harvest(index: number, now: number, sell: boolean) {
    const plant = this.plots[index]
    if (!this.farmOpen || !plant || now < plant.ready) return
    const { id } = plant
    this.data.farm.plots[index] = null
    if (sell) this.data.coins += crops[id].price
    else this.data.farm.produce[id] = this.harvestCount(id) + 1
    this.save()
    return crops[id]
  }

  sellCrop(id: Crop) {
    const n = this.harvestCount(id)
    if (!n) return false
    this.data.farm.produce[id] = n - 1
    this.data.coins += crops[id].price
    this.save()
    return true
  }

  freeHint(date: Date) {
    const today = localDay(date)
    return count(today) && today >= this.data.day && today > (this.data.hintDay ?? 0)
  }

  useHint(trail: Trail, date: Date) {
    const tile = trail.hint()
    if (tile === undefined) return { status: 'blocked' } as const
    if (this.freeHint(date)) this.data.hintDay = localDay(date)
    else if (this.quantity('hint')) this.data.bag.hint--
    else return { status: 'empty' } as const
    this.save()
    return { status: 'shown', tile } as const
  }

  get bestStars(): readonly number[] { return this.data.meadow ?? [] }

  completeTrail(trail: Trail) {
    const index = trail.index
    if (index > this.bestStars.length) return
    const stars = trail.finish()
    if (!stars) return
    const best = this.bestStars[index] ?? 0
    const first = best === 0
    const perfect = stars === 3 && best < 3
    const chapter = first && index === meadow.length - 1
    const coins = (first ? 10 : 3) + (perfect ? 5 : 0) + (chapter ? 30 : 0)
    const xp = (first ? 2 : 1) + Number(perfect) + (chapter ? 5 : 0)
    const scores = this.data.meadow ??= []
    scores[index] = Math.max(best, stars)
    this.data.coins += coins
    this.save()
    return { stars, coins, xp, first, perfect, chapter }
  }
  get hasFrisbee() { return this.level() >= unlocks.frisbee.level }
  get dailySnack() { return this.level() >= unlocks.dailySnack.level }
  get playsLeft() { return daily.plays - this.data.plays }
  quantity(id: Item) { return this.data.bag[id] }

  visit(date: Date) {
    const day = localDay(date)
    if (!count(day) || day <= this.data.day) return false
    this.data.day = day
    this.data.plays = 0
    this.save()
    return true
  }

  calendar(date: Date) {
    const today = localDay(date)
    const last = this.data.stamp
    const available = count(today) && today > last.day && today >= this.data.day
    const completed = available && last.step === week.length ? 0 : last.step
    return { available, completed, bonus: available ? this.dailySnack : last.bonus }
  }

  checkIn(date: Date) {
    this.visit(date)
    const { available, completed, bonus } = this.calendar(date)
    if (!available) return
    const gift = week[completed]
    const snack = gift.snack + Number(bonus)
    this.data.coins += gift.coins
    this.data.bag.food += gift.food
    this.data.bag.snack += snack
    this.data.stamp = { day: localDay(date), step: completed + 1, bonus }
    this.save()
    return { ...gift, snack }
  }

  buy(id: Item) {
    if (this.coins < items[id].price || (id === 'ball' && this.quantity(id))) return false
    this.data.coins -= items[id].price
    this.data.bag[id]++
    this.save()
    return true
  }

  finishMeal(id: 'snack', feed: (amount: number) => boolean) {
    if (!this.quantity(id) || !feed(items[id].satiety)) return false
    this.data.bag[id]--
    this.save()
    return true
  }

  finishPlay(toy: 'ball' | 'frisbee' = 'ball') {
    const owned = toy === 'ball' ? this.quantity('ball') : this.hasFrisbee
    if (!owned || !this.playsLeft) return false
    this.data.plays++
    this.data.coins += daily.reward
    this.save()
    return true
  }

  private save() {
    try { this.storage?.setItem(key, JSON.stringify(this.data)) }
    catch { /* Changes still apply for the current session. */ }
  }
}
