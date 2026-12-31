import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/Player'

function memory() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
}

test('wishes survive reload, pay once and renew on the next local date without resetting check-in', () => {
  const storage = memory()
  const load = () => new Player(storage)
  const date = new Date(2026, 11, 31, 23, 59)
  const player = load()
  assert(player.startDay(date, 100, () => .99))
  assert.deepEqual(player.wishes.map(g => g.action).sort(), ['pet', 'play', 'trail'])
  assert(!load().startDay(date, 20))
  assert(!load().advanceWish('meal', date))
  assert(load().advanceWish('pet', date))
  assert(!load().advanceWish('pet', date))
  assert.equal(load().coins, 203)
  assert.equal(load().wishes[0].done, 1)
  assert.equal(load().calendar(date).available, true)
  const tomorrow = new Date(2027, 0, 1)
  assert(load().startDay(tomorrow, 55, () => 0))
  assert(!load().startDay(date, 55))
  assert(!load().advanceWish('pet', date))
  assert.equal(load().wishes[0].done, 0)
  assert(load().advanceWish('pet', tomorrow))
  assert.equal(load().coins, 206)
})

test('harvest wishes count two available crops across sessions and skip crops ripening tomorrow', () => {
  const store = memory()
  const load = () => new Player(store, () => 2)
  const date = new Date(2026, 10, 20, 23, 58)
  const game = load()
  assert(game.plant(0, 'carrot', date.getTime()))
  assert(game.startDay(date, 70, () => .99))
  assert(!game.wishes.some(g => g.action === 'harvest'))
  const next = new Date(2026, 10, 21, 12)
  assert(game.plant(1, 'carrot', next.getTime() - 600000))
  assert(game.startDay(next, 70, () => .99))
  assert(game.harvest(0, next.getTime()))
  assert(!game.advanceWish('harvest', next))
  assert.equal(load().wishes.find(g => g.action === 'harvest')?.done, 1)
  assert(load().harvest(1, next.getTime()))
  assert(load().advanceWish('harvest', next))
  assert(!load().advanceWish('harvest', next))
  assert.equal(load().coins, 199)
})

test('daily finds grant one item or two coins only once per day', () => {
  const storage = memory()
  const load = () => new Player(storage)
  for (const [i, gift] of (['coins', 'ball', 'snack'] as const).entries()) {
    const date = new Date(2026, 0, i + 1)
    assert(load().startDay(date, 50))
    assert.equal(load().discover(date, () => [0, .99, .5][i]), gift)
    assert.equal(load().discovery, gift)
    assert.equal(load().discover(date), undefined)
  }
  assert.equal(load().coins, 202)
  assert.equal(load().quantity('ball'), 1)
  assert.equal(load().quantity('snack'), 1)
})

test('only one daily gift per local day, even across reloads and a clock rollback', () => {
  const store = memory()
  const first = new Player(store)
  const evening = new Date(2026, 11, 31, 23, 59)
  assert(first.visit(evening))
  assert.equal(first.coins, 200)
  assert.equal(first.quantity('food'), 0)
  assert.equal(first.checkIn(evening)?.xp, 1)
  assert(!first.checkIn(evening))
  const next = new Player(store)
  assert(!next.visit(evening))
  assert(!next.checkIn(evening))
  assert.equal(next.coins, 230)
  assert.equal(next.quantity('food'), 3)
  assert(next.visit(new Date(2027, 0, 1)))
  assert(!next.checkIn(evening))
  assert(next.checkIn(new Date(2027, 0, 1)))
  assert(!next.visit(evening))
  assert.equal(next.coins, 260)
  assert.equal(next.quantity('food'), 6)
})

test('seven stamps survive missed dates and reloads, with the full card visible until the next day', () => {
  const store = memory()
  let xp = 0
  for (let i = 0; i < 7; i++) {
    const player = new Player(store)
    const date = new Date(2026, 11, 20 + i * 3)
    assert.equal(player.calendar(date).completed, i)
    const gift = player.checkIn(date)!
    xp += gift.xp
    assert.equal(player.calendar(date).completed, i + 1)
    assert(!new Player(store).checkIn(date))
  }
  const player = new Player(store)
  assert.equal(xp, 11)
  assert.equal(player.coins, 460)
  assert.equal(player.quantity('food'), 21)
  assert.equal(player.quantity('snack'), 4)
  const tomorrow = new Date(2027, 0, 8)
  assert.equal(player.calendar(tomorrow).completed, 0)
  assert.deepEqual(player.checkIn(tomorrow), { coins: 30, xp: 1, food: 3, snack: 0 })
})

test('an old auto-gift counts as the first stamp only if received today', () => {
  const today = new Date(2026, 2, 1)
  for (const day of [20260301, 20260228]) {
    const store = memory()
    store.setItem('mofu-life.player.v1', JSON.stringify({ version: 1, day, coins: 230, plays: 2,
      bag: { food: 3, snack: 1, ball: 1 }, bowl: 0.5 }))
    const player = new Player(store, () => 1, today)
    assert.equal(player.calendar(today).completed, day === 20260301 ? 1 : 0)
    assert.equal(Boolean(player.checkIn(today)), day !== 20260301)
    assert.equal(player.coins, day === 20260301 ? 230 : 260)
    assert.equal(player.bowl, 1)
    assert.equal(player.playsLeft, day === 20260301 ? 1 : 3)
    assert(!new Player(store).checkIn(today))
  }
})

test('purchased toys stack across reloads and money cannot go negative', () => {
  const store = memory()
  const player = new Player(store)
  assert(player.buy('ball'))
  assert(player.buy('ball'))
  for (let i = 0; i < 19; i++) assert(player.buy('snack'))
  assert(!player.buy('food'))
  const saved = new Player(store)
  assert.equal(saved.coins, 0)
  assert.equal(saved.quantity('snack'), 19)
  assert.equal(saved.quantity('ball'), 2)
  assert.equal(saved.quantity('food'), 0)
})

test('bulk purchases charge once and reject invalid quantities, overspending and locked toys', () => {
  const store = memory()
  const player = new Player(store)
  for (const n of [0, -1, 1.5, NaN, 41]) assert(!player.buy('food', n))
  assert(!player.buy('frisbee', 2))
  assert.equal(player.coins, 200)
  assert(player.buy('food', 4))
  const saved = new Player(store, () => 2)
  assert.equal(saved.coins, 180)
  assert.equal(saved.quantity('food'), 4)
  assert(saved.buy('frisbee', 3))
  assert.equal(saved.quantity('frisbee'), 4)
  assert.equal(saved.coins, 165)
})

test('a rejected meal costs nothing, empty inventory cannot feed the pet', () => {
  const store = memory()
  const player = new Player(store)
  assert(player.buy('snack'))
  assert(!player.finishMeal('snack', () => false))
  assert(player.finishMeal('snack', amount => amount === 12))
  assert(!new Player(store).finishMeal('snack', () => assert.fail('empty bag')))
})

test('play rewards need a toy, persist across reloads and reset the next day', () => {
  const store = memory()
  const p = new Player(store)
  p.visit(new Date(2026, 5, 1))
  assert(!p.finishPlay())
  for (let i = 0; i < 5; i++) assert(p.buy('ball'))
  for (let i = 0; i < 3; i++) assert(p.finishPlay())
  const saved = new Player(store)
  assert.equal(saved.quantity('ball'), 2)
  assert(!saved.finishPlay())
  assert.equal(new Player(store).quantity('ball'), 1)
  assert.equal(saved.coins, 205)
  saved.visit(new Date(2026, 5, 2))
  assert(saved.finishPlay())
  assert.equal(saved.quantity('ball'), 0)
  assert(!saved.finishPlay())
  assert.equal(saved.coins, 215)
})

test('the level 2 gift is consumed once, purchased discs share daily rewards with balls', () => {
  const store = memory()
  let level = 1
  const p = new Player(store, () => level)
  const today = new Date(2026, 2, 1)
  p.checkIn(today)
  assert(!p.finishPlay('frisbee'))
  assert(!p.buy('frisbee'))
  level++
  assert.equal(p.quantity('frisbee'), 1)
  assert(p.finishPlay('frisbee'))
  assert.equal(new Player(store, () => level).quantity('frisbee'), 0)
  assert(!p.finishPlay('frisbee'))
  assert(p.buy('frisbee'))
  p.buy('ball')
  assert(p.finishPlay('ball'))
  assert(p.finishPlay('frisbee'))
  assert.equal(p.playsLeft, 0)
  assert(p.buy('frisbee'))
  assert(!p.finishPlay('frisbee'))
  assert.equal(p.quantity('frisbee'), 0)
  level++
  assert(!p.visit(today))
  assert.equal(p.quantity('snack'), 0)
  const restored = new Player(store, () => level)
  assert(restored.checkIn(new Date(2026, 2, 2)))
  assert.equal(restored.quantity('snack'), 1)
  assert.equal(restored.checkIn(new Date(2026, 2, 3))?.snack, 2)
  assert(!restored.finishPlay('frisbee'))
  assert(restored.buy('frisbee'))
  assert(restored.finishPlay('frisbee'))
})

test('two portions fill an empty bowl and one tops up a half-full bowl', () => {
  const store = memory()
  const p = new Player(store)
  assert(!p.refill())
  for (let i = 0; i < 3; i++) p.buy('food')
  assert.equal(p.refillAmount, 2)
  assert(p.refill())
  assert(!p.refill())
  assert.equal(p.quantity('food'), 1)
  assert(!p.takeBite(() => false))
  assert.equal(p.bowl, 2)
  assert(p.takeBite(amount => amount === 15))
  const restored = new Player(store)
  assert.equal(restored.bowl, 1)
  assert.equal(restored.refillAmount, 1)
  assert(restored.refill())
  assert.equal(restored.bowl, 2)
  assert.equal(new Player(store).quantity('food'), 0)
  assert(restored.takeBite(() => true))
  assert(restored.takeBite(() => true))
  assert(!restored.takeBite(() => assert.fail('empty bowl')))
  restored.buy('food')
  assert(restored.refill())
  assert.equal(restored.bowl, 1)
  assert.equal(restored.quantity('food'), 0)
})

test('legacy food converts to whole bites once, including half portions', () => {
  for (const bowl of [0, 0.5, 1]) {
    const store = memory()
    store.setItem('mofu-life.player.v1', JSON.stringify({ version: 1, day: 0, coins: 25, plays: 0,
      bag: { food: 1.5, snack: 1, ball: 0 }, bowl, stamp: { day: 0, step: 0, bonus: false } }))
    for (let i = 0; i < 2; i++) {
      const p = new Player(store)
      assert.equal(p.quantity('food'), 3)
      assert.equal(p.bowl, bowl * 2)
      assert.equal(p.coins, 25)
    }
  }
})
