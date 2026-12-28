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
  assert(['idle/0', 'look/1', 'wag/0', 'wag/1', 'wag/2', 'wag/3', 'jump/0'].includes(s.anim.frame))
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
  assert(['idle', 'look', 'wag', 'jump'].includes(s.anim.action))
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
  assert.equal(s.anim.action, 'look')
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
  const play = () => s.behavior.playBall(() => rewards++)
  play()
  assert(s.behavior.ballTarget)
  step(s, 3)
  s.behavior.interact()
  assert.equal(s.behavior.ballTarget, undefined)
  step(s, 30)
  assert.equal(rewards, 0)
  play()
  play()
  step(s, 35)
  assert.equal(rewards, 1)
  assert.equal(s.behavior.busy, false)
})
