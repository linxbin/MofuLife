import { crops, varieties } from '../../Farm'

export const pictures: Record<string, [path: string, title: string]> = {
  ...Object.fromEntries(varieties.map(id => [id, ['farm/' + id, crops[id].name]])),
  'tomato-plant': ['farm/tomato-plant', '番茄植株'],
  ball: ['items/toys/ball', '玩具球'],
  bone: ['items/toys/bone', '骨头'],
  teddy: ['items/toys/teddy', '小熊'],
  frisbee: ['items/toys/frisbee', '飞盘'],
  rope: ['items/toys/rope', '绳结'],
}
