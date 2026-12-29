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
  assert.deepEqual(f.progress, { level: 1, xp: 0, goal: 50 })
  assert.equal(f.reward('pet'), 1)
  assert.equal(f.reward('pet'), 0)
  assert.equal(f.reward('meal'), 2)
  assert.equal(f.reward('meal'), 2)
  assert.equal(f.reward('meal'), 0)
  const next = load()
  assert.equal(next.reward('pet'), 0)
  assert.equal(next.dailyCare.remaining, 6)
  for (let i = 0; i < 3; i++) assert.equal(next.reward('play'), 2)
  assert.equal(next.reward('play'), 0)
  assert.equal(next.dailyCare.remaining, 0)
  assert.deepEqual(next.progress, { level: 1, xp: 11, goal: 50 })
  for (day = 2; day <= 5; day++) {
    assert.equal(next.dailyCare.remaining, 11)
    next.reward('pet')
    next.reward('meal')
    next.reward('meal')
    next.reward('play')
    if (day === 5) break
    next.reward('play')
    next.reward('play')
  }
  assert.deepEqual(load().progress, { level: 2, xp: 1, goal: 100 })
  assert.equal(next.nextUnlock?.level, 3)
  day--
  assert.equal(next.reward('pet'), 0)
  assert.equal(next.dailyCare.remaining, 4)
  day++
  assert.equal(next.reward('pet'), 0)
})

test('legacy XP converts once, preserving the level, partial progress and daily limits', () => {
  const storage = memory()
  const load = () => new FamilyProfile(storage, () => new Date(2026, 8, 1))
  const key = 'mofu-life.family.v1'
  for (const [total, level, xp, goal] of [[0, 1, 0, 50], [15, 2, 0, 100], [25, 2, 40, 100],
    [55, 3, 64, 150], [51000, 101, 0, 5050]]) {
    storage.setItem(key, JSON.stringify({ version: 1, owner: '小林', activePetId: 'shiba-1', pets: [{
      id: 'shiba-1', species: 'shiba', name: '团子', adopted: '2026-08-01', day: '2026-09-01',
      xp: total, counts: { pet: 1, meal: 0, play: 3 },
    }] }))
    assert.deepEqual(load().progress, { level, xp, goal })
    const restored = load()
    assert.equal(restored.reward('play'), 0)
    assert.equal(restored.reward('pet'), 0)
    assert.equal(restored.progress.xp, xp)
    assert.equal(restored.active?.name, '团子')
  }
})

test('check-in XP can unlock a level without using care rewards', () => {
  const store = memory()
  const family = new FamilyProfile(store)
  family.adopt('小林', '团子')
  family.addExperience(49)
  family.addExperience(3)
  const saved = new FamilyProfile(store)
  assert.deepEqual(saved.progress, { level: 2, xp: 2, goal: 100 })
  assert.equal(saved.dailyCare.remaining, 11)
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
