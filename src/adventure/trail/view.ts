import { PetAnimator, Priority } from '../../PetAnimator'
import { Trail } from './Trail'
import { el, button, type Mount } from '../view'

export const mount: Mount = ({ board, assets, reduce, change, finish }, chapter, index) => {
  const canvas = document.createElement('canvas')
  canvas.id = 'trail'
  canvas.width = canvas.height = 720
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '点亮格直走或滑动转弯，方向键逐格走，退格键撤回')
  board.replaceChildren(canvas)
  const ctx = canvas.getContext('2d')!
  const hint = el('trail-tip')
  const pet = new PetAnimator()
  const game = new Trail(index, chapter)
  let suggested: number | undefined
  let facing = game.end % game.size > game.size / 2 ? -1 : 1
  // The input path can change while the dog is still running along the last segment.
  let track = game.path.slice()
  let position = 0
  let sharedEnd = 0
  let drag: number | undefined
  let lastCell = -1
  pet.replace('wag', Priority.User)
  canvas.focus({ preventScroll: true })
  button('undo').disabled = true
  draw(game)

  function describe() {
    suggested = undefined
    sharedEnd = 0
    while (sharedEnd + 1 < track.length && track[sharedEnd + 1] === game.path[sharedEnd + 1]) sharedEnd++
    change()
    button('undo').disabled = game.home || game.path.length === 1
    hint.textContent = !game.home && !game.options().length ? '前面没路了，试试撤回。' : ''
    advance(0)
  }

  function advance(dt: number) {
    const end = game.path.length - 1
    // Return to the shared corner first if the player changed direction mid-step.
    const corner = Math.min(position, sharedEnd)
    const back = position - corner
    const remaining = back + (end - corner)
    const distance = reduce.matches ? remaining : dt * Math.max(1 / 125, remaining / 265)
    if (distance < back) {
      position -= distance
    } else {
      if (track.length !== sharedEnd + 1 || sharedEnd !== end) track = game.path.slice()
      sharedEnd = end
      position = distance >= remaining ? end : corner + (distance - back)
    }
    const arrived = position === sharedEnd && sharedEnd === end
    const reversing = position > sharedEnd
    const from = reversing ? Math.ceil(position) : Math.floor(position)
    const dx = arrived ? track[end] - track[end - 1] : track[from + (reversing ? -1 : 1)] - track[from]
    if (Math.abs(dx) === 1) facing = dx
    pet.replace(arrived ? 'wag' : 'run', Priority.User)
    draw(game)
    if (arrived && game.home) finish()
  }

  function move(i: number, sliding = false) {
    if (game.home || i === game.end) return
    if (game.moveTo(i)) describe()
    else if (!sliding) hint.textContent = game.tiles[i] === '#' ? '小树挡住啦。' : '沿亮格直走，转弯再点一次。'
  }

  function undo() {
    if (game.home) return
    game.undo()
    describe()
  }

  function draw(t: Trail) {
    const n = t.size
    const unit = canvas.width / n
    const x = (i: number) => i % n + .5
    const y = (i: number) => Math.floor(i / n) + .5
    ctx.setTransform(unit, 0, 0, unit, 0, 0)
    ctx.clearRect(0, 0, n, n)
    const choices = t.options(n)
    const reached = Math.floor(position)
    const walked = track.slice(0, reached + 1)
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
      } else if (t.tiles[i] === '*' && !walked.includes(i)) {
        ctx.translate(0, reduce.matches ? 0 : Math.sin(pet.elapsed / 300) * .035)
        ctx.beginPath()
        for (let j = 0; j < 10; j++) {
          const r = j % 2 ? .16 : .31
          ctx.lineTo(Math.sin(j * Math.PI / 5) * r, -Math.cos(j * Math.PI / 5) * r)
        }
        ctx.closePath()
        ctx.lineJoin = 'round'
        ctx.lineWidth = .09
        ctx.strokeStyle = '#fff9ce'
        ctx.stroke()
        ctx.lineWidth = .035
        ctx.strokeStyle = '#bd7026'
        ctx.stroke()
        ctx.fillStyle = '#ffbe2a'
        ctx.fill()
      } else if (!walked.includes(i)) {
        const queued = t.path.includes(i)
        ctx.fillStyle = queued ? '#ba7732' : open ? '#cc9c47' : '#93bb62'
        ctx.beginPath()
        ctx.arc(0, 0, queued ? .115 : open ? .075 : .035, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
    const prev = track[reached], next = track[reached + 1] ?? prev
    const px = x(prev) + (x(next) - x(prev)) * (position - reached)
    const py = y(prev) + (y(next) - y(prev)) * (position - reached)
    ctx.lineJoin = ctx.lineCap = 'round'
    ctx.beginPath()
    for (const i of walked) ctx.lineTo(x(i), y(i))
    ctx.lineTo(px, py)
    ctx.strokeStyle = '#cb944f'
    ctx.lineWidth = .36
    ctx.stroke()
    ctx.strokeStyle = '#f9df9d'
    ctx.lineWidth = .285
    ctx.stroke()
    ctx.fillStyle = '#c28d4d'
    for (const i of walked) {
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
    if (Math.min(col, row) < 0 || Math.max(col, row) >= game.size) return
    const i = row * game.size + col
    if (lastCell === i) return
    move(i, lastCell !== -1)
    lastCell = i
  }
  // Keep a fast stroke from swallowing the next tap as a browser fling.
  canvas.addEventListener('touchmove', e => {
    if (e.cancelable) e.preventDefault()
  }, { passive: false })
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    drag = e.pointerId
    lastCell = -1
    point(e)
  }
  canvas.onpointermove = e => {
    if (drag !== e.pointerId) return
    for (const sample of e.getCoalescedEvents?.() ?? []) point(sample)
    point(e)
  }
  canvas.onpointerup = e => { if (drag === e.pointerId) point(e) }
  canvas.onlostpointercapture = e => { if (drag === e.pointerId) drag = undefined }
  canvas.onkeydown = e => {
    const keys: Record<string, number> = { ArrowUp: -game.size, ArrowDown: game.size, ArrowLeft: -1, ArrowRight: 1 }
    if (e.key === 'Backspace') undo()
    else if (e.key in keys) {
      const i = game.end + keys[e.key]
      if (game.tiles[i] && game.adjacent(game.end, i)) move(i)
    } else return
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
      if (pet.action === 'run') advance(dt)
      else if (!reduce.matches) draw(game)
    },
  }
}
