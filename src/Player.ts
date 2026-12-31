import type { StoragePort } from './PetNeeds'
import { unlocks } from './FamilyProfile'
import { chapters, chapterIds, games, createChallenge, restoreProgress, reward, validChallenge,
  type Chapter, type Challenge, type Progress, type Round } from './adventure/catalog'
import { adjacent, crops, land, restoreFarm, retiredCropCredit, type Farm, type Crop } from './Farm'

export const items = {
  food: { name: '普通狗粮', price: 5, satiety: 15, image: 'bowls/food-bowl' },
  snack: { name: '小零食', price: 10, satiety: 12, image: 'toys/bone' },
  ball: { name: '玩具球', price: 5, image: 'toys/ball' },
  frisbee: { name: '飞盘', price: 5, image: 'toys/frisbee' },
  hint: { name: '闯关提示', price: 5, image: 'hint' },
}
export type Item = keyof typeof items
export const catalog = Object.keys(items) as Item[]
export const daily = { plays: 3, reward: 10 }
export const wishText = {
  pet: '摸摸我的脑袋吧',
  meal: '陪我吃点狗粮或零食',
  play: '一起玩一次球或飞盘',
  trail: '带我闯过一关吧',
  harvest: '和我一起收获作物',
}
export type Wish = keyof typeof wishText
type Goal = { action: Wish, target: number, done: number }
type Today = { day: number, goals: Goal[], find?: 'coins' | 'snack' | 'ball' }
export const wishGift = { coins: 3, xp: 1, bond: 2 }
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

export const key = 'mofu-life.player.v1'
type Save = {
  version: 1 | 2
  coins: number
  bowl?: number
  // Missing on older saves and before the first use or purchase of the level 2 gift.
  bag: Record<Exclude<Item, 'frisbee'>, number> & { frisbee?: number }
  day: number
  plays: number
  meadow?: number[]
  adventures?: Progress
  lastHubLevel?: number
  challenge?: Challenge
  hintDay?: number
  today?: Today
  farm: Farm
  stamp: { day: number, step: number, bonus: boolean }
}

function count(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

export class Player {
  private data: Save = {
    version: 2, coins: 200, bag: { food: 0, snack: 0, ball: 0, hint: 0 }, day: 0, plays: 0,
    stamp: { day: 0, step: 0, bonus: false },
    farm: restoreFarm(),
  }

  constructor(private storage?: StoragePort, private level = () => 1, today = new Date()) {
    try {
      const raw = storage?.getItem(key)
      if (!raw) return
      const saved: Save = JSON.parse(raw)
      // Version 1 measured food in bowls. Preserve the number of bites in both places.
      const oldFood = saved?.version === 1
      if (oldFood && typeof saved.bag?.food === 'number') {
        saved.bag.food *= 2
        saved.bowl = typeof saved.bowl === 'number' ? saved.bowl * 2 : 0
        saved.version = 2
      }
      if (saved?.version === 2 && count(saved.coins) && count(saved.day) && count(saved.plays)
        && saved.plays <= daily.plays && count(saved.bag?.food)
        && count(saved.bag.snack) && count(saved.bag.ball)) {
        this.data = saved
        const oldPlots = saved.farm?.version === undefined && Array.isArray(saved.farm?.plots) ? saved.farm.plots.length : 0
        if (oldPlots === 3 || oldPlots === 4) saved.coins += oldPlots === 3 ? 40 : 120
        const oldFarm = saved.farm?.version !== 3
        const farm = restoreFarm(saved.farm)
        const credit = retiredCropCredit(saved.farm, farm)
        if (Number.isSafeInteger(saved.coins + credit)) saved.coins += credit
        saved.farm = farm
        if (!count(saved.bag.hint)) saved.bag.hint = 0
        if (saved.bag.frisbee !== undefined && !count(saved.bag.frisbee)) saved.bag.frisbee = 0
        if (!count(saved.hintDay ?? 0)) delete saved.hintDay
        const plan = saved.today
        if (plan && (!count(plan.day) || !Array.isArray(plan.goals) || plan.goals.length < 2 || plan.goals.length > 3 ||
          (plan.find !== undefined && !['coins', 'snack', 'ball'].includes(plan.find)) ||
          new Set(plan.goals.map(g => g?.action)).size !== plan.goals.length ||
          plan.goals.some(g => !g || !Object.hasOwn(wishText, g.action) || ![1, 2].includes(g.target) ||
            !count(g.done) || g.done > g.target))) delete saved.today
        const migrated = saved.meadow !== undefined
        saved.adventures = restoreProgress(saved.adventures, saved.meadow)
        delete saved.meadow
        if (saved.challenge && !validChallenge(saved.challenge)) delete saved.challenge
        if (saved.bowl !== 1 && saved.bowl !== 2) this.data.bowl = 0
        const stamp = saved.stamp
        if (!stamp || !count(stamp.day) || !count(stamp.step) || stamp.step > week.length
          || Boolean(stamp.day) !== Boolean(stamp.step) || typeof stamp.bonus !== 'boolean') {
          // Before manual check-in, visiting automatically paid that day's gift.
          const paid = saved.day === localDay(today)
          this.data.stamp = { day: paid ? saved.day : 0, step: paid ? 1 : 0, bonus: paid && this.dailySnack }
          this.save()
        }
        if (oldFood || oldFarm || credit || migrated) this.save()
      }
    } catch { /* Keep the starting balance when storage is unavailable or invalid. */ }
  }

  // One portion is one bite. A full bowl holds two.
  get bowl() { return this.data.bowl ?? 0 }
  get bowlFull() { return this.bowl === 2 }
  get refillAmount() { return Math.min(2 - this.bowl, this.quantity('food')) }

  refill() {
    const amount = this.refillAmount
    if (!amount) return false
    this.data.bag.food -= amount
    this.data.bowl = this.bowl + amount
    this.save()
    return true
  }

  takeBite(feed: (amount: number) => boolean) {
    if (!this.bowl || !feed(items.food.satiety)) return false
    this.data.bowl = this.bowl - 1
    this.save()
    return true
  }

  get coins() { return this.data.coins }
  get wishes(): readonly Readonly<Goal>[] { return this.data.today?.goals ?? [] }
  get discovery() { return this.data.today?.find }

  startDay(date: Date, satiety: number, random = Math.random) {
    const day = localDay(date)
    if (!count(day) || day < this.data.day || day <= (this.data.today?.day ?? 0)) return false
    const options: Wish[] = ['trail']
    if (this.quantity('ball') || this.quantity('frisbee') || this.coins >= items.ball.price) options.push('play')
    if ((satiety <= 85 && (this.bowl || this.quantity('food') || this.coins >= items.food.price))
      || (satiety < 98 && this.quantity('snack'))) options.push('meal')
    const tomorrow = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime()
    const ripeToday = this.plots.filter(p => p && p.ready < tomorrow).length
    if (this.farmOpen && ripeToday) options.push('harvest')
    const goals: Goal[] = [{ action: 'pet', target: 1, done: 0 }]
    const total = random() < .5 ? 2 : 3
    while (options.length && goals.length < total) {
      const [action] = options.splice(Math.floor(random() * options.length), 1)
      goals.push({ action, target: action === 'harvest' && ripeToday >= 2 ? 2 : 1, done: 0 })
      // Don't count the same five coins toward two purchases.
      if (this.coins < items.ball.price + items.food.price && !this.quantity('ball') && !this.quantity('frisbee') &&
        !this.bowl && !this.quantity('food') && !this.quantity('snack')) {
        const other = options.indexOf(action === 'play' ? 'meal' : 'play')
        if ((action === 'meal' || action === 'play') && other >= 0) options.splice(other, 1)
      }
    }
    this.data.today = { day, goals }
    this.save()
    return true
  }

  advanceWish(action: Wish, date: Date) {
    const plan = this.data.today
    if (!plan || plan.day !== localDay(date) || plan.day < this.data.day) return false
    const goal = plan.goals.find(g => g.action === action)
    if (!goal || goal.done >= goal.target) return false
    goal.done++
    const completed = goal.done === goal.target
    if (completed) this.data.coins += wishGift.coins
    this.save()
    return completed
  }

  discover(date: Date, random = Math.random) {
    const plan = this.data.today
    if (!plan || plan.find || plan.day !== localDay(date) || plan.day < this.data.day) return
    const finds = ['coins', 'snack', 'ball'] as const
    const found = finds[Math.floor(random() * finds.length)]
    plan.find = found
    if (found === 'coins') this.data.coins += 2
    else this.data.bag[found]++
    this.save()
    return found
  }

  get farmOpen() { return this.level() >= land[0].level }
  get plots(): readonly (Farm['plots'][number])[] { return this.data.farm.plots }
  harvestCount(id: Crop) { return this.data.farm.produce[id] ?? 0 }

  ownsPlot(index: number) { return this.data.farm.owned[index] === true }
  get plotCount() { return this.data.farm.owned.filter(Boolean).length }
  get plotLimit() {
    const unlocked = land.filter(tier => tier.level <= this.level()).at(-1)
    return Math.max(this.plotCount, unlocked?.size ?? 0)
  }

  expansion(index: number) {
    if (!Number.isInteger(index) || this.data.farm.owned[index] !== false) return
    const owned = this.plotCount
    const tier = land.find(t => t.size > owned)
    if (!tier) return
    const reason = this.level() < tier.level ? 'level'
      : !adjacent(index, this.data.farm.owned) ? 'distance'
      : this.coins < tier.cost ? 'coins' : undefined
    return { ...tier, reason }
  }

  expand(index: number) {
    const next = this.expansion(index)
    if (!next || next.reason) return false
    this.data.coins -= next.cost
    this.data.farm.owned[index] = true
    this.save()
    return true
  }

  plant(index: number, id: Crop, now: number) {
    const crop = crops[id]
    if (!this.ownsPlot(index) || !crop || this.plots[index] !== null || this.level() < crop.level || this.coins < crop.cost) return false
    this.data.coins -= crop.cost
    this.data.farm.plots[index] = { id, ready: now + crop.minutes * 60_000 }
    this.save()
    return true
  }

  harvest(index: number, now: number) {
    const plant = this.plots[index]
    if (!this.farmOpen || !plant || now < plant.ready) return
    const { id } = plant
    this.data.farm.plots[index] = null
    this.data.farm.produce[id] = this.harvestCount(id) + 1
    this.save()
    return crops[id]
  }

  sellCrop(id: Crop, amount = 1) {
    const n = this.harvestCount(id)
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > n) return false
    const balance = this.coins + crops[id].price * amount
    if (!Number.isSafeInteger(balance)) return false
    this.data.farm.produce[id] = n - amount
    this.data.coins = balance
    this.save()
    return true
  }

  freeHint(date: Date) {
    const today = localDay(date)
    return count(today) && today >= this.data.day && today > (this.data.hintDay ?? 0)
  }

  useHint(round: Round, date: Date, challengeDay?: number) {
    if (!this.canPlay(round.chapter, round.index, challengeDay, date)) return { status: 'blocked' } as const
    const tile = round.hint()
    if (tile === undefined) return { status: 'blocked' } as const
    if (this.freeHint(date)) this.data.hintDay = localDay(date)
    else if (this.quantity('hint')) this.data.bag.hint--
    else return { status: 'empty' } as const
    this.save()
    return { status: 'shown', tile } as const
  }

  scores(id: Chapter): readonly number[] { return this.data.adventures?.[id] ?? [] }

  openAdventureHub() {
    const level = this.level()
    const previous = this.data.lastHubLevel
    if (previous !== level) {
      this.data.lastHubLevel = level
      this.save()
    }
    return { level, previousLevel: previous && count(previous) ? previous : 1 }
  }

  unlocked(id: Chapter) {
    const game = games[chapters[id].game]
    const order: readonly Chapter[] = game.chapters
    const previous = order[order.indexOf(id) - 1]
    return this.level() >= game.level && (!previous || this.scores(previous).length === chapters[previous].levels.length)
  }

  challenge(date: Date, random = Math.random) {
    const day = localDay(date)
    if (!count(day) || day < this.data.day || day < (this.data.challenge?.day ?? 0)) return
    if (this.data.challenge?.day !== day) {
      this.data.challenge = createChallenge(day, chapterIds.filter(id => this.unlocked(id)), random)
      this.save()
    }
    return this.data.challenge
  }

  canPlay(id: Chapter, index: number, challengeDay?: number, date = new Date()) {
    if (!this.unlocked(id) || !Number.isInteger(index) || !chapters[id].levels[index]) return false
    if (challengeDay === undefined) return index <= this.scores(id).length
    const plan = this.data.challenge
    const stage = plan?.stages[plan.done]
    return challengeDay === localDay(date) && challengeDay >= this.data.day && plan?.day === challengeDay &&
      stage?.chapter === id && stage.index === index
  }

  completeAdventure(round: Round, challengeDay?: number, date = new Date()) {
    const { chapter, index } = round
    if (!this.canPlay(chapter, index, challengeDay, date)) return
    const stars = round.finish()
    if (!stars || !Number.isInteger(stars) || stars < 1 || stars > 3) return
    const best = this.scores(chapter)[index] ?? 0
    const daily = challengeDay === undefined ? undefined : ++this.data.challenge!.done
    const result = reward(stars, best, index === chapters[chapter].levels.length - 1, daily)
    if (!daily) {
      const progress = this.data.adventures ??= {}
      const scores = progress[chapter] ??= []
      scores[index] = Math.max(best, stars)
    }
    this.data.coins += result.coins
    this.save()
    return result
  }
  get frisbeeUnlocked() { return this.level() >= unlocks.frisbee.level }
  get dailySnack() { return this.level() >= unlocks.dailySnack.level }
  get playsLeft() { return daily.plays - this.data.plays }
  quantity(id: Item) {
    if (id === 'frisbee') return this.frisbeeUnlocked ? (this.data.bag.frisbee ?? 1) : 0
    return this.data.bag[id]
  }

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

  buy(id: Item, amount = 1) {
    if (!Number.isSafeInteger(amount) || amount < 1 || (id === 'frisbee' && !this.frisbeeUnlocked)) return false
    const price = items[id].price * amount
    const stock = this.quantity(id) + amount
    if (this.coins < price || !Number.isSafeInteger(stock)) return false
    this.data.coins -= price
    this.data.bag[id] = stock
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
    const stock = this.quantity(toy)
    if (!stock) return false
    this.data.bag[toy] = stock - 1
    const earned = this.playsLeft > 0
    if (earned) {
      this.data.plays++
      this.data.coins += daily.reward
    }
    this.save()
    return earned
  }

  private save() {
    try { this.storage?.setItem(key, JSON.stringify(this.data)) }
    catch { /* Changes still apply for the current session. */ }
  }
}
