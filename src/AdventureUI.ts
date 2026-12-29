import './adventure.css'
import { meadow, Trail } from './Adventure'
import type { Player } from './Player'
import { items } from './Player'
import type { AssetManager } from './AssetManager'
import { PetAnimator, Priority } from './PetAnimator'

const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const stops = [[47,321],[142,308],[250,290],[256,218],[151,221],[52,200],[56,131],[159,136],[255,100],[163,45]]
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

export function setupAdventure(player: Player, assets: AssetManager, name: () => string,
  award: (xp: number) => string | undefined, refresh: () => void, hintShop: (done: () => void) => void) {
  const panel = el('adventure') as HTMLDialogElement
  const canvas = el('trail') as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  const map = el('meadow')
  const hint = el('trail-tip')
  const pet = new PetAnimator()
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let game: Trail | undefined
  let suggested: number | undefined
  let facing = 1
  let moving = 0
  let finished = false
  let drag: number | undefined

  const pins = meadow.map(({ name }, i) => {
    const pin = document.createElement('button')
    pin.style.left = stops[i][0] / 310 * 100 + '%'
    pin.style.top = stops[i][1] / 362 * 100 + '%'
    pin.title = name
    pin.onclick = () => start(i)
    el('landmarks').append(pin)
    return pin
  })

  function showMap() {
    game = undefined
    drag = undefined
    map.hidden = false
    el('puzzle').hidden = true
    el('adventure-title').textContent = '阳光草地'
    const scores = player.bestStars
    el('map-tally').textContent = '★ ' + scores.reduce((n, score) => n + score, 0) + ' / 30'
    for (const [i, pin] of pins.entries()) {
      pin.disabled = i > scores.length
      pin.classList.toggle('here', i === scores.length)
      pin.innerHTML = String(i + 1) + (scores[i] ? '<small>' + stars(scores[i]) + '</small>' : '')
      pin.setAttribute('aria-label', '第' + (i + 1) + '关 ' + pin.title +
        (pin.disabled ? ' 未解锁' : scores[i] ? ' 已得' + scores[i] + '星' : ' 可挑战'))
    }
    button('depart').textContent = scores.length === meadow.length ? '再走一趟 · 选择关卡' :
      '出发 · ' + meadow[scores.length].name
    button('depart').hidden = scores.length === meadow.length
    el('map-caption').textContent = scores.length === meadow.length ? '走遍了阳光草地！点路标再去找星星吧。' :
      '和' + name() + '一起，沿着星星回家。'
  }

  function start(i: number) {
    if (i > player.bestStars.length || !meadow[i]) return
    game = new Trail(i)
    facing = game.end % game.size > game.size / 2 ? -1 : 1
    suggested = drag = undefined
    finished = false
    moving = 0
    pet.replace('wag', Priority.User)
    map.hidden = true
    el('puzzle').hidden = false
    el('adventure-title').textContent = '第 ' + (i + 1) + ' 关 · ' + meadow[i].name
    el('won').hidden = true
    el('trail-play').hidden = false
    el('trail-stars').hidden = false
    el('trail-rule').textContent = '到家得 1 星，沿途每捡一颗再加 1 星'
    describe()
    canvas.focus({ preventScroll: true })
    draw(game)
  }

  function describe() {
    if (!game) return
    updateClue()
    button('undo').disabled = game.path.length === 1
    el('trail-stars').textContent = stars(game.stars)
    hint.textContent = game.home ? name() + '快到家啦！' : !game.options().length ?
      '这里走不通啦，撤回几步试试。' : game.path.length === 1 ?
      '点亮格或滑动带我走，绕开小树。' : '上下左右走，每格只能经过一次。'
  }

  function finish(t: Trail) {
    const win = player.completeTrail(t)
    if (!win) return
    finished = true
    drag = undefined
    pet.replace('happy', Priority.User)
    const up = award(win.xp)
    refresh()
    el('trail-play').hidden = true
    el('trail-stars').hidden = true
    el('victory').textContent = win.chapter ? '阳光草地通关！' : win.stars === 3 ? '三星通关！' : '闯关成功！'
    el('victory-name').textContent = name() + (win.stars === 3 ? '把星星都带回家啦！' : '顺利到家啦！')
    el('medals').setAttribute('aria-label', '获得 ' + win.stars + ' 颗星')
    el('medals').querySelectorAll('svg').forEach((star, i) => star.classList.toggle('lit', i < win.stars))
    el('bonus').textContent = [win.first ? '首次通关' : '再次通关', win.perfect && '首次三星', win.chapter && '章节奖励'].filter(Boolean).join(' · ')
    el('gold-gain').textContent = '+' + win.coins
    el('xp-gain').textContent = '+' + win.xp
    el('level-gain').textContent = up || ''
    el('won').hidden = false
    if (!reduce.matches) {
      for (let i = 0; i < 24; i++) {
        const piece = document.createElement('i')
        piece.style.background = ['#ffb538','#ed7654','#a6c55c','#75c2b6'][i % 4]
        el('shower').append(piece)
        const dx = (i % 2 ? 1 : -1) * (35 + Math.random() * 120)
        const rise = 65 + Math.random() * 85
        const flight = piece.animate([
          { transform: 'translate(0,0) scale(.25)', opacity: 0 },
          { transform: `translate(${dx * .7}px,-${rise}px) rotate(170deg)`, opacity: 1, offset: .38 },
          { transform: `translate(${dx}px,105px) rotate(550deg)`, opacity: 0 },
        ], { delay: Math.random() * 160, duration: 1050 + Math.random() * 360 })
        flight.onfinish = () => piece.remove()
      }
    }
    button('next-level').textContent = t.index === meadow.length - 1 ? '返回地图' : '下一关'
    button('next-level').focus({ preventScroll: true })
  }

  function move(i: number) {
    const t = game
    if (!t || t.home || finished || i === t.end) return
    if (i === t.path.at(-2)) return undo()
    if (!t.step(i)) {
      hint.textContent = t.tiles[i] === '#' ? '小树挡住啦，绕个弯吧。' : '请走相邻的亮格，走过的路可以撤回。'
      return
    }
    suggested = undefined
    moving = reduce.matches ? 0 : 160
    const dx = t.end - t.path[t.path.length - 2]
    if (Math.abs(dx) === 1) facing = dx
    pet.replace(moving ? 'run' : 'wag', Priority.User)
    describe()
    if (t.tiles[i] === '*' && t.options().length) hint.textContent = '捡到星星啦！再往哪边走呢？'
    if (!moving && t.home) finish(t)
  }

  function undo() {
    if (!game || game.home) return
    moving = 0
    suggested = undefined
    game.undo()
    pet.replace('wag', Priority.User)
    describe()
  }

  function draw(t: Trail) {
    const n = t.size
    const unit = canvas.width / n
    const x = (i: number) => i % n + .5
    const y = (i: number) => Math.floor(i / n) + .5
    ctx.setTransform(unit, 0, 0, unit, 0, 0)
    ctx.clearRect(0, 0, n, n)
    const choices = t.options()
    for (let i = 0; i < n * n; i++) {
      ctx.save()
      ctx.translate(x(i), y(i))
      const open = choices.includes(i)
      ctx.beginPath()
      ctx.roundRect(-.475, -.475, .95, .95, .16)
      ctx.fillStyle = i === suggested ? '#ffcf68' : open ? '#fff3bb' : t.tiles[i] === '#' ? '#8db962' :
        (i + Math.floor(i / n)) % 2 ? '#c6df86' : '#d5e997'
      ctx.fill()
      if (open) {
        ctx.lineWidth = .04
        ctx.strokeStyle = i === suggested ? '#cf7139' : '#fffef0'
        ctx.stroke()
      }
      if (t.tiles[i] === '#' || t.tiles[i] === 'H') {
        const tree = t.tiles[i] === '#'
        const image = assets.get(tree ? 'tree' : 'doghouse').image
        const w = tree ? .81 : .9
        ctx.drawImage(image, -w/2, .41 - w * image.height/image.width, w, w * image.height/image.width)
      } else if (t.tiles[i] === '*' && !t.path.includes(i)) {
        ctx.translate(0, reduce.matches ? 0 : Math.sin(pet.elapsed / 300) * .035)
        ctx.beginPath()
        for (let j = 0; j < 10; j++) {
          const r = j % 2 ? .16 : .31
          ctx.lineTo(Math.sin(j * Math.PI / 5) * r, -Math.cos(j * Math.PI / 5) * r)
        }
        ctx.lineJoin = 'round'
        ctx.lineWidth = .09
        ctx.strokeStyle = '#fff9ce'
        ctx.stroke()
        ctx.lineWidth = .035
        ctx.strokeStyle = '#bd7026'
        ctx.stroke()
        ctx.fillStyle = '#ffbe2a'
        ctx.fill()
      } else if (!t.path.includes(i)) {
        ctx.fillStyle = open ? '#cc9c47' : '#93bb62'
        ctx.beginPath()
        ctx.arc(0, 0, open ? .075 : .035, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    const prev = t.path.at(-2) ?? t.end
    const px = x(t.end) + (x(prev) - x(t.end)) * moving / 160
    const py = y(t.end) + (y(prev) - y(t.end)) * moving / 160
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.beginPath()
    for (const i of t.path.slice(0, -1)) ctx.lineTo(x(i), y(i))
    ctx.lineTo(px, py)
    ctx.strokeStyle = '#cb944f'
    ctx.lineWidth = .36
    ctx.stroke()
    ctx.strokeStyle = '#f9df9d'
    ctx.lineWidth = .285
    ctx.stroke()
    ctx.fillStyle = '#c28d4d'
    for (const i of t.path.slice(0, -1)) {
      ctx.beginPath()
      ctx.arc(x(i), y(i), .053, 0, Math.PI * 2)
      ctx.fill()
    }
    const s = assets.get(pet.frame)
    ctx.save()
    ctx.translate(px, py + .4)
    ctx.fillStyle = '#714b243b'
    ctx.beginPath()
    ctx.ellipse(0, 0, .34, .075, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.scale(facing * .009, .009)
    ctx.drawImage(s.image, -s.x, -s.y)
    ctx.restore()
  }

  function point(e: PointerEvent) {
    if (!game) return
    const r = canvas.getBoundingClientRect()
    const col = Math.floor((e.clientX - r.left) / r.width * game.size)
    const row = Math.floor((e.clientY - r.top) / r.height * game.size)
    if (Math.min(col, row) >= 0 && Math.max(col, row) < game.size) move(row * game.size + col)
  }
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    drag = e.pointerId
    point(e)
  }
  canvas.onpointermove = e => { if (drag === e.pointerId) point(e) }
  canvas.onlostpointercapture = () => { drag = undefined }
  canvas.onkeydown = e => {
    if (!game) return
    const keys: Record<string, number> = { ArrowUp: -game.size, ArrowDown: game.size, ArrowLeft: -1, ArrowRight: 1 }
    if (e.key === 'Backspace') undo()
    else if (e.key in keys) move(game.end + keys[e.key])
    else return
    e.preventDefault()
  }
  button('explore').onclick = () => {
    showMap()
    panel.showModal()
  }
  button('exit-trail').onclick = () => panel.close()
  button('map-back').onclick = showMap
  button('depart').onclick = () => start(player.bestStars.length)
  button('undo').onclick = undo
  button('retry').onclick = button('again').onclick = () => { if (game) start(game.index) }
  button('next-level').onclick = () => {
    if (game && game.index + 1 < meadow.length) start(game.index + 1)
    else showMap()
  }
  function updateClue() {
    const clue = button('clue')
    const stock = player.quantity('hint')
    clue.disabled = suggested !== undefined || !!game?.home
    clue.textContent = suggested !== undefined ? '已提示' : player.freeHint(new Date()) ? '免费提示 ×1' :
      stock ? '提示 ×' + stock : '买提示 · ' + items.hint.price + '币'
  }
  window.setInterval(() => { if (panel.open && game && !finished) updateClue() }, 15000)
  button('clue').onclick = () => {
    if (!game || game.home || suggested !== undefined) return
    const result = player.useHint(game, new Date())
    if (result.status === 'blocked') {
      hint.textContent = '请先撤回几步，这次不消耗提示。'
      return
    }
    if (result.status === 'empty') {
      hintShop(() => {
        updateClue()
        if (player.quantity('hint')) hint.textContent = '提示已放入背包，点提示就能用啦！'
      })
      return
    }
    suggested = result.tile
    updateClue()
    hint.textContent = '往金色的格子走吧！'
  }
  return (dt: number) => {
    if (!panel.open) return false
    if (game && !finished) {
      pet.update(dt)
      if (moving) {
        moving = Math.max(0, moving - dt)
        if (!moving) {
          if (game.home) finish(game)
          else pet.replace('wag', Priority.User)
        }
      }
      draw(game)
    }
    return true
  }
}
