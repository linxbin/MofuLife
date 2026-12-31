import './farm.css'
import { crops, varieties, cells, ripeSprites } from './Farm'
import type { Player } from './Player'
import type { PetBehavior } from './PetBehavior'
import type { FamilyProfile } from './FamilyProfile'
import type { PetMovement } from './PetMovement'

const el = (id: string) => document.getElementById(id)!
const icon = (id: string) => `<img alt="" src="${import.meta.env.BASE_URL}farm/${id}.png">`
function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60) % 60
  return (seconds >= 3600 ? Math.floor(seconds / 3600) + '小时' : '') +
    (minutes ? minutes + '分' : '') + seconds % 60 + '秒'
}

export function setupFarm(player: Player, family: FamilyProfile, pet: PetMovement, yard: PetBehavior,
  field: PetBehavior, award: (xp: number) => string | undefined, refresh: () => void, openHarvest: () => void) {
  const scene = document.querySelector('main')!
  const sheet = el('farm-sheet') as HTMLDialogElement
  const buttons = el('farm-options')
  const entry = el('farm-entry')
  const label = el('farm-label')
  const garden = el('garden')
  const farmScene = el('farm-scene')
  const basket = el('basket')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  garden.style.setProperty('--n', String(Math.sqrt(cells.length)))
  const plots = cells.map(([x, y], index) => {
    const button = document.createElement('button')
    button.append(document.createElement('i'))
    button.onclick = () => inspect(index)
    button.style.setProperty('--x', String(x - y))
    button.style.setProperty('--y', String(x + y))
    button.style.zIndex = String(x + y)
    garden.insertBefore(button, el('crop-tip'))
    return button
  })
  let active = false
  let timer = 0
  let checkAt = 0
  let stroll = 0
  let swayIn = 0
  let swayIndex = 0
  const tip = el('crop-tip')
  let tipPlot = -1
  let tipTimer = 0
  let picked = 0
  let pickedXp = 0
  const level = () => family.progress.level

  function hideTip() {
    clearTimeout(tipTimer)
    picked = pickedXp = 0
    tipPlot = -1
    tip.hidden = true
  }

  function updateTip(now: number) {
    const plant = player.plots[tipPlot]
    if (!plant) return hideTip()
    const seconds = Math.ceil((plant.ready - now) / 1000)
    const text = crops[plant.id].name + ' · ' + (seconds > 0 ? '还需 ' + duration(seconds) : '可以收获啦')
    if (tip.textContent !== text) {
      tip.textContent = text
      if (!tip.hidden) positionTip()
    }
  }

  function positionTip() {
    if (tipPlot < 0) return
    const plot = plots[tipPlot]
    const center = plot.offsetLeft + plot.offsetWidth / 2
    const left = Math.max(0, Math.min(center - tip.offsetWidth / 2, garden.clientWidth - tip.offsetWidth))
    tip.style.left = left + 'px'
    tip.style.top = plot.offsetTop - 7 + 'px'
    tip.style.setProperty('--pointer', center - left + 'px')
  }

  function showTip(index: number) {
    clearTimeout(tipTimer)
    tipPlot = index
    tip.classList.toggle('reward', picked > 0)
    if (!picked) updateTip(Date.now())
    tip.hidden = false
    positionTip()
    tip.getAnimations().forEach(animation => { animation.currentTime = 0 })
    tipTimer = window.setTimeout(hideTip, picked ? 1600 : 3200)
  }

  window.addEventListener('resize', positionTip)
  document.addEventListener('pointerdown', event => {
    if (tipPlot >= 0 && !garden.contains(event.target as Node)) hideTip()
  }, true)
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && tipPlot >= 0) hideTip()
  })

  function message(text: string) {
    el('farm-news').textContent = text
    clearTimeout(timer)
    timer = window.setTimeout(() => { el('farm-news').textContent = '' }, 3300)
  }
  function render() {
    const now = Date.now()
    const ready = player.plots.some(p => p && p.ready <= now)
    const text = !player.farmOpen ? 'Lv.2 农场' : ready ? '可收获' : '农场'
    if (label.textContent !== text) label.textContent = text
    entry.classList.toggle('ripe', ready)
    if (!active) return
    if (tipPlot >= 0 && !picked) updateTip(now)
    plots.forEach((button, i) => {
      const next = player.expansion(i)
      if (next) {
        const phase = next.reason ? 'locked' : 'available'
        const hint = next.reason === 'level' ? '达到 Lv.' + next.level + ' 后可继续开垦'
          : next.reason === 'distance' ? '需与已开垦土地相邻'
          : next.reason === 'coins' ? '还差 ' + (next.cost - player.coins) + ' 金币'
          : '开垦 · ' + next.cost + ' 金币'
        const title = '第' + (i + 1) + '块地 ' + hint
        if (button.title !== title) {
          button.title = title
          button.setAttribute('aria-label', title)
        }
        if (button.dataset.phase !== phase) {
          button.className = phase
          button.dataset.phase = phase
          if (!button.querySelector('.plot-lock')) {
            button.insertAdjacentHTML('beforeend', '<b class="plot-lock" aria-hidden="true"></b>')
          }
        }
        return
      }
      const plant = player.plots[i]
      const mature = plant && plant.ready <= now
      const fraction = plant ? 1 - (plant.ready - now) / (crops[plant.id].minutes * 60000) : 0
      const phase = !plant ? 'empty' : mature ? 'ripe' : fraction < .15 ? 'sown' : fraction < .55 ? 'sprout' : 'leaves'
      const key = phase + (plant?.id || '')
      const changed = key !== button.dataset.phase
      if (!changed && (!plant || mature)) return
      const sign = !plant ? '播种' : mature ? '收获' : '剩余 ' + duration(Math.ceil((plant.ready - now) / 1000))
      const title = '第' + (i + 1) + '块地 ' + (plant ? crops[plant.id].name + ' ' : '') + sign
      if (button.getAttribute('aria-label') !== title) button.setAttribute('aria-label', title)
      if (!changed) return
      if (plant) button.removeAttribute('title')
      else button.title = title
      button.dataset.phase = key
      button.className = phase
      button.querySelector('span, .plot-lock')?.remove()
      if (plant) {
        const image = mature ? ripeSprites[plant.id] ?? plant.id : phase
        button.insertAdjacentHTML('beforeend', '<span>' + icon(image) + '</span>')
      }
    })
  }
  // Keep at most two crops moving, even when the entire field is ripe.
  function swayCrop() {
    const ripe = garden.querySelectorAll<HTMLElement>('.ripe span')
    if (!ripe.length) return
    const crop = ripe[swayIndex++ % ripe.length]
    if (crop.getAnimations().length) return
    crop.animate([0, -3, 3, 0].map(angle => ({
      transform: `rotate(${angle}deg)`, easing: 'ease-in-out',
    })), 2400)
  }
  function open(title: string, info: string) {
    el('farm-title').textContent = title
    el('farm-info').textContent = info
    buttons.classList.remove('land-actions', 'seed-grid')
    buttons.replaceChildren()
    if (!sheet.open) sheet.showModal()
  }
  function option(html: string, action: () => void, disabled = false) {
    const b = document.createElement('button')
    b.innerHTML = html
    b.disabled = disabled
    b.onclick = action
    buttons.append(b)
    return b
  }
  function done(text: string) {
    sheet.close()
    render()
    refresh()
    message(text)
  }
  function flyToBasket(plot: HTMLButtonElement) {
    const fruit = plot.querySelector('img')
    if (reduced.matches || !fruit) return
    const start = fruit.getBoundingClientRect()
    const end = basket.getBoundingClientRect()
    const origin = farmScene.getBoundingClientRect()
    const dx = end.left - start.left + (end.width - start.width) / 2
    const dy = end.top - start.top + (end.height - start.height) / 2
    fruit.className = 'harvest-flight'
    fruit.style.left = start.left - origin.left + 'px'
    fruit.style.top = start.top - origin.top + 'px'
    fruit.style.width = start.width + 'px'
    farmScene.append(fruit)
    const flight = fruit.animate([
      { transform: 'translate(0,0) scale(1)', easing: 'ease-out' },
      { transform: 'translate(0,-22px) scale(1.16)', offset: .26, easing: 'ease-in' },
      { transform: `translate(${dx * .55}px,${dy * .74}px) scale(.84)`, offset: .72, opacity: 1, easing: 'ease-out' },
      { transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0 },
    ], { duration: 560, fill: 'forwards' })
    flight.oncancel = () => fruit.remove()
    flight.onfinish = () => {
      fruit.remove()
      if (active) basket.animate([{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], 240)
    }
  }

  function pick(index: number) {
    // A plant can ripen between the half-second render ticks.
    if (!plots[index].classList.contains('ripe')) render()
    const crop = player.harvest(index, Date.now())
    if (!crop) return
    flyToBasket(plots[index])
    const up = award(crop.xp)
    if (!picked) field.celebrateHarvest()
    stroll = 5000
    picked++
    pickedXp += crop.xp
    render()
    refresh()
    tip.textContent = (picked === 1 ? crop.name : '收获') + ' ×' + picked + ' · 经验 +' + pickedXp
    showTip(index)
    if (up) message(up)
  }
  function inspect(i: number) {
    const plant = player.plots[i]
    if (plant && plant.ready <= Date.now()) return pick(i)
    hideTip()
    const next = player.expansion(i)
    if (next) {
      const reason = next.reason === 'level' ? 'Lv.' + next.level + ' 解锁 ' + next.size + ' 块地'
        : next.reason === 'distance' ? '请先开垦共边的土地。'
        : next.reason === 'coins' ? '还差 ' + (next.cost - player.coins) + ' 金币。' : ''
      open('开垦新土地', '已开垦 ' + player.plotCount + ' / ' + player.plotLimit + ' 块　余额 ' + player.coins + ' 金币')
      if (reason) {
        const note = document.createElement('span')
        note.textContent = reason
        el('farm-info').append(note)
      }
      buttons.classList.add('land-actions')
      option('取消', () => sheet.close())
      option('开垦 · ' + next.cost + ' 金币', () => {
        if (!player.expand(i)) return
        done('开垦成功 · 金币 −' + next.cost)
        celebrate(plots[i])
      }, !!reason)
      return
    }
    if (plant) return showTip(i)
    open('购买并播种', '')
    buttons.classList.add('seed-grid')
    for (const id of varieties) {
      const c = crops[id]
      const locked = level() < c.level
      const short = player.coins < c.cost
      const time = c.minutes < 60 ? c.minutes + ' 分钟' : c.minutes / 60 + ' 小时'
      const price = locked ? 'Lv.' + c.level + ' 解锁' : '<i class="coin"></i>' + c.cost
      const detail = locked ? '' : short ? '差 ' + (c.cost - player.coins) + ' 金币' : '售 ' + c.price + ' · 经验 +' + c.xp
      const card = option(icon(id) + `<strong>${c.name}</strong><time datetime="PT${c.minutes}M">${time}</time>
        <span><b>${price}</b>${detail}</span>`, () => {
        if (player.plant(i, id, Date.now())) done('种下了' + c.name + '　金币 −' + c.cost)
      }, locked || short)
      card.dataset.crop = id
      card.classList.toggle('locked', locked)
      card.setAttribute('aria-label', c.name + '，' + time + '，' + (locked ? price :
        '种子 ' + c.cost + ' 金币，' + (short ? detail : '售价 ' + c.price + ' 金币，经验 +' + c.xp)))
    }
    buttons.scrollTop = 0
  }

  function celebrate(plot: HTMLButtonElement) {
    if (reduced.matches) return
    plot.animate([{ translate: '0 0' }, { translate: '0 -5px' }, { translate: '0 0' }],
      { duration: 320, easing: 'ease-out' })
    for (const dx of [-21, -12, 0, 12, 21]) {
      const crumb = document.createElement('small')
      crumb.className = 'soil-crumb'
      plot.append(crumb)
      const flight = crumb.animate([
        { translate: '0 0', opacity: 1 },
        { translate: dx * .65 + 'px ' + (Math.abs(dx) / 2 - 26) + 'px', offset: .45 },
        { translate: dx + 'px 4px', opacity: 0 },
      ], { duration: 430, easing: 'ease-out' })
      flight.onfinish = () => crumb.remove()
    }
  }

  function switchScene(enter: boolean) {
    hideTip()
    active = enter
    scene.classList.toggle('farming', active)
    farmScene.hidden = !active
    if (!active) farmScene.querySelectorAll('.harvest-flight').forEach(fruit => fruit.getAnimations().forEach(a => a.cancel()))
    el('wallet').hidden = active
    el('note').classList.remove('visible')
    el('farm-news').textContent = ''
    pet.farm = active
    pet.stop()
    pet.x = pet.bounds.width / 2
    pet.y = pet.limit({ x: pet.x, y: pet.bounds.height * (active ? .86 : .73) }).y
    const companion = active ? field : yard
    companion.welcome()
    stroll = 4500
    swayIn = 900
    render()
  }
  entry.onclick = () => {
    if (!player.farmOpen) return message('农场在 Lv.2 开放，还差 ' + (family.progress.goal - family.progress.xp) + ' 点经验')
    if (yard.busy) return message('等' + family.active!.name + '忙完再出发吧。')
    switchScene(true)
  }
  el('farm-back').onclick = () => switchScene(false)
  basket.onclick = () => { hideTip(); openHarvest() }
  el('farm-close').onclick = () => sheet.close()
  sheet.onclick = event => {
    if (event.target !== sheet) return
    const r = sheet.getBoundingClientRect()
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) sheet.close()
  }
  document.addEventListener('visibilitychange', render)
  render()
  return {
    get active() { return active },
    refresh() {
      if (active && !player.farmOpen) switchScene(false)
      else render()
    },
    update(dt: number) {
      checkAt -= dt
      if (checkAt <= 0) { render(); checkAt = 500 }
      if (!active || sheet.open || el('inventory').hasAttribute('open')) return
      stroll -= dt
      if (stroll <= 0 && !pet.target) {
        const growing = plots.filter((_, i) => player.plots[i])
        if (growing.length) {
          const r = growing[Math.floor(Math.random() * growing.length)].getBoundingClientRect()
          field.visitPlot({ x: r.left + r.width / 2, y: pet.bounds.height * .83 })
        }
        stroll = 18000 + Math.random() * 17000
      }
      // Let the current sway finish, but don't start another during a run or walk.
      if (pet.target) swayIn = Math.max(swayIn, 300)
      else if (!reduced.matches) {
        swayIn -= dt
        if (swayIn <= 0) {
          swayCrop()
          swayIn = 1500
        }
      }
    },
  }
}
