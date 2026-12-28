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
