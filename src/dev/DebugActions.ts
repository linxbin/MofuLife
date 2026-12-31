import type { AssetManager } from '../AssetManager'
import { shibaFeeding } from '../Feeding'
import { Game } from '../Game'
import { PetAnimator, Priority, type Action } from '../PetAnimator'
import { PetMovement } from '../PetMovement'
import { PetRenderer } from '../PetRenderer'

const labels: Record<Action, string> = {
  idle: '待机', wag: '摇尾巴', happy: '开心', stroke: '抚摸',
  walk: '走路', run: '跑步', jump: '跳跃', play: '玩耍',
  lie: '趴下', sleep: '睡觉', rise: '起身', catch: '抱球',
  nibble: '吃零食', eat: '进食',
}

export function setupDebugActions(canvas: HTMLCanvasElement, grid: HTMLElement, assets: AssetManager) {
  // Share the loaded sprites, but leave the live pet and any pending meal or toy untouched.
  const pet = new PetMovement()
  const anim = new PetAnimator()
  const renderer = new PetRenderer(canvas, assets, anim, pet, shibaFeeding)
  const bowl = { level: 2, pouring: false, progress: 0 }
  const buttons = new Map<Action, HTMLButtonElement>()

  function select(action: Action) {
    buttons.get(anim.action)!.setAttribute('aria-pressed', 'false')
    buttons.get(action)!.setAttribute('aria-pressed', 'true')
    // An explicit second click should restart even a looping clip.
    if (anim.action === action) anim.replace('idle', Priority.Idle, 0)
    anim.replace(action, Priority.User, action === 'idle' ? 85 : 0)
  }

  function trigger(action: Action) {
    pet.stop()
    pet.facing = 1
    const { width, height } = pet.bounds
    pet.x = width / 2
    pet.y = height - 18
    if (action === 'walk' || action === 'run') {
      pet.x = 64
      pet.go({ x: width - 64, y: pet.y }, action === 'run')
    } else if (action === 'jump') {
      pet.x -= 24
      pet.hopForward()
    } else if (action === 'eat') {
      Object.assign(pet, renderer.foodApproachPoint())
    }
    select(action)
    draw(0)
  }

  function draw(dt: number) {
    anim.update(dt)
    pet.update(dt)
    if (anim.finished || ((anim.action === 'walk' || anim.action === 'run') && !pet.target)) {
      select('idle')
    }
    const toy = anim.action === 'play'
      ? { toy: 'frisbee' as const, x: pet.x + 38, y: pet.y - 2, lift: 0 } : undefined
    renderer.draw(dt, toy, anim.action === 'eat' ? bowl : undefined, anim.action === 'nibble')
  }

  for (const action of Object.keys(labels) as Action[]) {
    const button = document.createElement('button')
    button.textContent = labels[action]
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => trigger(action)
    buttons.set(action, button)
    grid.append(button)
  }

  const loop = new Game({
    requestFrame: cb => requestAnimationFrame(cb),
    cancelFrame: id => cancelAnimationFrame(id),
  }, draw, () => {})
  const resize = new ResizeObserver(([{ contentRect }]) => {
    if (!contentRect.width) return
    // The dialog scales while opening. Use its untransformed layout size.
    renderer.resize(Math.min(devicePixelRatio, 3), 0, 0, contentRect)
    trigger('idle')
    loop.start()
  })
  return (visible: boolean) => {
    canvas.hidden = !visible
    if (visible) {
      resize.observe(canvas)
    } else {
      resize.disconnect()
      loop.pause()
    }
  }
}
