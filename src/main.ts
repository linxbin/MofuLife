import './style.css'
import './family.css'
import { setupCheckIn } from './CheckIn'
import { setupAdventure } from './AdventureUI'
import { setupFarm } from './FarmUI'
import { FamilyProfile } from './FamilyProfile'
import { setupFamily } from './FamilyUI'
import { Player } from './Player'
import { setupInventory } from './Inventory'
import { setupCareMenu } from './CareMenu'
import { bowlPosition, FoodStation, shibaFeeding } from './Feeding'
import { AssetManager } from './AssetManager'
import { PetAnimator, Priority } from './PetAnimator'
import { PetMovement } from './PetMovement'
import { PetRenderer } from './PetRenderer'
import { PetBehavior } from './PetBehavior'
import { PetInteraction } from './PetInteraction'
import { Game } from './Game'
import { PetNeeds } from './PetNeeds'
import { setupWishes } from './Wishes'

const canvas = document.querySelector('canvas')!
const assets = new AssetManager()
let storage: Storage | undefined
try { storage = window.localStorage } catch { storage = undefined }
const family = new FamilyProfile(storage)
let returning = false
try { returning = !!(storage?.getItem('mofu-life.player.v1') || storage?.getItem('mofu-life.pet-needs.v1')) } catch { /* offline session */ }
const needs = new PetNeeds(storage, Date.now, family.active?.id)
let ui: ReturnType<typeof setupFamily>
let playing = false
let adventure: ReturnType<typeof setupAdventure> | undefined
let farm: ReturnType<typeof setupFarm> | undefined
let updateIn = 0
const anim = new PetAnimator()
const pet = new PetMovement()
const renderer = new PetRenderer(canvas, assets, anim, pet, shibaFeeding)
const note = document.querySelector<HTMLElement>('#note')!
const say = (text: string, kind = 'note') => {
  note.className = 'pet-speech ' + kind + ' visible'
  note.textContent = text
  clearTimeout((say as typeof say & { timer?: number }).timer)
  ;(say as typeof say & { timer?: number }).timer = window.setTimeout(() => note.classList.remove('visible'), 3100)
}
const player = new Player(storage, () => family.progress.level)
let inventory: ReturnType<typeof setupInventory>
let wishes: ReturnType<typeof setupWishes>
function care(action: 'meal' | 'pet' | 'play') {
  ui.reward(action)
  wishes.progress(action)
}
const station = new FoodStation(player, needs, () => {
  care('meal')
  inventory.refresh()
})
const behavior = new PetBehavior(anim, pet, needs, say, () => renderer.foodApproachPoint(), () => care('pet'), station)
const field = new PetBehavior(anim, pet, needs, say, undefined, () => care('pet'))
const current = () => farm?.active ? field : behavior
const game = new Game({
  requestFrame: cb => requestAnimationFrame(cb),
  cancelFrame: id => cancelAnimationFrame(id),
}, dt => {
  if (adventure?.(dt)) {
    needs.update(dt)
    return
  }
  anim.update(dt)
  if (!playing) {
    if (anim.finished) anim.replace('idle', Priority.Idle)
    else if (anim.action === 'idle' && anim.actionElapsed > 3000) anim.replace('blink', Priority.Auto)
    renderer.draw(dt)
    return
  }
  needs.update(dt, anim.action)
  updateIn -= dt
  if (updateIn <= 0) {
    ui.update()
    updateIn = 350
  }
  pet.update(dt)
  const pouring = station.pouring
  farm?.update(dt)
  current().update()
  wishes.update(dt, !!farm?.active)
  if (pouring && !station.pouring) inventory.refresh()
  renderer.draw(dt, behavior.toyTarget, station, behavior.handFeeding)
  if (!note.classList.contains('visible')) return
  const halfBubble = note.offsetWidth / 2
  const center = Math.max(halfBubble + 12, Math.min(pet.bounds.width - halfBubble - 12, pet.x))
  note.style.left = center + 'px'
  note.style.setProperty('--tail', Math.max(24, Math.min(halfBubble * 2 - 34, halfBubble + pet.x - center - 5)) + 'px')
  note.style.top = Math.max(54, pet.y - 119) + 'px'
}, () => {})
function leave() {
  game.pause()
  if (playing) needs.leave()
}

function resume() {
  if (document.hidden) return
  if (playing) {
    const greeting = needs.resume()
    const newDay = wishes.sync()
    if ((greeting || newDay) && !current().busy) current().reunite(greeting ?? needs.reunion, family.owner!, newDay ? new Date().getHours() : undefined)
    ui.update()
  }
  game.start()
}

async function start() {
  await assets.load()
  renderer.resize(Math.min(devicePixelRatio, 3))
  ui = setupFamily(family, needs, returning, () => anim.replace('happy', Priority.User), first => {
    playing = true
    inventory = setupInventory(player, behavior, () => bowlPosition(pet.bounds),
      () => family.active!.name, care)
    setupCareMenu(player, needs, behavior, inventory, () => family.active!.species, canvas, renderer)
    wishes = setupWishes(player, needs, behavior, () => family.active!.name, xp => ui.reward(xp, false), inventory.refresh)
    setupCheckIn(player, () => family.active!.name, xp => ui.reward(xp), inventory.refresh)
    adventure = setupAdventure(player, assets, () => family.active!.name, xp =>
      [ui.reward(xp), wishes.progress('trail')].filter(Boolean).join(' · '), inventory.refresh, inventory.hintShop)
    farm = setupFarm(player, family, pet, behavior, field, xp => {
      const up = ui.reward(xp, false)
      wishes.progress('harvest')
      return up
    }, inventory.refresh, inventory.openHarvest)
    new PetInteraction(canvas, renderer, {
      interact: special => current().interact(special),
      runTo: point => current().runTo(point),
    }, inventory.chooseFood)
    if (first) {
      behavior.welcome()
      say(family.owner + '，以后就叫我' + family.active!.name + '啦！', 'heart')
    } else behavior.reunite(needs.reunion, family.owner!, wishes.firstVisit ? new Date().getHours() : undefined)
  })
  if (import.meta.env.DEV) {
    window.addEventListener('keydown', event => {
      if (!playing || event.repeat || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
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
    const tools = document.getElementById('yard-tools')!
    // Keep the dog's feet above the single row of care actions even before it opens.
    const menuHeight = parseFloat(getComputedStyle(tools).getPropertyValue('--care-height'))
    const inset = tools.offsetHeight ? canvas.clientHeight - tools.getBoundingClientRect().top + menuHeight : pet.bounds.bottomInset
    const farmDock = document.getElementById('farm-dock')!
    const farmInset = farmDock.offsetHeight ? canvas.clientHeight - farmDock.offsetTop : pet.bounds.farmInset
    renderer.resize(Math.min(devicePixelRatio, 3), inset, farmInset)
    behavior.realignMeal(renderer.foodApproachPoint())
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  observer.observe(document.getElementById('dock')!)
  observer.observe(document.getElementById('farm-dock')!)
  let resizeTimer: ReturnType<typeof setTimeout>
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(resize, 130)
  })
  document.addEventListener('visibilitychange', () => document.hidden ? leave() : resume())
  window.addEventListener('pagehide', leave)
  window.addEventListener('pageshow', resume)
  if (document.hidden) leave()
  else game.start()
}
void start()
