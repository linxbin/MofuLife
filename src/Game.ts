export interface Platform {
  requestFrame(callback: (time: number) => void): number
  cancelFrame(id: number): void
}

export class Game {
  private last?: number
  private request?: number

  constructor(private platform: Platform, private update: (dt: number) => void, private draw: () => void) {}

  private tick = (time: number) => {
    const dt = Math.min(80, time - (this.last ?? time))
    this.last = time
    this.update(dt)
    this.draw()
    this.request = this.platform.requestFrame(this.tick)
  }

  start() {
    if (this.request === undefined) this.request = this.platform.requestFrame(this.tick)
  }

  pause() {
    if (this.request !== undefined) this.platform.cancelFrame(this.request)
    this.request = this.last = undefined
  }
}
