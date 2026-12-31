import { key as familyKey, xpGoal, type FamilyProfile } from '../FamilyProfile'
import { SAVE_KEY, type PetNeeds } from '../PetNeeds'
import { catalog, key as playerKey, type Player } from '../Player'
import { varieties, land } from '../Farm'
import { chapters, chapterIds, games } from '../adventure/catalog'

export type Session = { family: FamilyProfile, needs: PetNeeds, player: Player }
export const farmLevel = land.at(-1)!.level
export const adventureLevel = Math.max(...Object.values(games).map(game => game.level))

export function snapshot({ family, needs, player }: Session) {
  const { level, xp } = family.progress
  return {
    level, xp, coins: player.coins, bowl: player.bowl,
    satiety: Math.round(needs.satiety), energy: Math.round(needs.energy),
    mood: Math.round(needs.feelings.mood), bond: needs.feelings.bond,
    // A locked disc may already have stock or a pending first-unlock gift.
    bag: Object.fromEntries(catalog.map(id => [id, id === 'frisbee' ? player['data'].bag.frisbee ?? 1 : player.quantity(id)])),
    produce: Object.fromEntries(varieties.map(id => [id, player.harvestCount(id)])),
    land: false, mature: false, unlock: false, challenge: false, hint: false,
  }
}

export type Draft = ReturnType<typeof snapshot>

export function validate(d: Draft) {
  if (!Number.isSafeInteger(d.level) || d.level < 1 || !Number.isSafeInteger(xpGoal(d.level))) return '请输入有效等级'
  if (!Number.isSafeInteger(d.xp) || d.xp < 0 || d.xp >= xpGoal(d.level)) return '本级经验范围 0～' + (xpGoal(d.level) - 1)
  if (![d.satiety, d.energy, d.mood].every(n => Number.isInteger(n) && n >= 0 && n <= 100)) return '饱腹度、精力和心情范围 0～100'
  if (![0, 1, 2].includes(d.bowl)) return '请选择食盆状态'
  const counts = [d.coins, d.bond, ...catalog.map(id => d.bag[id]), ...varieties.map(id => d.produce[id])]
  if (!counts.every(n => Number.isSafeInteger(n) && n >= 0)) return '请输入非负整数'
  if (d.land && d.level < farmLevel) return '全部土地需要 Lv.' + farmLevel
  if (d.unlock && d.level < adventureLevel) return '全部关卡需要 Lv.' + adventureLevel
}

export function applyDraft(session: Session, before: Draft, d: Draft, now = Date.now()) {
  const error = validate(d)
  if (error) return error
  const { family, player, needs } = session
  const pet = family.active
  if (!pet) return '请先领养伙伴'

  // Keep privileged fixture edits in the dev chunk, outside the gameplay API.
  const data = player['data']
  pet.level = d.level
  pet.xp = d.xp
  data.coins = d.coins
  data.bowl = d.bowl
  for (const id of catalog) {
    // An absent frisbee is a pending level-up gift, distinct from zero stock.
    if (d.bag[id] !== before.bag[id]) data.bag[id] = d.bag[id]
  }
  for (const id of varieties) {
    if (d.produce[id] !== before.produce[id]) data.farm.produce[id] = d.produce[id]
  }
  if (d.land) data.farm.owned.fill(true)
  if (d.mature) for (const plant of data.farm.plots) {
    if (plant && plant.ready > now) plant.ready = now
  }
  if (d.unlock) {
    const progress = data.adventures ??= {}
    for (const id of chapterIds) {
      const scores = progress[id] ??= []
      while (scores.length < chapters[id].levels.length - 1) scores.push(1)
    }
  }
  if (d.challenge || data.challenge?.stages.some(stage => !player.unlocked(stage.chapter))) delete data.challenge
  if (d.hint) delete data.hintDay

  // Preserve fractional values when an unrelated input is edited.
  if (d.satiety !== before.satiety) needs.satiety = d.satiety
  if (d.energy !== before.energy) needs.energy = d.energy
  const feelings = needs.feelings.save()
  if (d.mood !== before.mood) feelings.mood = d.mood
  feelings.bond = d.bond
  needs.feelings.restore(feelings)
  family['save']()
  player['save']()
  needs.save()
}

export function resetSave(storage: Pick<Storage, 'removeItem'>) {
  for (const key of [SAVE_KEY, playerKey, familyKey]) storage.removeItem(key)
}
