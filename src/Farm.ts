export const crops = {
  carrot: { name: '胡萝卜', level: 2, cost: 2, minutes: 10, price: 4, xp: 1 },
  corn: { name: '玉米', level: 5, cost: 6, minutes: 60, price: 13, xp: 2 },
  pumpkin: { name: '南瓜', level: 8, cost: 10, minutes: 180, price: 25, xp: 3 },
  berry: { name: '草莓', level: 10, cost: 15, minutes: 360, price: 40, xp: 5 },
}
export type Crop = keyof typeof crops
export const varieties = Object.keys(crops) as Crop[]
export const land = [
  { level: 2, cost: 0, size: 4 },
  { level: 4, cost: 40, size: 9 },
  { level: 7, cost: 80, size: 16 },
  { level: 10, cost: 120, size: 25 },
]
// Append a row and column per expansion so existing crops keep their coordinates.
export const cells = Array.from({ length: land.at(-1)!.size }, (_, i) => {
  const edge = Math.floor(Math.sqrt(i))
  const offset = i - edge * edge
  return offset < edge ? [edge, offset] : [offset - edge, edge]
})
export type Plant = { id: Crop, ready: number }
export type Farm = { version: 2, plots: (Plant | null)[], produce: Partial<Record<Crop, number>> }

type SavedFarm = {
  plots: ({ id: Crop | 'potato', ready: number } | null)[]
  produce: Partial<Record<Crop | 'potato', number>>
}

export function restoreFarm(saved?: SavedFarm): Farm {
  const size = land.find(tier => tier.size === saved?.plots?.length)?.size ?? land[0].size
  const farm: Farm = { version: 2, plots: Array(size).fill(null), produce: {} }
  if (Array.isArray(saved?.plots)) {
    saved.plots.slice(0, size).forEach((plant, i) => {
      if (!plant || !Number.isSafeInteger(plant.ready) || plant.ready <= 0) return
      const id = plant.id === 'potato' ? 'carrot' : plant.id
      if (varieties.includes(id)) farm.plots[i] = { id, ready: plant.ready }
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
