# 果冻屿 · 孤岛求生｜游玩画面

[在线试玩](https://yangwei251003.github.io/jelly-tide/) · [十九岛地图](../atlas/README.md) · [调研对照](../v3-notes.md) · [测试方法](../testing-v3.md)

这里展示游戏运行时截取的画面。点击图片可放大。桌面为 1440 × 900，竖屏采用 Chromium 移动视口。Android 模拟器的截屏单列。最后一节含结局画面。

[![泊舟岛营地](01-title.png)](01-title.png)

## 雾海航记 · 从行囊到浅海

[Android 端按钮触感开关与离线游戏](../android/pulse/README.md)

[对照 2.0 与 3.0 的实际画面](https://yangwei251003.github.io/jelly-tide/guide/#changes) · [试按游戏按钮的双响与回弹](https://yangwei251003.github.io/jelly-tide/guide/#fieldbook) · [版本评分及返工记录](../v3-notes.md)

|随身行囊|近岸采集|乘艇返航|
|---|---|---|
|![贻贝的用途和再寻找](44-pockets.png)|![青口礁和游鱼群](45-forage.png)|![桨尖划水与浅礁](43-skiff.png)|

|立方体开场|首航海雾|从水路出发|
|---|---|---|
|![软弹群岛](40-prism.png)|![未开放的岛被雾遮住](41-fog.png)|![沿海面游向浮标](42-shoal.png)|

### 同一份行囊怎样显示

用 2.0 生成一份专用测试档，种子 842719，格式 3，放入 18 种物资和两件有磨损的工具。将同一文件分别导入两版正式网页，在 390 × 844 的 Chromium 触摸视口里点绷带。负重都是 32 / 44。新版首屏能看到 20 格，点用途可查加压敷料。两图均为 2 倍像素截图。[点这里切换两版的 11 组手机界面](https://yangwei251003.github.io/jelly-tide/guide/#screens)，也可对比海图、工坊、体征、营建与日志。

|第二卷 2.0|雾海航记 3.0|
|---|---|
|[![旧行囊](../before-v3/same-bag.jpg)](../before-v3/same-bag.jpg)|[![新的物品格、详情与收藏](same-bag.jpg)](same-bag.jpg)|

### 随身行囊和工坊的小屏复查

左侧为装入全部 95 种物品的超重测试档，用于逐格选择。右侧为缺少材料的工坊。触点和数字标识的测量见[完整结果](../pockets.json)。

|320 × 480 行囊|390 × 844 工坊|
|---|---|
|![短竖屏行囊](pocket-small.png)|![竖屏配方](pocket-portrait.png)|

|480 × 320 行囊|754 × 296 工坊|
|---|---|
|![短横屏背包](pocket-land.png)|![宽横屏工坊](pocket-narrow.png)|

### 负重与遭遇

下列画面专门从临界负重与首领遭遇的[预设存档](../../tests/browser/decisions.spec.ts)开始。点击取消不会丢失物品。特写可以跳过，回到游戏里的现场再决定战退。

|背包差 1 点|整理并采满|首领特写|撤退或迎战|
|---|---|---|---|
|![负重不足](46-capacity.png)|![负重 44](47-pack.png)|![船员惊呼](48-cry.png)|![铃塔守卫](49-alarm.png)|

## 用手机出发

|开始|摇杆和状态栏|制作石刃斧|
|---|---|---|
|![首页](11-mobile-home.png)|![触控移动](12-mobile-game.png)|![配方](13-mobile-craft.png)|

|完成调查|下一处登陆点|风险叠加|
|---|---|---|
|![白沫浅湾](36-touch-checkpoint.png)|![芦汊三角洲](37-touch-delta.png)|![风暴、深夜、外伤与失血](35-storm.png)|

**换机与慢网**　[触屏创作](transfer-1.png) · [桌面接着玩](transfer-2.png) · [再回手机视口](transfer-3.png) · [限速打开工坊](network-preview.png) · [拦截高清图](network-low-models.png) · [恢复网络](network-restored-models.png)

### 泳力耗尽之后

从特设的低耐久存档出发。触摸红色警告查看体征，在原地踩水直到被送回泊舟岛。最后一图是保存并重新打开的画面。[三档海况下的脱险时间](../testing-v3.md#断在水里的装备与体温)

|还剩 14 点泳力|查散热与疲劳|脱险后存读|
|---|---|---|
|![海上警告](50-water-warning.png)|![体征](51-water-readings.png)|![回到岸上](52-water-safe.png)|

## 穿过云层

[历史记录中的 2.0 开发期问题](stamps-before.png) · [先画海岸轮廓](stamps-after.png) · [补齐精细地貌](stamps-ready.png)

|选择岛屿|旧气象所|切换到雪线驿道|穿云后|
|---|---|---|---|
|![群岛航图](32-mobile-chart.png)|![无敌探索](33-mobile-roam.png)|![云层遮挡](34-mobile-cloud.png)|![雪地](mobile-snow.png)|

[首座外岛调查结算](31-first-isle.png) · [泊舟岛地图](07-map.png) · [手记](06-journal.png)

## 接力超时以后

两个场景都从刻意构造的中途档开始。到期后按目标提示折返，上一站可免费重来。[重试记录](../relay/results.json)

|赤松炭谷 · 找回起点|赤松炭谷 · 免费补充|黑沙缆场 · 恢复倒计时|黑沙缆场 · 终点|
|---|---|---|---|
|![超时后地图](../relay/8-redirect.png)|![免费补充](../relay/8-refill.png)|![恢复倒计时](../relay/14-restarted.png)|![达成任务](../relay/14-success.png)|

## 造一片海岸

|抬高与笔刷设置|地表材质|
|---|---|
|![半径、硬度与强度](34-brush.png)|![绘制工具](14-mobile-editor.png)|

[![自由创造的全岛视野](08-editor.png)](08-editor.png)

[资产库与摆放](09-catalog.png) · [编辑后的雨景](10-rain.png) · [物品图标](../icons/inventory.png) · [模型图标](../icons/models.png) · [按压回弹曲线](../physics/contact.svg)

## 帐篷外的第一天

|收拾营地|按住潮团向左拖动|
|---|---|
|![初到营地](02-camp.png)|![触点拉伸](03-pull.png)|
|工坊配方|搭建床铺|
|![合成](04-recipes.png)|![预览](05-construction.png)|

[潮团的心愿](21-tuan.png) · [礁岸蟹蓄力](15-battle.png) · [昏迷救援](19-rescue.png) · [周目继承](20-legacy.png)

### 带着内伤过夜

左起第一张为加入预警前的竖屏信标航程。其余三张是重建相近伤情的触控测试，使用 393 × 681 视口。取消确认后可先用药，不会提前消耗休息时间。[测试过程](../testing-v3.md#带着内伤过夜)

|睡眠中断|各时长的预计风险|坚持入睡前|服用药汤后|
|---|---|---|---|
|![睡梦中昏迷后回营](sleep-rescue.png)|![两小时与八小时的风险不同](53-sleep-risk.png)|![取消或仍要入睡](54-sleep-check.png)|![解除内伤后可以正常选择时长](55-sleep-recovered.png)|

## 天光与能见度

同一构图检查人物与潮团轮廓相交时的[高画质](22-overlap.png)、[中画质](23-medium.png)和[低画质](24-low.png)。

|清晨|正午|
|---|---|
|![清晨](25-dawn.png)|![正午](26-noon.png)|
|黄昏|夜晚|
|![黄昏](27-dusk.png)|![夜晚](28-night.png)|

[![风暴中的营地](29-storm.png)](29-storm.png)

## Android 14 模拟器

在 WebView Shell 中操作本地正式包，页面外保留系统栏和应用地址条。竖屏可用 393 × 681，横屏仅 754 × 296。用 Android 输入事件点按、滑动与转屏。证据来自虚拟设备。

|泊舟营地|从淡水查配方|在配方点山姜|查看缺料与来源|
|---|---|---|---|
|![移动](../android/moved.png)|![皮革行囊](../android/pockets.png)|![姜莓补剂](../android/recipe.png)|![山姜苗分布](../android/source.png)|

|选择渡海方式|游出泊舟岛|回到白沫浅湾|
|---|---|---|
|![渡海](../android/route.png)|![游向浮标](../android/swim.png)|![上岸接续第二个调查点](../android/restored.png)|

[生存航图的海雾](../android/atlas.png) · [岛屿地图上下滑动](../android/map-bottom.png) · [横屏拇指区](../android/landscape.png) · [遮挡后切岛](../android/mist.png)

![从浅湾乘艇回营地](../android/row.png)

|首进创造档|直接选第 14 岛|全岛视角|
|---|---|---|
|![19 座可选](../android/ocean.png)|![雪线驿道](../android/origin.png)|![雪岛轮廓](../android/lit.png)|

旧气象所的测试档中已有一笔改建。在暴雨里再抬高一次，存档、撤销、重做后重载，再切换无敌探索。[逐点验算](../android/brush-profile.json) · [操作区检查](../android/rotation.json) · [帧间隔](../android/samples.json)

|落笔后|重做并重载|走到地面|
|---|---|---|
|![新山脊](../android/brush.png)|![地形恢复](../android/reload.png)|![雨夜](../android/wet.png)|

## 逃生结局

### 竖屏触摸模拟

[按海域查看两局的物资和耗时](https://yangwei251003.github.io/jelly-tide/guide/#trips) · [出发和输入记录](../phone/results.json)

|第一座外岛|洞窟|修船离岛|呼救成功|
|---|---|---|---|
|![白沫浅湾](../phone/31-first-isle.png)|![洞窟石碑](../phone/17-cave.png)|![帆船](../phone/16-boat.png)|![信标](../phone/18-signal.png)|

### 桌面键鼠

[读懂洞窟的石碑](17-cave.png)

|潮退时启航|星光有回音|
|---|---|
|![离岸的帆船](16-boat.png)|![点亮的信标](18-signal.png)|

上面是桌面端从头玩到结局。下方为另一项测试，在打包网页导入由游戏逻辑生成的两份通关档，刷新后读取结局。

|修船存档|信标存档|
|---|---|
|![帆船结局重开](loaded-boat.png)|![信标结局重开](loaded-signal.png)|
