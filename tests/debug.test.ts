import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FamilyProfile } from '../src/FamilyProfile'
import { Player } from '../src/Player'
import { PetNeeds } from '../src/PetNeeds'
import { chapterIds, chapters } from '../src/adventure/catalog'
import { applyDraft, resetSave, snapshot } from '../src/dev/DebugState'

function setup() {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
  const load = () => {
    const family = new FamilyProfile(storage)
    const player = new Player(storage, () => family.progress.level)
    const needs = new PetNeeds(storage, () => 123456)
    return { family, player, needs }
  }
  const session = load()
  session.family.adopt('小林', '团子')
  return { session, load, storage }
}

test('invalid draft leaves all models and saved data unchanged', () => {
  const { session, load } = setup()
  const original = snapshot(session)
  for (const patch of [{ level: 0 }, { xp: 50 }, { energy: NaN }, { bond: -1 }, { bowl: 3 },
    { bag: { ...original.bag, food: 1.5 } }, { mood: 101 }, { land: true }, { unlock: true }]) {
    assert.ok(applyDraft(session, original, { ...original, coins: 999, ...patch }))
    assert.deepEqual(snapshot(session), original)
    assert.deepEqual(snapshot(load()), original)
  }
})

test('editing a draft preserves fractional needs, daily counters and the level two gift', () => {
  const { session, load } = setup()
  session.needs.energy = 74.41
  session.family.reward('pet')
  const original = snapshot(session)
  const draft = structuredClone(original)
  Object.assign(draft, { level: 2, xp: 99, coins: 71, bowl: 1, satiety: 20, mood: 82, bond: 300 })
  draft.bag.food = 6
  draft.produce.berry = 10
  assert.equal(session.player.quantity('food'), 0)
  assert.equal(applyDraft(session, original, draft), undefined)
  const restored = load()
  assert.deepEqual(snapshot(restored), draft)
  assert.equal(restored.needs.energy, 74.41)
  assert.equal(restored.player.quantity('frisbee'), 1)
  assert.equal(restored.family.reward('pet'), 0)
  restored.family.addExperience(1)
  assert.equal(restored.family.progress.level, 3)
  assert.equal(applyDraft(restored, draft, { ...snapshot(restored), bag: { ...draft.bag, frisbee: 0 } }), undefined)
  assert.equal(load().player.quantity('frisbee'), 0)
})

test('unlocking, ripening and resetting the challenge grant no rewards and preserve scores', () => {
  const { session, load } = setup()
  const { player } = session
  session.family.addExperience(50)
  assert(player.plant(0, 'carrot', 100))
  const round = { chapter: 'meadow', index: 0, stars: 3, finish: () => 3, hint: () => 1 } as const
  player.completeAdventure(round)
  const today = new Date()
  player.useHint(round, today)
  assert.equal(player.freeHint(today), false)
  const plan = player.challenge(today)!
  plan.done = 2
  const original = snapshot(session)
  assert.equal(applyDraft(session, original, { ...original, level: 10, land: true, mature: true,
    unlock: true, challenge: true, hint: true }, 200), undefined)
  const next = load()
  assert.equal(next.player.plotCount, 25)
  assert.equal(next.player.plots[0]?.ready, 200)
  assert.equal(next.player.harvestCount('carrot'), 0)
  assert.equal(next.player.scores('meadow')[0], 3)
  for (const id of chapterIds) assert(next.player.canPlay(id, chapters[id].levels.length - 1))
  assert.equal(next.player.challenge(today)?.done, 0)
  assert.equal(next.player.freeHint(today), true)
  assert.equal(next.player.coins, original.coins)
  assert.equal(next.family.progress.xp, original.xp)
})

test('reset removes only the three game records', () => {
  const { session, load, storage } = setup()
  const original = snapshot(session)
  applyDraft(session, original, { ...original, coins: 15, energy: 27 })
  storage.setItem('other', 'keep')
  resetSave(storage)
  const next = load()
  assert.equal(next.family.active, undefined)
  assert.equal(next.player.coins, 200)
  assert.equal(next.needs.energy, 100)
  assert.equal(storage.getItem('other'), 'keep')
})
