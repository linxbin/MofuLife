import type { FoodStation } from './Feeding'
import type { Wish } from './Player'
import type { Reunion } from './PetFeelings'
import { Priority, type PetAnimator } from './PetAnimator'
import type { PetMovement, Point } from './PetMovement'
import type { PetNeeds } from './PetNeeds'

const choose = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)]
const between = (min: number, max: number) => min + Math.random() * (max - min)
type Message = (text: string, kind?: 'note' | 'heart' | 'petal') => void

export class PetBehavior {
  private greeting?: Reunion
  private nextInvitation = 0
  private nextAt = 0
  private lastTouch = 0
  private lockedUntil = 0
  private sleeping = false
  private napping = false
  private wakingForTouch = false
  private arrivedAt?: number
  private feeding?: () => boolean
  private bowlBites = 0
  private bitesTaken = 0
  private snack = false
  private nextMeal = 0
  private pourTick = 0
  get handFeeding() { return !!this.feeding && this.snack }
  get resting() { return this.napping || this.sleeping }
  get eating() { return this.anim.action === 'eat' || this.anim.action === 'nibble' }
  private playing?: { toy: 'ball' | 'frisbee', finish: () => void, distance: number }
  get busy() { return !!(this.feeding || this.playing || this.station?.pouring) }
  get toyTarget() {
    // The catch pose already includes the ball between the paws.
    if (!this.playing || this.anim.action === 'catch') return
    const goal = this.pet.target ?? this.pet
    const { toy, distance } = this.playing
    const left = Math.hypot(goal.x - this.pet.x, goal.y - this.pet.y)
    const t = distance ? 1 - Math.min(1, left / distance) : 1
    // Let the disc glide ahead of the dog and settle near its paws.
    const lead = toy === 'frisbee' ? 1 - (1 - t) ** 2 : 1
    return {
      toy, x: this.pet.x + 38 * this.pet.facing + (goal.x - this.pet.x) * lead,
      y: this.pet.y - 2 + (goal.y - this.pet.y) * lead,
      lift: toy === 'frisbee' ? 32 * (1 - t) + 44 * Math.sin(t * Math.PI) : 0,
    }
  }
  private wagAfterMeal = false
  private seekingFood = false
  private nextHungerHint = 0
  constructor(private anim: PetAnimator, private pet: PetMovement, private needs: PetNeeds,
    private say: Message, private bowlApproach?: () => Point, private onPet?: () => void,
    private station?: FoodStation) { this.schedule(2100, 4900) }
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
    this.sit()
    this.say(choose(['肚子咕噜咕噜的……', '风里好像有饭香，能给我盛一点吗？']))
  }

  realignMeal(point: Point) {
    if (this.seekingFood) {
      if (!this.pet.go(point)) this.askForFood()
      return
    }
    if (!this.feeding || this.snack) return
    if (this.eating) {
      this.pet.x = point.x
      this.pet.y = point.y
    } else if (!this.pet.go(point, this.pet.running)) this.beginEating()
  }
  reunite(kind: Reunion, owner: string, hour?: number) {
    this.playing = this.feeding = undefined
    this.seekingFood = this.sleeping = this.napping = this.wakingForTouch = false
    this.arrivedAt = undefined
    this.greeting = undefined
    this.pet.stop()
    this.lastTouch = this.anim.elapsed
    this.schedule(3500, 5200)
    const close = this.needs.feelings.hearts === 5
    const lines = {
      idle: '咦，是你呀！',
      wag: close ? '你回家啦！老地方，给你留了个位置。' : '我听见你的脚步声啦！',
      run: '你回来啦！我一听脚步声就知道是你。',
      jump: '终于等到你了！看我跳得多高！',
      cuddle: '好想你呀，快摸摸我的头吧。',
    }
    const greeting = hour === undefined || kind === 'jump' || kind === 'cuddle' ? lines[kind]
      : hour < 5 ? '夜深啦，靠着我歇一会儿吧。'
      : hour < 11 ? '早呀！我给你留了一块有阳光的草地。'
      : hour < 18 ? '你好呀，一起去草地上走走吧！' : '晚上好，今天过得怎么样？'
    this.say(owner + '，' + greeting, 'heart')
    if (kind === 'idle' || kind === 'wag') {
      this.anim.replace(kind, Priority.Auto, 110)
      return
    }
    this.greeting = kind
    const { width, height } = this.pet.bounds
    const goal = { x: width / 2, y: height * .88 }
    if (this.pet.go(goal, true)) this.anim.replace('run', Priority.Auto, 90)
    else this.finishGreeting()
  }

  private finishGreeting() {
    const kind = this.greeting
    this.greeting = undefined
    if (kind === 'jump') this.jump(Priority.Auto)
    else if (kind === 'cuddle') {
      this.anim.replace('happy', Priority.Locked, 90)
      this.lockedUntil = this.anim.elapsed + 1100
    } else this.welcome()
  }

  get available() {
    return !this.busy && !this.greeting && !this.pet.target && !this.seekingFood &&
      !this.napping && !this.sleeping && !this.arrivedAt && this.anim.action === 'idle' &&
      this.anim.actionElapsed >= 600 && !this.needs.hungry && !this.needs.tired
  }

  invite(action: Wish) {
    if (!this.available) return false
    const close = this.needs.feelings.hearts >= 3
    const words = {
      pet: close ? '我把脑袋送过来啦，帮我挠挠耳朵吧。' : '摸摸头好不好？我会坐得乖乖的。',
      meal: '闻到香味啦，想和你一起吃点东西。',
      play: '爪子都准备好啦！陪我追一回玩具吧？',
      harvest: '去农场看看吧，我来帮你提篮子！',
      trail: '今天想去草地探险，你带路好不好？',
    }
    const { width, height } = this.pet.bounds
    const run = close && action === 'pet'
    const point = action === 'meal' && this.bowlApproach ? this.bowlApproach() : { x: width / 2, y: height * .87 }
    if (this.pet.go(point, run)) this.anim.replace(run ? 'run' : 'walk', Priority.Auto, 95)
    else this.anim.replace('wag', Priority.Auto, 100)
    this.say(words[action], 'heart')
    this.nextInvitation = this.anim.elapsed + 90000
    this.schedule(4200, 6800)
    return true
  }

  found(text: string) {
    if (!this.available) return
    this.jump(Priority.Auto)
    this.say(text, 'petal')
    this.schedule(4200, 6600)
  }

  welcome() {
    this.greeting = undefined
    this.sleeping = this.napping = this.wakingForTouch = this.seekingFood = false
    this.arrivedAt = undefined
    this.pet.stop()
    this.lastTouch = this.anim.elapsed
    this.anim.replace('wag', Priority.Auto, 100)
    this.schedule()
  }
  celebrateHarvest() {
    if (this.busy || this.sleeping || this.napping || this.pet.target || this.anim.priority >= Priority.User) return
    this.welcome()
    if (!this.needs.tired) {
      this.jump(Priority.Auto)
      this.say(choose(['收好啦，篮子里香喷喷的！', '今天也大丰收啦！']), 'heart')
    }
  }
  visitPlot(point: Point) {
    if (this.sleeping || this.napping || this.busy || this.needs.tired || this.anim.action !== 'idle') return
    if (this.pet.go(point)) this.anim.replace('walk', Priority.Auto, 95)
  }
  playWith(toy: 'ball' | 'frisbee', finish: () => void) {
    if (this.busy) return
    this.greeting = undefined
    this.lastTouch = this.anim.elapsed
    this.sleeping = this.napping = this.seekingFood = this.wagAfterMeal = false
    this.arrivedAt = undefined
    const { width, height } = this.pet.bounds
    const side = this.pet.x < width / 2 ? 1 : -1
    const target = this.pet.limit({ x: this.pet.x + side * 165, y: height * between(0.73, 0.87) })
    this.playing = { toy, finish, distance: Math.hypot(target.x - this.pet.x, target.y - this.pet.y) }
    this.anim.replace(this.pet.go(target, true) ? 'run' : toy === 'ball' ? 'catch' : 'play', Priority.User, 80)
    this.say(toy === 'ball' ? '小球滚到草丛里啦！' : '飞起来啦！看我追上它！', 'heart')
  }
  startPour() {
    if (this.busy || !this.station?.startPour()) return false
    this.pourTick = this.anim.elapsed
    this.seekingFood = this.sleeping = this.napping = this.wakingForTouch = false
    this.greeting = this.arrivedAt = undefined
    this.pet.stop()
    this.lastTouch = this.anim.elapsed
    const point = this.bowlApproach?.()
    if (point) this.pet.facing = point.x < this.pet.x ? -1 : 1
    this.sit()
    return true
  }

  offerSnack() {
    if (!this.station || this.busy) return
    if (this.needs.satiety >= 98) {
      this.say('吃得饱饱的，留着下次吧。')
      return
    }
    this.greeting = this.arrivedAt = undefined
    this.seekingFood = this.sleeping = this.napping = this.wakingForTouch = false
    this.pet.stop()
    this.lastTouch = this.anim.elapsed
    this.snack = true
    this.bowlBites = 0
    this.feeding = () => this.station!.snack()
    this.anim.replace('nibble', Priority.User, 90)
    this.say('手心里藏了什么？好香呀！', 'heart')
  }

  private eatFromBowl() {
    if (!this.bowlApproach || !this.station?.bites) return
    const bites = this.station.bites
    this.feed(this.bowlApproach(), () => this.bitesTaken > 0, bites)
  }

  feed(point: Point, finish = () => this.needs.feed(), bites = 0) {
    if (this.busy) return
    this.seekingFood = false
    this.lastTouch = this.anim.elapsed
    if (this.needs.satiety >= 98) {
      this.say('我现在饱饱的，先把这份香气留一会儿吧。')
      return
    }
    this.sleeping = this.napping = false
    this.greeting = undefined
    this.feeding = finish
    this.snack = false
    this.bowlBites = bites
    this.bitesTaken = 0
    this.arrivedAt = undefined
    const run = !bites || this.needs.satiety <= 40
    if (this.pet.go(point, run)) {
      this.anim.replace(run ? 'run' : 'walk', Priority.User, 65)
      this.say(run ? '闻到香味啦，我这就来！' : '去尝尝刚才的香味吧。', 'heart')
    } else this.beginEating()
  }
  private beginEating() {
    this.pet.stop()
    this.pet.facing = 1
    this.anim.replace(this.bowlBites === 1 ? 'nibble' : 'eat', Priority.User, 100)
    this.say('我开动啦，闻起来真香。', 'heart')
  }
  runTo(point: Point) {
    this.greeting = undefined
    this.playing = undefined
    this.seekingFood = false
    if (this.eating || this.anim.action === 'play' || this.anim.action === 'catch') this.sit()
    this.feeding = undefined
    this.nextMeal = this.anim.elapsed + 10000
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
  // Movement within one stroke sustains the pose without counting more care actions.
  continueStroke() {
    if (this.anim.action !== 'stroke') {
      // Resume after a pause, but never pull the dog out of a new activity.
      if (this.busy || this.pet.target || this.resting ||
          !['wag', 'idle'].includes(this.anim.action)) return
      this.anim.replace('stroke', Priority.Locked, 90)
    }
    this.lastTouch = this.anim.elapsed
    this.lockedUntil = this.anim.elapsed + 780
  }

  interact(gesture: 'tap' | 'stroke' | 'hold' = 'tap') {
    this.greeting = undefined
    this.playing = undefined
    this.seekingFood = false
    this.nextMeal = this.anim.elapsed + 10000
    this.needs.care('pet')
    this.onPet?.()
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
    this.wakingForTouch = false
    const feelings = this.needs.feelings
    if (gesture === 'hold' || gesture === 'stroke' || feelings.subdued) {
      this.anim.replace('stroke', Priority.Locked, 90)
      this.lockedUntil = now + (gesture === 'hold' ? 1700 : 780)
      const message = feelings.subdued ? '嗯……这样好多了。'
        : gesture === 'hold' ? feelings.hearts === 5 ? '你一抱我，我就知道到家啦。' : '你的手暖暖的。'
        : '嗯，就是这里。'
      this.say(message, 'heart')
    } else {
      this.anim.replace('happy', Priority.Locked, 95)
      this.lockedUntil = now + 1000
      this.say(feelings.hearts >= 4 ? '我就知道是你。' : '呀，我听见啦。一起去追蝴蝶吗？', 'heart')
    }
    this.schedule(2300, 4800)
  }
  nap() {
    if (this.busy || this.resting) return
    this.greeting = undefined
    this.seekingFood = this.wakingForTouch = false
    this.arrivedAt = undefined
    this.lastTouch = this.anim.elapsed
    this.pet.stop()
    this.napping = true
    this.anim.replace('lie', Priority.User, 160)
    this.say('草地软绵绵的……陪我眯一会儿吧。', 'note')
  }
  update() {
    const now = this.anim.elapsed
    const feelings = this.needs.feelings
    if (this.station?.pouring) {
      if (this.station.update(this.anim.elapsed - this.pourTick)) {
        if (this.anim.action === 'idle') {
          this.anim.replace('wag', Priority.Auto, 75)
          this.say(this.station.bites ? '听见狗粮落下的声音啦！' : '先留在这里，饿了再来吃。', 'heart')
          this.nextMeal = now + 500
        }
      }
      this.pourTick = now
      return
    }
    if (this.greeting) {
      if (!this.pet.target) this.finishGreeting()
      return
    }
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
      if (this.anim.action === 'run') this.anim.replace(this.playing.toy === 'ball' ? 'catch' : 'play', Priority.User, 85)
      if (!this.anim.finished) return
      const { finish } = this.playing
      this.playing = undefined
      this.anim.replace('wag', Priority.Auto, 95)
      this.say('追到啦！再来一次好不好？', 'heart')
      this.needs.care('play')
      finish()
      return
    }
    if (this.feeding) {
      if (this.eating) {
        // Each bite is committed when the muzzle comes up to chew.
        if (this.bitesTaken < this.bowlBites && this.anim.frameIndex >= 2 + this.bitesTaken * 2) {
          if (this.station?.bite(!this.bitesTaken)) this.bitesTaken++
          else this.bowlBites = this.bitesTaken
        }
        if (this.anim.finished) {
          const ate = this.feeding()
          this.nextMeal = now + 12000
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
      if (this.anim.action === 'run' || this.anim.action === 'walk') {
        this.beginEating()
        return
      }
      this.feeding = undefined
    }
    if (this.station?.bites && this.bowlApproach && now >= this.nextMeal && !this.napping && !this.pet.target
      && (this.anim.action === 'idle' || this.anim.action === 'wag' && this.anim.priority === Priority.Auto)) {
      this.eatFromBowl()
      return
    }
    if (this.wagAfterMeal) {
      if (this.anim.action === 'idle' && this.anim.actionElapsed < 420) return
      this.wagAfterMeal = false
      if (this.anim.action === 'idle') {
        this.anim.replace('wag', Priority.Auto, 100)
        return
      }
    }
    if (this.anim.action === 'stroke') {
      if (now < this.lockedUntil) return
      this.sit()
      return
    }
    if (this.anim.action === 'happy') {
      if (!this.anim.finished || now < this.lockedUntil) return
      this.anim.play('wag', Priority.User, 105)
      return
    }
    if (this.anim.action === 'wag' && this.anim.actionElapsed >= 1500) {
      if (this.anim.priority === Priority.User && !this.needs.tired && !feelings.subdued && Math.random() < 0.22) {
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
      this.say(feelings.hearts >= 4 ? '靠着你睡，连风声都轻了。' : '呼……草地软软的，让我眯一小会儿。')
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
    if (this.anim.action === 'play' && this.anim.finished) {
      this.anim.play('idle', Priority.Auto, 100)
      this.schedule(3600, 6700)
    }
    if (this.napping) return
    if (now - this.lastTouch >= (this.needs.tired ? 5000 : feelings.subdued ? 15000 : 30000) && this.anim.action !== 'lie') {
      if (this.needs.tired) this.say('哈啊……眼皮快合上啦。')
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
      if (!this.arrivedAt && !this.station?.level && this.needs.hungry && this.bowlApproach && now >= this.nextHungerHint) {
        this.nextHungerHint = now + between(90000, 150000)
        if (this.pet.go(this.bowlApproach())) {
          this.seekingFood = true
          this.anim.replace('walk', Priority.Auto, 90)
        } else this.askForFood()
        return
      }
      if (!this.arrivedAt && !this.needs.tired && !this.needs.hungry && now >= this.nextInvitation
          && (feelings.hearts >= 3 || feelings.subdued)) {
        this.nextInvitation = now + between(65000, 110000)
        const cuddle = feelings.subdued || Math.random() < .5
        if (!feelings.subdued) this.anim.replace(cuddle ? 'wag' : 'play', Priority.Auto, 100)
        this.say(cuddle ? '可以摸摸我的头吗？' : '来追我呀，看看谁先跑到树荫下！', 'heart')
        this.schedule(4200, 6800)
        return
      }
      // Leave quiet moments between activities, especially after reaching a destination.
      if (this.arrivedAt || this.needs.tired || feelings.subdued) {
        this.arrivedAt = undefined
        this.schedule(3700, 7100)
        return
      }
      const action = feelings.mood >= 90 ? choose(['wag', 'play', 'jump', 'jump', 'dash', 'wander'] as const)
        : feelings.mood < 70 ? choose(['idle', 'idle', 'wander', 'wag'] as const)
        : choose(['idle', 'idle', 'wag', 'wander', 'wander', 'play', 'jump'] as const)
      if (action === 'idle') {
        this.schedule(3700, 7100)
        return
      }
      const lines = {
        wag: '青草的味道，今天也很新鲜呀。',
        dash: '风来了！我去追一小段！',
        wander: '我们去草叶闪闪发亮的地方看看吧。',
        play: '草丛里沙沙响，会不会藏着小精灵？',
        jump: '嘿，我今天的脚步轻得像蒲公英！',
      }
      this.say(lines[action], action === 'wag' ? 'heart' : 'note')
      if (action === 'wander' || action === 'dash') {
        const { width, height } = this.pet.bounds
        const running = action === 'dash'
        const x = running ? width * (this.pet.x < width / 2 ? .77 : .23) : between(width * .19, width * .81)
        if (this.pet.go({ x, y: between(height * .58, height * .85) }, running)) {
          this.anim.replace(running ? 'run' : 'walk', Priority.Auto, 90)
        }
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
