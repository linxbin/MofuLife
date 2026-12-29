import type { StoragePort } from './PetNeeds'

export const items = {
  food: { name: '普通狗粮', price: 5, satiety: 30, image: 'bowls/food-bowl' },
  snack: { name: '小零食', price: 10, satiety: 12, image: 'toys/bone' },
  ball: { name: '玩具球', price: 80, image: 'toys/ball' },
}
export type Item = keyof typeof items
export const catalog = Object.keys(items) as Item[]
export const daily = { coins: 30, food: 3, plays: 3, reward: 10 }

const key = 'mofu-life.player.v1'
type Save = {
  version: 1
  coins: number
  bowl?: number
  bag: Record<Item, number>
  day: number
  plays: number
}

function count(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

export class Player {
  private data: Save = { version: 1, coins: 200, bag: { food: 0, snack: 0, ball: 0 }, day: 0, plays: 0 }

  constructor(private storage?: StoragePort) {
    try {
      const raw = storage?.getItem(key)
      if (!raw) return
      const saved: Save = JSON.parse(raw)
      if (saved?.version === 1 && count(saved.coins) && count(saved.day) && count(saved.plays)
        && saved.plays <= daily.plays && typeof saved.bag?.food === 'number' && count(saved.bag.food * 2)
        && count(saved.bag.snack) && count(saved.bag.ball) && saved.bag.ball <= 1) {
        this.data = saved
        if (saved.bowl !== 0.5 && saved.bowl !== 1) this.data.bowl = 0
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
  get playsLeft() { return daily.plays - this.data.plays }
  quantity(id: Item) { return this.data.bag[id] }

  visit(date: Date) {
    const day = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
    if (!count(day) || day <= this.data.day) return false
    this.data.day = day
    this.data.coins += daily.coins
    this.data.bag.food += daily.food
    this.data.plays = 0
    this.save()
    return true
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

  finishPlay() {
    if (!this.quantity('ball') || !this.playsLeft) return false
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
