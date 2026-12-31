import { test } from 'node:test'
import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { Trail } from '../src/adventure/trail/Trail'
import meadow from '../src/adventure/trail/levels.json'
import { Connect, connection } from '../src/adventure/connect/Connect'
import { pictures } from '../src/adventure/connect/pictures'
import picnic from '../src/adventure/connect/levels.json'
import { Player } from '../src/Player'

test('hints are shared across levels and use the daily free step before stored purchases', () => {
  let raw = ''
  const load = () => new Player({ getItem: () => raw, setItem: (_, value) => { raw = value } })
  const day = new Date(2026, 11, 31, 23, 58)
  const p = load()
  p.visit(day)
  assert(p.completeAdventure(solve(0)))
  assert(p.completeAdventure(solve(1)))
  assert(p.buy('hint'))
  assert.equal(p.coins, 225)
  assert.equal(p.useHint(new Trail(0), day).status, 'shown')
  assert.equal(load().quantity('hint'), 1)
  assert.equal(load().useHint(new Trail(1), day).status, 'shown')
  assert.equal(load().useHint(new Trail(0), day).status, 'empty')
  assert.equal(load().coins, 225)
  assert(load().buy('hint'))
  const tomorrow = new Date(2027, 0, 1)
  assert.equal(load().useHint(new Trail(2), tomorrow).status, 'shown')
  assert.equal(load().quantity('hint'), 1)
  assert(!load().freeHint(day))
  assert.equal(load().coins, 220)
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

test('a distant tap traces every cell and dragging back unwinds only the last straight line', () => {
  const t = new Trail(0)
  assert.deepEqual(t.options(), [13, 8])
  assert.deepEqual(t.options(t.size), [13, 14, 15, 8, 4, 0])
  assert(t.moveTo(15))
  assert.deepEqual(t.path, [12, 13, 14, 15])
  assert.equal(t.stars, 1)
  assert(t.moveTo(12))
  assert.deepEqual(t.path, [12])
  assert.equal(t.stars, 0)
  assert(t.moveTo(14))
  assert(t.moveTo(2))
  assert.deepEqual(t.path, [12, 13, 14, 10, 6, 2])
  assert.equal(t.stars, 2)
  assert(!t.moveTo(13))
  assert.equal(t.hint(), 3)
  t.undo()
  assert.equal(t.end, 6)
  assert.equal(t.stars, 1)
  assert(t.moveTo(2) && t.moveTo(3))
  assert(!t.moveTo(2))
  assert.equal(t.finish(), 3)
})

test('long moves reject an entire blocked route, including wraparound, crossed paths and passing home', () => {
  const t = new Trail(0)
  assert(!t.moveTo(9))
  assert(!t.moveTo(11))
  assert(t.moveTo(13))
  assert(!t.moveTo(1))
  assert.deepEqual(t.path, [12, 13])
  assert(t.moveTo(9) && t.moveTo(10) && t.moveTo(14))
  assert(!t.moveTo(12))
  assert.equal(t.end, 14)
  const throughHome = new Trail(3)
  assert(throughHome.moveTo(24))
  assert(!throughHome.moveTo(20))
  assert(throughHome.moveTo(22))
  assert(throughHome.home)
})

test('tapping only the corners reproduces all ten full three-star routes', () => {
  for (const i of meadow.keys()) {
    const { path } = solve(i)
    const t = new Trail(i)
    for (let j = 1; j < path.length; j++) {
      if (j === path.length - 1 || path[j] - path[j - 1] !== path[j + 1] - path[j]) assert(t.moveTo(path[j]))
    }
    assert.deepEqual(t.path, path)
    assert.equal(t.finish(), 3)
  }
})

test('first clear, star improvement and repeat runs pay once and retain best score', () => {
  const p = new Player()
  assert(!p.completeAdventure(solve(1)))
  assert(!p.completeAdventure(new Trail(0)))
  const short = () => {
    const route = new Trail(0)
    for (const i of [8, 9, 10, 6, 7, 3]) assert(route.step(i))
    return route
  }
  const basic = short()
  assert.equal(p.completeAdventure(basic)?.coins, 10)
  assert(!p.completeAdventure(basic))
  const better = p.completeAdventure(solve(0))!
  assert.equal(better.coins, 8)
  assert.equal(better.xp, 2)
  assert.equal(p.completeAdventure(short())?.coins, 3)
  assert.equal(p.completeAdventure(solve(0))?.xp, 1)
  assert.deepEqual(p.scores('meadow'), [3])
})

test('all ten puzzles have three-star solutions and the chapter bonus persists across reloads', () => {
  let data = ''
  const load = () => new Player({ getItem: () => data, setItem: (_, value) => { data = value } })
  let xp = 0
  for (let i = 0; i < meadow.length; i++) {
    const reward = load().completeAdventure(solve(i))!
    assert.equal(reward.chapter, i === 9)
    xp += reward.xp
  }
  assert.equal(xp, 35)
  assert.equal(load().coins, 380)
  assert.equal(load().completeAdventure(solve(9))?.coins, 3)
})

test('legacy meadow stars migrate once without paying old chapter rewards again', () => {
  let raw = ''
  const load = () => new Player({ getItem: () => raw, setItem: (_, value) => { raw = value } })
  load().buy('hint')
  raw = JSON.stringify({ ...JSON.parse(raw), meadow: Array(10).fill(3) })
  assert.deepEqual(load().scores('meadow'), Array(10).fill(3))
  assert.equal(JSON.parse(raw).meadow, undefined)
  assert.equal(load().coins, 195)
  assert.equal(load().quantity('hint'), 1)
  assert.equal(load().completeAdventure(solve(9))!.coins, 3)
  assert.equal(load().coins, 198)
})

test('daily route survives reloads, pays once and does not advance the main map', () => {
  let raw = ''
  const load = () => new Player({ getItem: () => raw, setItem: (_, value) => { raw = value } })
  const date = new Date(2026, 11, 31)
  const next = new Date(2027, 0, 1)
  const plan = load().challenge(date, () => .5)!
  assert.deepEqual(load().challenge(date), plan)
  assert(plan.stages.every(s => s.chapter === 'meadow'))
  for (const [i, stage] of plan.stages.entries()) {
    const round = solve(stage.index)
    const win = load().completeAdventure(round, plan.day, date)!
    assert.equal(win.daily, i + 1)
    assert.equal(win.xp, i === 2 ? 4 : 1)
    assert.equal(load().completeAdventure(solve(stage.index), plan.day, date), undefined)
  }
  assert.deepEqual(load().scores('meadow'), [])
  assert.equal(load().coins, 229)
  const tomorrow = load().challenge(next)!
  assert.equal(tomorrow.done, 0)
  assert(!load().challenge(date))
  const old = solve(tomorrow.stages[0].index)
  assert(!load().completeAdventure(old, plan.day, next))
  assert.equal(load().coins, 229)
})

test('connect paths allow two corners and the outside rim but never cross a tile', () => {
  assert.equal(connection([1, 1], 2, 0, 1)?.length, 2)
  assert.equal(connection([1, 0, 2, 1], 2, 0, 3)?.length, 3)
  assert.equal(connection([1, 2, 1, 2, 2, 2], 3, 0, 2)?.length, 4)
  assert.equal(connection([1, 2, 2, 2, 1, 2, 2, 2, 2], 3, 0, 4), undefined)
  assert.equal(connection([1, 2, 2, 1], 2, 0, 3), undefined)
  assert.equal(connection([1, 2], 2, 0, 1), undefined)
  assert.equal(connection([1, 1], 2, 0, 0), undefined)
})

function clearPicnic(index: number, seed = 11) {
  const game = new Connect(index, () => (seed = seed * 16807 % 2147483647) / 2147483647)
  while (game.remaining) {
    const next = game.hint()
    assert(next)
    const before = game.remaining
    assert(game.match(...next))
    assert.equal(game.remaining, before - 1)
  }
  return game
}

test('picnic deals every picture in pairs and covers the full collection across levels', () => {
  const seen = new Set<string>()
  for (const i of picnic.keys()) {
    const game = new Connect(i)
    const paths = new Set<string>()
    assert(!(game.pictures.includes('tomato') && game.pictures.includes('tomato-plant')))
    game.pictures.forEach((id, index) => {
      const [path, title] = pictures[id]
      assert(title && existsSync(new URL('../public/' + path + '.png', import.meta.url)), id)
      const count = game.tiles.filter(value => value === index + 1).length
      assert(count > 0 && count % 2 === 0, id)
      paths.add(path)
      seen.add(id)
    })
    assert.equal(paths.size, game.pictures.length)
  }
  assert.deepEqual(seen, new Set(Object.keys(pictures)))
})

test('all picnic boards clear without a paid reshuffle across many deals', () => {
  for (let i = 0; i < picnic.length; i++) {
    for (let seed = 1; seed <= 30; seed++) {
      const game = clearPicnic(i, seed)
      assert.equal(game.finish(), 3)
      assert.equal(game.finish(), undefined)
    }
  }
})

test('picnic unlock, progress, shared hints and chapter reward are independent from meadow', () => {
  let level = 4, raw = ''
  const date = new Date(2026, 11, 31)
  const load = () => new Player({ getItem: () => raw, setItem: (_, value) => { raw = value } }, () => level)
  assert(!load().completeAdventure(clearPicnic(0)))
  level++
  const p = load()
  assert(!p.completeAdventure(clearPicnic(1)))
  assert.equal(p.useHint(new Trail(0), date).status, 'shown')
  assert.equal(p.useHint(new Connect(0), date).status, 'empty')
  assert(p.buy('hint'))
  assert.equal(p.useHint(new Connect(0), date).status, 'shown')
  assert.equal(load().quantity('hint'), 0)
  for (let i = 0; i < picnic.length; i++) {
    const result = load().completeAdventure(clearPicnic(i))!
    assert.equal(result.coins, i === 9 ? 45 : 15)
    assert.equal(result.xp, i === 9 ? 8 : 3)
  }
  assert.deepEqual(load().scores('meadow'), [])
  assert.deepEqual(load().scores('picnic'), Array(10).fill(3))
  assert.equal(load().completeAdventure(clearPicnic(9))!.coins, 3)
})

test('a blocked pair can be retried and only mistakes change the picnic score', () => {
  const game = new Connect(0)
  game.tiles.splice(0, 16, 1, 2, 3, 4, 2, 1, 4, 3, 3, 4, 1, 2, 4, 3, 2, 1)
  assert.equal(game.match(0, 0), undefined)
  assert.equal(game.mistakes, 0)
  for (let i = 1; i <= 6; i++) {
    assert.equal(game.match(0, 5), undefined)
    assert.equal(game.stars, i <= 2 ? 3 : i <= 5 ? 2 : 1)
  }
  assert.equal(game.remaining, 8)
  assert.equal(game.finish(), undefined)
  assert(game.match(0, 15) === undefined)
  assert(game.match(0, 1) === undefined)
})

test('a deadlock is repaired for free and the remaining items stay paired', () => {
  const game = new Connect(0)
  game.tiles.splice(0, 16, 1, 2, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3)
  assert.equal(game.match(14, 15)?.rearranged, true)
  assert.equal(game.remaining, 2)
  assert(game.match(...game.hint()!))
  assert(game.match(...game.hint()!))
  assert.equal(game.finish(), 3)
})

test('challenge keeps the chosen game sequence after level-up and rejects stale hints', () => {
  let level = 4
  const player = new Player(undefined, () => level)
  const today = new Date(2026, 11, 31)
  const next = new Date(2027, 0, 1)
  const first = player.challenge(today, () => 0)!
  level = 5
  assert.deepEqual(player.challenge(today)?.stages.map(s => s.chapter), ['meadow', 'meadow', 'meadow'])
  const mixed = player.challenge(next, () => 0)!
  assert.deepEqual(mixed.stages.map(s => s.chapter), ['meadow', 'picnic', 'meadow'])
  assert.equal(player.useHint(new Trail(0), next, first.day).status, 'blocked')
  assert(player.freeHint(next))
  assert(player.completeAdventure(solve(0), mixed.day, next))
  assert.equal(player.completeAdventure(clearPicnic(3), mixed.day, next)?.daily, 2)
  assert.deepEqual(player.scores('picnic'), [])
})
