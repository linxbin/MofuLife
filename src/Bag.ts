import './bag.css'
import { catalog, daily, items, type Item, type Player } from './Player'
import { crops, varieties, type Crop } from './Farm'

const el = (id: string) => document.getElementById(id)!
const filters = ['全部', '食物', '玩具', '作物', '道具'] as const
type Filter = typeof filters[number]
type Entry = {
  name: string
  image: string
  count: number
} & ({ group: '作物', id: Crop } | { group: '食物' | '玩具' | '道具', id: Item })

export function itemImage(id: Item) {
  return import.meta.env.BASE_URL + 'items/' + items[id].image + (id === 'hint' ? '.svg' : '.png')
}

export function category(id: Item) {
  return id === 'hint' ? '道具' : id === 'ball' || id === 'frisbee' ? '玩具' : '食物'
}

export function itemDescription(id: Item) {
  switch (id) {
    case 'food': return '每份饱腹 +' + items.food.satiety + ' · 2 份满盆'
    case 'snack': return '饱腹 +' + items.snack.satiety + ' · 提升心情'
    case 'hint': return '冒险通用 · 优先用每日免费次数'
    case 'ball':
    case 'frisbee': return '每次消耗 1 个'
  }
}

function contents(player: Player) {
  const entries: Entry[] = []
  for (const id of catalog) {
    const count = player.quantity(id)
    if (count) entries.push({ id, count, name: items[id].name, image: itemImage(id),
      group: category(id) })
  }
  for (const id of varieties) {
    const count = player.harvestCount(id)
    if (count) entries.push({ id, group: '作物', name: crops[id].name, count,
      image: import.meta.env.BASE_URL + 'farm/' + id + '.png' })
  }
  return entries.sort((a, b) => filters.indexOf(a.group) - filters.indexOf(b.group))
}

export function setupBag(player: Player, handlers: {
  use: (id: Item) => void
  shop: (id?: Item) => void
  refresh: (message?: string) => void
}) {
  const grid = el('pack-grid')
  const actions = el('pack-actions')
  const description = el('pack-description')
  const icon = el('pack-icon') as HTMLImageElement
  let filter: Filter = '全部'
  let selected: Entry['id'] | undefined

  const tabs = filters.map(label => {
    const tab = document.createElement('button')
    tab.textContent = label
    tab.onclick = () => {
      filter = label
      selected = undefined
      grid.scrollTop = 0
      handlers.refresh()
    }
    el('pack-filters').append(tab)
    return tab
  })

  function action(label: string, click: () => void, secondary = false) {
    const button = document.createElement('button')
    button.textContent = label
    if (secondary) button.className = 'secondary'
    button.onclick = click
    actions.append(button)
    return button
  }

  function detail(entry?: Entry) {
    actions.replaceChildren()
    actions.hidden = !entry && filter === '作物'
    el('pack-name').textContent = entry?.name ?? (filter === '全部' ? '背包还是空的' : '还没有' + filter)
    el('pack-count').textContent = entry ? '×' + entry.count : ''
    icon.src = entry?.image ?? import.meta.env.BASE_URL + 'farm/basket.png'
    if (!entry) {
      const farm = filter === '作物'
      description.textContent = ''
      if (!farm) action('逛逛商店', () => handlers.shop(filter === '玩具' ? 'ball' : filter === '道具' ? 'hint' : 'food'))
      return
    }
    if (entry.group === '作物') {
      const { id, name, count } = entry
      const { price } = crops[id]
      const sell = (n: number) => {
        if (!player.sellCrop(id, n)) return handlers.refresh('库存有变化，请重新选择')
        if (n === count) selected = undefined
        handlers.refresh('卖出 ' + n + ' 份' + name + '，金币 +' + price * n)
      }
      description.textContent = '每份 ' + price + ' 金币'
      action('出售 1 份', () => sell(1))
      if (count > 1) action('全部出售', () => {
        description.textContent = '卖出全部 ' + count + ' 份' + name + '，可得 ' + count * price + ' 金币。'
        actions.replaceChildren()
        action('确认出售', () => sell(count))
        action('取消', () => detail(entry), true).focus({ preventScroll: true })
      }, true)
      return
    }
    const { id } = entry
    description.textContent = itemDescription(id)
    switch (id) {
      case 'hint':
        action('去商店补充', () => handlers.shop('hint'))
        break
      case 'food':
        action(player.bowlFull ? '食盆已满' : '添粮 ' + player.refillAmount + ' 份', () => handlers.use(id)).disabled = player.bowlFull
        break
      case 'snack':
        action('喂零食', () => handlers.use(id))
        break
      case 'ball':
      case 'frisbee':
        description.textContent += player.playsLeft
          ? ' · +' + daily.reward + ' 金币（今日剩 ' + player.playsLeft + ' 次）'
          : ' · 今日奖励已领完'
        action(id === 'ball' ? '玩球' : '扔飞盘', () => handlers.use(id))
        break
    }
  }

  function render(farm: boolean) {
    el('pack-filters').hidden = farm
    grid.setAttribute('aria-label', farm ? '农场收成' : '背包物品')
    tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab.textContent === filter)))
    const entries = contents(player).filter(item => filter === '全部' || item.group === filter)
    const current = entries.find(item => item.id === selected) ?? entries[0]
    selected = current?.id
    const top = grid.scrollTop
    const slots = entries.map(entry => {
      const slot = document.createElement('button')
      slot.dataset.item = entry.id
      slot.setAttribute('aria-label', entry.name + ' ×' + entry.count)
      slot.setAttribute('aria-pressed', String(entry === current))
      slot.innerHTML = '<img alt="" src="' + entry.image + '"><b>×' + (entry.count > 999 ? '999+' : entry.count) + '</b>'
      slot.onclick = () => {
        selected = entry.id
        slots.forEach(other => other.setAttribute('aria-pressed', String(slot === other)))
        el('feedback').textContent = ''
        detail(entry)
      }
      return slot
    })
    grid.replaceChildren(...slots)
    const capacity = Math.max(farm ? 8 : 12, Math.ceil(slots.length / 4) * 4)
    for (let i = slots.length; i < capacity; i++) grid.append(document.createElement('i'))
    grid.scrollTop = top
    detail(current)
  }

  return { render, reset(farm: boolean) {
    selected = undefined
    filter = farm ? '作物' : '全部'
    grid.scrollTop = 0
  } }
}
