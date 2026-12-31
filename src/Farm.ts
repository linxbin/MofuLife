export const crops = {
  carrot: { name: '胡萝卜', level: 2, cost: 2, minutes: 10, price: 4, xp: 1 },
  tomato: { name: '番茄', level: 3, cost: 4, minutes: 20, price: 7, xp: 1 },
  wheat: { name: '小麦', level: 4, cost: 5, minutes: 30, price: 10, xp: 2 },
  corn: { name: '玉米', level: 5, cost: 6, minutes: 60, price: 13, xp: 2 },
  cabbage: { name: '卷心菜', level: 6, cost: 7, minutes: 90, price: 17, xp: 2 },
  eggplant: { name: '茄子', level: 7, cost: 8, minutes: 120, price: 20, xp: 3 },
  pumpkin: { name: '南瓜', level: 8, cost: 10, minutes: 180, price: 25, xp: 3 },
  berry: { name: '草莓', level: 10, cost: 15, minutes: 360, price: 40, xp: 5 },
  blueberry: { name: '蓝莓', level: 12, cost: 18, minutes: 480, price: 50, xp: 6 },
  sunflower: { name: '向日葵', level: 15, cost: 22, minutes: 720, price: 67, xp: 8 },
}
export type Crop = keyof typeof crops
export const varieties = Object.keys(crops) as Crop[]
// Only crops with a separate field sprite differ from their inventory icon.
export const ripeSprites: Partial<Record<Crop, string>> = { tomato: 'tomato-plant', corn: 'maize' }
export const land = [
  { level: 2, cost: 0, size: 4 },
  { level: 3, cost: 10, size: 6 },
  { level: 4, cost: 15, size: 9 },
  { level: 5, cost: 20, size: 12 },
  { level: 6, cost: 25, size: 16 },
  { level: 8, cost: 30, size: 20 },
  { level: 10, cost: 40, size: 25 },
]

// Keep the old square ordering for saves. Map its first two rows and columns
// to the middle of the field so the starter plots are contiguous.
const axis = [1, 2, 3, 0, 4]
export const cells = Array.from({ length: axis.length ** 2 }, (_, i) => {
  const edge = Math.floor(Math.sqrt(i))
  const offset = i - edge * edge
  return offset < edge ? [axis[edge], axis[offset]] : [axis[offset - edge], axis[edge]]
})
const neighbors = cells.map(([x, y]) => cells.flatMap(([a, b], i) =>
  Math.abs(a - x) + Math.abs(b - y) === 1 ? [i] : []))

export function adjacent(index: number, owned: readonly boolean[]) {
  return neighbors[index]?.some(i => owned[i]) ?? false
}

export type Plant = { id: Crop, ready: number }
export type Farm = { version: 3, owned: boolean[], plots: (Plant | null)[], produce: Partial<Record<Crop, number>> }

type SavedFarm = {
  version?: number
  owned?: boolean[]
  plots: ({ id: Crop | 'potato', ready: number } | null)[]
  produce: Partial<Record<Crop | 'potato', number>>
}

export function restoreFarm(saved?: SavedFarm): Farm {
  const oldSize = saved?.plots?.length ?? 0
  const legacy = saved?.version !== 3 && [4, 9, 16, 25].includes(oldSize) ? oldSize : 0
  const owned = cells.map((_, i) => i < land[0].size || i < legacy ||
    (saved?.version === 3 && saved.owned?.[i] === true))
  const farm: Farm = { version: 3, owned, plots: Array(cells.length).fill(null), produce: {} }
  if (Array.isArray(saved?.plots)) {
    saved.plots.slice(0, cells.length).forEach((plant, i) => {
      if (!plant || !Number.isSafeInteger(plant.ready) || plant.ready <= 0) return
      const id = plant.id === 'potato' ? 'carrot' : plant.id
      if (owned[i] && varieties.includes(id)) farm.plots[i] = { id, ready: plant.ready }
    })
  }
  for (const id of varieties) {
    const n = saved?.produce?.[id]
    if (n && Number.isSafeInteger(n) && n > 0) farm.produce[id] = n
  }
  return farm
}

// Preserve the former sale value while keeping planted crops harvestable for XP.
export function retiredCropCredit(saved: SavedFarm | undefined, restored: Farm) {
  const stored = saved?.produce?.potato ?? 0
  let credit = Number.isSafeInteger(stored) && stored > 0 ? stored * 8 : 0
  restored.plots.forEach((plant, i) => {
    if (plant && saved?.plots[i]?.id === 'potato') credit += 8 - crops.carrot.price
  })
  return credit
}
