import './checkin.css'
import { week, type Player } from './Player'

export function setupCheckIn(player: Player, name: () => string,
  grantXP: (xp: number) => string | undefined, refreshInventory: () => void) {
  const panel = document.querySelector<HTMLDialogElement>('#checkin')!
  const icon = document.getElementById('calendar')!
  const claim = document.querySelector<HTMLButtonElement>('#claim')!
  const result = document.getElementById('check-result')!
  const days = week.map((gift, index) => {
    const day = document.createElement('li')
    day.innerHTML = `<b>第 ${index + 1} 天</b>
      <span class="amount"><i class="coin" aria-label="金币"></i>${gift.coins}</span>
      <span>经验 +${gift.xp}</span>
      ${gift.snack ? '<span class="treat">零食 ×' + gift.snack + '</span>' : ''}
      <svg class="stamp" aria-hidden="true"><use href="#paw"/></svg>`
    document.getElementById('stamps')!.append(day)
    return day
  })

  function display(date: Date) {
    const { available, completed, bonus } = player.calendar(date)
    icon.classList.toggle('pending', available)
    icon.setAttribute('aria-label', available ? '每日签到，今日可领取' : '每日签到，今日已签')
    for (const [index, day] of days.entries()) {
      day.classList.toggle('signed', index < completed)
      day.classList.toggle('current', available && index === completed)
      day.classList.remove('fresh')
      day.setAttribute('aria-label', day.innerText.replaceAll('\n', ' ') +
        (index < completed ? ' 已签到' : available && index === completed ? ' 今日可领' : ''))
    }
    document.getElementById('extra-snack')!.textContent = bonus ? ' · Lv.3 额外零食 ×1' : ''
    claim.disabled = !available
    claim.textContent = available ? '签到领取 · 第 ' + (completed + 1) + ' 天' : '今日已签到'
    result.textContent = available ? '和' + name() + '一起，盖个爪印吧！'
      : completed === week.length ? '七枚爪印集齐啦，明天翻开新一页！' : '已收集 ' + completed + ' / 7 枚爪印'
  }

  function sync() {
    if (document.hidden) return
    const date = new Date()
    if (player.visit(date)) {
      refreshInventory()
      display(date)
    }
  }
  icon.onclick = () => {
    sync()
    display(new Date())
    panel.showModal()
  }
  document.getElementById('close-checkin')!.onclick = () => panel.close()
  panel.onclick = event => {
    if (event.target !== panel) return
    const r = panel.getBoundingClientRect()
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) panel.close()
  }
  claim.onclick = () => {
    const date = new Date()
    const gift = player.checkIn(date)
    if (!gift) return display(date)
    const levelUp = grantXP(gift.xp)
    refreshInventory()
    display(date)
    const { completed } = player.calendar(date)
    days[completed - 1].classList.add('fresh')
    result.textContent = `金币 +${gift.coins}　经验 +${gift.xp}　狗粮 +${gift.food}` +
      (gift.snack ? '　零食 +' + gift.snack : '')
    if (levelUp) result.append(document.createElement('br'), levelUp)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      result.animate([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }],
        { duration: 360, delay: 140, fill: 'backwards', easing: 'ease-out' })
    }
  }

  sync()
  display(new Date())
  document.addEventListener('visibilitychange', sync)
  window.setInterval(sync, 15000)
}
