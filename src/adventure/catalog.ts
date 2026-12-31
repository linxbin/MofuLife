import meadow from './trail/levels.json'
import picnic from './connect/levels.json'

export const games = {
  trail: {
    title: '回家之路', level: 1, chapters: ['meadow'],
    cover: ['items/furniture/tree', 'items/furniture/doghouse', 'shiba/run/2'],
    intro: '点亮格带我回家，每格只走一次。',
    rule: '到家得 1 星，每捡一颗再加 1 星。',
    victory: (stars: number) => stars === 3 ? '把星星都带回家啦！' : '顺利到家啦！',
    load: () => import('./trail/view'),
  },
  connect: {
    title: '野餐连连看', level: 5, chapters: ['picnic'],
    cover: ['farm/basket', 'farm/berry', 'farm/carrot'],
    intro: '连相同图案，可走外圈，最多拐两次。',
    rule: '配错 0～2 次得三星，3～5 次得两星。',
    victory: () => '把野餐篮整理好啦！',
    load: () => import('./connect/view'),
  },
} as const

export const chapters = {
  meadow: { game: 'trail', title: '阳光草地', levels: meadow },
  picnic: { game: 'connect', title: '微风野餐会', levels: picnic },
} as const

export type Chapter = keyof typeof chapters
export const gameIds = Object.keys(games) as (keyof typeof games)[]
export const chapterIds = Object.keys(chapters) as Chapter[]
export type Stage = { chapter: Chapter, index: number }
export type Hint = number | [number, number]
export interface Round extends Stage {
  readonly stars: number
  hint(): Hint | undefined
  finish(): number | undefined
}

export type Progress = Partial<Record<Chapter, number[]>>
export type Challenge = { day: number, stages: Stage[], done: number }

export function restoreProgress(saved: Progress | undefined, legacy?: number[]) {
  const progress: Progress = {}
  for (const id of chapterIds) {
    const scores = saved?.[id] ?? (id === 'meadow' ? legacy : undefined)
    if (Array.isArray(scores) && scores.length <= chapters[id].levels.length &&
        scores.every(n => Number.isInteger(n) && n >= 1 && n <= 3)) progress[id] = scores
  }
  return progress
}

export function validChallenge(plan: Challenge) {
  return Number.isSafeInteger(plan.day) && plan.day > 0 && Number.isInteger(plan.done) &&
    plan.done >= 0 && plan.done <= 3 && Array.isArray(plan.stages) && plan.stages.length === 3 &&
    plan.stages.every(s => s && Object.hasOwn(chapters, s.chapter) && Number.isInteger(s.index) &&
      s.index >= 0 && s.index < chapters[s.chapter].levels.length)
}

// Take one puzzle from each difficulty band. Keep today's route stable across level-ups.
export function createChallenge(day: number, available: Chapter[], random: () => number): Challenge {
  const start = Math.floor(random() * available.length)
  const stages = [0, 1, 2].map(i => {
    const chapter = available[(start + i) % available.length]
    const n = chapters[chapter].levels.length
    const from = Math.floor(i * n / 3)
    const index = from + Math.floor(random() * (Math.floor((i + 1) * n / 3) - from))
    return { chapter, index }
  })
  return { day, stages, done: 0 }
}

export const challengeBonus = { coins: 20, xp: 3 }

export function reward(stars: number, best: number, last: boolean, daily?: number) {
  const first = daily === undefined && best === 0
  const perfect = daily === undefined && stars === 3 && best < 3
  const chapter = first && last
  const bonus = daily === 3
  const coins = (first ? 10 : 3) + (perfect ? 5 : 0) + (chapter ? 30 : 0) + (bonus ? challengeBonus.coins : 0)
  const xp = (first ? 2 : 1) + Number(perfect) + (chapter ? 5 : 0) + (bonus ? challengeBonus.xp : 0)
  return { stars, coins, xp, first, perfect, chapter, daily }
}
