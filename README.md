# Mofu Life · 柴犬团子

用 Canvas 2D 制作的竖屏电子宠物 Demo。项目不依赖游戏引擎或 UI 框架。

## 启动

运行 npm install，然后运行 npm run dev。打开 Vite 显示的本地地址即可体验。

生产构建运行 npm run build。构建产物预览运行 npm run preview。

## 互动

- 点击团子会开心地摇尾巴。拖动手指抚摸会持续回应。
- 按住团子会触发特别的反应。
- 点击草地，团子会跑到目标处坐下。途中再点可以改变方向，点在原地不会起跑。它自己散步时会慢慢走。
- 点击狗屋附近的蓝色食盆，团子会跑过去进食，饱腹度会随时间缓慢下降并保存在本地。离线消耗最多按 8 小时计算。
- 轻触睡着的团子可以唤醒它。
- 没有互动约 30 秒后，团子会趴下睡一会儿。
- 团子会在动作气泡里自言自语，文字随互动和自主行为变化。

- 饱腹度低于 25% 时，饱腹条变为橙色。团子空闲时会走到食盆旁张望，等你点击食盆喂食。提醒间隔随机为 90 至 150 秒。
- 在线基础消耗为每小时 1.5 个百分点，睡眠时减半。跑步、跳跃、玩耍每秒分别额外消耗 0.45、0.6、0.4 个百分点。

## 金币、商店和背包

新玩家有 200 金币。按设备本地日期，每天首次进入庭院可领 30 金币和 3 份普通狗粮，首日也领取。通过右上角商店点击价格购买，从背包使用。

- 普通狗粮 5 金币，恢复 30 点饱腹。直接点食盆也会使用一份，缺粮时打开商店。
- 小零食 10 金币，恢复 12 点饱腹。饱腹度达到 98 时拒食。两种食物均在 3 秒进食动画结束时扣除，中途打断不扣。
- 玩具球 80 金币，可重复使用。每天前 3 次从背包发起并完成追球各得 10 金币，中途打断不计次数。

玩家余额、背包和每日奖励记录保存在当前浏览器的 `mofu-life.player.v1`，团子的饱腹度沿用 `mofu-life.pet-needs.v1`。浏览器禁用本地存储时仅保留当前页面的进度。

## 开发时测试饱腹度

运行 `npm run dev` 并聚焦游戏页面。按 `H` 设为 20%，按 `F` 设为 100%，按 `[` 或 `]` 减少或增加 10 个百分点。数值立即写入当前浏览器的本地存档。生产构建不包含这些快捷键。

## 素材

tools/extract.py 从项目根目录的 柴犬动画精灵图集.png 提取独立透明帧和 13 件公共道具。帧图位于 public/shiba/，逐帧播放速度保存在 src/animations.json，各 PNG 的脚底锚点和原始比例保存在 public/shiba/frames.json。食盆和水盆、玩具、家具分放在 public/items/ 下的 bowls、toys、furniture 目录。目前使用食盆、骨头和玩具球。src/Feeding.ts 管理食盆位置和柴犬站位。站立进食使用 public/shiba/eat/ 下的 ready、bite、chew 三张透明 PNG，基于原图集的落地和走路姿势修绘。提取脚本保留这三张图并登记共同的脚底锚点。

背景原件保存在 art/backgrounds/bg-plate-original.webp。清理掉固定食盆和球后的场景背景位于 public/backgrounds/bg-plate.webp，构建时由 Vite 原样复制到 dist/backgrounds/。

提取脚本运行环境为 Python 3、Pillow、NumPy 和 OpenCV。普通开发和构建不需要 Python。

## 结构

- src/Game.ts 管理 requestAnimationFrame 主循环
- src/AssetManager.ts 预加载帧图和锚点
- src/PetAnimator.ts 播放动画和控制打断优先级
- src/PetMovement.ts 管理方向、边界和移动目标
- src/PetBehavior.ts 调度自主动作、休息和唤醒
- src/PetNeeds.ts 管理饱腹度和本地存档
- src/Player.ts 管理金币、商品、库存和每日奖励，src/Inventory.ts 连接商店与庭院交互
- src/PetInteraction.ts 处理鼠标、触摸和长按
- src/PetRenderer.ts 在 Canvas 上绘制角色和跳跃

npm test 运行动画、计时和自主行为测试。npm run build 会先运行 TypeScript 类型检查，再打包 Vite 项目。Game 使用轻量平台接口管理动画帧，可在适配后接入其他平台的主循环。
