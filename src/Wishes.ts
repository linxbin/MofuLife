import { wishGift, wishText, type Player, type Wish } from './Player'
import type { PetBehavior } from './PetBehavior'
import type { PetNeeds } from './PetNeeds'

const el = (id: string) => document.getElementById(id)!
const pictures = {
  pet: 'shiba/idle/0', meal: 'items/bowls/food-bowl', play: 'items/toys/ball',
  trail: 'items/furniture/sign', harvest: 'farm/basket',
}
const finds = {
  coins: ['草丛里有两枚亮闪闪的金币！', '金币 +2'],
  ball: ['咦，树篱边滚来了一颗小球！', '玩具球 +1'],
  snack: ['门口的小纸袋里，装着一块饼干！', '小零食 +1'],
}

export function setupWishes(player: Player, needs: PetNeeds, yard: PetBehavior, name: () => string,
  bonus: (xp: number) => string | undefined, refresh: () => void) {
  const book = el('wish-book') as HTMLDialogElement
  const button = el('wishes')
  const news = el('wish-news')
  let hearts = needs.feelings.hearts
  let inviteIn = 7500
  let findIn = 18000 + Math.random() * 32000
  let checkIn = 0
  let timer = 0

  function draw() {
    const goals = player.wishes
    const count = goals.filter(g => g.done === g.target).length
    el('wish-count').textContent = count + '/' + goals.length
    el('wish-title').textContent = name() + '今天的小心愿'
    el('wish-list').replaceChildren(...goals.map(({ action, done, target }) => {
      const li = document.createElement('li')
      const img = document.createElement('img')
      img.src = import.meta.env.BASE_URL + pictures[action] + '.png'
      img.alt = ''
      const value = document.createElement('b')
      value.textContent = done + '/' + target
      if (done === target) {
        li.className = 'fulfilled'
        value.textContent = '✓'
        value.setAttribute('aria-label', '已完成')
      }
      const title = action === 'play' && !player.frisbeeUnlocked ? '一起玩一次小球' : wishText[action]
      li.append(img, title, value)
      return li
    }))
    el('wish-pay').textContent = count === goals.length ? '心愿都实现啦！' :
      '每项 +' + wishGift.coins + ' 金币 · +' + wishGift.xp + ' 经验 · 最多 +' + wishGift.bond + ' 亲密度'
    el('wish-find').textContent = player.discovery ? '庭院发现 · ' + finds[player.discovery][1] : ''
  }

  function sync(date = new Date()) {
    if (!player.startDay(date, needs.satiety)) return false
    inviteIn = 7500
    findIn = 18000 + Math.random() * 32000
    draw()
    return true
  }

  function announce(text: string) {
    news.textContent = text
    clearTimeout(timer)
    timer = window.setTimeout(() => { news.textContent = '' }, 3000)
  }

  function progress(action: Wish) {
    const date = new Date()
    sync(date)
    const goal = player.wishes.find(g => g.action === action && g.done < g.target)
    const complete = goal && player.advanceWish(action, date)
    let message = ''
    if (complete) {
      const bond = needs.feelings.addBond(wishGift.bond, Date.now())
      needs.save()
      const up = bonus(wishGift.xp)
      refresh()
      message = '心愿达成 · 金币 +' + wishGift.coins + ' · 经验 +' + wishGift.xp +
        (bond ? ' · 亲密度 +' + bond : '') + (up ? '\n' + up : '')
    }
    if (hearts !== needs.feelings.hearts) {
      hearts = needs.feelings.hearts
      message += (message ? '\n' : '') + '♥ ' + name() + '和你 · ' + needs.feelings.relation
    }
    if (goal) draw()
    if (message && action !== 'trail') announce(message)
    return message
  }

  const firstVisit = sync()
  if (!firstVisit) draw()
  button.hidden = false
  button.onclick = () => {
    if (!sync()) draw()
    book.showModal()
  }
  el('wish-close').onclick = () => book.close()
  book.onclick = e => {
    const rect = book.getBoundingClientRect()
    if (e.target === book && (e.clientX < rect.left || e.clientX > rect.right ||
      e.clientY < rect.top || e.clientY > rect.bottom)) book.close()
  }

  function update(dt: number, farm: boolean) {
    checkIn -= dt
    if (checkIn > 0) return
    const elapsed = 500 - checkIn
    checkIn = 500
    sync()
    if (farm || document.hidden || document.querySelector('dialog[open], #care-menu:not([hidden])')) return
    inviteIn -= elapsed
    findIn -= elapsed
    if (!yard.available || news.textContent || el('note').classList.contains('visible')) return
    if (!player.discovery && findIn <= 0) {
      const found = player.discover(new Date())
      if (found) {
        yard.found(finds[found][0])
        announce('庭院小发现 · ' + finds[found][1])
        refresh()
        draw()
        inviteIn = 30000
      }
      return
    }
    if (inviteIn > 0) return
    const pending = player.wishes.find(g => g.done < g.target &&
      (g.action !== 'meal' || needs.satiety <= 85 || (needs.satiety < 98 && player.quantity('snack'))) &&
      (g.action !== 'harvest' || player.plots.some(p => p && p.ready <= Date.now())))
    if (pending && yard.invite(pending.action)) inviteIn = 90000 + Math.random() * 60000
  }
  return {
    progress, update, sync, firstVisit,
    refresh() {
      hearts = needs.feelings.hearts
      draw()
    },
  }
}
