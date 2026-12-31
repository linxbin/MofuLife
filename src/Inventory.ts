import { daily, items, type Item, type Player } from './Player'
import { setupShop } from './Shop'
import type { PetBehavior } from './PetBehavior'
import type { Point } from './PetMovement'
import { setupBag } from './Bag'

const element = (id: string) => document.getElementById(id)!
type Page = 'shop' | 'bag' | 'harvest'

export function setupInventory(player: Player, behavior: PetBehavior, bowl: () => Point,
  petName: () => string, reward: (action: 'meal' | 'play') => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#inventory')!
  const balances = document.querySelectorAll<HTMLElement>('.balance')
  const feedback = element('feedback')
  let page: Page = 'shop'
  let timer: number
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  function motion(node: Element, frames: Keyframe[], duration = 240) {
    if (reduced.matches) return
    return node.animate(frames, { duration, easing: 'ease-out' })
  }

  function pulse(node: Element) {
    motion(node, [{ scale: '1' }, { scale: '1.14' }, { scale: '1' }])
  }

  // Quick taps can start and end between paints. Replay the release on click.
  function release(event: MouseEvent) {
    const button = event.target instanceof Element && event.target.closest('button')
    if (button && !button.disabled) {
      motion(button, [{ scale: '.92' }, { scale: '1.045' }, { scale: '1' }], 190)
    }
  }
  element('wallet').addEventListener('click', release, true)
  dialog.addEventListener('click', release, true)

  function collect(icon: HTMLImageElement) {
    const tab = element('bag-tab')
    if (reduced.matches || tab.hidden) return
    const start = icon.getBoundingClientRect()
    const end = tab.getBoundingClientRect()
    const panel = dialog.getBoundingClientRect()
    const zoom = panel.width / dialog.offsetWidth
    const copy = icon.cloneNode() as HTMLImageElement
    copy.className = 'collected'
    copy.style.left = (start.left - panel.left) / zoom - dialog.clientLeft + 'px'
    copy.style.top = (start.top - panel.top) / zoom - dialog.clientTop + dialog.scrollTop + 'px'
    copy.width = icon.offsetWidth
    copy.height = icon.offsetHeight
    dialog.append(copy)
    const dx = (end.left - start.left + (end.width - start.width) / 2) / zoom
    const dy = (end.top - start.top + (end.height - start.height) / 2) / zoom
    const flight = copy.animate([
      { transform: 'scale(.95)' },
      { transform: 'translate(-8px,-13px) scale(1.08)', opacity: 1, offset: .23 },
      { transform: `translate(${dx * .8}px,${dy * .86}px) scale(.65)`, opacity: .9, offset: .78 },
      { transform: `translate(${dx}px,${dy}px) scale(.28)`, opacity: 0 },
    ], { duration: 360, easing: 'ease-in-out' })
    flight.onfinish = () => {
      copy.remove()
      if (dialog.open && page === 'shop' && !dialog.inert) pulse(tab)
    }
    flight.oncancel = () => copy.remove()
  }

  async function close() {
    if (!dialog.open || dialog.inert) return
    // Keep the native modal barrier until the panel has disappeared.
    dialog.inert = true
    if (!reduced.matches) {
      dialog.classList.add('closing')
      const exit = dialog.getAnimations().find(a => a instanceof CSSAnimation && a.animationName === 'fold')
      await exit?.finished.catch(() => {})
    }
    dialog.querySelectorAll('.collected').forEach(copy => copy.remove())
    dialog.close()
    dialog.classList.remove('closing')
    dialog.inert = false
  }

  function notify(message: string) {
    clearTimeout(timer)
    element('notice').textContent = message
    timer = window.setTimeout(() => { element('notice').textContent = '' }, 2900)
  }

  const shop = setupShop(player, (icon, message) => {
    collect(icon)
    render(message)
    motion(feedback, [{ opacity: .4, translate: '0 4px' }, { opacity: 1, translate: '0' }], 170)
  })
  const bag = setupBag(player, {
    use: select,
    shop: id => open('shop', undefined, id),
    refresh: message => render(message),
  })

  function render(message?: string) {
    balances.forEach(node => {
      const amount = String(player.coins)
      if (node.textContent === amount) return
      if (node.textContent) pulse(node.parentElement!)
      node.textContent = amount
    })
    if (!dialog.open) return
    const buying = page === 'shop'
    element('goods').hidden = !buying
    element('pack').hidden = buying
    const farm = page === 'harvest'
    element('harvest-title').hidden = !farm
    element('shop-tab').hidden = farm
    element('bag-tab').hidden = farm || fromAdventure
    element('shop-tab').setAttribute('aria-pressed', String(buying))
    element('bag-tab').setAttribute('aria-pressed', String(!buying))
    dialog.setAttribute('aria-label', farm ? '农场背包' : buying ? '商店' : '背包')
    feedback.textContent = message ?? ''
    if (buying) shop.render()
    else bag.render(farm)
  }

  let fromAdventure = false
  function open(next: Page, message?: string, product?: Item) {
    const switching = dialog.open && page !== next
    if (next === 'harvest' || (!dialog.open && next === 'bag')) bag.reset(next === 'harvest')
    if (next === 'shop') shop.reset(product)
    page = next
    if (!dialog.open) {
      const focus = element(next === 'harvest' ? 'close' : next + '-tab')
      focus.hidden = false
      focus.autofocus = true
      dialog.showModal()
      focus.autofocus = false
    }
    render(message)
    if (switching) {
      const x = next === 'shop' ? -10 : 10
      motion(element(next === 'shop' ? 'goods' : 'pack'), [{ opacity: .6, translate: x + 'px' }, { opacity: 1, translate: '0' }], 170)
    }
  }

  const picker = element('portion') as HTMLDialogElement
  const refill = element('refill')
  function positionPicker() {
    const point = bowl()
    const center = point.x
    const left = Math.min(innerWidth - picker.offsetWidth - 8, Math.max(8, center - picker.offsetWidth / 2))
    picker.style.left = left + 'px'
    picker.style.top = Math.max(8, point.y - picker.offsetHeight - 38) + 'px'
    picker.style.setProperty('--tip', center - left + 'px')
  }
  function chooseFood() {
    if (behavior.busy) return notify('等' + petName() + '忙完再来吧。')
    if (player.bowlFull) return notify('食盆已经满啦')
    element('portion-info').textContent = (player.bowl ? '还剩半盆' : '空食盆') + ' · 狗粮 ' + player.quantity('food') + ' 份'
    refill.textContent = player.refillAmount ? '添粮 ' + player.refillAmount + ' 份' : '去买狗粮'
    picker.showModal()
    positionPicker()
  }
  refill.onclick = () => {
    picker.close()
    if (!player.quantity('food')) open('shop', '狗粮用完啦，买一份补上吧。')
    else behavior.startPour()
  }
  // The tap that opens the picker can still dispatch a synthetic click on touchscreens.
  let outsidePointer: number | undefined
  picker.onpointerdown = event => {
    const rect = picker.getBoundingClientRect()
    const outside = event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom
    outsidePointer = outside ? event.pointerId : undefined
  }
  picker.onpointerup = event => {
    if (event.pointerId === outsidePointer) picker.close()
    outsidePointer = undefined
  }
  window.addEventListener('resize', () => { if (picker.open) requestAnimationFrame(positionPicker) })

  function select(id: Item) {
    if (id === 'hint') return
    const feedback = dialog.open ? render : notify
    if (behavior.busy) return feedback('等' + petName() + '忙完再来吧。')
    if (id === 'food' && player.bowlFull) return feedback('食盆已经满啦')
    if (!player.quantity(id)) return open('shop', items[id].name + '用完啦，可以在这里补充。', id)
    if (id === 'ball' || id === 'frisbee') return play(id)
    void close()
    if (id === 'food') {
      behavior.startPour()
      return
    }
    behavior.offerSnack()
  }

  function play(toy: 'ball' | 'frisbee') {
    void close()
    behavior.playWith(toy, () => {
      player.visit(new Date())
      reward('play')
      const earned = player.finishPlay(toy)
      const message = items[toy].name + ' −1 · ' + (earned ? '金币 +' + daily.reward : '今日陪玩奖励已领完')
      if (!dialog.open) notify(message)
      render(message)
    })
  }

  element('shop').onclick = element('shop-tab').onclick = () => open('shop')
  element('bag').onclick = element('bag-tab').onclick = () => open('bag')
  element('close').onclick = close
  dialog.oncancel = event => {
    event.preventDefault()
    void close()
  }
  dialog.onclick = e => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) void close()
  }
  element('wallet').hidden = false
  render()
  function hintShop(onReturn: () => void) {
    fromAdventure = true
    dialog.addEventListener('close', () => {
      fromAdventure = false
      onReturn()
    }, { once: true })
    open('shop', '购买后关闭商店，继续闯关', 'hint')
    element('buy-product').focus()
  }
  return { chooseFood, select, notify, refresh: () => render(), hintShop, openHarvest: () => open('harvest') }
}
