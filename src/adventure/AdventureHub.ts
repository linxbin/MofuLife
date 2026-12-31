import '../adventure.css'
import { items, type Player } from '../Player'
import type { AssetManager } from '../AssetManager'
import { games, chapters, gameIds, challengeBonus, type Chapter } from './catalog'
import { el, button, stars, type GameView, type Mount } from './view'
import { chapterMap } from './ChapterMap'
import { showResult } from './ResultPanel'

const lockCover = `<span class="game-lock" aria-hidden="true">
  <svg viewBox="0 0 48 52" fill="none" stroke="#80512f" stroke-width="3" stroke-linecap="round">
    <g class="shackle">
      <path d="M12 24V16a12 12 0 0 1 24 0v8" stroke-width="10"/>
      <path d="M12 24V16a12 12 0 0 1 24 0v8" stroke="#fff4ce" stroke-width="5"/>
    </g>
    <rect x="4" y="19" width="40" height="30" rx="9" fill="#f1a444"/>
    <rect x="5.5" y="20.5" width="37" height="23" rx="7.5" fill="#ffda78" stroke="none"/>
    <path d="M10 27q1-3 5-3h7" stroke="#fff4bf"/>
    <circle cx="24" cy="32" r="4" fill="#80512f" stroke="none"/>
    <path d="M24 34v5" stroke-width="4"/>
  </svg>
</span>`

function revealGame(cover: HTMLElement) {
  const lock = cover.querySelector('.game-lock')!
  lock.classList.add('opening')
  lock.addEventListener('animationend', event => {
    if (event.target === lock) lock.remove()
  })
  for (let i = 0; i < 8; i++) {
    const star = document.createElement('i')
    star.textContent = '★'
    star.setAttribute('aria-hidden', 'true')
    cover.append(star)
    const angle = i * Math.PI / 4
    const dx = Math.cos(angle) * 43
    const dy = Math.sin(angle) * 43
    star.animate([
      { transform: 'scale(.2)', opacity: 0 },
      { opacity: 1, offset: .25 },
      { transform: `translate(${dx}%, ${dy}%) rotate(100deg) scale(1.2)`, opacity: 0 },
    ], { duration: 620, delay: 510 + i % 2 * 70, easing: 'ease-out', fill: 'backwards' }).onfinish = () => star.remove()
  }
}

export function setupAdventure(player: Player, assets: AssetManager, name: () => string,
  award: (xp: number) => string | undefined, refresh: () => void, hintShop: (done: () => void) => void) {
  const panel = el('adventure') as HTMLDialogElement
  const hub = el('adventure-hub')
  const map = el('meadow')
  const puzzle = el('puzzle')
  const board = el('game-board')
  const hint = el('trail-tip')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const introduced = new Set<keyof typeof games>()
  let view: GameView | undefined
  let generation = 0
  let daily: number | undefined
  let finished = false
  let day = 0

  function screen(section: HTMLElement) {
    generation++
    view = undefined
    board.replaceChildren()
    hub.hidden = section !== hub
    map.hidden = section !== map
    puzzle.hidden = section !== puzzle
    panel.scrollTop = 0
  }

  function showHub(message = '') {
    screen(hub)
    el('adventure-title').textContent = '冒险'
    el('hub-coins').querySelector('b')!.textContent = String(player.coins)
    const plan = player.challenge(new Date())
    day = plan?.day ?? 0
    const done = plan?.done ?? 0
    el('trip-count').textContent = done + ' / 3'
    el('trip-gift').textContent = done === 3 ? '' :
      '全通另得 ' + challengeBonus.coins + ' 金币 · ' + challengeBonus.xp + ' 经验'
    el('trip-go').textContent = !plan ? '等待日期更新' : done === 3 ? '已完成 ✓' : done ? '继续挑战 ›' : '开始挑战 ›'
    button('daily-trip').disabled = !plan || done === 3
    const cards = el('game-cards')
    const { level, previousLevel } = player.openAdventureHub()
    cards.replaceChildren()
    for (const id of gameIds) {
      const game = games[id]
      const list: readonly Chapter[] = game.chapters
      const locked = !player.unlocked(list[0])
      const total = list.reduce((n, key) => n + chapters[key].levels.length, 0)
      const scores = list.flatMap(key => player.scores(key))
      const count = scores.reduce((a, b) => a + b, 0)
      const card = document.createElement('button')
      card.dataset.game = id
      const reveal = !locked && !reduce.matches && previousLevel < game.level && !scores.length
      card.classList.toggle('locked', locked)
      const status = locked ? 'Lv.' + game.level + ' 解锁' : scores.length === total ? '已通关' : '第 ' + (scores.length + 1) + ' 关'
      card.innerHTML = '<span class="game-cover">' + game.cover.map(path =>
        '<img alt="" src="' + import.meta.env.BASE_URL + path + '.png">').join('') +
        (locked || reveal ? lockCover : '') + '</span><strong>' + game.title + '</strong><span class="card-score">' + status +
        (locked ? '' : '<b>★ ' + count + '/' + total * 3 + '</b>') + '</span>'
      card.onclick = () => {
        if (locked) {
          el('hub-note').textContent = '再升 ' + (game.level - level) + ' 级就能一起去野餐啦！'
          if (!reduce.matches) card.querySelector('.game-lock svg')!.animate(
            [0, -12, 10, -6, 4, 0].map(angle => ({ rotate: angle + 'deg' })), 380)
          return
        }
        showMap(list.find(key => player.scores(key).length < chapters[key].levels.length) ?? list.at(-1)!)
      }
      cards.append(card)
      if (reveal) revealGame(card.querySelector('.game-cover')!)
    }
    el('hub-note').textContent = message
  }

  function showMap(id: Chapter) {
    if (!player.unlocked(id)) return
    screen(map)
    chapterMap(player, id, i => start(id, i), showMap)
  }

  function challenge() {
    const plan = player.challenge(new Date())
    if (!plan || plan.done === 3) return showHub()
    const { chapter, index } = plan.stages[plan.done]
    void start(chapter, index, plan.day)
  }

  async function start(id: Chapter, index: number, challengeDay?: number) {
    if (!player.canPlay(id, index, challengeDay)) return showHub('今天的挑战已更新。')
    const { levels, game } = chapters[id]
    const token = ++generation
    let mount: Mount
    try {
      mount = (await games[game].load()).mount
    } catch {
      if (token === generation && panel.open) showHub('游戏加载失败了，请再试一次。')
      return
    }
    if (!panel.open || token !== generation) return
    screen(puzzle)
    daily = challengeDay
    finished = false
    const current = daily ? player.challenge(new Date()) : undefined
    el('adventure-title').textContent = current ? '挑战 ' + (current.done + 1) + '/3 · ' + games[game].title :
      '第 ' + (index + 1) + ' 关 · ' + levels[index].name
    const destination = daily ? '冒险' : '地图'
    el('map-back-label').textContent = destination
    button('map-back').setAttribute('aria-label', '返回' + destination)
    button('map-back').onclick = () => daily ? showHub() : showMap(id)
    el('won').hidden = true
    el('trail-play').hidden = false
    el('trail-stars').hidden = false
    const known = introduced.has(game) || games[game].chapters.some(key => player.scores(key).length > 0)
    hint.textContent = known ? '' : games[game].intro
    introduced.add(game)
    button('trail-stars').onclick = () => {
      hint.textContent = hint.textContent === games[game].rule ? '' : games[game].rule
    }
    view = mount({ board, assets, reduce, change: updateClue, finish }, id, index)
    button('undo').hidden = !view.undo
    updateClue()
  }

  function finish() {
    if (!view || finished) return
    const { round } = view
    const win = player.completeAdventure(round, daily)
    if (!win) return showHub('今天的挑战已更新，和' + name() + '重新出发吧。')
    finished = true
    const { title, game, levels } = chapters[round.chapter]
    const up = award(win.xp)
    refresh()
    const last = round.index === levels.length - 1
    const next = daily ? (win.daily === 3 ? '返回冒险' : '继续挑战') : last ? '返回地图' : '下一关'
    const message = name() + games[game].victory(win.stars)
    showResult(win, title, message, up, reduce, next)
    button('next-level').onclick = () => {
      if (daily) return challenge()
      if (last) showMap(round.chapter)
      else void start(round.chapter, round.index + 1)
    }
  }

  function updateClue() {
    if (!view || finished) return
    const clue = button('clue')
    const stock = player.quantity('hint')
    clue.disabled = view.hinted || view.locked
    clue.textContent = view.hinted ? '已提示' : player.freeHint(new Date()) ? '免费提示 ×1' :
      stock ? '提示 ×' + stock : '买提示 · ' + items.hint.price + '币'
    const score = button('trail-stars')
    score.textContent = stars(view.round.stars)
    score.setAttribute('aria-label', view.round.stars + ' 星，查看评分规则')
  }
  button('clue').onclick = () => {
    if (!view || finished || view.locked || view.hinted) return
    const result = player.useHint(view.round, new Date(), daily)
    if (result.status === 'blocked') {
      if (daily && player.challenge(new Date())?.day !== daily) return showHub('今天的挑战已更新。')
      hint.textContent = '先撤回几步，提示未扣除。'
    } else if (result.status === 'empty') {
      hintShop(updateClue)
    } else {
      view.showHint(result.tile)
      updateClue()
    }
  }

  button('explore').onclick = () => { showHub(); panel.showModal() }
  button('exit-trail').onclick = () => panel.close()
  panel.onclose = () => {
    if (panel.open) return
    generation++
    view = undefined
    board.replaceChildren()
  }
  button('hub-back').onclick = () => showHub()
  button('daily-trip').onclick = challenge
  button('undo').onclick = () => view?.undo?.()
  button('retry').onclick = button('again').onclick = () => {
    if (view) void start(view.round.chapter, view.round.index, daily)
  }
  window.setInterval(() => {
    if (!panel.open) return
    if (!hub.hidden && (player.challenge(new Date())?.day ?? 0) !== day) showHub()
    else updateClue()
  }, 15000)
  return (dt: number) => {
    if (!panel.open) return false
    if (!finished) view?.update?.(dt)
    return true
  }
}
