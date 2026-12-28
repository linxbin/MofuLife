import './style.css'
import { Player } from './Player'
import { setupInventory } from './Inventory'
import { shibaFeeding } from './Feeding'
import { AssetManager } from './AssetManager'
import { PetAnimator } from './PetAnimator'
import { PetMovement } from './PetMovement'
import { PetRenderer } from './PetRenderer'
import { PetBehavior } from './PetBehavior'
import { PetInteraction } from './PetInteraction'
import { Game } from './Game'
import { PetNeeds } from './PetNeeds'

const canvas = document.querySelector('canvas')!
const assets = new AssetManager()
let storage: Storage | undefined
try { storage = window.localStorage } catch { storage = undefined }
const needs = new PetNeeds(storage)
const anim = new PetAnimator()
const pet = new PetMovement()
const renderer = new PetRenderer(canvas, assets, anim, pet, needs, shibaFeeding)
const note = document.querySelector<HTMLElement>('#note')!
const say = (text: string, kind = 'note') => {
  note.className = 'pet-speech ' + kind + ' visible'
  note.textContent = text
  clearTimeout((say as typeof say & { timer?: number }).timer)
  ;(say as typeof say & { timer?: number }).timer = window.setTimeout(() => note.classList.remove('visible'), 3100)
}
const behavior = new PetBehavior(anim, pet, needs, say, () => renderer.foodApproachPoint())
const game = new Game({
  requestFrame: cb => requestAnimationFrame(cb),
  cancelFrame: id => cancelAnimationFrame(id),
}, dt => {
  anim.update(dt)
  needs.update(dt, anim.action)
  pet.update(dt)
  behavior.update()
  renderer.draw(dt, behavior.ballTarget)
  const halfBubble = note.offsetWidth / 2
  const center = Math.max(halfBubble + 12, Math.min(canvas.clientWidth - halfBubble - 12, pet.x))
  note.style.left = center + 'px'
  note.style.setProperty('--tail', Math.max(24, Math.min(halfBubble * 2 - 34, halfBubble + pet.x - center - 5)) + 'px')
  note.style.top = Math.max(54, pet.y - 119) + 'px'
}, () => {})
window.addEventListener('pagehide', () => needs.save())

async function start() {
  await assets.load()
  const feed = setupInventory(new Player(storage), needs, behavior, () => renderer.foodApproachPoint())
  new PetInteraction(canvas, renderer, behavior, feed)
  if (import.meta.env.DEV) {
    window.addEventListener('keydown', event => {
      if (event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches('input,textarea,select'))) return
      switch (event.code) {
        case 'KeyH': needs.satiety = 20; break
        case 'KeyF': needs.satiety = 100; break
        case 'BracketLeft': needs.satiety = Math.max(0, needs.satiety - 10); break
        case 'BracketRight': needs.satiety = Math.min(100, needs.satiety + 10); break
        default: return
      }
      needs.save()
    })
  }
  const resize = () => {
    renderer.resize(Math.min(devicePixelRatio, 3))
    behavior.realignMeal(renderer.foodApproachPoint())
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  let resizeTimer: ReturnType<typeof setTimeout>
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(resize, 130)
  })
  game.start()
}
void start()
