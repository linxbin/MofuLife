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
    return { id, button, info: row.querySelector('small')! }
  })

  function render(message?: string) {
    balances.forEach(node => { node.textContent = String(player.coins) })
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
      button.disabled = owned || (buying && player.coins < item.price)
      const label = owned ? '已拥有' : !count ? '去购买' : id === 'ball' ? '玩球' : '喂食'
      button.innerHTML = price ? '<i class="coin"></i>' + item.price : label
      button.setAttribute('aria-label', price ? `购买${item.name}，${item.price} 金币` : label + ' ' + item.name)
    }
    const gift = `每天进庭院，领 ${daily.coins} 金币和 ${daily.food} 份狗粮`
    const play = `玩球每次 +${daily.reward} 金币，今日还可领 ${player.playsLeft} 次`
    if (buying && player.coins < items.food.price) {
      feedback.textContent = player.quantity('ball') && player.playsLeft
        ? '金币不足，去背包玩球可得 ' + daily.reward + ' 金币'
        : '金币不足，明天可领 ' + daily.coins + ' 金币和 ' + daily.food + ' 份狗粮'
    } else feedback.textContent = message ?? (buying ? gift : play)
  }

  function open(next: Page, message?: string) {
    page = next
    if (!dialog.open) dialog.showModal()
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
      if (player.buy(id)) render(item.name + '已放入背包，花了 ' + item.price + ' 金币')
      return
    }
    if (!player.quantity(id)) return open('shop', '点击价格购买' + item.name)
    if (behavior.busy) return render('等团子忙完再来吧。')
    dialog.close()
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
  element('close').onclick = () => dialog.close()
  dialog.onclick = e => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close()
  }
  element('wallet').hidden = false
  visit()
  render()
  document.addEventListener('visibilitychange', visit)
  window.setInterval(visit, 30000)
  return () => feed('food')
}
