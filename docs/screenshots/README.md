# 果冻屿 · 孤岛求生｜游玩画面

[在线试玩](https://yangwei251003.github.io/jelly-tide/) · [十九岛地图](../atlas/README.md) · [改版前后](../research-v2.md) · [测试方法](../testing.md)

这里展示游戏运行时截取的画面。点击图片可放大。桌面为 1440 × 900，竖屏采用 Chromium 移动视口。Android 模拟器的截屏单列。最后一节含结局画面。

[![泊舟岛营地](01-title.png)](01-title.png)

## 用手机出发

|开始|摇杆和状态栏|制作石刃斧|
|---|---|---|
|![首页](11-mobile-home.png)|![触控移动](12-mobile-game.png)|![配方](13-mobile-craft.png)|

|完成调查|下一处登陆点|风险叠加|
|---|---|---|
|![白沫浅湾](36-touch-checkpoint.png)|![芦汊三角洲](37-touch-delta.png)|![风暴、深夜、外伤与失血](35-storm.png)|

**换机与慢网**　[触屏创作](transfer-1.png) · [桌面接着玩](transfer-2.png) · [再回手机视口](transfer-3.png) · [限速打开工坊](network-preview.png) · [拦截高清图](network-low-models.png) · [恢复网络](network-restored-models.png)

## 穿过云层

[打开航图时的旧问题](stamps-before.png) · [先画海岸轮廓](stamps-after.png) · [补齐精细地貌](stamps-ready.png)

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

## 天光与能见度

同一构图检查人物与潮团轮廓相交时的[高画质](22-overlap.png)、[中画质](23-medium.png)和[低画质](24-low.png)。

|清晨|正午|
|---|---|
|![清晨](25-dawn.png)|![正午](26-noon.png)|
|黄昏|夜晚|
|![黄昏](27-dusk.png)|![夜晚](28-night.png)|

[![风暴中的营地](29-storm.png)](29-storm.png)

## Android 14 模拟器

以下为 WebView Shell 的模拟设备截屏。系统栏属于测试环境。这里没有实体手机的拍摄画面。

|触摸移动|保存后重新加载|风暴夜间|
|---|---|---|
|![移动](../android/moved.png)|![地形恢复](../android/reload.png)|![雨夜](../android/wet.png)|

横屏的内页高度只有 296 像素。在岛屿地图向上滑动，点金圈，走到山脚炉完成第一站。转回竖屏、保存、切出、重开，再做一次撤销和重做，探索度仍为 20%。[读档画面](../android/restored.png) · [旋转测试](../android/rotation.json)

![夜间横屏](../android/landscape.png)

|上划查看登陆点|点燃山脚炉后|
|---|---|
|![金圈](../android/map-bottom.png)|![检查防寒层](../android/lit.png)|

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
