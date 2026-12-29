import type { PetBehavior } from './PetBehavior'
import type { Point } from './PetMovement'
import type { PetRenderer } from './PetRenderer'

export class PetInteraction {
  private pointer?: { id: number, x: number, y: number, moved: boolean }
  private hold?: ReturnType<typeof setTimeout>
  private lastPet = -Infinity

  constructor(private canvas: HTMLCanvasElement, private renderer: PetRenderer,
    private behavior: Pick<PetBehavior, 'interact' | 'runTo'>, private feed: () => void) {
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.cancel)
    canvas.addEventListener('contextmenu', e => e.preventDefault())
  }
  private point = (e: PointerEvent): Point => {
    const r = this.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  private down = (e: PointerEvent) => {
    const p = this.point(e)
    this.canvas.setPointerCapture(e.pointerId)
    this.pointer = { id: e.pointerId, ...p, moved: false }
    this.hold = setTimeout(() => {
      if (!this.pointer || this.pointer.id !== e.pointerId || this.pointer.moved) return
      if (this.renderer.hit(this.point(e))) {
        this.pointer.moved = true
        this.behavior.interact(true)
      }
    }, 480)
  }
  private move = (e: PointerEvent) => {
    const state = this.pointer
    if (!state || state.id !== e.pointerId) return
    const p = this.point(e)
    if (Math.hypot(p.x - state.x, p.y - state.y) > 14) {
      state.moved = true
      clearTimeout(this.hold)
      if (this.renderer.hit(p) && performance.now() - this.lastPet > 125) {
        this.behavior.interact()
        this.lastPet = performance.now()
      }
    }
  }
  private up = (e: PointerEvent) => {
    const s = this.pointer
    if (!s || s.id !== e.pointerId) return
    clearTimeout(this.hold)
    const p = this.point(e)
    if (!s.moved) {
      if (this.renderer.hitFood(p)) this.feed()
      else if (this.renderer.hit(p)) {
        this.behavior.interact()
        this.lastPet = performance.now()
      } else this.behavior.runTo(p)
    }
    this.pointer = undefined
  }
  private cancel = () => { clearTimeout(this.hold); this.pointer = undefined }
}
