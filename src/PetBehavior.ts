import { Priority, type PetAnimator } from './PetAnimator'
import type { PetMovement, Point } from './PetMovement'
import type { PetNeeds } from './PetNeeds'

const choose = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]
const between = (min: number, max: number) => min + Math.random() * (max - min)
type Message = (text: string, kind?: 'note' | 'heart' | 'petal') => void

export class PetBehavior {
  private nextAt = 0
  private lastTouch = 0
  private lockedUntil = 0
  private sleeping = false
  private napping = false
  private wakingForTouch = false
  private arrivedAt?: number
  private feeding?: () => boolean
  private playing?: () => void
  get busy() { return !!(this.feeding || this.playing) }
  get ballTarget() {
    if (!this.playing) return
    const goal = this.pet.target ?? this.pet
    return { x: goal.x + 38 * this.pet.facing, y: goal.y - 2 }
  }
  private wagAfterMeal = false
  private seekingFood = false
  private nextHungerHint = 0
  constructor(private anim: PetAnimator, private pet: PetMovement, private needs: PetNeeds,
    private say: Message, private bowlApproach?: () => Point) { this.schedule(2100, 4900) }
  private schedule(min = 1800, max = 5500) {
    this.wagAfterMeal = false
    this.nextAt = this.anim.elapsed + between(min, max)
  }
  private sit() {
    this.anim.replace('idle', Priority.Idle, 90)
    this.schedule(3000, 6000)
  }
  private jump(priority: Priority) {
    this.pet.hopForward()
    this.anim.replace('jump', priority, 100)
  }
  private askForFood() {
    this.seekingFood = false
    this.pet.stop()
    this.pet.facing = 1
    this.anim.replace('look', Priority.Auto, 100)
    this.say(choose(['肚子咕噜咕噜的……', '风里好像有饭香，能给我盛一点吗？']))
  }

  realignMeal(point: Point) {
    if (this.seekingFood) {
      if (!this.pet.go(point)) this.askForFood()
      return
    }
    if (!this.feeding) return
    if (this.anim.action === 'eat') {
      this.pet.x = point.x
      this.pet.y = point.y
    } else if (!this.pet.go(point, true)) this.beginEating()
  }
  playBall(finish: () => void) {
    if (this.busy) return
    this.playing = finish
    this.lastTouch = this.anim.elapsed
    this.sleeping = this.napping = this.seekingFood = this.wagAfterMeal = false
    this.arrivedAt = undefined
    const { width, height } = this.pet.bounds
    const side = this.pet.x < width / 2 ? 1 : -1
    const target = { x: this.pet.x + side * 165, y: height * between(0.73, 0.87) }
    this.anim.replace(this.pet.go(target, true) ? 'run' : 'play', Priority.User, 80)
    this.say('小球滚到草丛里啦！', 'heart')
  }
  feed(point: Point, finish = () => this.needs.feed()) {
    if (this.busy) return
    this.seekingFood = false
    this.lastTouch = this.anim.elapsed
    if (this.needs.satiety >= 98) {
      this.say('我现在饱饱的，先把这份香气留一会儿吧。')
      return
    }
    this.sleeping = this.napping = false
    this.feeding = finish
    this.arrivedAt = undefined
    if (this.pet.go(point, true)) {
      this.anim.replace('run', Priority.User, 65)
      this.say('闻到香味啦，我这就来！', 'heart')
    } else this.beginEating()
  }
  private beginEating() {
    this.pet.stop()
    this.pet.facing = 1
    this.anim.replace('eat', Priority.User, 100)
    this.say('我开动啦，闻起来真香。', 'heart')
  }
  runTo(point: Point) {
    this.playing = undefined
    this.seekingFood = false
    if (this.anim.action === 'eat' || this.anim.action === 'play') this.sit()
    this.feeding = undefined
    this.lastTouch = this.anim.elapsed
    if (!this.pet.go(point, true)) {
      if (this.anim.action === 'walk' || this.anim.action === 'run' || this.anim.action === 'jump') this.sit()
      else if (this.anim.action === 'idle') this.schedule(3000, 6000)
      return
    }
    this.sleeping = this.napping = false
    this.arrivedAt = undefined
    this.anim.replace('run', Priority.User, 65)
  }
  interact(special = false) {
    this.playing = undefined
    this.seekingFood = false
    const now = this.anim.elapsed, asleep = this.sleeping
    this.lastTouch = now
    this.sleeping = this.napping = false
    this.feeding = undefined
    this.pet.stop()
    this.arrivedAt = undefined
    if (asleep) {
      this.wakingForTouch = true
      this.anim.replace('rise', Priority.Locked, 180)
      this.say('嗯……是谁把春风带来了？', 'heart')
      return
    }
    this.anim.play('happy', Priority.Locked, 95)
    this.lockedUntil = now + (special ? 1700 : 1000)
    this.say(special ? '你的手暖暖的，像晒过太阳。' : '呀，我听见啦。一起去追蝴蝶吗？', special ? 'petal' : 'heart')
    this.schedule(2300, 4800)
  }
  nap() {
    this.playing = undefined
    this.seekingFood = false
    this.lastTouch = this.anim.elapsed
    this.pet.stop()
    this.feeding = undefined
    this.napping = true
    this.anim.replace('lie', Priority.User, 160)
    this.say('草地软绵绵的……陪我眯一会儿吧。', 'note')
  }
  update() {
    const now = this.anim.elapsed
    if (this.seekingFood) {
      if (!this.needs.hungry) {
        this.seekingFood = false
        this.pet.stop()
        this.sit()
      } else if (!this.pet.target) this.askForFood()
      return
    }
    if (this.playing) {
      if (this.pet.target) return
      if (this.anim.action === 'run') this.anim.replace('play', Priority.User, 85)
      if (!this.anim.finished) return
      const finish = this.playing
      this.playing = undefined
      this.anim.replace('wag', Priority.Auto, 95)
      this.say('追到啦！再来一次好不好？', 'heart')
      finish()
      return
    }
    if (this.feeding) {
      if (this.anim.action === 'eat') {
        if (this.anim.finished) {
          const ate = this.feeding()
          this.feeding = undefined
          this.anim.replace('idle', Priority.Idle, 100)
          if (!ate) {
            this.schedule()
            this.say('吃饱啦，留着下次吧。')
            return
          }
          this.say('好香呀，谢谢你！肚子暖暖的。', 'heart')
          this.wagAfterMeal = true
        }
        return
      }
      if (this.pet.target) return
      if (this.anim.action === 'run') {
        this.beginEating()
        return
      }
      this.feeding = undefined
    }
    if (this.wagAfterMeal) {
      if (this.anim.action === 'idle' && this.anim.actionElapsed < 420) return
      this.wagAfterMeal = false
      if (this.anim.action === 'idle') {
        this.anim.replace('wag', Priority.Auto, 100)
        return
      }
    }
    if (this.anim.action === 'happy') {
      if (!this.anim.finished || now < this.lockedUntil) return
      this.anim.play('wag', Priority.User, 105)
      return
    }
    if (this.anim.action === 'wag' && this.anim.actionElapsed >= 1500) {
      if (this.anim.priority === Priority.User && Math.random() < 0.22) {
        this.jump(Priority.User)
        this.schedule(3000, 5200)
      } else this.sit()
    }
    if (this.anim.action === 'rise' && this.anim.finished) {
      this.napping = false
      if (this.wakingForTouch) {
        this.wakingForTouch = false
        this.anim.replace('happy', Priority.Locked, 100)
        this.lockedUntil = now + 1000
      } else {
        this.anim.play('idle', Priority.Auto, 130)
        this.schedule(3200, 5800)
      }
      return
    }
    if (this.anim.action === 'lie' && this.anim.finished) {
      this.anim.play('sleep', Priority.Auto, 190)
      this.sleeping = true
      this.say('呼……草地软软的，让我眯一小会儿。')
      this.schedule(5200, 10000)
      return
    }
    if (this.anim.action === 'sleep') {
      if (now >= this.nextAt) this.wake()
      return
    }
    if (this.anim.action === 'jump' && this.anim.finished) {
      this.pet.stop()
      this.anim.play('idle', Priority.Auto, 120)
      this.schedule(3100, 5600)
    }
    if ((this.anim.action === 'look' || this.anim.action === 'blink') && this.anim.finished) {
      this.anim.play('idle', Priority.Idle, 100)
      this.schedule(3700, 7100)
    }
    if (this.anim.action === 'play' && this.anim.finished) {
      this.anim.play('idle', Priority.Auto, 100)
      this.schedule(3600, 6700)
    }
    if (this.napping) return
    if (now - this.lastTouch >= 30000 && this.anim.action !== 'lie') {
      this.pet.stop()
      this.napping = true
      this.anim.replace('lie', Priority.Auto, 160)
      return
    }
    if (this.pet.target) {
      if (!this.pet.running && this.anim.action !== 'walk') this.anim.play('walk', Priority.Auto, 90)
      return
    }
    if (this.anim.action === 'walk' || this.anim.action === 'run') {
      const arrived = this.anim.action === 'run'
      this.sit()
      if (arrived) {
        this.arrivedAt = now + between(800, 1500)
        this.nextAt = this.arrivedAt
      }
      return
    }
    if (now >= this.nextAt && this.anim.action === 'idle') {
      if (!this.arrivedAt && this.needs.hungry && this.bowlApproach && now >= this.nextHungerHint) {
        this.nextHungerHint = now + between(90000, 150000)
        if (this.pet.go(this.bowlApproach())) {
          this.seekingFood = true
          this.anim.replace('walk', Priority.Auto, 90)
        } else this.askForFood()
        return
      }
      const action = this.arrivedAt && now >= this.arrivedAt
        ? choose(['look', 'wag', 'jump'] as const)
        : choose(['look', 'blink', 'wag', 'wander', 'wander', 'play', 'jump'] as const)
      this.arrivedAt = undefined
      const lines = {
        look: '那朵云，像一只在散步的小狐狸。',
        blink: '阳光暖融融的，我眯一下眼睛。',
        wag: '青草的味道，今天也很新鲜呀。',
        wander: '我们去草叶闪闪发亮的地方看看吧。',
        play: '草丛里沙沙响，会不会藏着小精灵？',
        jump: '嘿，我今天的脚步轻得像蒲公英！',
      }
      this.say(lines[action], action === 'wag' ? 'heart' : 'note')
      if (action === 'wander') {
        const { width, height } = this.pet.bounds
        this.pet.go({ x: between(width * 0.19, width * 0.81), y: between(height * 0.58, height * 0.85) })
      } else if (action === 'jump') this.jump(Priority.Auto)
      else this.anim.play(action, Priority.Auto, 110)
      this.schedule(4600, 8500)
    }
  }
  private wake() {
    this.sleeping = false
    this.lastTouch = this.anim.elapsed
    this.anim.play('rise', Priority.Auto, 220)
    this.say('听见你的声音啦，我醒了。', 'heart')
  }
}
