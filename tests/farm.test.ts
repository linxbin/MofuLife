import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/Player'
import { crops, varieties } from '../src/Farm'
import { FamilyProfile } from '../src/FamilyProfile'

test('farm preserves a growing plot, harvests once, and separates storing from selling', () => {
  let level = 1
  let data = ''
  const load = () => new Player({ getItem: () => data, setItem: (_, raw) => { data = raw } }, () => level)
  const player = load()
  assert(!player.plant(0, 'carrot', 0))
  level++
  assert.equal(player.plots.length, 25)
  assert.equal(player.plotCount, 4)
  assert(!player.plant(4, 'carrot', 0))
  assert(!player.plant(1, 'corn', 0))
  assert(player.plant(0, 'carrot', 0))
  assert(!player.plant(0, 'carrot', 0))
  assert.equal(load().coins, 198)
  assert(!load().harvest(0, 599999))
  assert.equal(load().harvest(0, 600000)?.xp, 1)
  assert(!load().harvest(0, 600001))
  assert.equal(load().coins, 198)
  assert.equal(load().harvestCount('carrot'), 1)
  assert(load().sellCrop('carrot'))
  assert(!load().sellCrop('carrot'))
  assert.equal(load().coins, 202)
  assert(load().plant(1, 'carrot', 100))
  assert(load().harvest(1, 86400000 * 365))
  assert.equal(load().coins, 200)
  assert.equal(load().harvestCount('carrot'), 1)
  assert(load().sellCrop('carrot'))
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
  assert(!load().harvest(1, 49999))
  assert.equal(load().harvest(1, 50000)?.xp, 1)
  assert.equal(load().coins, 40)
  assert.equal(load().harvestCount('carrot'), 2)
  assert(load().sellCrop('carrot'))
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

test('land must share an edge and an invalid or repeated purchase never charges coins', () => {
  let level = 2
  const p = new Player(undefined, () => level)
  assert.equal(p.expansion(4)?.reason, 'level')
  level = 3
  assert.equal(p.expansion(8)?.reason, 'distance')
  for (const i of [-1, 25, 1.5, 0, 8]) assert(!p.expand(i))
  assert(!p.plant(8, 'carrot', 0))
  assert(p.expand(5))
  assert(!p.expand(5))
  assert(p.expand(8))
  assert.equal(p.coins, 180)
  assert(!p.expand(4))
  assert.equal(p.plotLimit, 6)
  assert(p.buy('snack', 18))
  level = 4
  assert.equal(p.expansion(4)?.reason, 'coins')
  assert(!p.expand(4))
  assert.equal(p.coins, 0)
})

test('all tiers charge by plot number, retain arbitrary choices and stop at 25', () => {
  let level = 2
  let raw = JSON.stringify({ version: 2, coins: 1000, day: 0, plays: 0, bag: { food: 1, snack: 0, ball: 0 } })
  const load = () => new Player({ getItem: () => raw, setItem: (_, data) => { raw = data } }, () => level)
  assert(load().plant(0, 'carrot', 500))
  for (const [lv, limit, cost] of [[3,6,10], [4,9,15], [5,12,20], [6,16,25], [8,20,30], [10,25,40]]) {
    const before = load()
    assert.equal(before.plotLimit, before.plotCount)
    assert(!before.expand(before.plots.findIndex((_, i) => !before.ownsPlot(i))))
    level = lv
    const p = load()
    assert.equal(p.plotLimit, limit)
    while (p.plotCount < limit) {
      const i = p.plots.findIndex((_, n) => !p.ownsPlot(n) && !p.expansion(n)?.reason)
      const balance = p.coins
      assert(p.expand(i))
      assert.equal(p.coins, balance - cost)
      assert(load().ownsPlot(i))
    }
  }
  assert.equal(load().coins, 453)
  assert.equal(load().plots[0]?.ready, 600500)
  assert(!load().expand(24))
  assert(load().plant(24, 'berry', 0))
  assert(!load().harvest(24, 21599999))
  assert.equal(load().harvest(24, 21600000)?.xp, 5)
  assert.equal(load().harvestCount('berry'), 1)
})

test('square farm saves keep paid land, crops, timers and stock even above the current cap', () => {
  for (const size of [4, 9, 16, 25]) {
    const plots = Array(size).fill(null)
    plots[size - 1] = { id: 'berry', ready: 50000 }
    let raw = JSON.stringify({ version: 2, coins: 77, day: 0, plays: 0, bag: { food: 1, snack: 0, ball: 0 },
      farm: { version: 2, plots, produce: { corn: 2 } } })
    for (let i = 0; i < 2; i++) {
      const p = new Player({ getItem: () => raw, setItem: (_, data) => { raw = data } }, () => 2)
      assert.equal(p.plotCount, size)
      assert.deepEqual(p.plots[size - 1], plots[size - 1])
      assert.equal(p.coins, 77)
      assert.equal(p.harvestCount('corn'), 2)
    }
  }
})

test('old expansion fees are refunded once and existing crops survive new purchases', () => {
  let raw = JSON.stringify({ version: 1, coins: 200, day: 0, plays: 0, bag: { food: 1, snack: 0, ball: 0 },
    farm: { plots: [null, null, null, { id: 'berry', ready: 50000 }], produce: { corn: 2 } } })
  const load = () => new Player({ getItem: () => raw, setItem: (_, data) => { raw = data } }, () => 10)
  assert.equal(load().coins, 320)
  assert.equal(load().coins, 320)
  assert(load().plant(0, 'corn', 0))
  assert(load().expand(9))
  assert.equal(load().coins, 304)
  assert(load().ownsPlot(9))
  assert(!load().ownsPlot(4))
  assert.equal(load().plots[0]?.id, 'corn')
  assert.equal(load().plots[3]?.ready, 50000)
  assert.equal(load().harvestCount('corn'), 2)
})

test('all ten crops unlock at the announced level and keep timers, XP and sale values across reloads', () => {
  const levels = [2, 3, 4, 5, 6, 7, 8, 10, 12, 15]
  const durations = [10, 20, 30, 60, 90, 120, 180, 360, 480, 720]
  assert.equal(varieties.length, levels.length)
  const family = new FamilyProfile()
  family.adopt('小林', '团子')
  for (const [i, id] of varieties.entries()) {
    const crop = crops[id]
    const level = levels[i]
    while (family.progress.level < level - 1) family.addExperience(family.progress.goal)
    assert.equal(family.nextUnlock?.level, level)
    assert.ok(family.nextUnlock?.name.includes(crop.name))
    let raw = ''
    const load = () => new Player({ getItem: () => raw, setItem: (_, value) => { raw = value } },
      () => family.progress.level)
    const ready = 1000 + durations[i] * 60_000
    assert(!load().plant(0, id, 1000))
    family.addExperience(family.progress.goal)
    assert(load().plant(0, id, 1000))
    assert.equal(load().coins, 200 - crop.cost)
    assert.deepEqual(load().plots[0], { id, ready })
    assert(!load().harvest(0, ready - 1))
    assert.equal(load().harvest(0, ready)?.xp, crop.xp)
    assert(!load().harvest(0, ready))
    assert.equal(load().harvestCount(id), 1)
    assert(load().sellCrop(id))
    assert.equal(load().coins, 200 - crop.cost + crop.price)
    assert.equal(load().harvestCount(id), 0)
  }
  assert.equal(family.nextUnlock, undefined)
})
