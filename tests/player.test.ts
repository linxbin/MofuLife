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
    assert.equal(player.bowl, 0.5)
    assert.equal(player.playsLeft, day === 20260301 ? 1 : 3)
    assert(!new Player(store).checkIn(today))
  }
})

test('purchases persist, a toy can only be bought once and money cannot go negative', () => {
  const store = memory()
  const player = new Player(store)
  assert(player.buy('ball'))
  assert(!player.buy('ball'))
  for (let i = 0; i < 12; i++) assert(player.buy('snack'))
  assert(!player.buy('food'))
  const saved = new Player(store)
  assert.equal(saved.coins, 0)
  assert.equal(saved.quantity('snack'), 12)
  assert.equal(saved.quantity('ball'), 1)
  assert.equal(saved.quantity('food'), 0)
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
  p.buy('ball')
  for (let i = 0; i < 3; i++) assert(p.finishPlay())
  const saved = new Player(store)
  assert(!saved.finishPlay())
  assert.equal(saved.coins, 150)
  saved.visit(new Date(2026, 5, 2))
  assert(saved.finishPlay())
  assert.equal(saved.coins, 160)
  assert.equal(saved.quantity('ball'), 1)
})

test('milestones grant a permanent disc with shared rewards and a snack on subsequent daily visits', () => {
  const store = memory()
  let level = 1
  const p = new Player(store, () => level)
  const today = new Date(2026, 2, 1)
  p.checkIn(today)
  assert(!p.finishPlay('frisbee'))
  level++
  assert(p.finishPlay('frisbee'))
  p.buy('ball')
  assert(p.finishPlay('ball'))
  assert(p.finishPlay('frisbee'))
  assert(!p.finishPlay('ball'))
  level++
  assert(!p.visit(today))
  assert.equal(p.quantity('snack'), 0)
  const restored = new Player(store, () => level)
  assert(restored.checkIn(new Date(2026, 2, 2)))
  assert.equal(restored.quantity('snack'), 1)
  assert.equal(restored.checkIn(new Date(2026, 2, 3))?.snack, 2)
  assert(restored.finishPlay('frisbee'))
})

test('refill uses only the missing portion and keeps half portions after a reload', () => {
  const store = memory()
  const p = new Player(store)
  assert(!p.refill())
  p.buy('food')
  p.buy('food')
  assert(p.refill())
  assert(!p.refill())
  assert.equal(p.quantity('food'), 1)
  assert(!p.takeBite(() => false))
  assert.equal(p.bowl, 1)
  assert(p.takeBite(amount => amount === 15))
  const restored = new Player(store)
  assert.equal(restored.bowl, 0.5)
  assert(restored.refill())
  assert.equal(restored.bowl, 1)
  assert.equal(new Player(store).quantity('food'), 0.5)
  assert(restored.takeBite(() => true))
  assert(restored.takeBite(() => true))
  assert(!restored.takeBite(() => assert.fail('empty bowl')))
  assert(restored.refill())
  assert.equal(restored.bowl, 0.5)
  assert.equal(restored.quantity('food'), 0)
})
