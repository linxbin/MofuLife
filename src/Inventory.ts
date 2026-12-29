import { catalog, daily, items, type Food, type Item, type Player } from './Player'
import type { PetBehavior } from './PetBehavior'
import type { PetNeeds } from './PetNeeds'
import type { Point } from './PetMovement'

const element = (id: string) => document.getElementById(id)!
type Page = 'shop' | 'bag'

export function setupInventory(player: Player, needs: PetNeeds, behavior: PetBehavior, bowl: () => Point) {
  const dialog = document.querySelector('dialog')!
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
    if (reduced.matches) return
    const tab = element('bag-tab')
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

  const rows = catalog.map(id => {
    const row = document.createElement('div')
    const item = items[id]
    row.className = 'good'
    row.innerHTML = `<img alt="" src="${import.meta.env.BASE_URL}items/${item.image}.png">
      <div><strong>${item.name}</strong><small></small></div><button></button>`
    element('goods').append(row)
    const button = row.querySelector('button')!
    button.onclick = () => select(id)
    return { id, button, icon: row.querySelector('img')!, info: row.querySelector('small')! }
  })

  function render(message?: string) {
    balances.forEach(node => {
      const amount = String(player.coins)
      if (node.textContent && node.textContent !== amount) pulse(node.parentElement!)
      node.textContent = amount
    })
    if (!dialog.open) return
    const buying = page === 'shop'
    element('shop-tab').setAttribute('aria-pressed', String(buying))
    element('bag-tab').setAttribute('aria-pressed', String(!buying))
    for (const { id, button, info } of rows) {
      const count = player.quantity(id)
      const item = items[id]
      const owned = buying && id === 'ball' && count > 0
      const effect = 'satiety' in item ? '饱腹 +' + item.satiety : '可反复使用'
      info.textContent = effect + ' · ' + count + (id === 'ball' ? ' 个' : ' 份')
      const price = buying && !owned
      button.classList.toggle('price', price)
      button.disabled = owned
      button.classList.toggle('short', price && player.coins < item.price)
      const label = owned ? '已拥有' : !count ? '去购买' : id === 'ball' ? '玩球' : '喂食'
      button.innerHTML = price ? '<i class="coin"></i>' + item.price : label
      button.setAttribute('aria-label', price ? `购买${item.name}，${item.price} 金币` : label + ' ' + item.name)
    }
    const gift = `每天进庭院，领 ${daily.coins} 金币和 ${daily.food} 份狗粮`
    const play = `玩球每次 +${daily.reward} 金币，今日还可领 ${player.playsLeft} 次`
    if (!message && buying && player.coins < items.food.price) {
      feedback.textContent = player.quantity('ball') && player.playsLeft
        ? '金币不足，去背包玩球可得 ' + daily.reward + ' 金币'
        : '金币不足，明天可领 ' + daily.coins + ' 金币和 ' + daily.food + ' 份狗粮'
    } else feedback.textContent = message ?? (buying ? gift : play)
  }

  function open(next: Page, message?: string) {
    if (!dialog.open) {
      element(next + '-tab').autofocus = true
      dialog.showModal()
      element(next + '-tab').autofocus = false
    } else if (next !== page) {
      const x = next === 'shop' ? -10 : 10
      motion(element('goods'), [{ opacity: .6, translate: x + 'px' }, { opacity: 1, translate: '0' }], 170)
    }
    page = next
    render(message)
  }

  function feed(id: Food) {
    if (behavior.busy) return
    if (!player.quantity(id)) {
      open('shop', items[id].name + '用完啦，买一份补上吧。')
      return
    }
    behavior.feed(bowl(), () => {
      const ate = player.finishMeal(id, amount => needs.feed(amount))
      render()
      return ate
    })
  }

  function select(id: Item) {
    const item = items[id]
    if (page === 'shop') {
      if (player.buy(id)) {
        render(item.name + '已放入背包，花了 ' + item.price + ' 金币')
        const row = rows.find(row => row.id === id)!
        collect(row.icon)
        motion(row.info, [{ color: '#42832a', scale: '1.08' }, { scale: '1' }], 350)
      } else if (player.coins < item.price) {
        render(`还差 ${item.price - player.coins} 金币，` + (player.quantity('ball') && player.playsLeft
          ? '去背包陪团子玩球吧' : '明天再来领金币吧'))
        motion(dialog.querySelector('.purse')!, [0, -4, 4, -3, 2, 0].map(x => ({ translate: x + 'px' })), 270)
      }
      motion(feedback, [{ opacity: .4, translate: '0 4px' }, { opacity: 1, translate: '0' }], 170)
      return
    }
    if (!player.quantity(id)) return open('shop', '点击价格购买' + item.name)
    if (behavior.busy) return render('等团子忙完再来吧。')
    void close()
    if (id !== 'ball') return feed(id)
    behavior.playBall(() => {
      const earned = player.finishPlay()
      const message = earned ? '陪团子玩球  +' + daily.reward + ' 金币' : '今天的玩球奖励已经领完啦'
      if (!dialog.open) notify(message)
      render(message)
    })
  }

  function visit() {
    if (document.hidden || !player.visit(new Date())) return
    const message = `今日礼物　金币 +${daily.coins}　狗粮 +${daily.food}`
    if (!dialog.open) notify(message)
    render(message)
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
  visit()
  render()
  document.addEventListener('visibilitychange', visit)
  window.setInterval(visit, 30000)
  return () => feed('food')
}
