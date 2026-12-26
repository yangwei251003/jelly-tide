# 果冻屿 · 孤岛求生

[**手机与电脑直接游玩**](https://yangwei251003.github.io/jelly-tide/)　·　[离线单文件](https://github.com/yangwei251003/jelly-tide/releases/download/v2.0.0/Jelly-Tide-2.0.0.html)　·　[静态网页包](https://github.com/yangwei251003/jelly-tide/releases/download/v2.0.0/Jelly-Tide-2.0.0-web.zip)　·　[版本记录](CHANGELOG.md)

[![游戏主画面与靠岸营地](docs/screenshots/01-title.png)](https://yangwei251003.github.io/jelly-tide/)

<table><tr><td width="150"><a href="https://yangwei251003.github.io/jelly-tide/"><img width="144" src="docs/play.png" alt="扫描进入游戏"></a></td><td>

潮水带走了船帆。你在泊舟岛醒来，岸上有一堆还没熄灭的炭火。把碎木捆成斧柄，装上第一壶淡水，再决定往哪片海走。

**生存探险**　修船冲过海门，或翻过雪山，重启高地信标。

**自由创造**　直接进入任一岛，塑造海岸，搭桥，或以无敌状态下地探索。

</td></tr></table>

[**手机航行手册**](https://yangwei251003.github.io/jelly-tide/guide/)　·　[19 岛实景与地图](docs/atlas/README.md)　·　[玩法截图](docs/screenshots/README.md)　·　[关卡表与数值](docs/content.md)　·　[桌面航程表](docs/journeys.md)　·　[竖屏通关记录](https://yangwei251003.github.io/jelly-tide/guide/#trips)　·　[调研对照](docs/research-v2.md)　·　[测试结果](docs/testing.md)

## 开始游玩

- **手机**　扫码或在支持 WebGL 2 的浏览器中打开上方链接。左下摇杆移动，右手互动、闪避、攻击。也可点地面行走，点物品自动靠近。空地上单指拖动看四周，双指捏合缩放。竖屏可完成游戏，横屏有更宽的操作区。
- **查路线**　[航行手册](https://yangwei251003.github.io/jelly-tide/guide/)可切换实景、大地图和小地图，按地貌、物资或工具搜索。选岛后可复制地址分享，例如[雪线驿道](https://yangwei251003.github.io/jelly-tide/guide/#sea-14)。外岛的准备清单下面还能看[这一段的时间和补给变化](https://yangwei251003.github.io/jelly-tide/guide/#signal-14)，再点路线回到地图。网页不读取玩家存档。
- **第一天**　走动、拾漂流木和燧石、制石刃斧、休息，再读手记。点状态栏可查生病、受伤或失温原因。出发前储存多余材料，带水、食物和绷带。在工作台用 1 份帆布、3 份藤丝和 2 份木料做藤编背架，负重上限从 44 提高到 68。营地外的时间、天气和路途都会消耗补给。
- **远航**　从地图进入群岛航图。前五座探路岛按顺序开放，随后分为修船与呼救两条航线，各五关。三座支线岛与散落的 18 份记录可选做。大地图上的金圈是当前目标，红圈是风险区。返回泊舟岛可整理库存、领取寄存补给。
- **创造**　选“自由创造”，用初始岛列表或航图从任一海域开始。第一次就能选 19 座岛。切换“无敌探索”和“塑形”可随时查看改建效果。左上角岛名打开航图，进度只记录到访和调查。
- **塑形**　横向滑工具条选笔刷，面板可折叠。按住抬高或降低，沿着手指拖动开渠、筑堤或推土。拓印要先点取样区。双指平移缩放，撤销和重做按整笔计。若地表变化造成物件被淹或坡度过大，用“整理”定位。按住潮团的伞面可拖动胶质，再松手观察回弹。

| 岛上营地 | 冰川小径 | 风暴与外伤 |
|---|---|---|
|![竖屏生存](docs/screenshots/12-mobile-game.png)|![雪线驿道](docs/screenshots/mobile-snow.png)|![风暴深夜](docs/screenshots/35-storm.png)|

## 键盘和鼠标

|操作|步行与生存|创造编辑|
|---|---|---|
|WASD 或方向键、Shift|相对镜头移动，按住 Shift 奔跑|平移，按住 Shift 加速|
|鼠标左键|点地面寻路，点物体靠近互动|使用笔刷、放置、选择或移动物件|
|右键拖动、滚轮|旋转、缩放|旋转、缩放，中键平移|
|E / Q|互动 / 换武器|升高 / 降低镜头|
|F / 空格|攻击 / 沿移动方向闪避|—|
|Tab / C / B / R|背包 / 制作 / 建造 / 旋转建造预览|R 旋转物件|
|M / G|本岛地图 / 群岛航图|本岛地图 / 群岛航图|
|J / L / H|手记 / 日志 / 休息|—|
|V|创造档返回塑形|无敌探索|
|Ctrl + D / Delete|—|复制 / 删除|
|Ctrl + Z / Ctrl + Y|—|撤销 / 重做|
|P / Enter / Esc|进入拍照 / 拍下照片 / 返回|相同|
|Ctrl + S|脱战后存档|存档|

## 存档与兼容

- 共 6 个世界槽。游戏写入当前浏览器的本地存储，设置、图鉴与周目纪念单独保存。战斗中推迟保存。暂停、切出和关闭网页不会产生离线生存消耗。
- 原站点和存储键沿用。格式 1 和 2 可迁移到 3。迁移后的旧生存档仍能按原条件完成逃生。创造档的到访与探索按各自世界记录。新建时默认选择空槽，覆盖已有世界需要确认。
- **[换设备前](https://yangwei251003.github.io/jelly-tide/guide/#transfer)**　在“我的存档”中导出世界 JSON，再在另一台设备导入到空位。设置和跨档纪念不随文件迁移。离线文件和网页、不同浏览器之间不会自动同步。清除网站数据、使用隐私窗口或移动离线文件都有可能失去进度。
- 每岛保存最近 80 步编辑、海面和环境设置。内置备份可应对部分写入中断。高密度编辑或多个大世界仍可能耗尽浏览器存储，建议定期导出。每岛总量最多 1,800 个物件，包含原生物件。

## 运行、测试与打包

使用 Node.js 24、npm 11 和仓库内的锁文件。玩家使用已发布网页或离线文件时无需 Node。

```sh
npm ci
npm run dev
```

开发入口为 <http://127.0.0.1:5193/>。另开终端执行下列命令。端到端套件也能自己启动开发服务。

```sh
npx playwright install chromium firefox webkit
npm run lint
npm test
npm run physics
npm run e2e
npm run build
npm run portable
npm run verify:release
npm run verify:touch
npm run verify:insets
npm run verify:network
npm run verify:transfer
npm run verify:stamps
npm run verify:adaptive
npm run verify:distance
npm run verify:startup
npm run verify:placements
npm run verify:trails
npm run verify:march
npm run verify:cycle
npm run verify:returns
npm run verify:relay
npm run atlas
npm run icons
npm run measure:brush
npm run measure
npm run preview
```

- `build` 输出 `dist/`。使用 HTTP(S) 部署其中的全部文件，保留 `assets/`、`mark.svg` 和 `NOTICE.txt`。本地预览入口为 <http://127.0.0.1:4193/>。
- `portable` 输出 `releases/果冻屿-孤岛求生.html`，双击即可离线试玩。`verify:release` 检查离线单文件与静态构建。`verify:touch` 在移动视口用触摸事件操作打包版。`verify:distance` 比较全部 19 岛的远景绘制与近景还原，`verify:adaptive` 限制动画回调以复测动态分辨率，`verify:startup` 依次新开五个 WebKit 进程复核首次打开，`verify:placements` 逐个检查 101 组种子下各岛的初始落点。`verify:cycle` 检查连续 57 次跨岛后的 WebGL 对象和内存。`verify:relay` 在竖屏下从构造的中途档验证两次接力超时、刷新、免费补充与完成。`verify:returns` 生成两条模拟通关档，在发布包导入、重开、继续和导出。`atlas` 按实际航行重新生成地图对照。`icons` 检查物品和资产图集。`physics` 写出物理曲线和 CSV，`measure:brush` 单独测地表网格更新耗时，`measure` 用发布构建采样帧间隔。[完整复现步骤](docs/testing.md)
- `verify:insets` 模拟刘海屏和底部手势区。`verify:transfer` 在 WebKit 触屏和 Chromium 桌面环境之间导入和导出创造档。`verify:stamps` 检查航图的 19 张缩略图。`verify:network` 限速后打开制作工坊，并主动拦截物品和摆件的高清图集，检查内嵌缩略图能否继续显示。`verify:trails` 按通路实际三角面检查岸线，`verify:march` 以固定步长让角色沿路往返。详见[测试数据与适用范围](docs/testing.md)。
- 航行手册为独立静态页面。构建手册需 FFmpeg（开发时使用 8.1.2，启用 libwebp）以及仓库内的实拍图。运行 `npm run guide`、`npm run verify:guide`，将生成的 `releases/guide/` 作为 `guide/` 目录放到网站根目录。网页 ZIP 含手册。游戏本身不依赖手册或 FFmpeg。
- `main` 包含源码、锁文件、测试、素材和文档。`gh-pages` 保存网页静态构建。单文件与 ZIP 放在 [Releases](https://github.com/yangwei251003/jelly-tide/releases)。依赖目录、浏览器档案、测试追踪与个人存档不提交。

## 工程目录

|目录|用途|
|---|---|
|[src/core](src/core) · [src/data](src/data)|时钟、几何计算、物品配方、群岛航线与参数|
|[src/game](src/game)|地形、局部弹性、气候、生存、战斗、寻路、调查、编辑与存档|
|[src/render](src/render)|Three.js 实时几何、材质、海底与海面、折射、昼夜、雨雪和溅水|
|[src/art](src/art) · [src/ui](src/ui) · [src/assets](src/assets)|图集、中文界面、触控、地图与程序化声音|
|[src/app.ts](src/app.ts) · [src/input.ts](src/input.ts)|输入、游戏状态和浏览器生命周期|
|[guide](guide)|可切换 19 座岛的实景、大小地图、物资与风险，含新旧版本对照和测试说明|
|[tests](tests) · [scripts](scripts)|逻辑测试、浏览器回归、打包、验证与数据采样|

## 限制及归属

需要 WebGL 2。几何地形为有限高度场，不能挖出上下重叠的洞层。胶质和海水采用局部弹性与实时着色，触屏设备默认采用中画质，持续掉帧时自动降低内部渲染分辨率，负载恢复后逐档回升。高、低画质固定。低性能设备也可以启用减少动态效果。Android 模拟器、桌面浏览器和移动视口结果见[测试记录](docs/testing.md)。实体手机与原生 iOS Safari 尚未实测。

这是独立原创游戏，与参考游戏的开发商无从属关系。地图、故事、角色和建模为本作独立设计。概念图与部分纹理、物品图集使用图像生成辅助创作，详情见[美术依据](docs/reference/README.md)。程序化声音沿用工程内的 Web Audio 实现，字体使用系统字体栈。项目原创内容在可授权范围内按 [MIT](LICENSE) 发布。[Three.js](https://github.com/mrdoob/three.js) 与 [fflate](https://github.com/101arrowz/fflate) 的许可随 [NOTICE.txt](public/NOTICE.txt) 提供。保留[首版资料记录](docs/research.md)。
