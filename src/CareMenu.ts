import './care.css'
import { itemImage } from './Bag'
import { items, type Item, type Player } from './Player'
import type { PetBehavior } from './PetBehavior'
import type { PetNeeds } from './PetNeeds'
import type { PetRenderer } from './PetRenderer'
import type { setupInventory } from './Inventory'

type Action = {
  id: string
  label: string
  supplies: Item[]
  species?: string[]
}

const actions: Action[] = [
  { id: 'feed', label: '喂食', supplies: ['food'] },
  { id: 'snack', label: '零食', supplies: ['snack'] },
  { id: 'play', label: '陪玩', supplies: ['ball', 'frisbee'] },
  { id: 'rest', label: '休息', supplies: [] },
]

export function setupCareMenu(player: Player, needs: PetNeeds, behavior: PetBehavior,
  inventory: Pick<ReturnType<typeof setupInventory>, 'select' | 'notify'>, species: () => string,
  canvas: HTMLCanvasElement, renderer: PetRenderer) {
  const toggle = document.getElementById('care')!
  const menu = document.getElementById('care-menu')!
  const available = (id: Item) => id !== 'frisbee' || player.frisbeeUnlocked
  const stock = (id: Item) => player.quantity(id)
  const bed = import.meta.env.BASE_URL + 'items/furniture/bed.png'
  let choosing: Action | undefined

  function close(focus = false) {
    menu.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
    choosing = undefined
    if (focus) toggle.focus({ preventScroll: true })
  }

  function addButton(id: string, label: string, icon: string, count: number | undefined, run: () => void) {
    const button = document.createElement('button')
    button.dataset.action = id
    if (icon) {
      const img = document.createElement('img')
      img.src = icon
      img.alt = ''
      img.draggable = false
      button.append(img)
    }
    button.append(label)
    if (count !== undefined) {
      const badge = document.createElement('small')
      badge.textContent = count ? '×' + count : '去买'
      button.append(badge)
    }
    button.onclick = run
    menu.append(button)
    return button
  }

  function use(id: Item) {
    close(true)
    inventory.select(id)
  }

  function activate(action: Action) {
    if (behavior.busy) {
      close(true)
      return inventory.notify('等我忙完再来吧。')
    }
    if (action.id === 'rest') {
      close(true)
      if (behavior.resting) return inventory.notify('正在休息，轻轻摸摸就能叫醒我。')
      return behavior.nap()
    }
    const choices = action.supplies.filter(available)
    const owned = choices.filter(stock)
    if (owned.length === 1) return use(owned[0])
    if (choices.length === 1 || !owned.length) return use(choices[0])
    choosing = action
    draw()
    menu.querySelector('button')?.focus({ preventScroll: true })
  }

  function draw() {
    menu.replaceChildren()
    if (choosing) {
      const options = choosing.supplies.filter(available)
      addButton('back', '‹ 返回', '', undefined, () => {
        const id = choosing!.id
        choosing = undefined
        draw()
        menu.querySelector<HTMLButtonElement>('[data-action="' + id + '"]')?.focus({ preventScroll: true })
      })
      for (const id of options) addButton(id, items[id].name, itemImage(id), stock(id), () => use(id))
      return
    }
    const pending = (id: string) => player.wishes.some(w => w.action === id && w.done < w.target)
    const suggestion = needs.hungry && !player.bowlFull ? 'feed' : needs.tired ? 'rest' :
      pending('play') ? 'play' : pending('meal') && needs.satiety < 98 ? (needs.satiety <= 85 && !player.bowlFull ? 'feed' : 'snack') : ''
    for (const action of actions) {
      if (action.species && !action.species.includes(species())) continue
      const choices = action.supplies.filter(available)
      if (action.supplies.length && !choices.length) continue
      const first = choices.find(stock) ?? choices[0]
      const count = first ? choices.reduce((sum, id) => sum + stock(id), 0) : undefined
      const full = action.id === 'feed' && player.bowlFull
      const button = addButton(action.id, action.label, first ? itemImage(first) : bed,
        full && !count ? undefined : count, () => activate(action))
      if (action.id === suggestion) {
        button.classList.add('suggested')
        button.setAttribute('aria-description', '当前推荐')
      }
    }
  }

  toggle.onclick = event => {
    if (!menu.hidden) return close()
    draw()
    menu.hidden = false
    toggle.setAttribute('aria-expanded', 'true')
    if (!event.detail) menu.querySelector('button')?.focus({ preventScroll: true })
  }
  document.addEventListener('pointerdown', event => {
    const target = event.target as Node
    if (menu.hidden || menu.contains(target) || toggle.contains(target)) return
    close()
    // A tap on the lawn dismisses the menu without also sending the pet running.
    if (target === canvas) {
      const point = { x: event.offsetX, y: event.offsetY }
      if (!renderer.hit(point) && !renderer.hitFood(point)) event.stopPropagation()
    }
  }, true)
  document.addEventListener('focusin', event => {
    if (!menu.hidden && !menu.contains(event.target as Node) && event.target !== toggle) close()
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) close(true)
  })
}
