import type { AssetManager } from '../AssetManager'
import type { Chapter, Hint, Round } from './catalog'

export const el = (id: string) => document.getElementById(id)!
export const button = (id: string) => el(id) as HTMLButtonElement
export const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

export interface Host {
  board: HTMLElement
  assets: AssetManager
  reduce: MediaQueryList
  change: () => void
  finish: () => void
}

export interface GameView {
  round: Round
  readonly hinted: boolean
  readonly locked: boolean
  showHint(hint: Hint): void
  undo?: () => void
  update?: (dt: number) => void
}

export type Mount = (host: Host, chapter: Chapter, index: number) => GameView
