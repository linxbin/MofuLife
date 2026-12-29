import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Trail, meadow } from '../src/Adventure'
import { Player } from '../src/Player'

test('hints are shared across levels and use the daily free step before stored purchases', () => {
  let raw = ''
  const load = () => new Player({ getItem: () => raw, setItem: (_, value) => { raw = value } })
  const day = new Date(2026, 11, 31, 23, 58)
  const p = load()
  p.visit(day)
  assert(p.buy('hint'))
  assert.equal(p.coins, 195)
  assert.equal(p.useHint(new Trail(0), day).status, 'shown')
  assert.equal(load().quantity('hint'), 1)
  assert.equal(load().useHint(new Trail(1), day).status, 'shown')
  assert.equal(load().useHint(new Trail(0), day).status, 'empty')
  assert.equal(load().coins, 195)
  assert(load().buy('hint'))
  const tomorrow = new Date(2027, 0, 1)
  assert.equal(load().useHint(new Trail(2), tomorrow).status, 'shown')
  assert.equal(load().quantity('hint'), 1)
  assert(!load().freeHint(day))
  assert.equal(load().coins, 190)
})

test('a dead end costs no hint, and buying requires five coins', () => {
  const p = new Player()
  const t = new Trail(0)
  for (const i of [13, 9, 8, 4, 0, 1]) assert(t.step(i))
  t.step(2)
  t.step(6)
  t.step(10)
  t.step(14)
  t.step(15)
  const day = new Date()
  assert.equal(p.useHint(t, day).status, 'blocked')
  assert(p.freeHint(day))
  for (let i = 0; i < 20; i++) assert(p.buy('snack'))
  assert(!p.buy('hint'))
  assert.equal(p.quantity('hint'), 0)
})

function solve(index: number) {
  const route = new Trail(index)
  while (!route.home) {
    const tile = route.hint()
    assert(tile !== undefined && route.step(tile), 'no solution for ' + meadow[index].name)
  }
  assert.equal(route.stars, 3)
  return route
}

test('a trail cannot wrap, cut diagonally, cross itself or step through a tree', () => {
  const t = new Trail(0)
  for (const tile of [11, 9, 16, 13, 12, 9, 5]) {
    const valid = tile === 13 || (tile === 9 && t.end === 13)
    assert.equal(t.step(tile), valid)
  }
  assert.equal(t.stars, 1)
  t.undo()
  t.undo()
  assert.equal(t.stars, 0)
  assert.equal(t.finish(), undefined)
})

test('first clear, star improvement and repeat runs pay once and retain best score', () => {
  const p = new Player()
  assert(!p.completeTrail(solve(1)))
  assert(!p.completeTrail(new Trail(0)))
  const short = () => {
    const route = new Trail(0)
    for (const i of [8, 9, 10, 6, 7, 3]) assert(route.step(i))
    return route
  }
  const basic = short()
  assert.equal(p.completeTrail(basic)?.coins, 10)
  assert(!p.completeTrail(basic))
  const better = p.completeTrail(solve(0))!
  assert.equal(better.coins, 8)
  assert.equal(better.xp, 2)
  assert.equal(p.completeTrail(short())?.coins, 3)
  assert.equal(p.completeTrail(solve(0))?.xp, 1)
  assert.deepEqual(p.bestStars, [3])
})

test('all ten puzzles have three-star solutions and the chapter bonus persists across reloads', () => {
  let data = ''
  const load = () => new Player({ getItem: () => data, setItem: (_, value) => { data = value } })
  let xp = 0
  for (let i = 0; i < meadow.length; i++) {
    const reward = load().completeTrail(solve(i))!
    assert.equal(reward.chapter, i === 9)
    xp += reward.xp
  }
  assert.equal(xp, 35)
  assert.equal(load().coins, 380)
  assert.equal(load().completeTrail(solve(9))?.coins, 3)
})
