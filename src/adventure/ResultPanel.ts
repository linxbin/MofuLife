import { el, button } from './view'
import type { reward } from './catalog'

export function showResult(win: ReturnType<typeof reward>, title: string, message: string,
  up: string | undefined, reduce: MediaQueryList, next: string) {
  el('trail-play').hidden = true
  el('trail-stars').hidden = true
  el('victory').textContent = win.daily === 3 ? '今日挑战完成！' : win.chapter ? title + '通关！' :
    win.stars === 3 ? '三星通关！' : '闯关成功！'
  el('victory-name').textContent = message
  el('medals').setAttribute('aria-label', '获得 ' + win.stars + ' 颗星')
  el('medals').querySelectorAll('svg').forEach((star, i) => star.classList.toggle('lit', i < win.stars))
  el('bonus').textContent = win.daily ? (win.daily === 3 ? '含全程奖励' : '') :
    [win.first && '首通', win.perfect && '首次三星', win.chapter && '章节奖励'].filter(Boolean).join(' · ')
  el('gold-gain').textContent = '+' + win.coins
  el('xp-gain').textContent = '+' + win.xp
  el('level-gain').textContent = up || ''
  el('won').hidden = false
  el('shower').replaceChildren()
  if (!reduce.matches) {
    for (let i = 0; i < 24; i++) {
      const piece = document.createElement('i')
      piece.style.background = ['#ffb538','#ed7654','#a6c55c','#75c2b6'][i % 4]
      el('shower').append(piece)
      const dx = (i % 2 ? 1 : -1) * (35 + Math.random() * 120)
      const rise = 65 + Math.random() * 85
      const flight = piece.animate([
        { transform: 'translate(0,0) scale(.25)', opacity: 0 },
        { transform: `translate(${dx * .7}px,-${rise}px) rotate(170deg)`, opacity: 1, offset: .38 },
        { transform: `translate(${dx}px,105px) rotate(550deg)`, opacity: 0 },
      ], { delay: Math.random() * 160, duration: 1050 + Math.random() * 360 })
      flight.onfinish = () => piece.remove()
    }
  }
  button('again').hidden = !!win.daily
  button('next-level').textContent = next
  button('next-level').focus({ preventScroll: true })
}
