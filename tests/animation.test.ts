import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import clips from '../src/animations.json'
import { frameNames, PetAnimator, Priority } from '../src/PetAnimator'
import { Game } from '../src/Game'

test('every sequence has valid timing, sprites and foot anchors', () => {
  const anchors = JSON.parse(readFileSync('public/shiba/frames.json', 'utf8'))
  for (const { frames, ms } of Object.values(clips)) {
    assert.equal(frames.length, ms.length)
    assert(ms.every(t => t > 0))
  }
  // The atlas may include poses that are not in the current playback sequence.
  for (const name of frameNames) assert(Object.hasOwn(anchors, name), name)
  for (const name of Object.keys(anchors)) {
    assert(anchors[name].scale > 0 && anchors[name].y > 0)
    assert(existsSync('public/shiba/' + name + '.png'))
  }
})

test('loop preserves remainder, one-shot holds last frame, lower priority waits', () => {
  const a = new PetAnimator()
  a.play('walk', Priority.Auto)
  a.update(740)
  assert.equal(a.frame, 'walk/1')
  a.play('jump', Priority.Locked)
  assert.equal(a.play('wag', Priority.Auto), false)
  a.update(1000)
  assert(a.finished)
  assert.equal(a.frame, 'jump/4')
  assert(a.play('idle', Priority.Idle))
})

test('loop caps stalls, pause and resume discard background time', () => {
  let tick!: (time: number) => void
  const deltas: number[] = []
  const game = new Game({requestFrame: f => { tick = f; return 1 }, cancelFrame: () => {}}, dt => deltas.push(dt), () => {})
  game.start()
  tick(0); tick(16); tick(500); game.pause(); game.start(); tick(900)
  assert.deepEqual(deltas, [0, 16, 80, 0])
})
