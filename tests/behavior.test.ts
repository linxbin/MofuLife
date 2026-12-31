import { FoodStation } from '../src/Feeding'
import { Player } from '../src/Player'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PetAnimator, Priority } from '../src/PetAnimator'
import { PetBehavior } from '../src/PetBehavior'
import { PetMovement } from '../src/PetMovement'
import { PetNeeds } from '../src/PetNeeds'

function setup(bowlApproach?: () => { x: number, y: number }) {
  const anim = new PetAnimator()
  const pet = new PetMovement()
  pet.resize({ width: 400, height: 420, scale: 1.5 })
  const needs = new PetNeeds()
  const messages: string[] = []
  const behavior = new PetBehavior(anim, pet, needs, text => messages.push(text), bowlApproach)
  return { anim, pet, needs, behavior, messages }
}
function step(s: ReturnType<typeof setup>, count: number) {
  for (let i = 0; i < count; i++) {
    s.anim.update(80)
    s.pet.update(80)
    s.behavior.update()
  }
}

test('invitations respect hunger, naps and unfinished activities', () => {
  const s = setup()
  step(s, 10)
  s.needs.satiety = 10
  assert(!s.behavior.invite('play'))
  s.behavior.feed({ x: 90, y: 300 })
  s.needs.satiety = 50
  assert(!s.behavior.invite('pet'))
  s.behavior.found('coins')
  assert(s.behavior.busy)
  assert(!s.messages.includes('coins'))
  s.behavior.nap()
  assert(s.behavior.busy)
  assert(!s.behavior.invite('meal'))
})

test('choosing rest leads to sleep, restores energy and responds to touch', () => {
  const s = setup()
  s.needs.energy = 20
  s.behavior.runTo({ x: 100, y: 300 })
  s.behavior.nap()
  assert(!s.pet.target)
  assert.equal(s.anim.action, 'lie')
  step(s, 22)
  assert.equal(s.anim.action, 'sleep')
  s.needs.update(1000, s.anim.action)
  assert(s.needs.energy > 20)
  s.behavior.interact()
  assert.equal(s.anim.action, 'rise')
  step(s, 10)
  assert(!s.behavior.resting)
})

test('each scene reserves space for its own bottom controls', () => {
  const pet = new PetMovement()
  pet.resize({ width: 320, height: 568, scale: 1, bottomInset: 96 })
  assert.equal(pet.limit({ x: 160, y: 568 }).y, 458)
  pet.farm = true
  assert.equal(pet.limit({ x: 160, y: 568 }).y, 554)
  pet.resize({ ...pet.bounds, farmInset: 62 })
  assert.equal(pet.limit({ x: 160, y: 568 }).y, 492)
  pet.farm = false
  assert.equal(pet.limit({ x: 160, y: 568 }).y, 458)
})

test('close companions run to ask for attention and yield to the next command', () => {
  const s = setup()
  s.needs.feelings.restore({ mood: 70, day: 0, earnedToday: 0, bond: 300 })
  step(s, 10)
  assert(s.behavior.invite('pet'))
  assert.equal(s.anim.action, 'run')
  s.behavior.interact()
  assert.equal(s.pet.target, undefined)
  assert.equal(s.anim.action, 'happy')
})

test('one tap locks a happy reaction and then starts wagging', () => {
  const s = setup()
  s.behavior.interact()
  assert.equal(s.anim.action, 'happy')
  assert.equal(s.anim.priority, Priority.Locked)
  step(s, 26)
  assert.equal(s.anim.action, 'wag')
  assert.equal(s.messages.length, 1)
  step(s, 8)
  assert(['idle', 'jump'].includes(s.anim.action))
})

test('one continuous stroke sustains the pose without repeating wishes, speech or rewards', () => {
  for (const bond of [0, 100]) {
    const s = setup()
    let touches = 0
    s.needs.feelings.restore({ mood: 74, bond, day: 0, earnedToday: 0 })
    s.behavior = new PetBehavior(s.anim, s.pet, s.needs, text => s.messages.push(text), undefined, () => touches++)
    s.behavior.interact('stroke')
    for (let i = 0; i < 40; i++) {
      step(s, 2)
      s.behavior.continueStroke()
      assert.equal(s.anim.action, 'stroke')
    }
    assert.equal(s.anim.actionElapsed, 6400)
    assert.equal(s.messages.length, 1)
    assert.equal(touches, 1)
    assert.equal(s.needs.feelings.bond, bond + 3)
    step(s, 10)
    assert.equal(s.anim.action, 'idle')
  }
})

test('a resumed stroke works after a short pause but cannot interrupt a new chase', () => {
  const s = setup()
  s.behavior.interact('stroke')
  step(s, 12)
  assert.equal(s.anim.action, 'idle')
  s.behavior.continueStroke()
  assert.equal(s.anim.action, 'stroke')
  assert.equal(s.messages.length, 1)
  s.behavior.playWith('ball', () => {})
  s.behavior.continueStroke()
  assert.equal(s.anim.action, 'run')
})

test('short reunions and calm pauses leave room for sleep without awarding care', t => {
  t.mock.method(Math, 'random', () => 0)
  const s = setup()
  s.behavior.reunite('idle', '小林')
  step(s, 70)
  assert.equal(s.anim.action, 'idle')
  assert.equal(s.messages.length, 1)
  assert.equal(s.needs.feelings.bond, 0)
  step(s, 345)
  assert.equal(s.anim.action, 'sleep')
})

test('holding sustains one gentle stroke and returns to sitting at any bond level', () => {
  for (const bond of [0, 1000]) {
    const s = setup()
    s.needs.feelings.restore({ mood: 80, bond, day: 0, earnedToday: 0 })
    const before = [s.pet.x, s.pet.y]
    s.behavior.interact('hold')
    step(s, 21)
    assert.equal(s.anim.action, 'stroke')
    step(s, 1)
    assert.equal(s.anim.action, 'idle')
    assert.equal(s.messages.length, 1)
    assert.deepEqual([s.pet.x, s.pet.y], before)
  }
})

test('a subdued pet responds gently to touch and accepts a new destination immediately', () => {
  const s = setup()
  s.needs.feelings.restore({ mood: 15, bond: 0, day: 0, earnedToday: 0 })
  s.behavior.interact()
  assert.equal(s.anim.action, 'stroke')
  step(s, 10)
  assert.equal(s.anim.action, 'idle')
  s.behavior.interact('hold')
  assert.equal(s.anim.action, 'stroke')
  s.behavior.runTo({ x: 110, y: 300 })
  assert.equal(s.anim.action, 'run')
})

test('the ball is part of the catch pose and an interrupted catch never spends a toy', () => {
  const s = setup()
  let plays = 0
  for (const cancel of [true, false]) {
    s.behavior.playWith('ball', () => plays++)
    assert.equal(s.behavior.toyTarget?.toy, 'ball')
    for (let i = 0; i < 25 && s.pet.target; i++) step(s, 1)
    assert.equal(s.anim.action, 'catch')
    assert.equal(s.behavior.toyTarget, undefined)
    if (cancel) s.behavior.interact('stroke')
    step(s, 12)
    assert.equal(plays, cancel ? 0 : 1)
    assert(!s.behavior.busy)
  }
})

test('a sleeping dog opens its eyes, rises, then happily wags when touched', () => {
  const s = setup()
  step(s, 415)
  assert.equal(s.anim.action, 'sleep')
  s.behavior.interact()
  assert.equal(s.anim.action, 'rise')
  assert.equal(s.messages.at(-1), '嗯……是谁把春风带来了？')
  step(s, 9)
  assert.equal(s.anim.action, 'happy')
  step(s, 25)
  assert.equal(s.anim.action, 'wag')
})

test('a nearby click runs, then sits on the very frame the destination is reached', () => {
  const s = setup()
  const goal = { x: s.pet.x + 80, y: s.pet.y }
  s.behavior.runTo(goal)
  for (let i = 0; i < 12 && s.pet.target; i++) {
    const x = s.pet.x
    step(s, 1)
    assert(s.pet.x > x)
    assert.equal(s.anim.action, s.pet.target ? 'run' : 'idle')
  }
  assert.equal(s.pet.x, goal.x)
  assert.equal(s.pet.running, false)
  assert.equal(s.anim.action, 'idle')
  assert.equal(s.pet.x, goal.x)
  step(s, 30)
  assert.equal(s.anim.action, 'idle')
  assert(s.pet.x >= goal.x)
})

test('clicks at the feet or clamped to the same grass edge cannot restart a run', () => {
  const s = setup()
  s.behavior.runTo({ x: 0, y: 0 })
  step(s, 12)
  const { x, y } = s.pet
  for (const point of [{ x, y }, { x: x + 1, y }, { x: 20, y: 10 }]) {
    s.behavior.runTo(point)
    assert.equal(s.pet.target, undefined)
    assert.equal(s.pet.running, false)
    assert.equal(s.anim.action, 'idle')
    step(s, 1)
    assert.deepEqual([s.pet.x, s.pet.y], [x, y])
  }
})

test('a new destination takes over immediately and petting cancels the run', () => {
  const s = setup()
  s.behavior.interact()
  s.behavior.runTo({ x: 300, y: 310 })
  step(s, 2)
  assert.equal(s.anim.action, 'run')
  const x = s.pet.x
  assert(x > 200)
  s.behavior.runTo({ x: 105, y: 310 })
  step(s, 1)
  assert.equal(s.pet.facing, -1)
  assert(s.pet.x < x)
  const stoppedAt = s.pet.x
  s.behavior.interact()
  step(s, 3)
  assert.equal(s.anim.action, 'happy')
  assert.equal(s.pet.x, stoppedAt)
  assert.equal(s.pet.running, false)
})

test('autonomous walking also stops and returns to sitting', () => {
  const s = setup()
  s.pet.go({ x: 300, y: 310 })
  step(s, 2)
  assert.equal(s.anim.action, 'walk')
  step(s, 14)
  assert.equal(s.anim.action, 'idle')
  assert.equal(s.pet.x, 300)
})

test('a jump travels forward one short stride and lands at the end of the animation', () => {
  const s = setup()
  const start = { x: s.pet.x, y: s.pet.y }
  assert.equal(s.pet.hopForward(), true)
  step(s, 5)
  assert(s.pet.x > start.x)
  assert(s.pet.x < start.x + 48)
  assert.equal(s.pet.y, start.y)
  step(s, 6)
  assert.equal(s.pet.x, start.x + 48)
})

test('a jump turns inward at the edge and can be interrupted cleanly', () => {
  const s = setup()
  s.pet.x = 96
  s.pet.facing = -1
  assert.equal(s.pet.hopForward(), true)
  assert.equal(s.pet.facing, 1)
  step(s, 3)
  const interruptedAt = s.pet.x
  s.pet.stop()
  step(s, 10)
  assert.equal(s.pet.x, interruptedAt)
  assert.equal(s.pet.running, false)
})

test('feeding runs to the bowl, plays the eating sequence, then restores satiety', () => {
  const s = setup()
  s.needs.satiety = 40
  const start = s.pet.x
  s.behavior.feed({ x: start - 70, y: s.pet.y + 25 })
  assert.equal(s.anim.action, 'run')
  assert.equal(s.needs.satiety, 40)
  step(s, 4)
  assert.equal(s.anim.action, 'eat')
  assert.equal(s.needs.satiety, 40)
  step(s, 37)
  s.anim.update(39)
  s.behavior.update()
  assert.equal(s.anim.action, 'eat')
  assert.equal(s.needs.satiety, 40)
  s.anim.update(1)
  s.behavior.update()
  assert.equal(s.anim.action, 'idle')
  assert(s.needs.satiety > 69)
  assert(s.messages.some(message => message.includes('好香呀')))
})

test('feeding while already full does not move the dog or add satiety', () => {
  const s = setup()
  s.needs.satiety = 100
  const start = { x: s.pet.x, y: s.pet.y }
  s.behavior.feed({ x: 90, y: 300 })
  step(s, 4)
  assert.equal(s.anim.action, 'idle')
  assert.equal(s.needs.satiety, 100)
  assert.deepEqual({ x: s.pet.x, y: s.pet.y }, start)
})

test('clicking the grass wakes a sleeping dog and restarts the inactivity timer', () => {
  const s = setup()
  step(s, 415)
  s.behavior.runTo({ x: s.pet.x, y: s.pet.y < 300 ? 390 : 210 })
  step(s, 1)
  assert.equal(s.anim.action, 'run')
  step(s, 16)
  assert.equal(s.anim.action, 'idle')
})

test('quiet time leads to sleep and a touch wakes the dog', () => {
  const s = setup()
  step(s, 415)
  assert.equal(s.anim.action, 'sleep')
  assert(s.messages.some(message => message.includes('草地软')))
  s.behavior.interact()
  assert.equal(s.anim.action, 'rise')
  assert.equal(s.messages.at(-1), '嗯……是谁把春风带来了？')
})

test('redirecting the dog mid-run cancels feeding at the new destination', () => {
  const s = setup()
  const start = s.needs.satiety
  s.behavior.feed({ x: 300, y: 230 })
  step(s, 2)
  s.behavior.runTo({ x: 115, y: 290 })
  step(s, 30)
  assert.equal(s.needs.satiety, start)
  assert(!s.messages.some(message => message.includes('开动')))
})

test('resizing retargets the meal, and repeated taps only credit one portion', () => {
  const s = setup()
  s.needs.satiety = 25
  s.behavior.feed({ x: 300, y: 230 })
  step(s, 1)
  s.behavior.realignMeal({ x: 134, y: 240 })
  step(s, 8)
  assert.equal(s.anim.action, 'eat')
  assert.equal(s.pet.facing, 1)
  s.behavior.realignMeal({ x: 126, y: 260 })
  assert.deepEqual([s.pet.x, s.pet.y], [126, 260])
  s.behavior.feed({ x: 126, y: 260 })
  step(s, 38)
  assert.equal(s.needs.satiety, 55)
  assert.equal(s.messages.filter(message => message.includes('开动')).length, 1)
})

test('a hungry dog walks to the bowl and asks, but only eats on a tap', () => {
  const bowl = { x: 300, y: 255 }
  const s = setup(() => bowl)
  s.needs.satiety = 20
  for (let i = 0; i < 70 && !s.pet.target; i++) step(s, 1)
  assert.equal(s.anim.action, 'walk')
  assert.deepEqual(s.pet.target, bowl)
  step(s, 13)
  assert.equal(s.anim.action, 'idle')
  assert.deepEqual([s.pet.x, s.pet.y], [bowl.x, bowl.y])
  assert.equal(s.messages.length, 1)
  assert.equal(s.needs.satiety, 20)
  s.behavior.feed(bowl)
  assert.equal(s.anim.action, 'eat')
  step(s, 38)
  assert.equal(s.needs.satiety, 50)
})

test('a grass click can interrupt hunger without an immediate second request', () => {
  let visits = 0
  const s = setup(() => { visits++; return { x: 300, y: 260 } })
  s.needs.satiety = 10
  for (let i = 0; i < 70 && !s.pet.target; i++) step(s, 1)
  s.behavior.runTo({ x: 110, y: 320 })
  step(s, 8)
  assert.equal(s.pet.x, 110)
  assert.equal(s.anim.action, 'idle')
  assert.equal(s.messages.length, 0)
  step(s, 410)
  assert.equal(visits, 1)
  assert.equal(s.anim.action, 'sleep')
})

test('a meal only settles after eating, even if redirected, petted or tapped twice', () => {
  const s = setup()
  let portions = 2
  const serve = () => s.behavior.feed({ x: 300, y: 250 }, () => {
    if (!s.needs.feed(12)) return false
    portions--
    return true
  })
  serve()
  step(s, 1)
  s.behavior.runTo({ x: 200, y: 260 })
  step(s, 45)
  assert.equal(portions, 2)
  serve()
  step(s, 12)
  s.behavior.interact()
  step(s, 42)
  assert.equal(portions, 2)
  serve()
  serve()
  step(s, 50)
  assert.equal(portions, 1)
  assert.equal(s.needs.satiety, 84)
})

test('only a completed player-initiated chase earns a reward', () => {
  const s = setup()
  let rewards = 0
  const play = () => s.behavior.playWith('ball', () => rewards++)
  play()
  assert(s.behavior.toyTarget)
  step(s, 3)
  s.behavior.interact()
  assert.equal(s.behavior.toyTarget?.toy, undefined)
  step(s, 30)
  assert.equal(rewards, 0)
  s.behavior.playWith('frisbee', () => rewards++)
  play()
  assert.equal(s.behavior.toyTarget?.toy, 'frisbee')
  step(s, 35)
  assert.equal(rewards, 1)
  assert.equal(s.behavior.busy, false)
})

test('returning from a long absence runs toward the foreground and accepts an interruption', () => {
  const s = setup()
  const start = s.pet.y
  s.behavior.reunite('jump', '小林')
  step(s, 1)
  assert(s.pet.y > start)
  assert.equal(s.anim.action, 'run')
  s.behavior.interact()
  assert.equal(s.anim.action, 'happy')
  step(s, 5)
  assert.equal(s.pet.target, undefined)
  assert.equal(s.anim.action, 'happy')
  assert.equal(s.needs.feelings.save().bond, 3)
})

test('reunion can replace a pending meal and does not credit unfinished care', () => {
  const s = setup()
  s.behavior.feed({ x: 100, y: 270 })
  s.behavior.reunite('cuddle', '小林')
  step(s, 6)
  assert.equal(s.anim.action, 'happy')
  assert.equal(s.behavior.busy, false)
  step(s, 40)
  assert.equal(s.needs.satiety, 72)
  assert.equal(s.needs.feelings.save().bond, 0)
})

function bowlScene() {
  const s = setup()
  const player = new Player()
  player.buy('food')
  player.buy('food')
  const point = { x: s.pet.x, y: s.pet.y }
  let meals = 0
  const station = new FoodStation(player, s.needs, () => meals++)
  s.behavior = new PetBehavior(s.anim, s.pet, s.needs, () => {}, () => point, undefined, station)
  return { ...s, station, player, meals: () => meals }
}

test('pouring is single-use, a two-bite meal settles each mouthful separately', () => {
  const s = bowlScene()
  s.needs.satiety = 20
  assert(s.behavior.startPour())
  assert(!s.behavior.startPour())
  step(s, 5)
  assert.equal(s.station.level, 1)
  assert.equal(s.player.quantity('food'), 2)
  step(s, 4)
  assert.equal(s.player.quantity('food'), 0)
  assert.equal(s.station.level, 2)
  step(s, 21)
  assert.equal(s.station.level, 1)
  assert.equal(s.needs.satiety, 35)
  s.behavior.runTo({ x: 300, y: 300 })
  step(s, 40)
  assert.equal(s.station.level, 1)
  assert.equal(s.meals(), 1)
})

test('appetite determines how many bites the dog takes and food waits for hunger', () => {
  for (const [start, expected, remaining] of [[40, 70, 0], [70, 100, 0], [71, 86, 1], [85, 100, 1], [86, 86, 2]]) {
    const s = bowlScene()
    s.needs.satiety = start
    s.behavior.startPour()
    step(s, 59)
    assert.equal(s.needs.satiety, expected)
    assert.equal(s.station.level, remaining)
    assert.equal(s.meals(), start === 86 ? 0 : 1)
    if (start === 86) {
      s.needs.satiety = 20
      step(s, 100)
      assert.equal(s.station.level, 0)
    }
  }
})

test('hand feeding uses a snack at the current position and leaves the bowl alone', () => {
  const s = bowlScene()
  s.player.buy('snack')
  s.player.refill()
  const { x, y } = s.pet
  s.needs.satiety = 100
  s.behavior.offerSnack()
  assert(!s.behavior.busy)
  s.needs.satiety = 75
  s.behavior.offerSnack()
  step(s, 8)
  s.behavior.interact()
  assert.equal(s.player.quantity('snack'), 1)
  s.behavior.offerSnack()
  step(s, 24)
  assert.deepEqual([s.pet.x, s.pet.y], [x, y])
  assert.equal(s.player.bowl, 2)
  assert.equal(s.player.quantity('snack'), 0)
  assert.equal(s.needs.satiety, 87)
})
