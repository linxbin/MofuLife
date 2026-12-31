import { PetAnimator, Priority } from '../../PetAnimator'
import { Trail } from './Trail'
import { el, button, type Mount } from '../view'

export const mount: Mount = ({ board, assets, reduce, change, finish }, chapter, index) => {
  const canvas = document.createElement('canvas')
  canvas.id = 'trail'
  canvas.width = canvas.height = 720
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '上下左右键或点亮格带柴犬回家，退格键撤回')
  board.replaceChildren(canvas)
  const ctx = canvas.getContext('2d')!
  const hint = el('trail-tip')
  const pet = new PetAnimator()
  const game = new Trail(index, chapter)
  let suggested: number | undefined
  let facing = game.end % game.size > game.size / 2 ? -1 : 1
  let moving = 0
  let drag: number | undefined
  pet.replace('wag', Priority.User)
  canvas.focus({ preventScroll: true })
  button('undo').disabled = true
  draw(game)

  function describe() {
    if (reduce.matches) draw(game)
    change()
    button('undo').disabled = game.path.length === 1
    hint.textContent = !game.home && !game.options().length ? '前面没路了，试试撤回。' : ''
  }

  function move(i: number) {
    const t = game
    if (t.home || i === t.end) return
    if (i === t.path.at(-2)) return undo()
    if (!t.step(i)) {
      hint.textContent = t.tiles[i] === '#' ? '小树挡住啦。' : '只能走相邻的亮格。'
      return
    }
    suggested = undefined
    moving = reduce.matches ? 0 : 160
    const dx = t.end - t.path[t.path.length - 2]
    if (Math.abs(dx) === 1) facing = dx
    pet.replace(moving ? 'run' : 'wag', Priority.User)
    describe()
    if (!moving && t.home) finish()
  }

  function undo() {
    if (game.home) return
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
    const keys: Record<string, number> = { ArrowUp: -game.size, ArrowDown: game.size, ArrowLeft: -1, ArrowRight: 1 }
    if (e.key === 'Backspace') undo()
    else if (e.key in keys) move(game.end + keys[e.key])
    else return
    e.preventDefault()
  }

  return {
    round: game,
    undo,
    get hinted() { return suggested !== undefined },
    get locked() { return game.home },
    showHint(tile) {
      if (typeof tile !== 'number') return
      suggested = tile
      hint.textContent = ''
      draw(game)
    },
    update(dt) {
      pet.update(dt)
      if (moving) {
        moving = Math.max(0, moving - dt)
        if (!moving) {
          if (game.home) return finish()
          pet.replace('wag', Priority.User)
        }
      }
      if (!reduce.matches || moving) draw(game)
    },
  }
}
