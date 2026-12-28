# 从冬日营地到群岛远航

> 旧版归档。下文的测试数据和图片固定在 2.0.0，在线游戏与手册随正式版更新。查看 [3.0 变化](v3-notes.md)和[新版测试](testing-v3.md)。

调研截至 2026-12-26。改版基线为[果冻屿 v1.0.0](https://github.com/yangwei251003/jelly-tide/tree/v1.0.0)。以下将平台信息、玩家经历与本作的原创取舍分开记录。

## 先看改了什么

|原版程序运行画面|改版后程序运行画面|
|---|---|
|![原版初醒](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/before/02-camp.png)|![帐篷与营火](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/screenshots/02-camp.png)|
|![原版制作](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/before/04-recipes.png)|![工具、装备和食物](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/screenshots/04-recipes.png)|
|![原版单岛](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/before/08-editor.png)|![泊舟岛地貌与塑形工具](https://raw.githubusercontent.com/yangwei251003/jelly-tide/v2.0.0/docs/screenshots/08-editor.png)|

原图取自[首版发布提交](https://github.com/yangwei251003/jelly-tide/tree/d98eaf19dc958f524fc80437c1f64c369dd5236e/docs/screenshots)。右栏是相同功能在新版网页上的效果。[美术概念图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/reference/README.md)单列展示。可停靠地图由 1 张增至 19 张，新增的 18 张即为 18 个独立外岛关卡。原岛六片步行区域和三处修路关隘继续保留。[全部海域和任务](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/content.md)及[各岛实景、大地图与小地图](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/atlas/README.md)可逐岛对照。

## 究竟是哪一版

* 调研对象为[《荒野日记：孤岛》](https://www.taptap.cn/app/36716)，与《荒野日记》区分。TapTap 列明开发空释、发行五十一区工作室，页面收录发行日为 2017-01-24。[安卓详细资料](https://www.taptap.cn/app/36716/all-info)列有 2023-08-24 的 1.8.9.0（23082301）、2022-01-17 的 1.8.8.1 和 2020-10-30 的 1.8.6.1。
* [中国区 App Store](https://apps.apple.com/cn/app/id1246083840) 是另一条版本线。[Apple 返回值](https://itunes.apple.com/lookup?id=1246083840&country=cn)列开发者 Suzhou sector 51 Network Technology Co., Ltd.，首发 2017-08-29，1.2.5 的版本日期为 2026-03-08 23:15 UTC，即北京时间 3 月 9 日。
* 下列是 B 站作品的发布日和播放器时间。逐点定位抽查 47 帧，未连续通看，未看到可证实安装包号的画面。按图像判断当时具体局面，不用视频年份推定平台版本、掉率或所有角色的规则。片段可能经过剪辑、加速。没有把原作素材放入本项目。

## 四位玩家的画面记录

|作品|可回看的时间点与观察|
|---|---|
|逢小枫 · 2021-02-16 · [新手如何过冬](https://b23.tv/LDkSPHS) · 05:46|[00:06](https://www.bilibili.com/video/BV1Bv411a7Wm/?t=6) 第 34 日、积雪和零下气温同时出现。00:29 伐木余量与损耗，00:59 海岸收益与恢复，01:31 食物详情。[02:04](https://www.bilibili.com/video/BV1Bv411a7Wm/?t=124) 前往河流耗时半小时，02:45 丘陵药材和动物，03:21 制药，03:44 仓库。04:18 第 50 日降到 −19°C 时看松木，[04:50](https://www.bilibili.com/video/BV1Bv411a7Wm/?t=290) 火堆列出燃料、耗时和取暖。05:19 雪中营地，05:38 片尾。远行时间会改变取暖前还剩多少准备机会。|
|起个这破名 · 2024-01-30 · [难民级通关全流程](https://www.bilibili.com/video/BV1DA4m1L7bh/) · 74:00|00:15 是否接受引导，01:00 移动，08:08 雪中棚屋。[15:32](https://www.bilibili.com/video/BV1DA4m1L7bh/?t=932) 鱼类遭遇同时提示距离与 9/12 进度，28:51 雨林 12/12 在拾取和储物间取舍。[42:10](https://www.bilibili.com/video/BV1DA4m1L7bh/?t=2530) 沼泽 4/9 鳄鱼，54:45 荒漠 6/25 蝎子，68:49 喂鹰或离开。地区改变了威胁和消耗。|
|梨子酱-baby · 2022-04-16 · [五天破风口逃离](https://www.bilibili.com/video/BV1dS4y1w7mW/) · 19:56|[00:13](https://www.bilibili.com/video/BV1dS4y1w7mW/?t=13) 与 00:33 出发警告及负重 47/70 到 70/70。01:48 提防熊，02:47 熊，04:45 野猪，05:35 鱼。[06:51](https://www.bilibili.com/video/BV1dS4y1w7mW/?t=411) 沼泽的威胁与装备，07:34 狼，09:00 研究所的蛇，10:10 消耗品详情，10:41 背包天赋。12:40 猴，13:45 研究员，15:24 战利品，16:57 变异犬，18:05 箱子，18:44、19:01 携带选择，[19:29](https://www.bilibili.com/video/BV1dS4y1w7mW/?t=1169) 逃离结算。连续战斗让工具寿命有价值。|
|米奇不妙咯 · 2024-02-07 · [通关方式盘点](https://www.bilibili.com/video/BV1fm411Q7f7/) · 剪辑对照|00:03 选择与 00:24 角色背景，[00:47](https://www.bilibili.com/video/BV1fm411Q7f7/?t=47) 多层路线，01:13 谜题，01:38 战斗。02:10、02:33、02:48 不同救援和灾变收尾。用来对照路线差异，剪辑顺序不代表解锁顺序。|

另外对照玩家关于[资源再生和备用武器](https://www.taptap.cn/moment/424126183450349336)（2023-07-01）、[备冬、木料、木筏](https://www.taptap.cn/moment/297398898828250418)（2025-05-22 编辑）、[角色开局差异](https://www.taptap.cn/moment/608092973707561191)（2024-11-20 编辑）以及[洞穴与逃生前置条件](https://www.taptap.cn/moment/15215609360942166)的记录。玩家经验用于设计问题，具体数值重新平衡。

## 改版前的差距与可验证的设计目标

|维度|观察依据|原工程|本次改进与检查方式|
|---|---|---|---|
|地图|全流程 28:51、42:10，盘点 00:47|1 张连续地图内有 6 个地貌和 3 座桥，跨海没有目的地|保留基地作为补给点。按航线、陆脊、水道及码头位置分别绘制岛形。大图与小图读取同一份地形、路线、人物和标点，检查行走与改地后的对应关系。|
|关卡|全流程 15:32、54:45，盘点 01:13|没有独立选关，修船和点灯是两条结局|让连续任务带出分支，给每段一个可操作的终点，显示已完成、可前往与阻断原因。选择创造时直接允许初访任意一关，存档隔离。|
|生存|过冬 02:04、04:18、04:50|有饥渴、睡眠和采集，时间压力集中在一次行动|把航程、暴露和天气纳入出发判断。触发风险时提示实际损失来源和应对办法。检验能否撤回基地重新准备。|
|人物|五天 00:13、06:51，盘点 00:24|主角和生物大头圆润，工具偏符号化|以背包、防雨布、绑腿、靴和手持物说明主角职业与负重，给胶质伙伴保留透光及阻尼。看近景、步态和手部接触。|
|道具|过冬 01:31、03:21，五天 10:10、18:44|已有 34 类物品和 19 个配方，缩小后易混|按轮廓、刃口、绳结、木纹和包装分辨材料。工作坊同时查看所需、持有、工位和可操作原因。核对每个图标和触区。|
|界面|全流程 00:15、15:32，五天 00:33|小屏需来回翻找目标和状态|把下一步、缺口、时间和风险放在行动附近。区分手势、键帽和鼠标，检查竖屏与横屏是否遮挡。|
|环境|过冬 00:06、05:19|亮色与圆滑表面削弱暴露感，地貌间缺少过渡|用浅滩折射、岸石磨损、降雨溅水和危险暗角表达风险，云层覆盖时替换地貌。分别看高低画质和雨夜叠加。|

## 海水与胶质

抽看[光照与海岛](https://www.bilibili.com/video/BV1TjywzjERS/) 00:02、00:21、00:45、01:11 的水边明暗和[软体](https://www.bilibili.com/video/BV1v3CVzsE2Y/) 00:03、00:05、00:09、00:15 的形变及高光。自然参照包括 [NASA 浅滩与海槽](https://science.nasa.gov/earth/earth-observatory/little-bahama-bank-89060/)、[美国国家公园潮间带](https://www.nps.gov/olym/learn/nature/tidal-life.htm)与[海月水母](https://www.montereybayaquarium.org/animals-the-ocean/animals-a-to-z/moon-jelly)。海水颜色同时受深度、底质、悬浮物和天光影响。本作把浅水透底、深水吸收、掠射反光拆开调节，让玩家一眼读出海床起伏。[原创概念图及生成提示](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/reference/README.md)记录了取景和用色。

## 实现参考与许可

从[开源游戏目录](https://github.com/bobeff/open-source-games/tree/3a9ab8fc892a2cdadf8989a72ba7624a11e39cec)比较 Shattered Pixel Dungeon 与 Mindustry，后者的分区选择和独立保存更贴合本作。按 [Mindustry v146](https://github.com/Anuken/Mindustry/tree/26b66f9bdbd3a77b32f10f3cb350a9a737d5f012) 走查 README、LICENSE、build.gradle 与下列源码。上游使用 Gradle，桌面入口 `gradlew desktop:run`。本次未编译第三方项目。

* [PlanetDialog](https://github.com/Anuken/Mindustry/blob/26b66f9bdbd3a77b32f10f3cb350a9a737d5f012/core/src/mindustry/ui/dialogs/PlanetDialog.java) 在选择时判定资格，再向控制层提交区域。本作要求创造和生存的资格判定相互独立。
* [Control](https://github.com/Anuken/Mindustry/blob/26b66f9bdbd3a77b32f10f3cb350a9a737d5f012/core/src/mindustry/core/Control.java) 的 playSector 先收好当前进度再加载旧区或生成新区。另查 [Saves](https://github.com/Anuken/Mindustry/blob/26b66f9bdbd3a77b32f10f3cb350a9a737d5f012/core/src/mindustry/game/Saves.java) 与 [Sector](https://github.com/Anuken/Mindustry/blob/26b66f9bdbd3a77b32f10f3cb350a9a737d5f012/core/src/mindustry/type/Sector.java) 对局部状态的保存。果冻屿将角色行囊与各岛地表分开管理。
* [ApplicationTests](https://github.com/Anuken/Mindustry/blob/26b66f9bdbd3a77b32f10f3cb350a9a737d5f012/tests/src/test/java/ApplicationTests.java) 的 testSectorValidity 与存取用例启发逐岛检查出生点、路线与重入。沿用[制作与地形编辑的走查](https://github.com/yangwei251003/jelly-tide/blob/v2.0.0/docs/research.md)。上述项目代码及素材权利独立，Mindustry 代码为 GPLv3，本作只借鉴设计方法。无代码、地图、文案、美术或音频移植。
