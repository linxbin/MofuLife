import { games, chapters, type Chapter } from './catalog'
import { el, button, stars } from './view'
import type { Player } from '../Player'

const stops = [[47,321],[142,308],[250,290],[256,218],[151,221],[52,200],[56,131],[159,136],[255,100],[163,45]]

export function chapterMap(player: Player, id: Chapter, start: (i: number) => void, select: (id: Chapter) => void) {
  const { game, title, levels } = chapters[id]
  const list: readonly Chapter[] = games[game].chapters
  const position = list.indexOf(id)
  const scores = player.scores(id)
  const full = scores.length === levels.length
  el('adventure-title').textContent = title
  const label = el('chapter-title')
  label.textContent = '第 ' + (position + 1) + ' 章'
  if (list.length > 1) {
    const picker = document.createElement('select')
    picker.setAttribute('aria-label', '切换章节')
    list.forEach((key, i) => {
      const option = new Option('第 ' + (i + 1) + ' 章', key)
      option.selected = id === key
      option.disabled = !player.unlocked(key)
      picker.add(option)
    })
    picker.onchange = () => select(list[picker.selectedIndex])
    label.replaceChildren(picker)
  }
  el('map-tally').textContent = '★ ' + scores.reduce((n, score) => n + score, 0) + ' / ' + levels.length * 3
  const map = el('landmarks')
  map.dataset.game = game
  map.querySelectorAll('button').forEach(pin => pin.remove())
  levels.forEach(({ name }, i) => {
    const pin = document.createElement('button')
    pin.style.left = stops[i][0] / 310 * 100 + '%'
    pin.style.top = stops[i][1] / 362 * 100 + '%'
    pin.title = name
    pin.onclick = () => start(i)
    pin.disabled = i > scores.length
    pin.classList.toggle('here', i === scores.length)
    pin.innerHTML = String(i + 1) + (scores[i] ? '<small>' + stars(scores[i]) + '</small>' : '')
    pin.setAttribute('aria-label', '第' + (i + 1) + '关 ' + name +
      (pin.disabled ? ' 未解锁' : scores[i] ? ' 已得' + scores[i] + '星' : ' 可挑战'))
    map.append(pin)
  })
  const depart = button('depart')
  depart.hidden = full
  depart.textContent = full ? '' : '出发 · ' + levels[scores.length].name
  depart.onclick = () => start(scores.length)
}
