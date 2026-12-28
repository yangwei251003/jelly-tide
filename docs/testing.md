# 孤岛求生 2.0.0 测试记录

> 旧版归档。下文的测试数据和图片固定在 2.0.0，在线游戏与手册随正式版更新。查看 [3.0 变化](v3-notes.md)和[新版测试](testing-v3.md)。

[直接游玩](https://yangwei251003.github.io/jelly-tide/) · [浏览器用例](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/browser-results.json) · [实际截图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/README.md) · [十九岛图册](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/atlas/README.md) · [调研对照](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/research-v2.md)

测试环境为 Windows 11、AMD Ryzen 5 7530U 与集成 Radeon 显卡，Node.js 24.15.0 和 npm 11.12.1。依赖版本见[锁文件](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/package-lock.json)。使用独立浏览器配置和专用 Android 虚拟设备，不接触玩家现存数据。

## 本轮验收

|关心的问题|本次观察|证据|
|---|---|---|
|新档能否通关|桌面、竖屏触控模拟各从零走完两种结局，覆盖全部 18 座外岛。版本间计时受路线和机器影响。|[桌面逐岛表](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/journeys.md) · [触控航程图](https://yangwei251003.github.io/jelly-tide/guide/#trips)|
|创造是否受生存档限制|空档和部分解锁两组都能首次进入 19/19 岛。生存进度独立，创造档可单独回读。|[选岛脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/archipelago.spec.ts) · [跨浏览器换档](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/transfer.json)|
|塑形能否保留|11 项笔刷逐一撤销、重做、保存再读取。30、60、120 Hz 按压仿真收敛后保留高度均为 2.542。|[回弹曲线](https://yangwei251003.github.io/jelly-tide/guide/#contact) · [编辑截图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/README.md)|
|手机运行情况|触摸视口、Android 模拟器测过。局部操作可见长帧。没有实体手机、原生 iOS Safari 或持续发热实测。|[Android 帧间隔](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/samples.json) · [横竖屏](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/rotation.json)|
|测试怎么统计|62 项 Vitest，29 项常规 Playwright，另有 2 次竖屏通关。网络、截图、迁移、切岛和性能为专项检查，单列结果。|[用例与时长](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/browser-results.json) · [竖屏记录](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/phone/results.json)|

下文主要记录本地工程与发布构建的检查。浏览器用独立测试数据。自动脚本能读取任务答案和目标位置，通关耗时不代表初次游玩的时长。

## 复现

```sh
npm ci
npx playwright install chromium firefox webkit
npm run lint
npm test -- --maxWorkers 2 --reporter=verbose
npm run build
npm run portable
npm run physics
npm run e2e -- --reporter=list,json
npm run verify:release
npm run verify:touch
npm run verify:network
npm run verify:transfer
npm run verify:stamps
npm run verify:cycle
npm run verify:insets
npm run verify:adaptive
npm run verify:distance
npm run verify:startup
npm run verify:placements
npm run verify:trails
npm run verify:march
npm run verify:returns
npm run verify:relay
npm run atlas
npm run icons
npm run measure:brush
npm run measure
npm run guide
npm run verify:guide
```

- Playwright 单工作进程、无自动重试。`TIDE_SHOTS=1` 保存开发版实拍，`PLAYWRIGHT_JSON_OUTPUT_NAME` 可指定 JSON 文件。开发版 `/?qa` 才提供只读观察工具。部分异常、边界和迁移用例以明确构造的存档开始。完整远航用例使用独立新档。为隔离长时间运行的测试，允许在相同源码的测试副本中更换 Vite 端口。
- `verify:release` 与 `verify:touch` 默认打开生产构建。`TIDE_PAGE` 指向公网站点时改测远端。`TIDE_ENGINE` 选择 chromium、webkit，桌面还可测 firefox。`verify:guide` 默认用 Chromium，`TIDE_ENGINE=webkit` 另查桌面和触控，`TIDE_ENGINE=firefox` 另查桌面。使用硬件加速时关闭 `SOFTWARE_GL`。录制截图和两轮性能采样分开运行。
- `verify:transfer` 与 `verify:stamps` 同时需要 Chromium 和 WebKit。两者安装位置不同可用 `TIDE_WEBKIT_BIN` 指向 Playwright 提供的 WebKit 可执行文件。`verify:stamps` 默认检查首次内容、最终数量和图像判重。设置 `TIDE_STAMP_REFERENCE=docs/stamps-before.json` 可额外校验同一台电脑、同一浏览器版本的 PNG 编码，跨设备的图形栅格化和编码可能不同。
- `TIDE_RESULT` 指定性能输出 JSON，`TIDE_CYCLE` 指定连续跨岛数据。`npm run atlas` 和 `npm run icons` 更新图册与图标检查页。全流程依赖 WebGL 2 和支持触摸模拟的浏览器。

## 逻辑与实际游玩

- Biome 和 TypeScript 检查通过。Vitest 的 14 个文件共 62 项通过，含两条完整生存逻辑模拟。一次并行高负载运行有一条弹性用例耗时 5.529 秒，触发默认 5 秒超时。保持原用例和时限，单独复测弹性组 8 项均通过（该项 1.936 秒）。随后完整 58 项通过（该项 2.027 秒）。增加窄礁往返、触点射线和场景附着测试后，本轮 62 项全部通过，耗时 22.05 秒（该项 1.294 秒）。
- [模拟跑线](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/routes.test.ts)中造船种子 842719，第 7 天 236 次行动，呼救种子 472046，第 6 天 225 次行动。这里的行动计数由模拟脚本定义，与浏览器的点击次数不同。

- 本轮完整 Chromium 回归于 2026-12-26 20:10:22 UTC 开始，持续 32.44 分钟。Playwright 1.66.1 共 29 项全部通过，无跳过或重试。运行副本与工程的 95 份源码、资源、浏览器用例、HTML 和 TypeScript 配置逐件比对通过，依赖版本一致。测试服务使用专属端口 5236。详见[逐条用例、耗时和状态](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/browser-results.json)。
- 循环覆盖走动、采集、制斧、烹饪、建床、休息和多次刷新。先接受攻击后反击，测试闪避、脱战、存档限制和冷却。另经历战败与救援，验证周目纪念和原存档。
- 营地试拉潮团时读取释放前、回弹越过平衡点及末帧的位移，依次约为 −0.62717、0.09121、0.00025。此处测的是潮团，地形的受压与新高度保留另测。

- [全流程浏览器脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/voyage.spec.ts)从两个未继承的新档出发。在界面选择中画质与减少动态效果，按正常游戏速度运行。只读探针用于定位材料、了解当前任务和验证世界状态。移动、调查、装备、战斗、制作、睡眠和交付均通过页面按钮、键盘或地图执行。没有改档、瞬移或直接发放物资。
- 修船线包含 5 座探路岛、5 座远航岛及 2 座支线。信标线包含 5 座探路岛、5 座呼救岛及余下的 1 座支线。每座外岛完成调查并找到可选手记，离开前检查本岛探索 100%。两次分别完成 12 和 11 座外岛，扣除重复走过的 5 站，合计覆盖 18 座。
- 上一版和当前版的材料需求、外岛、读图路径和测试取舍不同。以下时长来自按测试脚本自动操作的耗时，受机器负载影响。游戏天数计算还包含睡眠、旅行和制作。不据此推算一般玩家首通耗时。

|版本与路线|种子|游戏时刻|进入交战|昏迷|生命|自动操作分钟|
|---|---:|---|---:|---:|---:|---:|
|[首版帆船](https://github.com/yangwei251003/jelly-tide/blob/v1.0.0/docs/testing.md)|842719|第 4 天 09:55|4|0|100|约 4.0|
|[本版帆船](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/16-boat.png)|842719|第 7 天 12:20|38|0|100|约 13.4|
|[首版信标](https://github.com/yangwei251003/jelly-tide/blob/v1.0.0/docs/testing.md)|472046|第 3 天 07:03|7|0|44|约 4.4|
|[本版信标](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/18-signal.png)|472046|第 6 天 15:40|35|0|100|约 13.4|

[逐岛出发与完成记录](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/journeys.md)包含每段出发及结束时的时间、生命、疲劳和箭数。自动化能读到任务的正确答案和目标位置。两次通关均检查仅收录对应结局、可见周目传承选项、选择继续后仍能探索。

较早的一次呼救尝试在洞窟附近触发昏迷，未达到脚本要求的零昏迷。复查发现远航会耗尽石箭与武器耐久，后续测试在修桥及最后登顶前补给、修弓。没有调低敌人强度。零昏迷是本次通关测试的额外条件，正常游戏允许昏迷后继续。

另用 `npm run verify:returns` [重新打开结局档](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-returns.mjs)。该测试把两份逻辑模拟档通过游戏的 JSON 导入界面载入打包版。首次刷新后分别出现[帆船结局](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/loaded-boat.png)与[信标结局](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/loaded-signal.png)。点击继续生活，再刷新，均可回到游戏。导出后逐一比对种子、已收录结局、到访顺序、各岛调查和找到的记录，均与相应模拟档一致。两份分别到过 13 和 12 座岛，计入泊舟岛。

### 另跑两次竖屏通关

[触屏操作脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/phone-pilot.ts) · [每段航程、输入计数和结果](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/phone/results.json) · [首站](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/phone/31-first-isle.png) · [洞窟](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/phone/17-cave.png)

在同一台电脑的 Chromium 161 上用 393 × 681、DPR 2.75 的触摸模拟重走上面的两条路线。开始时选用中画质和减少动态效果，使用表单控件填写种子。出发前均制作藤编背架，负重上限从 44 增至 68。航程记录中生命、疲劳和负重均四舍五入为整数。之后用页面触控操作，原本的桌面快捷键改由游戏内按钮触发，通过地图内的目标列表、直接点图或虚拟摇杆移动。战斗、补给、制作与解锁都沿用正常规则。脚本会将滚动列表中的目标移入视口，未验证玩家自己寻找每个菜单项的耗时。单独统计可信的 pointerdown 和 keydown 事件。触屏总数包含地图、摇杆、攻击和其它触点。点图一列只计算直接点在地形图上的次数，从列表选目的地也可自动寻路。

|路线|外岛|触屏总数|点图|摇杆按下|攻击键|交战|结局时刻|生命|脚本分钟|
|---|---:|---:|---:|---:|---:|---:|---|---:|---:|
|帆船|12|1283|1|43|106|38|第 7 天 13:35|100|14.9|
|信标|11|1285|9|48|112|47|第 6 天 16:47|72|14.8|

两次的非触屏指针按下和键盘按下均为 0。每段完成主任务和可选手记后检查探索达到 100%。两次均没有触发救援，结局后能看到继承选项、返回并继续。这两次使用同一份关卡脚本的另一套输入方式，与上面 29 项常规回归分开计数。

|手机视口的修船结局|手机视口的信标结局|
|---|---|
|![潮退时启航](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/phone/16-boat.png)|![星光有回音](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/phone/18-signal.png)|

在项目目录下用 PowerShell 执行以下命令可只重跑竖屏通关。保留截图时同时设置 `TIDE_SHOTS` 为 1。

```powershell
$env:TIDE_PHONE = "1"
try { npx playwright test voyage.spec.ts --reporter=list }
finally { Remove-Item Env:TIDE_PHONE }
```

### 送火与送电失败后能否继续

[竖屏脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-relay.mjs) · [运行数据](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/results.json) · [返回上一站的地图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/8-redirect.png) · [黑沙缆场收到奖励](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/14-success.png)

两次通关都在时限内抵达。另用 `npm run verify:relay` 检查故意超时。测试从两份构造的生存中途档开始，敌人已击退，背包清空，距接力截止仅余 10 个游戏分钟。两份均通过存档校验。用静态发布包的导入按钮进入，正常走时，之后只操作触屏。确认任务提示改变，保存并刷新，计时过期状态保持，点击最后一站看不到可用的交付按钮。点任务、地图、前往目标，检查上一站可免费补充。重试到达后调查，保存并导出，核对步数恰好加一、倒计时清除和物品数量。

|岛屿与视口|过期|免费重启|到达时剩余|结果|
|---|---|---|---:|---|
|赤松炭谷 · 320 × 568|[回上一站](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/8-expired.png)|[55 分钟](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/8-refill.png)|[40 分钟](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/8-arrived.png)|2 → 3。仍为空背包，接下来要封装焦油。|
|黑沙缆场 · 390 × 844|[余电耗尽](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/14-rejected.png)|[64 分钟](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/14-restarted.png)|[39 分钟](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/relay/14-arrived.png)|3 → 4。获得遗迹碎片、星晶各两份，解锁静默天台。|

图片记录当时状态。行走路线和输入时间会改变实测余量。

## 物理、捏造与触摸

[拖动时间轴看回弹](https://yangwei251003.github.io/jelly-tide/guide/#contact) · [按压与回弹曲线](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/physics/contact.svg) · [三档逐帧样本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/physics/contact.csv) · [物理断言](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/elastic.test.ts) · [浏览器触摸事件模拟](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/field.spec.ts)

![按住后改变基础高度，短时位移在释放后衰减](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/physics/contact.svg)

`npm run physics` 直接调用游戏的 Editor、ElasticBed 和物体落点计算。种子 834，笔刷半径 2.75、强度 45%、压力 0.75，按住 1.2 秒，继续采样至 3.2 秒。单位为场景坐标，负数表示局部压陷。“尾段”指松手 1 秒后的最大绝对弹性位移。

|输入步频|单步最大抬高|最深压陷|回弹峰值|尾段|最终抬高|
|---|---:|---:|---:|---:|---:|
|30 Hz|0.087|−0.40774|0.09969|0.00116|2.542|
|60 Hz|0.044|−0.40943|0.09969|0.00116|2.542|
|120 Hz|0.022|−0.40966|0.10028|0.00116|2.542|

- 采样点的物体底部位置与地表高度加弹性位移相符，误差小于 0.00001。松手后基础高度不变，最后一帧弹性位移为 0。按压按经过时间累积，保留小数余量，短按仅结算一次。
- 单次横跨 48 个单位，检查路径上 81 列连续格点。另做 100 轮正反拖动，夹入 245 毫秒长帧和减少动态效果的情况。静置后高度仍是编辑结果，速度和瞬时位移全部归零。保留末 80 笔。另测斜桥旋转、缩放、抬岸和角色足底接触。详细范围见[桥面与异常恢复](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/recovery.test.ts)。
- 390 × 844 视口用 Chromium 的触摸模拟测试长按、快速滑动、双指缩放、取消手势。抬高、降低、平滑、整平、绘制、推土、开渠、筑堤、梯田、拓印、还原逐一写入、撤销和重做，每次核对完整高度、地表和海面数据。拓印首触只取样。旋转为横屏后保存，刷新回读 11 笔。六种扩展的独立作用另见[工具说明](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/content.md)和单测。
- 曾在连续拓印后测到手指按下、抬起正常，后续浏览器点击事件偶发缺失。修复为释放时命中同一按键才激活，滤掉重复点击。加入主动拦掉原生点击的测试，同时检查手势取消、滑出按钮及延迟重复执行。修复后四次独立重跑均通过。
- 求生者、潮团与地形分别建模。镜头重叠、高中低三档、昼夜过渡和雨夜请看[截图页](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/README.md)。这些结果覆盖有限样本，不能保证任意极端搭建或所有采样频率都没有穿插。

## 航图与关卡

- 旧版有一张可登陆地图，内有六片步行区域和三处修路关隘。新版保留原岛，新增 18 张独立关卡地图。共 19 张地图、69 项外岛调查及 18 份可选手记。[按岛核对](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/content.md)。
- [路径测试](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/islands.test.ts)对 18 岛分别使用 1、842719、472046、4294967295 四个种子，逐段检查上岸点、资源、险区、动物、调查位置及可行走的道路。路径上每段再取 25%、50%、75%、100% 位置检查。18 套道路中心线均有区别。另检查原岛的 83 种海岸变化和密集布局。
- [地图实拍](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/atlas/README.md)在 504 × 504 触摸视口分别记录全岛实景、大地图、小地图，共 57 张。19 张大图的内容互不相同。两种地图共享地貌、道路和坐标。在 119 × 119 采样格上按颜色粗分水陆，大小图的不同分类占 1.62%–5.18%，均值约 2.78%。图标、线宽、采样点和抗锯齿会影响该比例，因此它只用于发现明显错图。道路另按可行走网格检查。[逐岛数据](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/atlas/comparison.json)。
- 旧气象所切换到雪线驿道时，逐帧读取两层云、目的地、当前海域和遮挡层。空档与部分解锁两组分别记录 110 帧与 111 帧，均在第 34 帧切换，换岛时不透明度均为 1，之后只出现新岛，云层退至 0.3 以下。减少动态效果会缩短过渡。
- 触屏从新档开始走动、拾木、取燧石、造斧、休息、读手记。先确认下一岛锁定，前往白沫浅湾调查，点击地图靠近蟹巢，触摸攻击并检查真实伤害。三项调查完成后进度为 75%，剩下一份可选手记。保存重启可去芦汊三角洲，再下一岛仍锁定。最初角色有机会绕过战斗，已将测试改为主动去蟹巢。三次定向复测分别按攻击 3、4、3 次。
- 22:00 风暴测试使用专门构造的生存档，生命 26、外伤 28，验证环境光和湿润反射参数。记录到雨丝 262 条、水环 52 个、飞溅粒子 94 个。曾发现临近互动提示在相同内容下被重建，现保留原按钮。连续 46 帧检查小地图、背包、临近互动、固定互动、闪避、攻击、暂停七处命中和元素身份。定向复测三轮未见遮挡或重建。两个互动入口都能打开，使用绷带后生命超过 32，外伤归零，危险暗角强度从 0.761905 降至 0.669582，提醒从失血切到风暴。

## 创造模式和存档

[首次选关及旧档](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/archipelago.spec.ts) · [大存档](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/storage.spec.ts) · [故障模拟](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/recovery.test.ts) · [存档格式与坏档](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/guarantees.test.ts)

|初始条件|步骤和判定|结果|
|---|---|---|
|完全无存档|逐次恢复为空。每次由新建入口任选一座岛直接开始，逐一核对当前岛、到访列表和探索值|19/19。首次仅记录当前岛，初始 0%，生命 100|
|生存档部分解锁|生存档已访前两座，第三座已开，第四座未开。对 19 个目的地各从零新建一次创造档|19/19，末岛可从航图直接选。生存档、备份、全局图鉴的原始字节相同|
|独立进度|两组均调查旧气象所一处，再去雪线驿道并刷新读档|到访顺序、旧气象所 20%、雪线驿道零调查均保留。回到原生存档，旧气象所仍不可出发|
|原版样本|用原发布版本产生两个测试档，载入后再保存、换岛、重开|生存生命 73、斧耐久 21、造船一阶段、第一处修路保留。创造第 4751 号格高度 2.123，时间 1103 分钟，风暴与全岛高度数据一致|
|多岛大存档|19 岛各做 20 笔，合计 423,521 格次。重载、跨岛、导出、重新导入|测试记录占 3,344,751 个本地存储字符，离开后 3,515,924 个字符，导出 5,289,396 字节。写入后无待提交记录|

模拟了存储失败、损坏输入、备份恢复和错误的撤销历史。旧档来自独立测试环境，没有读取玩家个人浏览器数据。存储配额因浏览器而异。长时间创作建议定期导出并妥善保存 JSON。

## 海岸与地表刷新

### 初始装饰

在 Android 虚拟设备新建雪线驿道时，出现一处“整理岛屿”提醒。生成器原先只检查装饰中心的离水高度。岸边的局部坡度可能让底部的一部分浸水，与编辑器检查范围不一致。扩大检查到 16 个种子共 304 张地图，84,451 个物件里有 13 个触发告警，分布在 12 张地图。

现按最终坐标与缩放检查根部八个方向，生成结束后去除落点不合适的岸上小装饰。随机流、任务及采集点不受影响。原有存档中的布置保持不变。玩家抬升海面或降低地形后仍会正常看到整理提醒。

- 重新检查 101 个种子、19 个海域，覆盖 1,919 张地图、532,140 个物件，未见初始整理提醒。[复测脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-placements.mjs) · [种子和结果](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/placements.json)。
- [单元测试](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/islands.test.ts)在路径检查中也核对岸上物体的初始支撑，包含能重现问题的种子 1、842719、472046。

### 触控塑形时的局部更新

连续拖动与回弹时只重算法线受影响的行及相邻三角形，重用笔刷颜色缓存，并刷新退水后岸边的湿润带。[对照测试](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/landscape.test.ts)在泊舟岛和雪线驿道，分别做跨岸、两侧边界、推进到地表深处、绘制、升降海面、撤销、重做及完全收敛检查。在每个检查点完整新建地表，并调用 Three.js 的 `computeVertexNormals` 作对照。位置、地表颜色、材质属性、纹理混合权重与海床高度纹理一致，法线各分量最大误差小于 0.000001。

用 [measure-brush.mjs](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/measure-brush.mjs) 输入同一种子和手势。六种工具各拖动 60 帧、松手 60 帧，预热一轮后采三轮。下表为 CPU 上单次 `Landscape.update` 的墙钟耗时，单位毫秒。这里没有计算物理积分、物件重排、GPU 绘制与显示器等待，不能用这个耗时换算整帧 FPS。

|阶段|每版帧数|更新前中位数|更新后中位数|更新前 P95|更新后 P95|
|---|---:|---:|---:|---:|---:|
|连续拖动|1,080|8.022|1.050|10.863|1.371|
|释放回弹|1,080|4.059|1.051|5.962|1.342|

[改动前采样](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/brush-time-before.json) · [本次采样](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/brush-time.json)。改动前指 2.0.0 开发期间使用全地表刷新的实现。计时依赖机器环境，重新运行 `npm run measure:brush` 可测当前代码。

### 触点、网格与场景附着

- [触点射线](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/src/render/ground.ts)根据有效高度范围裁掉不可能相交的网格行列，再用 Three.js 三角形求交，包含当前按压深度和水面。19 岛 × 2 种地形状态 × 64 束，共 2,432 束，与逐三角形查询对比。570 束均无交点，其余最大坐标差约 7.11 × 10⁻¹⁴ 个世界单位。边界、斜视、按压、临时振动和陡坡均有测试。
- [地形缓存测试](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/landscape.test.ts)按实际排队的更新区间，把位置、法线、颜色、湿度与材质权重写到另一套数组，再与完整数组逐项对比，包含连续多步未绘制的情况。没有遗漏变化。雨、雪、水圈与火花只上传有效实例。
- [物件附着测试](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/anchors.test.ts)在 38 个状态间移动镜头、抬高地面、长距离拖动、等待弹性恢复及抬升海面。逐项比较重排后的物件矩阵、接触阴影和火焰位置与全量重建的结果，包括一端翘起的桥面与浮船。该测试在 CPU 上进行，未计入后期着色。

### 全岛视图的远景细节

中、低画质触屏设备在视野跨度大于 30，且每个世界单位在渲染缓冲中不足 12 像素时，切换部分远处植被和岩石的网格。树的分枝方向、物体位置与用途不变。拉近到每单位 14 像素或跨度不超过 30 时恢复完整模型，两个门槛间保持当前状态，避免缩放时反复跳动。近距离步行、标题、桌面与高画质沿用完整模型。简化只在绘制期间生效，射线选择始终用完整模型。

用 [verify:distance](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-distance.mjs) 在 Chromium 的 393 × 681 触控视口逐岛固定镜头、光线、种子 842719 与时间。每次复画都包含阴影通道，绘图缓冲 479 × 830。逐岛读取像素，另比较同一镜头拉近至跨度 16 的画面。[19 岛数据](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/distance/results.json)

|地点|完整网格|远景网格|
|---|---|---|
|泊舟岛|![原始网格](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/distance/1-full.png)|![远景网格](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/distance/1-far.png)|
|伏松断垣|![原始网格](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/distance/4-full.png)|![远景网格](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/distance/4-far.png)|
|雪线驿道|![原始网格](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/distance/14-full.png)|![远景网格](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/distance/14-far.png)|

每岛各取上述一帧，合计提交的三角形由 5,918,284 个降到 3,281,868 个，减少 44.5%。雪线驿道由 284,970 个降至 158,190 个。远景的树冠、树影和浮冰边缘可见细微差异。以全帧各 RGB 通道 0–255 的绝对差均值计算，各岛为 0.2632–0.9704。该均值包含大面积不变的水面，不能视为主观质量分数。对每个像素，至少一个 RGB 通道变化超过 18 的占比为 0.54%–1.95%。19 岛拉近后逐字节比对均无差异。

### 外岛的窄礁和移动

[路线校验](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-trails.mjs) · [窄礁反例](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/trails-before.json) · [修复后同组](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/trails.json) · [逐帧行走脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-march.mjs) · [逐岛行走记录](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/march.json)

每个外岛按种子对 101 取余决定岸线起伏。用间隔为 809 的 101 个种子覆盖全部余数，每种起伏各取一种资源和植被分布，合计 18 × 101 张地图。按任务顺序走到调查点，之后到手记、资源并返程。静态检查调用游戏内的寻路器，每段再取八个等距样点，检查所在的三角面高度和障碍物。检查对象是初始生存地形。

开发版第一次扩大检查时，有 18 条路径经过不可通行的窄礁，涉及 4 个种子，在雪线驿道和静默天台各一处。端点及中点都在最低通行线以上，一段三角面斜边却比通行线低。两个[固定用例](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/shore.test.ts)在改动前都能复现。现在按实际地形网格，逐段检查与横边、纵边和对角边的所有交点。行走、冲刺、闪避在外岛执行相同检查。原岛保留架空桥面，创造探索可以涉水。

|复测范围|数量或结果|
|---|---:|
|外岛地图|1,818|
|调查与手记目标|6,969、1,818|
|资源目标与返程|41,612、1,818|
|路径段与检查点|2,971,443、23,771,544|
|发现阻断或资源种类缺失|0|
|行走复测的目标数|52,217|
|步行、冲刺、原本已在范围内|25,897、25,912、408|
|实际行走步数（逻辑帧）|20,294,516|
|执行寻路且到达互动范围|51,809|
|发生碰撞或未到达|0|

行走复测在相同地形使用 60 Hz 的游戏逻辑循环，保留疲劳、风暴和泥沼对速度的影响，分别步行或冲刺，在返回时靠近码头路标。临时冻结时间消耗并移除敌人，单独验证导航。带战斗和天气结算的整局测试另列。这里没有穷举每一种物件随机布局、玩家自行建造后的地形或所有可能的点对组合。

### 航图缩略图

[检查脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-stamps.mjs) · [修复前读回](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/stamps-before.json) · [修复后读回](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/stamps.json) · [修改前截图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/stamps-before.png) · [修改后截图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/stamps-after.png) · [全部画完](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/stamps-ready.png)

在 390 × 844、DPR 2 的触摸模拟中进入新创造档，使用种子 842719 打开航图。原先按帧依次画岛，WebKit 里能看到当前屏幕下半部仍为空的图框。现立即用实际航线和地形截面的宽度勾勒各岛。编辑过的地形优先采样已有高度，随后再补齐精细地表。

|环境|刚插入菜单，原 → 新|点按后等 520 毫秒，原 → 新|全部完成后，原 → 新|
|---|---:|---:|---:|
|Chromium 161|1 → 19|19 → 19|19 → 19|
|WebKit 27.2|1 → 19|4 → 19|19 → 19|

以菜单写入后的第一次 DOM 观察回调为初始读数。对 19 张画布逐一复制到独立采样画布，检查每个像素有颜色且每幅图至少有 8 种颜色。前两列计入轮廓。截图比读数稍晚，等待、取样和截图之间可能又完成一两座岛。最后一列等精绘完成，按原浏览器逐一对照 PNG 的 SHA-256，38 对全部一致。每个环境最终均有 19 种不同的图，并验证可继续选择旧气象所。

### 小屏图案核对

[物资高清](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/inventory.png) · [内嵌预览](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/inventory-preview.png) · [岛上物件与生物](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/models.png) · [内嵌预览](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/models-preview.png) · [检查脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/icons.mjs)

按游戏的触屏样式在 390 像素宽、DPR 2 的 Chromium 页面渲染。检查图集地址与裁切位置，并读取浏览器截图中图案区域的 RGB 值，不含名称。为消除半个 CSS 像素的布局偏移，在横纵各 ±1 个设备像素内对齐，比较固定内框。取每个通道在 0–255 上的绝对差均值，小于 2 作为项目内部查重提醒。该门槛只用于定位相同或重编码过的图片，不能衡量玩家能否辨认物品。

|组别|CSS 边长|两两比对|告警数，修复前 → 后|新图最相近的一对|平均差|
|---|---:|---:|---:|---|---:|
|行囊 · 内嵌|46|561|0 → 0|石箭 / 石尖长矛|21.3988|
|行囊 · 高清|46|561|0 → 0|石箭 / 石尖长矛|22.0477|
|物件与生物 · 内嵌|54|2211|1 → 0|年轮古木 / 琥珀木|12.3206|
|物件与生物 · 高清|54|2211|1 → 0|年轮古木 / 琥珀木|14.7739|

[改版中期](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/before.json)潮生体与潮团共用相同外形，虽能通过地址检查，但内嵌、高清平均差只有 1.3168 与 0.0034。现改为扁伞、四瓣弧纹和口腕。潮团保留拱顶。另给打捞箱补上救生圈与捆绳，以切面和采脂罐分辨两种树。通过图表复看轮廓、配色及字图对应，[发布包](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/pixels.json)共做 5,544 次图案比较，无近似重复告警。小块装饰、同类树种和弱网版的纹理仍需结合图名辨识，尚未组织外部玩家盲测。

## 航行手册和界面

[手机与电脑航行手册](https://yangwei251003.github.io/jelly-tide/guide/) · [UI 检查脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-guide.mjs)

[手机入口二维码](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/play.png)所编码的网址与原游戏网址相同。静态手册和说明页使用同一份图片。OpenCV 4.13.0 的 QRCodeDetector 对 369 像素原图与按面积缩放到 116、144、192、232 像素的四份内存样本均能读回该网址。这是软件识读，未使用手机摄像头。

手册从游戏读取路线、物品名称、风险、装备与调查消耗，按初访情况列出携带建议。FFmpeg 将实拍与概念图封装为 WebP，手册独立加载，不参加游戏渲染。脚本在桌面与触摸两类浏览器上下文中逐一查看 19 岛和 11 项工具，测试航线筛选、搜索、开关对话框、实景与大小地图切换、调节对比线，并检查图像加载错误及横向溢出。发现列表缩短时曾触发误关闭，修复为只有点击对话框外部、按关闭键或 Escape 才退出，复测通过。

[按压回放](https://yangwei251003.github.io/jelly-tide/guide/#contact)读取物理检查所写的 30、60 和 120 Hz 采样，无拟合曲线。两种视口分别切换步频、最深压陷、松手、回弹峰值和停稳状态，检查末值、滑块、键盘步进、播放与暂停。验证回放和[旧档与换机说明](https://yangwei251003.github.io/jelly-tide/guide/#transfer)的链接能直接展开相应面板。

[竖屏航程](https://yangwei251003.github.io/jelly-tide/guide/#trips)直接读两次触摸通关的数据，按时间顺序排列。覆盖两条路线的 23 段与 18 个海域，检查每段的起止时刻、游戏分钟、生命、疲劳、石箭、负重及地图入口。每座外岛能回看当时的记录。前五座共有两局可比较。旧气象所一段 202 个游戏分钟，生命从 88 到 76，石箭从 19 到 14。数值变化包含途中补充的物品。

直接打开[雪线驿道的记录](https://yangwei251003.github.io/jelly-tide/guide/#signal-14)时，320 × 568 下原先只能看到图表的一部分，岛名和物资在第二屏。现按详情的实际高度定位。320 × 568、393 × 681、754 × 296、390 × 844 分别核对白沫浅湾与雪线驿道两个链接。确保第一屏包含岛名与四项数值，切换航线后可返回地图。另在 320、371、844、921 与 390 宽度复核航程按钮和查图链接的触区至少为 44 × 44 CSS 像素。

手册验证环境为 Chromium 161 和 WebKit 27.2 的桌面与触屏视口，以及 Firefox 162 桌面。

[实拍界面](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/README.md) · [34 种随身物品](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/inventory.png) · [模型图标](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/models.png) · [物品缩略版](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/inventory-preview.png) · [模型缩略版](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/icons/models-preview.png)

- 生存和编辑界面的同一物品使用相同的材质与轮廓。资源、建筑、装饰共 63 项可摆放，另有四种敌人图标。对照图按实际绘制函数和样式在浏览器生成。逐项查看轮廓、标题及裁切，检查并收窄图集取样边界，单独绘制石箭。辨识属于目视检查，未组织玩家盲测。
- [小屏回归](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/compact.spec.ts)包含 320 × 568、360 × 640、412 × 915 与对应横屏，另用 390 × 844、393 × 681、680 × 352 和 740 × 360 等视口覆盖触控、菜单和旋转。检查可见按钮中心、滚动区与场景边界。列表可滚动，编辑笔刷架横向滑动查看更多工具。
- [生命周期](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/lifecycle.spec.ts)和[异常测试](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/browser/stress.spec.ts)覆盖真实标签切换、战斗暂停、短时间连点、资源不足、岸边与陡坡建造、WebGL 上下文丢失与恢复、缺少 WebGL 2 时的提示。另检查静音、音乐和音效分开调节、脱战才能保存、受伤、闪避和昏迷救援。

### 顶部开孔与系统手势区域

[脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-insets.mjs) · [全部边界与命中记录](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/insets.json) · [横屏首页](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/insets-resume.png) · [竖屏工坊](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/insets-workshop.png) · [横屏笔刷](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/insets-brush.png)

在 Chromium 的移动触摸上下文使用浏览器的安全区模拟，逐次读取 CSS 环境变量并核对数值。坐标与留白使用 CSS 像素，设备像素比 2。竖屏左右、横屏顶部留白均为 0。

|竖屏尺寸|顶部 / 底部|对应横屏尺寸|左右各留白 / 底部|
|---|---|---|---|
|390 × 844|47 / 34|844 × 390|47 / 21|
|393 × 852|59 / 34|852 × 393|59 / 21|
|375 × 812|44 / 34|812 × 375|44 / 21|

首次检查 36 个场景、222 个控件位置。852 横屏的两个模式按钮左边缘约为 51，但要求留出 59。393 竖屏的工坊返回键顶缘约为 55，要求留出 59。中心可点击，边缘越界。将首页横屏位置与系统边距联动，让面板以扣除安全区后的可用空间限制高度，结局页也预留手势区域。

修复后原检查 222 处均通过。再加入新建表单、有存档的首页和造岛物件库。九个界面与六个视口组合，共检查 54 个场景、276 个控件位置。校验控件中心可命中且外框在安全区内（允许一像素取整），长表单滚动后测。未见越界或中心遮挡。截屏展示网页实际占用的区域，系统开孔本身不会画入画面。此项无法替代真机上的系统手势冲突测试。

## 发布包与触摸兼容

检查的是构建产物，页面不应暴露开发版测试入口。使用[桌面流程](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-release.mjs)和[触屏流程](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-touch.mjs)单独复测。控制台异常、错误、警告、HTTP 失败和跨源资源均纳入判定。

|环境|运行方式|观察结果|
|---|---|---|
|Chromium 161.0.8219.4|1440 × 900，禁用网络并打开本地单文件|页面之外无网络请求。教学、石刃斧、重载、天气、选岛与笔迹回读通过|
|Chromium 161.0.8219.4、WebKit 27.2、Firefox 162.0.1|1440 × 900，本机 HTTP 站点|三项均通过。分别记录 10 个请求路径，0 项异常。换岛后刷新，回到原岛仍可重做上笔操作|
|[Chromium 161.0.8219.4](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/touch-chromium.json)|390 × 844 → 844 × 390，DPR 2，触摸模拟|记录 46 个动作，10 个资源路径，0 项异常|
|[WebKit 27.2](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/touch-webkit.json)|同上|记录 45 个动作，10 个资源路径，0 项异常|

触摸流程覆盖新建生存档、采木、取石、造斧、休息、存档、重读、地图、新建创造档直达旧气象所、绘制与撤销重做、风暴设置、读档后继续编辑、无敌探索、换到雪线驿道与横屏打开物件目录。Chromium 另外实测了虚拟摇杆移动和双指捏合，WebKit 使用教学内的“走出第一步”操作。动作数按脚本写入的动作名统计，地面点画、刷新、转屏等未计入。两种浏览器都检查地图和横屏面板没有溢出。

### WebKit 的首次加载和异常恢复

[启动检查代码](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-startup.mjs) · [环境及记录](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/startup.json) · [重试恢复](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/startup-recovered.png) · [持续失败提示](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/startup-notice.png)

开发时曾在同时运行其他图形测试的条件下遇到 WebKit 初次启动异常。WebGL 精度查询没有返回有效对象，截图是黑屏，文档里仍有加载节点。无法确认这一问题是否完全由主机负载引起。应用现先检查图形上下文和着色器精度。首次失败后最多重新创建两次画布。持续失败时停止、提示玩家重新加载。没有 WebGL 2 支持时另给兼容性提示。运行中丢失上下文也有单独的浏览器回归。

发布包用独立 WebKit 进程连续做五次常规冷启动，依次为 390 × 844、320 × 568、844 × 390、393 × 681、390 × 844。五次都能进入首页和残阳盐田，未记录页面错误或告警。另分两次向精度查询注入空返回值。仅首次失败时自动重试并显示首页，持续失败时一共记录三次，界面有重载按钮，两种情况下都只有一张主画布。注入故障用于验证恢复分支，真实设备的驱动故障仍有可能造成画面不可用。

## 慢速网络与图标兜底

[检查代码](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-network.mjs) · [加缩略图前](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/network-before.json) · [发布构建](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/network.json)

Chromium 161.0.8219.4，390 × 844，DPR 2，空缓存。对本机 HTTP 预览设置下行 200,000 字节/秒、上行 93,750 字节/秒、延迟 150 毫秒。以开始导航为零点，单位为毫秒。菜单记录 DOM 插入时点，工坊记录标题可见时点，后两行用实际图标的 CSS 图片做解码确认。各测一次，包含截图、点击、绘制和脚本调度时间。两次运行时的主机负载不同，不能用来判定总体提速幅度。

|观察点|原候选包|发布包|
|---|---:|---:|
|加载提示|220|201|
|菜单生成|4170|3591|
|地表图片下载完成并经过两帧|5297|5361|
|制作工坊|9274|7297|
|石刃斧缩略图已解码并经过两帧|未内嵌|7486|
|石刃斧高清图已解码并经过两帧|13070|11927|

旧包从打开工坊到确认高清图可用相隔 3796 毫秒。新包把合计 51,016 字节的两张 WebP 缩略图内嵌进样式，代价是首次加载的 CSS 变大。本轮打开工坊 189 毫秒后确认缩略图可用，4630 毫秒后确认高清图可用。图标布局均为 46 × 46 CSS 像素，升级图集不改变格子尺寸。

另开独立上下文，主动阻断两个高清图集各一次。检查浏览器实际报告的两条请求失败，并单独检查其余请求、控制台与页面异常。只有预期故障，仍可进入生存工坊和创造目录。读取石刃斧的 278 × 274 内嵌图集和贝壳床的 384 × 432 内嵌图集，尺寸均符合预期。

解除拦截后原地等待 30.5 秒，经过重试间隔再打开目录和工坊。未刷新网页，两张高清图集都可重新显示。物件图集回到 1,536 × 1,728，物资图集回到 1,261 × 1,247，格子尺寸仍是 54 与 46 CSS 像素。这里没有模拟整个站点离线。

[限速中](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/network-preview.png) · [加载后](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/network-axe.png) · [拦截高清物资图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/network-low-inventory.png) · [拦截高清摆件图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/network-low-models.png) · [恢复后摆件](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/network-restored-models.png)

## 在手机和电脑浏览器之间转移世界

[步骤说明](https://yangwei251003.github.io/jelly-tide/guide/#transfer) · [浏览器脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-transfer.mjs) · [导出读回记录](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/transfer.json)

三个独立的空白浏览器环境，只使用游戏内的“我的存档”、下载、选择文件与“导入 JSON”功能传递世界。没有改写存储、共享档案或使用游戏内部接口。每次导入后撤销再重做，保存刷新，重新导出核对。

|步骤|环境|画面|时间与天气|导出字节|
|---|---|---|---|---:|
|1|WebKit 27.2，触屏 390 × 844，1 号档|[第一处调查](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/transfer-1.png)|10:30，寒潮|232,000|
|2|Chromium 161，桌面 1440 × 900，2 号档|[改为风暴夜](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/transfer-2.png)|22:00，风暴|232,001|
|3|WebKit 27.2，另一份触屏 390 × 844，3 号档|[重新载入](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/screenshots/transfer-3.png)|22:00，风暴|232,001|

创造档种子 842719。直接到旧气象所，重置风速盘并画一笔。每次均核对 9,409 格高度和完整绘制数据、海面、撤销及重做历史、到访、调查与手记记录。探索 20% 和单笔操作都保留。桌面更改时间与天气，第二个手机视口重新进入后保持一致。测试过程的文件在同一台电脑传递，未验证实体手机的系统文件选择器或跨设备文件传输服务。

## Android 14 虚拟设备

[走动](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/moved.png) · [地形读档](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/reload.png) · [风暴](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/wet.png) · [逐帧间隔及触摸输入](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/samples.json)

使用单独的 Android Emulator，API 34，2 核、1,792 MB 内存，主机图形加速，1080 × 2340 显示。系统 WebView Shell 113 中的视口为 393 × 681，像素比 2.75。通过 ADB 端口映射打开本地发布包。中画质、普通游戏速度。用 Android 系统触摸命令点按和拖动，用 WebView 的调试接口记录画布、按键状态和动画帧，另用系统截图复核。当时没有运行并行的浏览器压力测试。

本轮从新档直接进雪线驿道，检查全岛、切换无敌探索、操纵摇杆、回到编辑、拖动抬高、撤销和重做。保存后刷新，从“继续”进入，核对岛名和撤销按钮。再设为 22:00 与风暴，切回步行。

每行是 120 个连续的 requestAnimationFrame 间隔，FPS 使用总帧数除以总时长，P95 取排序后第 114 个值，单位毫秒。最后一列是时间窗内的 pointermove 事件数，两次手势均另记录了起点和终点。空白表示该窗没有输入拖动。

|场景|缓冲宽度|FPS|P95|超过 50 毫秒|触屏移动事件|
|---|---:|---:|---:|---:|---:|
|标题营地|479|53.33|33.33|0|—|
|雪线全岛|393|42.6|33.33|0|—|
|摇杆移动|393|46.45|33.33|0|32|
|拖动抬高|393|40.22|50|3|39|
|重新载入雪线|479|50.34|33.33|0|—|
|22:00 风暴|479|54.54|33.33|0|—|
|风暴再测|479|48.32|33.33|0|—|

这些窗口从 40.22 至 54.54 FPS。模拟环境下存在可见的长帧，不能据此保证触控全程流畅。结果同时受主机调度、Android 图形转换与 WebView 版本影响。没有连接实体手机。

### Android 短横屏、点图寻路与切回前台

[横屏](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/landscape.png) · [滚到大图下方](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/map-bottom.png) · [第一站完成](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/lit.png) · [回到竖屏](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/restored.png) · [控件中心检测数据](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/rotation.json)

锁定虚拟设备横屏后，WebView Shell 扣除系统栏和地址栏的空间为 754 × 296。游戏仍在 22:00 的雪线驿道。对无弹窗的步行界面，通过 `document.elementFromPoint` 逐个比对控件及其子元素。初始竖屏和横屏各 15 个，走近炉子后横屏及竖屏各 16 个，中心都被对应操作区域接收。该检查不代表实指逐个按过，也不计入弹窗底下暂停响应的摇杆或滚动列表中暂未显示的项目。

这种高度需要滚动才能查看完整大图。用系统上划看到登陆点和金圈，再直接点地图上的第一站，角色自动走到山脚炉，打开调查。点燃后探索从 0% 升至 20%，下一目标为检查防寒层。返回自由旋转后回到竖屏。保存后按系统主页键切出，启动器新开了空白 WebView，按返回键切回原实例，原游戏显示暂停页。刷新并继续后，风暴、时间、位置与 20% 探索度保留。切回塑形，撤销与重做仍可用，再切回探索仍为 20%。

### 安卓触控拖动的对照实验

[39 个采样窗口与分项耗时](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/android/brush-profile.json)。这是调整潮生体、树和岩石等模型之前定位卡顿用的开发对照，和上方未加计时器的发布版本分开。三份临时打包副本对部分函数计时，统计 Three.js 提交量，并按 `bufferSubData` 的参数估算每帧缓冲更新量，不含纹理和驱动内部开销。分项时间互相包含，不能相加。每个输入窗口仍统计 120 个浏览器帧间隔，函数计时的开关可能额外覆盖首尾几个渲染回调。

相同的 Android 14 虚拟设备、雪线驿道和种子 842719，全岛视角、中画质。在 393 × 681 页面上从 (160, 355) 拖到 (248, 332)，系统手势时长 1,180 毫秒，包含前后静置和松手回弹。每次后撤销并检查重做已可用。编号 0 是无手势窗口，不纳入下表。三个版本依次打开，按 A、B、C、C、B、A 顺序每组拖 3 次。手势窗口渲染宽度均为 337 像素。

|版本|触点拾取均值 ms|物件及地表刷新均值 ms|每帧缓冲更新中位数 字节|FPS 中位数|FPS 范围|超过 50 ms 的帧 / 720|
|---|---:|---:|---:|---:|---:|---:|
|A 逐三角形拾取|11.981|6.623|429,907|26.24|18.80–30.13|105|
|B 剔除不可能命中的行列|0.732|6.578|484,523|26.14|17.96–30.64|108|
|C 另加局部上传和物件附着更新|0.433|2.797|130,262|24.41|16.18–31.17|123|

拾取和物件更新耗时按调用次数加权。缓冲列取各窗口每帧均值的中位数。每次收到的移动事件数、波动持续时间和阴影绘制次数都有差异。C 初次三轮为 24.08–31.17 FPS，反向复测有一轮降至 16.18 FPS。局部计算和缓冲提交减少，但这组数据不能证明稳定提帧。

为避免后台页面与重启差异，另开一轮，只在同一测试页内交替切换完整网格 D 和远景网格 E。顺序 D E E D、E D D E，各重复两组。两种条件均有上述 C 的更新优化，均采集 8 次拖动。仅比较这轮内的 D 与 E。

|版本|每帧三角面中位数|FPS 中位数|FPS 范围|P95 中位数 ms|超过 50 ms 的帧 / 960|
|---|---:|---:|---:|---:|---:|
|D 完整网格|241,539|36.09|31.30–44.17|50|26|
|E 远景网格|136,440|37.40|32.29–39.34|50|21|

三角面明显减少。FPS 中位数小幅上升，区间仍重叠。测试用的计时和强制切换开关均留在本地副本中。

## 手机中画质的动态分辨率

[控制逻辑](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/src/render/resolution.ts) · [时序单测](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/tests/unit/resolution.test.ts) · [浏览器脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-adaptive.mjs) · [渲染尺寸记录](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/adaptive.json)

触屏设备默认中画质。用至少 40 帧、且不少于 2 秒的窗口评估帧间隔，抹去单帧特别长的尾部。持续低于约 28 帧每秒时逐档收缩 3D 缓冲，倍率上限从 1.22 到 1.00，再到 0.86。最低一档暂停后期辉光处理。持续平稳且超过约 47 帧每秒至少 10 秒后逐级恢复，如果提档后立即降档，就延长下一次提档前的稳定期。固定高、低画质和桌面设备不使用这套调节。

时序单测覆盖稳定 30 Hz、单次卡顿、持续变慢、逐级恢复和分辨率反复切换。浏览器用例只在测试页人为延迟动画回调，用于触发过载，不作为性能跑分。测试窗口 390 × 844，像素比 2。中画质的缓冲宽度按 475 → 390 → 335 → 390 → 475 像素切换，CSS 画布始终铺满同一窗口。低分辨率阶段通过触摸抬高、撤销、重做并保存，恢复后仍能编辑。切到固定低、高画质时宽度分别为 312 和 643。

## 打包版性能

[首轮原始数据](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/performance.json) · [第二轮](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/performance-repeat.json) · [采样脚本](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/measure.mjs)

在同一台 Windows 电脑上单独跑两轮 Chromium 161.0.8219.4，使用硬件加速 ANGLE D3D11。桌面视口与画布为 1920 × 1080。移动视口为 390 × 844、设备像素比 2，启动时 WebGL 缓冲为 475 × 1029。记录采样时的渲染宽度，用来检查是否触发了分辨率调整。每场先用 55 帧预热，采样浏览器动画回调的帧间隔。环视与塑形用指针拖动，触摸正确性由独立的触摸回归验证。

每格按第一轮 / 第二轮列出。P95 为帧间隔第 95 百分位，单位毫秒。

|场景|每轮每视口帧数|桌面 FPS|桌面 P95|移动视口 FPS|移动视口 P95|移动缓冲宽度（像素）|
|---|---:|---:|---:|---:|---:|---:|
|标题营地|180|55.1 / 55.1|33.3 / 33.3|60 / 60|16.7 / 16.7|475 / 475|
|步行营地|300|60 / 59.8|16.8 / 16.7|60 / 60|16.7 / 16.8|475 / 475|
|拖动环视|300|59.02 / 59.6|16.8 / 16.7|60 / 60|16.7 / 16.8|475 / 475|
|全岛风暴|300|60 / 60|16.8 / 16.7|60 / 60|16.7 / 16.8|475 / 475|
|风暴中连续塑形|240|59.26 / 60|16.8 / 16.8|60 / 60|16.8 / 16.8|475 / 475|
|逆浪风槽步行|300|60 / 60|16.8 / 16.7|60 / 60|16.7 / 16.8|475 / 475|
|雪线驿道全岛|300|60 / 60|16.8 / 16.7|60 / 60|16.7 / 16.8|475 / 475|

7,680 个采样间隔里有 0 个超过 50 毫秒。两轮均未捕获页面异常、控制台告警或跨源请求。预热和切换时段不在样本内。数值描述桌面机器的浏览器调度，不能据此推断手机持续帧率、功耗、发热或屏幕实际显示帧数。

静态游戏包 11 个文件，共 3,130,909 字节。首屏请求 HTML、图标、样式、三个 JS 文件和地形纹理。游戏和独立手册分开加载。离线单文件 4,493,194 字节。

## 连续跨岛与内存

同一轮并行压力测试中 Windows 曾报告提交内存不足，随后一局的 Chromium 页面进程退出。该局作废。关闭专用 Android 模拟器，改用独立的性能采样流程。为进一步排查跨岛增长，新增[循环测试](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/scripts/check-cycle.mjs)。以下为单独测量的结果。

`npm run verify:cycle` 在打包页中使用 390 × 844 触摸视口，三次逐岛往返，合计 57 次切换。每次确认岛名。每圈回到泊舟岛静置，再用 Chromium 运行时接口触发垃圾回收并读取计数。测试只在测量页统计 WebGL 创建与显式删除的差值。[原始数据](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/cycle.json)

|累计切换|JS 堆使用字节|缓冲存储字节|图形缓冲对象|纹理|着色程序|页面当前元素|WebGL 上下文|
|---:|---:|---:|---:|---:|---:|---:|---|
|19|14,141,996|9,482,209|438|14|13|144|正常|
|38|14,384,732|9,482,209|438|14|13|144|正常|
|57|14,520,760|9,482,209|438|14|13|144|正常|

第一至第三圈的 JS 堆相差 378,764 字节。三次回程均未丢失 WebGL 上下文。这里没有测系统总显存，也无法由三圈数据推断无限时长稳定性或早先进程退出的唯一原因。

## 验证边界和使用建议

- 本报告覆盖 2.0.0 的本地开发版、打包版与独立 Android 模拟环境。实体 Android、iPhone、iPad 及 iOS Safari 未实测。移动视口、WebKit 和 Android 模拟器各有不同的渲染与输入路径。弱网数据来自浏览器限速。实体手机在蜂窝网络下的首次加载时间及长时间运行的功耗、发热均未测。
- 游戏需要 WebGL 2。若出现卡顿，可先在设置里选择低画质并启用减少动态效果。碰到设备丢失图形上下文时先等恢复提示。
- 创造档地形使用有限高度场，无法制造上下重叠的地层。大规模编辑会增加存档体积。跨设备或升级前可先从“我的存档”导出 JSON。游戏没有云端同步，不会读取其他设备上的世界。
- 存档兼容验证方向为 1.0.0 → 2.0.0。升级后再保存的世界请在新版使用。历史版本仍在[首版归档](https://github.com/yangwei251003/jelly-tide/releases/tag/v1.0.0)。
