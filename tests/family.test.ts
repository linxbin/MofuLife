import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyProfile } from '../src/FamilyProfile'
import { PetNeeds } from '../src/PetNeeds'

function memory() {
  const map = new Map<string, string>()
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => map.set(k, v) }
}

test('adoption survives reload and renaming, calendar days include adoption day', () => {
  const storage = memory()
  const f = new FamilyProfile(storage, () => new Date(2026, 11, 31, 23, 59))
  assert(!f.adopt('  ', '团子'))
  assert(!f.adopt('主人', '   '))
  assert(f.adopt(' 小林 ', '团子'))
  assert.equal(f.days, 1)
  assert(!f.adopt('别人', '另一只'))
  assert(f.rename('丸子'))
  const restored = new FamilyProfile(storage, () => new Date(2027, 0, 1))
  assert.equal(restored.days, 2)
  assert.equal(restored.owner, '小林')
  assert.equal(restored.active?.name, '丸子')
  assert.equal(restored.active?.adopted, '2026-12-31')
})

test('daily care caps persist, overflow carries to the next level', () => {
  const storage = memory()
  let day = 1
  const load = () => new FamilyProfile(storage, () => new Date(2026, 8, day))
  const f = load()
  f.adopt('小林', '丸子')
  assert.equal(f.reward('pet'), 5)
  assert.equal(f.reward('pet'), 0)
  f.reward('meal')
  assert.deepEqual(f.progress, { level: 2, xp: 0, goal: 25 })
  const next = load()
  assert.equal(next.reward('pet'), 0)
  for (let i = 0; i < 3; i++) next.reward('play')
  assert.equal(next.reward('play'), 0)
  assert.deepEqual(next.progress, { level: 3, xp: 5, goal: 35 })
  day++
  assert.equal(next.reward('pet'), 5)
})

test('first pet keeps legacy needs, others use independent energy and satiety', () => {
  const store = memory()
  store.setItem('mofu-life.pet-needs.v1', JSON.stringify({ version: 1, satiety: 44, updatedAt: 0 }))
  const pet = new PetNeeds(store, () => 0, 'shiba-1')
  assert.equal(pet.satiety, 44)
  assert.equal(pet.energy, 100)
  pet.update(22000, 'play')
  assert(pet.tired)
  assert.equal(new PetNeeds(store, () => 0, 'other').energy, 100)
  const restored = new PetNeeds(store, () => 60000, 'shiba-1')
  assert.equal(restored.energy, 13)
  restored.update(5000, 'sleep')
  assert(!restored.tired)
})
