import type { FamilyProfile } from './FamilyProfile'
import type { PetNeeds } from './PetNeeds'

const el = (id: string) => document.getElementById(id)!
const input = (id: string) => el(id) as HTMLInputElement
const pages = ['welcome', 'adoption', 'certificate', 'details', 'rename'] as const

export function setupFamily(family: FamilyProfile, needs: PetNeeds, returning: boolean,
  greet: () => void, enter: (first: boolean) => void) {
  const panel = el('family') as HTMLDialogElement
  const avatar = el('companion')
  const growth = el('growth') as HTMLProgressElement
  let ready = !!family.active
  let timer = 0

  function show(page: typeof pages[number]) {
    for (const id of pages) el(id).hidden = id !== page
    el('dismiss').hidden = !ready
    panel.classList.toggle('intro', !ready)
    if (!panel.open) panel.showModal()
    else panel.querySelector<HTMLElement>('form:not([hidden]) input, section:not([hidden]) button')?.focus()
  }

  function meter(id: string, value: number, max = 100) {
    const bar = el(id) as HTMLProgressElement
    bar.max = max
    bar.value = value
    el(id + '-value').textContent = id === 'xp' || id === 'bond' ? value + '/' + max : value + '%'
  }

  function update() {
    const pet = family.active
    if (!pet || !ready) return
    const { level, xp, goal } = family.progress
    const signal = needs.hungry ? '饿了' : needs.tired ? '困了' : ''
    if (el('signal').textContent !== signal) el('signal').textContent = signal
    if (!panel.open || el('details').hidden) return
    el('days').textContent = `柴犬 · Lv.${level} · 相伴第 ${family.days} 天`
    const feelings = needs.feelings
    const hearts = '♥'.repeat(feelings.hearts) + '♡'.repeat(5 - feelings.hearts)
    if (el('hearts').textContent !== hearts) {
      el('hearts').textContent = hearts
      el('relation').textContent = feelings.relation
    }
    el('emotion').textContent = feelings.emotion
    const nextBond = feelings.nextBond
    meter('bond', feelings.bond, nextBond?.goal ?? feelings.bond)
    if (!nextBond) el('bond-value').textContent = String(feelings.bond)
    el('bond-next').textContent = nextBond ? '到「' + nextBond.name + '」后，会' + nextBond.unlock
      : '最亲的家人了，长按我听听悄悄话。'
    meter('xp', xp, goal)
    const { remaining } = family.dailyCare
    const next = family.nextUnlock
    el('care-left').textContent = remaining ? '今日陪伴还可得 ' + remaining + ' 点经验' : '今天的陪伴经验领满啦'
    el('next-unlock').textContent = next ? 'Lv.' + next.level + ' 解锁' + next.name : '再得 ' + (goal - xp) + ' 点经验升级'
    meter('satiety', Math.round(needs.satiety))
    meter('energy', Math.round(needs.energy))
    el('tip').textContent = needs.hungry ? '肚子咕噜咕噜响，点食盆添些粮吧。'
      : needs.tired ? '想在草地上睡一会儿，醒来就有精神啦。' : feelings.subdued ? '摸摸我的头，或给我一块小零食吧。'
      : feelings.mood >= 90 ? '今天想在草地上跑个痛快！' : '摸摸头、喂食和陪玩都能积累经验。'
  }

  function refresh() {
    const name = family.active!.name
    const { level, xp, goal } = family.progress
    el('pet-name').textContent = el('full-name').textContent = name
    el('rank').textContent = 'Lv.' + level
    avatar.setAttribute('aria-label', name + '的档案，等级 ' + level)
    document.title = '和' + name + '在草地上'
    const canvas = document.querySelector('canvas')!
    canvas.setAttribute('aria-label', '柴犬' + name + '。点击互动，点击草地奔跑，点击食盆添粮')
    growth.max = goal
    growth.value = xp
    update()
  }

  function certificate() {
    const pet = family.active!
    el('record').textContent = family.owner + ' 和小柴犬「' + pet.name + '」成为了家人。'
    el('since').textContent = '相遇于 ' + pet.adopted.replaceAll('-', '.')
    el('home').textContent = ready ? '返回档案' : '一起回家'
    show('certificate')
  }

  function details() {
    show('details')
    update()
  }

  function begin(first: boolean) {
    ready = true
    panel.close()
    avatar.hidden = false
    refresh()
    enter(first)
  }

  el('welcome').onsubmit = e => {
    e.preventDefault()
    el('meet').textContent = input('owner').value.trim() + '，你好呀！'
    show('adoption')
    greet()
  }
  el('back').onclick = () => show('welcome')
  el('random').onclick = () => {
    const names = ['团子', '栗子', '年糕', '麦麦', '豆包', '阿福'].filter(n => n !== input('nickname').value)
    input('nickname').value = names[Math.floor(Math.random() * names.length)]
  }
  el('adoption').onsubmit = e => {
    e.preventDefault()
    if (!family.adopt(input('owner').value, input('nickname').value)) return
    greet()
    certificate()
  }
  el('home').onclick = () => ready ? details() : begin(true)
  avatar.onclick = details
  el('memory').onclick = certificate
  el('edit').onclick = () => {
    input('new-name').value = family.active!.name
    show('rename')
  }
  el('cancel-edit').onclick = details
  el('rename').onsubmit = e => {
    e.preventDefault()
    if (!family.rename(input('new-name').value)) return
    refresh()
    details()
  }
  el('dismiss').onclick = () => panel.close()
  panel.oncancel = e => { if (!ready) e.preventDefault() }
  panel.onclick = e => {
    if (e.target !== panel || !ready) return
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close()
  }

  if (ready) begin(false)
  else {
    if (returning) {
      el('hello').textContent = '欢迎回到小院'
      el('intro').textContent = '金币和背包都还在，给你和伙伴补上名字吧。'
      el('adopt').textContent = '确认伙伴'
    }
    show('welcome')
  }

  return {
    update,
    reward(action: 'pet' | 'meal' | 'play' | number, showGain = true) {
      const before = family.progress.level
      const next = family.nextUnlock
      const added = typeof action === 'number' ? family.addExperience(action) : family.reward(action)
      if (!added) return
      const { level, xp } = family.progress
      if (level !== before) refresh()
      else {
        growth.value = xp
        update()
      }
      const unlock = next?.level === level ? ' · 解锁' + next.name : ''
      const promotion = level > before ? 'Lv.' + level + (unlock || ' 升级啦！') : ''
      if (showGain) {
        clearTimeout(timer)
        el('gain').textContent = promotion || '经验 +' + added
        timer = window.setTimeout(() => { el('gain').textContent = '' }, unlock ? 3500 : 2200)
      }
      return promotion
    },
  }
}
