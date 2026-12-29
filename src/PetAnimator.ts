import clips from './animations.json'

export type Action = keyof typeof clips
export const enum Priority { Idle, Auto, User, Locked }
export const frameNames = [...new Set(Object.values(clips).flatMap(clip => clip.frames))]

export class PetAnimator {
  action: Action = 'idle'
  priority = Priority.Idle
  elapsed = 0
  actionElapsed = 0
  finished = false
  private index = 0
  private frameTime = 0
  previous?: string
  private fadeMs = 0
  get frameIndex() { return this.index }
  get frame() { return clips[this.action].frames[this.index] }
  get blend() { return this.fadeMs ? Math.min(1, this.frameTime / this.fadeMs) : 1 }

  play(action: Action, priority: Priority, fadeMs = 85) {
    if (priority < this.priority && !this.finished) return false
    return this.replace(action, priority, fadeMs)
  }

  // Explicit user commands and the end of a loop release the previous priority.
  replace(action: Action, priority: Priority, fadeMs = 85) {
    if (action === this.action && !this.finished) {
      this.priority = priority
      return true
    }
    this.previous = this.frame
    this.action = action
    this.priority = priority
    this.index = this.actionElapsed = this.frameTime = 0
    this.finished = false
    this.fadeMs = Math.min(fadeMs, clips[action].ms[0])
    return true
  }

  update(dt: number) {
    this.elapsed += dt
    this.actionElapsed += dt
    if (this.finished) return
    const clip = clips[this.action]
    this.frameTime += dt
    while (this.frameTime >= clip.ms[this.index]) {
      if (!clip.loop && this.index === clip.frames.length - 1) {
        this.finished = true
        return
      }
      this.previous = this.frame
      this.frameTime -= clip.ms[this.index]
      this.index = (this.index + 1) % clip.frames.length
      this.fadeMs = this.action === 'sleep' ? 270 : Math.min(55, clip.ms[this.index] * 0.22)
    }
  }
}
