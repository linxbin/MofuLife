import type { PetBehavior } from './PetBehavior'
import type { Point } from './PetMovement'
import type { PetRenderer } from './PetRenderer'

export class PetInteraction {
  private pointer?: Point & { id: number, mode: 'pending' | 'drag' | 'stroke' | 'hold' }
  private hold?: ReturnType<typeof setTimeout>

  constructor(private canvas: HTMLCanvasElement, private renderer: PetRenderer,
    private behavior: Pick<PetBehavior, 'interact' | 'continueStroke' | 'runTo'>, private feed: () => void) {
    canvas.addEventListener('pointerdown', this.down)
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.cancel)
    canvas.addEventListener('lostpointercapture', this.cancel)
    canvas.addEventListener('contextmenu', e => e.preventDefault())
  }
  private point = (e: PointerEvent): Point => {
    const r = this.canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  private down = (e: PointerEvent) => {
    if (!e.isPrimary || e.button !== 0 || this.pointer) return
    const p = this.point(e)
    this.canvas.setPointerCapture(e.pointerId)
    this.pointer = { id: e.pointerId, ...p, mode: 'pending' }
    if (!this.renderer.hit(p)) return
    this.hold = setTimeout(() => {
      if (this.pointer?.id === e.pointerId && this.pointer.mode === 'pending' && this.renderer.hit(p)) {
        this.pointer.mode = 'hold'
        this.behavior.interact('hold')
      }
    }, 480)
  }
  private move = (e: PointerEvent) => {
    const state = this.pointer
    if (!state || state.id !== e.pointerId || state.mode === 'hold') return
    const p = this.point(e)
    if (state.mode === 'pending') {
      if (Math.hypot(p.x - state.x, p.y - state.y) < 10) return
      state.mode = 'drag'
      clearTimeout(this.hold)
    }
    // Keep following the hand as the dog's head sinks into the stroke.
    if (!this.renderer.hit(p, state.mode === 'stroke' ? 22 : 4)) return
    if (state.mode === 'stroke') this.behavior.continueStroke()
    else {
      state.mode = 'stroke'
      this.behavior.interact('stroke')
    }
  }
  private up = (e: PointerEvent) => {
    const s = this.pointer
    if (!s || s.id !== e.pointerId) return
    clearTimeout(this.hold)
    const p = this.point(e)
    if (s.mode === 'pending') {
      if (this.renderer.hitFood(p)) this.feed()
      else if (this.renderer.hit(p)) this.behavior.interact()
      else this.behavior.runTo(p)
    }
    this.pointer = undefined
  }
  private cancel = (e: PointerEvent) => {
    if (this.pointer?.id !== e.pointerId) return
    clearTimeout(this.hold)
    this.pointer = undefined
  }
}
