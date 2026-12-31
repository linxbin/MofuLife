import { Connect } from './Connect'
import { el, type Mount } from '../view'

const pictures = [
  ['farm/berry', '草莓'], ['farm/carrot', '胡萝卜'], ['farm/pumpkin', '南瓜'],
  ['farm/corn', '玉米'], ['items/toys/ball', '玩具球'], ['items/toys/bone', '骨头'],
  ['items/toys/teddy', '小熊'], ['items/toys/frisbee', '飞盘'], ['items/toys/rope', '绳结'],
]

export const mount: Mount = ({ board, reduce, change, finish }, chapter, index) => {
  const game = new Connect(index, Math.random, chapter)
  const cols = game.cols, rows = game.tiles.length / cols
  const hint = el('trail-tip')
  const tray = document.createElement('div')
  tray.className = 'picnic'
  tray.innerHTML = '<div class="picnic-head"><img alt="" src="' + import.meta.env.BASE_URL +
    'shiba/happy/0.png"><strong></strong><span></span></div><div class="pairs"></div>'
  const grid = tray.querySelector<HTMLElement>('.pairs')!
  const tally = tray.querySelector('strong')!
  const errors = tray.querySelector('span')!
  grid.style.setProperty('--cols', String(cols))
  grid.style.setProperty('--rows', String(rows))
  board.replaceChildren(tray)
  let selected = -1
  let suggested: number[] = []
  let delay = 0
  const buttons = game.tiles.map((_, i) => {
    const tile = document.createElement('button')
    tile.onclick = () => choose(i)
    grid.append(tile)
    return tile
  })
  render()
  buttons[0].focus({ preventScroll: true })

  function render() {
    tally.textContent = '还剩 ' + game.remaining + ' 对'
    errors.textContent = '配错 ' + game.mistakes + ' 次'
    buttons.forEach((tile, i) => {
      tile.classList.toggle('chosen', i === selected)
      tile.classList.toggle('suggested', suggested.includes(i))
      if (tile.getAttribute('aria-pressed') !== String(i === selected)) {
        tile.setAttribute('aria-pressed', String(i === selected))
      }
      const value = game.tiles[i]
      if (tile.dataset.value === String(value)) return
      tile.dataset.value = String(value)
      tile.disabled = !value
      if (!value) return
      const [path, title] = pictures[value - 1]
      tile.setAttribute('aria-label', '第' + (Math.floor(i / cols) + 1) + '行第' + (i % cols + 1) + '列 ' + title)
      tile.innerHTML = '<img alt="" src="' + import.meta.env.BASE_URL + path + '.png">'
    })
    change()
  }

  function link(path: { x: number, y: number }[]) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    line.setAttribute('viewBox', '0 0 ' + cols + ' ' + rows)
    line.setAttribute('preserveAspectRatio', 'none')
    const at = (n: number, limit: number) => Math.max(-.18, Math.min(n + .5, limit + .18))
    const points = path.map(p => at(p.x, cols) + ',' + at(p.y, rows)).join(' ')
    line.innerHTML = '<polyline points="' + points + '"/>'
    grid.append(line)
    const flash = line.animate([{ opacity: 1 }, { opacity: 1, offset: .45 }, { opacity: 0 }], 320)
    flash.onfinish = () => line.remove()
    tray.querySelector('img')!.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)' },
      { transform: 'translateY(0)' }], 260)
  }

  function choose(i: number) {
    if (delay || !game.tiles[i]) return
    if (selected === -1 || selected === i) {
      hint.textContent = ''
      selected = selected === i ? -1 : i
      render()
      return
    }
    const a = selected
    selected = -1
    const match = game.match(a, i)
    if (!match) {
      hint.textContent = game.tiles[a] === game.tiles[i] ? '连不上，试试从外圈绕。' : '图案不同。'
      if (!reduce.matches) for (const j of [a, i]) {
        buttons[j].animate([{ translate: '-3px 0' }, { translate: '3px 0' }, { translate: '0 0' }], 180)
      }
      render()
      return
    }
    suggested = []
    if (!reduce.matches) link(match.path)
    hint.textContent = match.rearranged ? '已免费重排' : ''
    delay = game.remaining || reduce.matches ? 0 : 310
    const focused = document.activeElement === buttons[i]
    render()
    if (!game.remaining && !delay) finish()
    else if (focused && game.remaining) {
      const next = buttons.slice(i + 1).find(tile => !tile.disabled) ?? buttons.find(tile => !tile.disabled)
      next?.focus({ preventScroll: true })
    }
  }

  return {
    round: game,
    get hinted() { return suggested.length > 0 },
    get locked() { return !game.remaining },
    showHint(pair) {
      if (!Array.isArray(pair)) return
      selected = -1
      suggested = pair
      hint.textContent = ''
      render()
    },
    update(dt) {
      if (delay > 0 && (delay -= dt) <= 0) finish()
    },
  }
}
