import './farm.css'
import { crops, varieties, cells } from './Farm'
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
  field: PetBehavior, award: (xp: number) => string | undefined, refresh: () => void) {
  const scene = document.querySelector('main')!
  const sheet = el('farm-sheet') as HTMLDialogElement
  const buttons = el('farm-options')
  const entry = el('farm-entry')
  const label = el('farm-label')
  const garden = el('garden')
  const expand = el('expand-land')
  const plots = cells.map(([x, y], index) => {
    const button = document.createElement('button')
    button.onclick = () => inspect(index)
    button.style.setProperty('--x', String(x - y))
    button.style.setProperty('--y', String(x + y))
    button.style.zIndex = String(x + y)
    garden.append(button)
    return button
  })
  let active = false
  let timer = 0
  let checkAt = 0
  let stroll = 0
  let selected = -1
  const level = () => family.progress.level

  function message(text: string) {
    el('farm-news').textContent = text
    clearTimeout(timer)
    timer = window.setTimeout(() => { el('farm-news').textContent = '' }, 3300)
  }
  function render() {
    const now = Date.now()
    const ready = player.plots.filter(p => p && p.ready <= now).length
    const text = !player.farmOpen ? 'Lv.2 农场' : ready ? '可收获' : '农场'
    if (label.textContent !== text) label.textContent = text
    entry.classList.toggle('ripe', !!ready)
    if (!active) return
    const side = Math.sqrt(player.plots.length)
    garden.style.setProperty('--n', String(side))
    garden.dataset.side = String(side)
    const next = player.expansion
    expand.hidden = !next
    if (next) expand.textContent = (level() < next.level ? 'Lv.' + next.level + ' ' : '＋ ') + '扩建至 ' + next.size + ' 格'
    plots.forEach((button, i) => {
      button.hidden = i >= player.plots.length
      if (button.hidden) return
      const plant = player.plots[i]
      const mature = plant && plant.ready <= now
      const fraction = plant ? 1 - (plant.ready - now) / (crops[plant.id].minutes * 60000) : 0
      const phase = !plant ? 'empty' : mature ? 'ripe' : fraction < .15 ? 'sown' : fraction < .55 ? 'sprout' : 'leaves'
      const key = phase + (plant?.id || '')
      const sign = !plant ? '播种' : mature ? '收获' : '剩余 ' + duration(Math.ceil((plant.ready - now) / 1000))
      const title = '第' + (i + 1) + '块地 ' + (plant ? crops[plant.id].name + ' ' : '') + sign
      if (plant && !mature && selected === i && sheet.open) {
        el('farm-info').textContent = '还有 ' + duration(Math.ceil((plant.ready - now) / 1000)) + ' 成熟，晚点收也不会枯萎。'
      }
      button.setAttribute('aria-label', title)
      button.title = title
      if (key === button.dataset.phase) return
      button.dataset.phase = key
      button.className = phase
      const image = mature && plant ? (plant.id === 'corn' ? 'maize' : plant.id) : phase
      button.innerHTML = '<i></i>' + (plant ? '<span>' + icon(image) + '</span>' : '') +
        (mature ? '<em>' + icon('shine') + '</em>' : '')
      if (mature && selected === i && sheet.open) inspect(i)
    })
  }
  function open(title: string, info: string) {
    el('farm-title').textContent = title
    el('farm-info').textContent = info
    buttons.replaceChildren()
    if (!sheet.open) sheet.showModal()
  }
  function option(html: string, action: () => void, disabled = false) {
    const b = document.createElement('button')
    b.innerHTML = html
    b.disabled = disabled
    b.onclick = action
    buttons.append(b)
  }
  function done(text: string) {
    sheet.close()
    render()
    refresh()
    message(text)
  }
  function pick(index: number, sell: boolean) {
    const crop = player.harvest(index, Date.now(), sell)
    if (!crop) return
    const up = award(crop.xp)
    field.welcome()
    stroll = 5000
    done(crop.name + (sell ? '　金币 +' + crop.price : ' 已放进背包') + '　经验 +' + crop.xp + (up ? '　' + up : ''))
  }
  function inspect(i: number) {
    selected = i
    const plant = player.plots[i]
    if (!plant) {
      open('挑选种子', '点选后直接购买并播种，离线也会生长。')
      for (const id of varieties) {
        const c = crops[id]
        const locked = level() < c.level
        const price = locked ? 'Lv.' + c.level : player.coins < c.cost ? '余额不足' : c.cost + ' 金币'
        option(icon(id) + `<span>${c.name}<small>${c.minutes < 60 ? c.minutes + ' 分钟' : c.minutes / 60 + ' 小时'} · 售 ${c.price} 币 · 经验 +${c.xp}</small></span><b>${price}</b>`, () => {
          if (player.plant(i, id, Date.now())) done('种下了' + c.name + '　金币 −' + c.cost)
        }, locked || player.coins < c.cost)
      }
    } else {
      const c = crops[plant.id]
      if (plant.ready > Date.now()) {
        open(c.name + '正在生长', '还有 ' + duration(Math.ceil((plant.ready - Date.now()) / 1000)) + ' 成熟，晚点收也不会枯萎。')
        option('知道了', () => sheet.close())
      } else {
        open(c.name + '成熟啦！', '收获可得 ' + c.xp + ' 点经验，放入背包后也能出售。')
        option(icon(plant.id) + '收获并出售　+' + c.price + ' 金币', () => pick(i, true))
        option('收进背包', () => pick(i, false))
      }
    }
  }

  expand.onclick = () => {
    selected = -1
    const next = player.expansion
    if (!next) return
    const reason = level() < next.level ? '伙伴达到 Lv.' + next.level + ' 就可以扩建啦。' :
      player.coins < next.cost ? '还差 ' + (next.cost - player.coins) + ' 金币。' : ''
    open('扩建至 ' + next.size + ' 格', reason || '新增 ' + (next.size - player.plots.length) + ' 块地，种下的作物会继续生长。')
    option('扩建 · ' + next.cost + ' 金币', () => {
      if (player.expand()) done('新田地开垦好啦！')
    }, !!reason)
  }

  function basket() {
    selected = -1
    const stock = varieties.filter(id => player.harvestCount(id))
    open('背包 · 农作物', stock.length ? '点选作物可出售一份。' : '还没有收成，去田里种点什么吧！')
    for (const id of stock) {
      const c = crops[id]
      option(icon(id) + `<span>${c.name} ×${player.harvestCount(id)}</span><b>出售 +${c.price} 币</b>`, () => {
        if (player.sellCrop(id)) {
          refresh()
          basket()
          el('farm-info').textContent = '卖出' + c.name + '，金币 +' + c.price + '。余额 ' + player.coins
        }
      })
    }
  }
  function switchScene(enter: boolean) {
    active = enter
    scene.classList.toggle('farming', active)
    el('farm-scene').hidden = !active
    el('wallet').hidden = active
    el('note').classList.remove('visible')
    el('farm-news').textContent = ''
    if (enter && player.plots.every(p => !p)) message('点一块空地，种下第一颗种子吧。')
    pet.farm = active
    pet.stop()
    pet.x = pet.bounds.width / 2
    pet.y = pet.bounds.height * (active ? .86 : .73)
    const companion = active ? field : yard
    companion.welcome()
    stroll = 4500
    render()
  }
  entry.onclick = () => {
    if (!player.farmOpen) return message('农场在 Lv.2 开放，还差 ' + (family.progress.goal - family.progress.xp) + ' 点经验')
    if (yard.busy) return message('等' + family.active!.name + '忙完再出发吧。')
    switchScene(true)
  }
  el('farm-back').onclick = () => switchScene(false)
  el('basket').onclick = basket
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
    update(dt: number) {
      checkAt -= dt
      if (checkAt <= 0) { render(); checkAt = 500 }
      if (!active || sheet.open) return
      stroll -= dt
      if (stroll <= 0 && !pet.target) {
        const growing = plots.filter((_, i) => player.plots[i])
        if (growing.length) {
          const r = growing[Math.floor(Math.random() * growing.length)].getBoundingClientRect()
          field.visitPlot({ x: r.left + r.width / 2, y: pet.bounds.height * .83 })
        }
        stroll = 18000 + Math.random() * 17000
      }
    },
  }
}
