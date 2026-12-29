import { catalog, daily, items, type Item, type Player } from './Player'
import { category, itemImage } from './Bag'
import { unlocks } from './FamilyProfile'

const el = (id: string) => document.getElementById(id)!
const filters = ['全部', '食物', '玩具', '道具'] as const
const descriptions: Record<Item, string> = {
  food: '两份装满食盆，每份饱腹 +' + items.food.satiety,
  snack: '饱腹 +' + items.snack.satiety + '，让伙伴更开心。',
  ball: '陪伙伴追球，每次消耗 1 个。',
  frisbee: '让伙伴追飞盘，每次消耗 1 个。',
  hint: '闯关时指引下一步，每天另有 1 次免费提示。',
}

export function setupShop(player: Player, purchased: (icon: HTMLImageElement, message: string) => void) {
  const grid = el('shop-grid')
  const icon = el('product-icon') as HTMLImageElement
  const buy = el('buy-product') as HTMLButtonElement
  const less = el('buy-less') as HTMLButtonElement
  const more = el('buy-more') as HTMLButtonElement
  let selected: Item = 'food'
  let filter: typeof filters[number] = '全部'
  let amount = 1
  const locked = (id: Item) => id === 'frisbee' && !player.frisbeeUnlocked
  const unlockLabel = 'Lv.' + unlocks.frisbee.level + ' 解锁'

  const tabs = filters.map(label => {
    const tab = document.createElement('button')
    tab.textContent = label
    tab.onclick = () => {
      filter = label
      grid.scrollTop = 0
      choose(catalog.find(id => filter === '全部' || category(id) === filter)!)
    }
    el('shop-filters').append(tab)
    return tab
  })

  const cards = catalog.map(id => {
    const card = document.createElement('button')
    card.dataset.item = id
    card.innerHTML = '<img alt="" src="' + itemImage(id) + '"><strong>' + items[id].name + '</strong><span></span>'
    card.onclick = () => choose(id)
    grid.append(card)
    return { id, card, price: card.querySelector('span')! }
  })

  function choose(id: Item) {
    selected = id
    amount = 1
    el('feedback').textContent = ''
    render()
  }

  function checkout() {
    const cost = items[selected].price * amount
    const unavailable = locked(selected)
    el('buy-amount').textContent = String(amount)
    less.disabled = unavailable || amount <= 1
    more.disabled = unavailable || cost + items[selected].price > player.coins
    buy.disabled = unavailable || cost > player.coins
    buy.classList.toggle('short', buy.disabled)
    buy.innerHTML = unavailable ? unlockLabel : buy.disabled ? '还差 ' + (cost - player.coins) + ' 金币'
      : '购买 <i class="coin"></i>' + cost
    buy.setAttribute('aria-label', buy.disabled ? buy.textContent! : '购买' + items[selected].name + ' ×' + amount + '，' + cost + ' 金币')
  }

  function render() {
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.textContent === filter)))
    for (const { id, card, price } of cards) {
      card.hidden = filter !== '全部' && category(id) !== filter
      card.classList.toggle('locked', locked(id))
      card.setAttribute('aria-pressed', String(id === selected))
      price.innerHTML = locked(id) ? unlockLabel : '<i class="coin"></i>' + items[id].price
      card.setAttribute('aria-label', items[id].name + '，' + (locked(id) ? unlockLabel : items[id].price + ' 金币'))
    }
    icon.src = itemImage(selected)
    el('product-name').textContent = items[selected].name
    el('product-stock').textContent = '已拥有 ' + player.quantity(selected)
    el('product-desc').textContent = locked(selected) ? '升到 ' + unlockLabel + '，赠送 1 个飞盘。' : descriptions[selected]
    checkout()
    if (!el('feedback').textContent && !locked(selected) && buy.disabled) {
      el('feedback').textContent = (player.quantity('ball') || player.quantity('frisbee')) && player.playsLeft
        ? '去背包陪玩可得 ' + daily.reward + ' 金币' : player.calendar(new Date()).available ? '去庭院签到领金币吧' : '明天再来签到领金币吧'
    }
  }

  less.onclick = () => { amount--; checkout() }
  more.onclick = () => { amount++; checkout() }
  buy.onclick = () => {
    if (!player.buy(selected, amount)) return render()
    const message = items[selected].name + ' ×' + amount + ' 已放入背包，金币 −' + items[selected].price * amount
    amount = 1
    purchased(icon, message)
  }
  return { render, reset(id: Item = 'food') {
    filter = '全部'
    selected = id
    amount = 1
    grid.scrollTop = 0
  } }
}
