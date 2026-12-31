import { Connect } from './Connect'
import { pictures } from './pictures'
import { el, type Mount } from '../view'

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
    tile.innerHTML = '<span><img alt="" draggable="false"></span>'
    tile.setAttribute('aria-pressed', 'false')
    // A quick move to the next tile can send the click to the grid instead.
    tile.onpointerdown = event => {
      if (event.button === 0) choose(i)
    }
    tile.onclick = event => {
      // Keyboard and assistive activation have no preceding pointer press.
      if (event.detail === 0) choose(i)
    }
    tile.onanimationend = e => {
      if (e.animationName === 'pair-miss') tile.classList.remove('miss')
    }
    grid.append(tile)
    return tile
  })
  renderBoard()
  buttons[0].focus({ preventScroll: true })

  function select(i: number) {
    if (selected !== -1) buttons[selected].setAttribute('aria-pressed', 'false')
    selected = i
    if (i !== -1) buttons[i].setAttribute('aria-pressed', 'true')
  }

  function suggest(pair: number[]) {
    for (const i of suggested) buttons[i].classList.remove('suggested')
    suggested = pair
    for (const i of pair) buttons[i].classList.add('suggested')
  }

  function renderBoard(rearranged = false) {
    tally.textContent = '还剩 ' + game.remaining + ' 对'
    errors.textContent = '配错 ' + game.mistakes + ' 次'
    buttons.forEach((tile, i) => {
      const value = game.tiles[i]
      if (tile.dataset.value === String(value)) return
      tile.dataset.value = String(value)
      tile.disabled = !value
      if (!value) return
      const [path, title] = pictures[game.pictures[value - 1]]
      tile.setAttribute('aria-label', '第' + (Math.floor(i / cols) + 1) + '行第' + (i % cols + 1) + '列 ' + title)
      const image = tile.querySelector('img')!
      image.src = import.meta.env.BASE_URL + path + '.png'
      if (rearranged && !reduce.matches) {
        image.animate([{ scale: '.7' }, { scale: '1.08' }, { scale: '1' }], 190)
      }
    })
  }

  function link(path: { x: number, y: number }[]) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    line.setAttribute('viewBox', '0 0 ' + cols + ' ' + rows)
    line.setAttribute('preserveAspectRatio', 'none')
    const at = (n: number, limit: number) => Math.max(-.13, Math.min(n + .5, limit + .13))
    const points = path.map(p => at(p.x, cols) + ',' + at(p.y, rows)).join(' ')
    line.innerHTML = ('<polyline pathLength="1" points="' + points + '"/>').repeat(2)
    grid.append(line)
    const flash = line.animate([{ opacity: 1 }, { opacity: 1, offset: .52 }, { opacity: 0 }], 260)
    flash.onfinish = () => line.remove()
    tray.querySelector('img')!.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-6px)' },
      { transform: 'translateY(0)' }], 260)
  }

  function choose(i: number) {
    if (delay || !game.tiles[i]) return
    buttons[i].classList.remove('miss')
    if (selected === -1 || selected === i) {
      hint.textContent = ''
      select(selected === i ? -1 : i)
      return
    }
    const a = selected
    select(-1)
    const match = game.match(a, i)
    if (!match) {
      hint.textContent = game.tiles[a] === game.tiles[i] ? '连不上，试试从外圈绕。' : '图案不同。'
      buttons[a].classList.add('miss')
      buttons[i].classList.add('miss')
      errors.textContent = '配错 ' + game.mistakes + ' 次'
      change()
      return
    }
    suggest([])
    if (!reduce.matches) link(match.path)
    hint.textContent = match.rearranged ? '已免费重排' : ''
    delay = game.remaining || reduce.matches ? 0 : 260
    const focused = buttons[i].matches(':focus-visible')
    renderBoard(match.rearranged)
    change()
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
      select(-1)
      suggest(pair)
      hint.textContent = ''
    },
    update(dt) {
      if (delay > 0 && (delay -= dt) <= 0) finish()
    },
  }
}
