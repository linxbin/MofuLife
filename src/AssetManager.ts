import { foodBowl } from './Feeding'
import { frameNames } from './PetAnimator'

type Anchor = { x: number, y: number, scale: number }
export type Sprite = Anchor & { image: HTMLImageElement, alpha: Uint8ClampedArray }

export class AssetManager {
  private sprites = new Map<string, Sprite>()

  async load() {
    const base = import.meta.env.BASE_URL + 'shiba/'
    const response = await fetch(base + 'frames.json')
    if (!response.ok) throw new Error('无法加载帧配置')
    const anchors: Record<string, Anchor> = await response.json()
    await Promise.all([
      this.loadSprite('heart', base + 'effects/heart.png'),
      ...['tree', 'doghouse'].map(id => this.loadSprite(id, import.meta.env.BASE_URL + 'items/furniture/' + id + '.png')),
      this.loadSprite(foodBowl.sprite, import.meta.env.BASE_URL + foodBowl.sprite + '.png', undefined, foodBowl.width),
      this.loadSprite('items/toys/ball', import.meta.env.BASE_URL + 'items/toys/ball.png', undefined, 27),
      this.loadSprite('items/toys/frisbee', import.meta.env.BASE_URL + 'items/toys/frisbee.png', undefined, 35),
      ...['-empty', '-half'].map(suffix => this.loadSprite(foodBowl.sprite + suffix,
        import.meta.env.BASE_URL + foodBowl.sprite + suffix + '.png', undefined, foodBowl.width)),
      this.loadSprite('items/toys/bone', import.meta.env.BASE_URL + 'items/toys/bone.png', undefined, 27),
      ...frameNames.map(name => {
        if (!anchors[name]) throw new Error('缺少锚点 ' + name)
        return this.loadSprite(name, base + name + '.png', anchors[name])
      }),
    ])
  }

  private async loadSprite(name: string, url: string, anchor?: Anchor, width?: number) {
    const image = new Image()
    image.src = url
    await image.decode()
    const mask = document.createElement('canvas')
    mask.width = image.width
    mask.height = image.height
    const ctx = mask.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    const alpha = ctx.getImageData(0, 0, image.width, image.height).data.filter((_, i) => i % 4 === 3)
    const origin = anchor ?? { x: image.width / 2, y: image.height, scale: (width ?? image.width) / image.width }
    this.sprites.set(name, { ...origin, image, alpha })
  }

  get(name: string) { return this.sprites.get(name)! }
}
