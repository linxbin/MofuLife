import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PetNeeds, type StoragePort } from '../src/PetNeeds'

class MemoryStorage implements StoragePort {
  private values = new Map<string, string>()
  getItem(key: string) { return this.values.get(key) ?? null }
  setItem(key: string, value: string) { this.values.set(key, value) }
}

test('feeding changes satiety and persists it across reloads with gentle offline decay', () => {
  const storage = new MemoryStorage()
  let now = Date.UTC(2026, 0, 1)
  const first = new PetNeeds(storage, () => now)
  assert.equal(first.satiety, 72)
  assert.equal(first.feed(18), true)
  assert.equal(first.satiety, 90)
  now += 2 * 60 * 60 * 1000
  const restored = new PetNeeds(storage, () => now)
  assert.equal(restored.satiety, 87)
})

test('offline decay is capped so a long absence cannot drain the entire state', () => {
  const storage = new MemoryStorage()
  let now = 0
  const first = new PetNeeds(storage, () => now)
  first.feed(28)
  now += 24 * 60 * 60 * 1000
  const restored = new PetNeeds(storage, () => now)
  assert.equal(restored.satiety, 88)
})

test('sleep conserves satiety, active play costs more and drain is independent of frame rate', () => {
  const awake = new PetNeeds(), asleep = new PetNeeds()
  awake.update(60000)
  asleep.update(60000, 'sleep')
  assert(asleep.satiety > awake.satiety)
  for (const action of ['run', 'jump', 'play'] as const) {
    const a = new PetNeeds(), b = new PetNeeds()
    a.update(1000, action)
    for (let i = 0; i < 50; i++) b.update(20, action)
    assert(a.satiety < awake.satiety)
    assert(Math.abs(a.satiety - b.satiety) < 1e-8)
  }
  awake.satiety = 25
  assert.equal(awake.hungry, false)
  awake.update(1000, 'run')
  assert.equal(awake.hungry, true)
  awake.update(600000, 'run')
  assert.equal(awake.satiety, 0)
})

test('care cooldown persists and affection has a daily cap independent of mood', () => {
  const storage = new MemoryStorage()
  let now = new Date(2026, 11, 31, 22).getTime()
  const pet = new PetNeeds(storage, () => now)
  pet.care('pet')
  const next = new PetNeeds(storage, () => now)
  next.care('pet')
  assert.equal(next.feelings.mood, 83)
  next.care('food')
  assert.equal(next.feelings.mood, 88)
  next.care('snack')
  assert.equal(next.feelings.mood, 100)
  for (let i = 0; i < 20; i++) next.care('play')
  assert.equal(next.feelings.save().bond, 25)
  now += 3 * 3600000
  next.care('pet')
  assert.equal(next.feelings.save().bond, 28)
})

test('wish affection shares the care limit and preserves the next milestone after reload', () => {
  const storage = new MemoryStorage()
  const now = Date.now()
  const pet = new PetNeeds(storage, () => now)
  for (let i = 0; i < 4; i++) pet.care('play')
  pet.care('pet')
  assert.equal(pet.feelings.addBond(2, now), 2)
  pet.save()
  const restored = new PetNeeds(storage, () => now)
  assert.equal(restored.feelings.addBond(2, now), 0)
  assert.equal(restored.feelings.bond, 25)
  assert.equal(restored.feelings.nextBond?.goal, 100)
})

test('absence has five greetings, applies once and preserves long-term affection', () => {
  for (const [hours, greeting] of [[0.1,'idle'],[0.5,'wag'],[6,'run'],[24,'jump'],[72,'cuddle'],[720,'cuddle']] as const) {
    let now = 0
    const storage = new MemoryStorage()
    const pet = new PetNeeds(storage, () => now)
    pet.care('pet')
    pet.leave()
    now += hours * 3600000
    pet.leave()
    const restored = new PetNeeds(storage, () => now)
    assert.equal(restored.reunion, greeting)
    assert.equal(restored.feelings.save().bond, 3)
    assert(restored.satiety >= 60)
    assert(restored.feelings.mood > 55)
    assert.equal(pet.resume(), hours < 0.5 ? undefined : greeting)
    assert.equal(pet.resume(), undefined)
    assert.equal(pet.feelings.mood, restored.feelings.mood)
    assert.equal(new PetNeeds(storage, () => now).feelings.mood, restored.feelings.mood)
  }
})

test('hunger and sleep have distinct effects on mood', () => {
  const pet = new PetNeeds()
  pet.satiety = 0
  pet.update(3600000)
  assert(pet.feelings.subdued)
  pet.feed()
  pet.update(300000, 'sleep')
  assert.equal(pet.feelings.emotion, '开心')
})

test('bond stages survive reloads, even when the calendar rolls back', () => {
  const storage = new MemoryStorage()
  let day = 1
  const now = () => new Date(2026, 0, day, 12).getTime()
  const pet = new PetNeeds(storage, now)
  for (; day <= 40; day++) {
    for (let i = 0; i < 5; i++) pet.care('play')
    if (day === 4) assert.equal(pet.feelings.relation, '渐渐熟悉')
    if (day === 12) assert.equal(pet.feelings.relation, '好朋友')
    if (day === 24) assert.equal(pet.feelings.relation, '形影不离')
  }
  day = 1
  const restored = new PetNeeds(storage, now)
  restored.care('snack')
  assert.equal(restored.feelings.relation, '家人')
  assert.equal(restored.feelings.save().bond, 1000)
})
