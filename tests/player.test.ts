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
  const next = new Player(store)
  assert(!next.visit(evening))
  assert.equal(next.coins, 230)
  assert.equal(next.quantity('food'), 3)
  assert(next.visit(new Date(2027, 0, 1)))
  assert(!next.visit(evening))
  assert.equal(next.coins, 260)
  assert.equal(next.quantity('food'), 6)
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
  assert.equal(saved.coins, 180)
  saved.visit(new Date(2026, 5, 2))
  assert(saved.finishPlay())
  assert.equal(saved.coins, 220)
  assert.equal(saved.quantity('ball'), 1)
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
