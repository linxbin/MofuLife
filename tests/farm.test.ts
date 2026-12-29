import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/Player'

test('farm preserves a growing plot, harvests once, and separates storing from selling', () => {
  let level = 1
  let data = ''
  const load = () => new Player({ getItem: () => data, setItem: (_, raw) => { data = raw } }, () => level)
  const player = load()
  assert(!player.plant(0, 'carrot', 0))
  level++
  assert.equal(player.plots.length, 4)
  assert(!player.plant(4, 'carrot', 0))
  assert(!player.plant(1, 'corn', 0))
  assert(player.plant(0, 'carrot', 0))
  assert(!player.plant(0, 'carrot', 0))
  assert.equal(load().coins, 198)
  assert(!load().harvest(0, 599999, true))
  assert.equal(load().harvest(0, 600000, false)?.xp, 1)
  assert(!load().harvest(0, 600001, true))
  assert.equal(load().coins, 198)
  assert.equal(load().harvestCount('carrot'), 1)
  assert(load().sellCrop('carrot'))
  assert(!load().sellCrop('carrot'))
  assert.equal(load().coins, 202)
  assert(load().plant(1, 'carrot', 100))
  assert(load().harvest(1, 86400000 * 365, true))
  assert.equal(load().coins, 204)
  assert.equal(load().harvestCount('carrot'), 0)
})

test('retired crops preserve sale value and harvest XP across reloads', () => {
  let raw = JSON.stringify({ version: 1, coins: 20, day: 0, plays: 0, bag: { food: 1, snack: 0, ball: 0 },
    stamp: { day: 0, step: 0, bonus: false },
    farm: { version: 2, plots: [null, { id: 'potato', ready: 50000 }, null, null], produce: { potato: 2, carrot: 1 } } })
  const load = () => new Player({ getItem: () => raw, setItem: (_, data) => { raw = data } }, () => 3)
  assert.equal(load().coins, 40)
  assert.equal(raw.includes('potato'), false)
  assert.deepEqual(load().plots[1], { id: 'carrot', ready: 50000 })
  assert(!load().harvest(1, 49999, true))
  assert.equal(load().harvest(1, 50000, true)?.xp, 1)
  assert.equal(load().coins, 44)
  assert.equal(load().harvestCount('carrot'), 1)
})

test('selling a stack credits only the chosen crop once and preserves other stock', () => {
  let raw = JSON.stringify({ version: 1, coins: 20, day: 0, plays: 0, bag: { food: 1, snack: 0, ball: 0 },
    farm: { version: 2, plots: [null, null, null, null], produce: { carrot: 7, corn: 3 } } })
  const load = () => new Player({ getItem: () => raw, setItem: (_, data) => { raw = data } })
  const p = load()
  for (const n of [0, -1, 1.5, 8, NaN]) assert(!p.sellCrop('carrot', n))
  assert(p.sellCrop('carrot', 7))
  assert(!p.sellCrop('carrot', 7))
  assert.equal(load().coins, 48)
  assert.equal(load().harvestCount('carrot'), 0)
  assert.equal(load().harvestCount('corn'), 3)
})

test('expansion is sequential and blocked by level and balance', () => {
  let level = 3
  const p = new Player(undefined, () => level)
  assert(!p.expand())
  level = 4
  assert(p.expand())
  assert(!p.expand())
  assert.equal(p.coins, 160)
  level = 10
  assert(p.expand())
  assert(!p.expand())
  assert.equal(p.plots.length, 16)
  assert(p.plant(3, 'berry', 0))
  assert(!p.harvest(3, 21599999, true))
  assert.equal(p.harvest(3, 21600000, true)?.xp, 5)
  assert.equal(p.coins, 105)
  for (let i = 0; i < 10; i++) p.buy('snack')
  assert(!p.plant(1, 'corn', 0))
  assert.equal(p.coins, 5)
  assert.equal(p.plots[1], null)
})

test('old expansion fees are refunded once, mixed plots and their harvest times survive every expansion', () => {
  let raw = JSON.stringify({ version: 1, coins: 200, day: 0, plays: 0, bag: { food: 1, snack: 0, ball: 0 },
    farm: { plots: [null, null, null, { id: 'berry', ready: 50000 }], produce: { corn: 2 } } })
  const load = () => new Player({ getItem: () => raw, setItem: (_, data) => { raw = data } }, () => 10)
  assert.equal(load().coins, 320)
  assert.equal(load().coins, 320)
  assert(load().plant(0, 'corn', 0))
  for (const size of [9, 16, 25]) {
    assert(load().expand())
    assert.equal(load().plots.length, size)
  }
  assert(!load().expand())
  assert.equal(load().coins, 74)
  assert.equal(load().plots[0]?.id, 'corn')
  assert.equal(load().plots[3]?.ready, 50000)
  assert.equal(load().harvestCount('corn'), 2)
  assert(load().plant(24, 'pumpkin', 0))
})
