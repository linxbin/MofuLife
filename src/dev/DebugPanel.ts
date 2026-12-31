import './debug.css'
import { itemImage } from '../Bag'
import { catalog, items } from '../Player'
import { crops, varieties, cells } from '../Farm'
import { unlocks, xpGoal } from '../FamilyProfile'
import type { AssetManager } from '../AssetManager'
import type { Game } from '../Game'
import { setupDebugActions } from './DebugActions'
import { adventureLevel, applyDraft, farmLevel, resetSave, snapshot, type Session } from './DebugState'

type Options = Session & {
  storage?: Storage
  game: Game
  assets: AssetManager
  refresh(): void
  restart(): void
}

export function setupDebugPanel(options: Options) {
  const { player, game, storage } = options
  const open = document.createElement('button')
  open.id = 'debug-open'
  open.setAttribute('aria-haspopup', 'dialog')
  open.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 7h5m5 0h8M3 17h10m5 0h3"/><circle cx="10" cy="7" r="2.5"/><circle cx="16" cy="17" r="2.5"/>
    </svg>调试`
  const panel = document.createElement('dialog')
  panel.id = 'debug-panel'
  panel.setAttribute('aria-labelledby', 'debug-title')
  const pages = ['状态', '背包', '进度', '动作', '存档']
  const field = (id: string, label: string, image?: string) =>
    `<label>${image ? '<img alt="" src="' + image + '">' : ''}${label}
      <input type="number" inputmode="numeric" name="${id}" min="${id === 'level' ? 1 : 0}" required></label>`
  const toggle = (id: string, text: string) =>
    `<label><input type="checkbox" name="${id}">${text}</label>`
  panel.innerHTML = `
    <div class="debug-head"><h2 id="debug-title">调试面板</h2><button id="debug-close" aria-label="关闭调试">×</button></div>
    <nav>${pages.map(title => '<button>' + title + '</button>').join('')}</nav>
    <canvas id="debug-pet" aria-label="宠物动作" hidden></canvas>
    <div class="debug-body">
      <section>
        <div class="debug-grid">
          ${field('level', '等级')}${field('xp', '本级经验')}
          ${field('coins', '金币')}${field('bond', '亲密度')}
          ${field('satiety', '饱腹度')}${field('energy', '精力')}
          ${field('mood', '心情')}
          <label>食盆<select name="bowl"><option>空</option><option>半满</option><option>满</option></select></label>
        </div>
        <div class="debug-row"><button id="debug-hungry">饱腹 20</button><button id="debug-full">饱腹 100</button>
          <button id="debug-near">差 1 升级</button></div>
      </section>
      <section hidden>
        <div class="debug-grid debug-stock">
          ${catalog.map(id => field(id, items[id].name, itemImage(id))).join('')}
          ${varieties.map(id => field(id, crops[id].name, import.meta.env.BASE_URL + 'farm/' + id + '.png')).join('')}
        </div>
        <div class="debug-row"><button id="debug-add">各加 10</button><button id="debug-clear">全部归零</button></div>
      </section>
      <section hidden>
        <h3>农场 <span id="debug-plots"></span></h3>
        ${toggle('land', '开垦全部土地')}
        ${toggle('mature', '作物立即成熟')}
        <h3>冒险</h3>
        ${toggle('unlock', '解锁全部关卡')}
        <p id="debug-stars" hidden>未通过的前置关卡记 1 星，不发奖励。</p>
        ${toggle('challenge', '重置每日挑战')}
        ${toggle('hint', '恢复免费提示')}
      </section>
      <section id="debug-actions" hidden></section>
      <section hidden>
        <h3>重置本地存档</h3>
        <p>删除当前浏览器里的领养记录、物品和游戏进度。重置后需重新领养。</p>
        <button id="debug-reset">重置存档</button>
        <div class="debug-row" id="debug-confirm" hidden><button id="debug-keep">取消</button>
          <button id="debug-delete">确认删除</button></div>
      </section>
    </div>
    <div id="debug-level" role="status"></div>
    <div id="debug-error" role="alert"></div>
    <div class="debug-row" id="debug-footer"><button id="debug-cancel">取消</button>
      <button id="debug-apply">${storage ? '应用并保存' : '应用到本次游戏'}</button></div>`
  document.querySelector('main')!.append(open, panel)

  const el = (id: string) => panel.querySelector<HTMLElement>('#debug-' + id)!
  const input = (name: string) => panel.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
  const bowl = panel.querySelector('select')!
  const tabs = panel.querySelectorAll<HTMLButtonElement>('nav button')
  const sections = panel.querySelectorAll('section')
  const actions = setupDebugActions(panel.querySelector('canvas')!, el('actions'), options.assets)
  const savePage = pages.indexOf('存档')
  const fields = ['level', 'xp', 'coins', 'bond', 'satiety', 'energy', 'mood'] as const
  const flags = ['land', 'mature', 'unlock', 'challenge', 'hint'] as const
  let before = snapshot(options)
  let page = 0
  let discStock = ''

  function show(index: number) {
    page = index
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === index)))
    sections.forEach((section, i) => { section.hidden = i !== index })
    const playing = !el('actions').hidden
    actions(playing)
    el('footer').hidden = el('level').hidden = playing || index === savePage
    el('confirm').hidden = true
    el('reset').hidden = false
    el('error').textContent = ''
    panel.querySelector('.debug-body')!.scrollTop = 0
  }
  function minLevel() {
    return Math.max(input('land').checked ? farmLevel : 1, input('unlock').checked ? adventureLevel : 1)
  }
  function update() {
    const level = input('level').valueAsNumber
    const target = Math.max(level, minLevel())
    const disc = input('frisbee')
    const locked = target < unlocks.frisbee.level
    if (locked !== disc.disabled) {
      if (locked) discStock = disc.value
      disc.disabled = locked
      disc.value = locked ? '' : discStock
    }
    el('level').textContent = target > level ? '同时提升至 Lv.' + target : ''
    el('stars').hidden = !input('unlock').checked
    el('error').textContent = ''
  }
  tabs.forEach((tab, i) => { tab.onclick = () => show(i) })
  open.onclick = () => {
    game.pause()
    before = snapshot(options)
    input('frisbee').disabled = false
    input('frisbee').placeholder = 'Lv.' + unlocks.frisbee.level
    for (const key of fields) input(key).valueAsNumber = before[key]
    for (const key of catalog) input(key).valueAsNumber = before.bag[key]
    for (const key of varieties) input(key).valueAsNumber = before.produce[key]
    for (const key of flags) input(key).checked = false
    bowl.selectedIndex = before.bowl
    input('mature').disabled = !player.plots.some(p => p && p.ready > Date.now())
    el('plots').textContent = player.plotCount + ' / ' + cells.length + ' 块'
    show(page === savePage ? 0 : page)
    update()
    panel.showModal()
  }
  panel.oninput = update
  panel.onclose = () => {
    if (panel.open) return
    actions(false)
    if (!document.hidden) game.start()
  }
  el('close').onclick = el('cancel').onclick = () => panel.close()
  el('hungry').onclick = () => { input('satiety').value = '20'; update() }
  el('full').onclick = () => { input('satiety').value = '100'; update() }
  el('near').onclick = () => {
    input('xp').valueAsNumber = xpGoal(Math.max(input('level').valueAsNumber, minLevel())) - 1
    update()
  }
  function stock(add: boolean) {
    for (const key of [...catalog, ...varieties]) {
      const box = input(key)
      if (!box.disabled) box.valueAsNumber = add ? Number(box.value) + 10 : 0
    }
    update()
  }
  el('add').onclick = () => stock(true)
  el('clear').onclick = () => stock(false)
  el('apply').onclick = () => {
    const draft = structuredClone(before)
    for (const key of fields) draft[key] = input(key).valueAsNumber
    if (draft.level >= 1 && Number.isSafeInteger(draft.level)) draft.level = Math.max(draft.level, minLevel())
    draft.bowl = bowl.selectedIndex
    for (const key of flags) draft[key] = input(key).checked
    for (const key of catalog) if (!input(key).disabled) draft.bag[key] = input(key).valueAsNumber
    for (const key of varieties) draft.produce[key] = input(key).valueAsNumber
    const error = applyDraft(options, before, draft)
    if (error) {
      const invalid = panel.querySelector('input:invalid')
      show(invalid && sections[1].contains(invalid) ? 1 : 0)
      el('error').textContent = error
      return
    }
    options.refresh()
    panel.close()
  }
  el('reset').onclick = () => {
    el('reset').hidden = true
    el('confirm').hidden = false
    el('keep').focus()
  }
  el('keep').onclick = () => show(savePage)
  el('delete').onclick = () => {
    try {
      if (storage) resetSave(storage)
    } catch {
      el('error').textContent = '无法清除本地存档'
      return
    }
    options.restart()
  }
}
