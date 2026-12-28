# 群岛手册与配置位置

[开始游玩](https://yangwei251003.github.io/jelly-tide/) · [操作和存档](../README.md) · [测试记录](testing-v3.md) · [按出航顺序比较时间与补给](https://yangwei251003.github.io/jelly-tide/guide/#trips)

下文涉及路线解锁与结局条件。天数、气温、药品和材料均为游戏规则。任务耗时用游戏分钟表示，战斗和触控采用现实秒数。

## 如何数关卡

|同一统计口径|1.0.0|2.0.0|3.0.0|
|---|---:|---:|---:|
|可切换、能独立停泊的地图总数|1|19|19|
|泊舟岛内连续步行区域|6|6|6|
|泊舟岛修路关隘|3|3|3|
|独立外岛关卡|0|18|18|
|外岛调查任务|0|69|69|
|外岛可选手记|0|18|18|
|可完成的逃生结局|2|2|2|

每座外岛有独立海岸与路线数据、资源配置、风险区、调查顺序及一份可选记录。海域编号与转场画面一致，配置中 id 从 0 开始。海域 01 是泊舟岛。每座岛的大地图和小地图共用实际地表、航线与坐标。18 张外岛地图就是 18 个关卡，不再把地图和关卡相加。69 次调查中有 7 道判断题、5 处守卫条件和 2 段限时接力。

## 海况与出发

新建生存档可选三档难度。下表以荒野为 1 倍。难度会改变浅滩宽度、岸线起伏、敌人判断与生存消耗。主岛三个关隘都要按顺序修复。创造档用荒野海岸，探索时无敌。看[各岛陆地面积变化](seas.json)和[六种玩法组合](balance.json)。

|难度|区别|敌方移速|受击伤害|饥渴系数|环境威胁|体力消耗系数|
|---|---|---:|---:|---:|---:|---:|
|静湾|宽阔滩岸，野兽易退，物资消耗较慢。|0.83|0.63|0.79|0.75|0.72|
|荒野|按天气备粮，观察兽群的动作与攻击方向。|1|1|1|1|1|
|逆潮|乱礁与暗沟，野兽会截路。风雨中游泳更费力。|1.105|1.18|1.13|1.21|1.19|

走到岸边可以继续往深处游。脚踩到浅滩或桥面时会恢复站立。橙旗是和邻岛相通的浮标，航图也能选“游过去”。角色要先游到浮标才会过海。去远处或怕冷时可以坐船。未解锁的生存关卡仍有海雾，无法借游泳跨过前置条件。

- **留力**　快游、风雨和寒潮更消耗泳力，原地漂浮仍有消耗。上岸歇脚能恢复。耗尽时回流会把人送回出发点，扣生命、加疲劳，并经过 18 分钟。
- **选装备**　[长脚蹼](https://yangwei251003.github.io/jelly-tide/guide/#item-flippers)提高游速，[浮力腰带](https://yangwei251003.github.io/jelly-tide/guide/#item-buoybelt)节省泳力，[潜水衣](https://yangwei251003.github.io/jelly-tide/guide/#item-wetsuit)减少入水降温。[黄铜潜镜](https://yangwei251003.github.io/jelly-tide/guide/#item-goggles)便于找到海底物资。注意剩余耐久。
- **首航**　营地先学采料、做斧与休息，再按左上角的提示去第一座外岛白沫浅湾。到岸后完成三次调查，后续自由安排。可以跳过引导，也可以从手记恢复。首航提示只提供方向和备料建议。

## 去哪一座岛

新生存档先从 02 一路探到 06。想修船，继续 07–11。想发信号，接着走 12–16。17–19 为选做支线。在岛上点金色目标或打开地图前往，完成当前岛主线即开放后继岛屿。海图上的红圈标出风险。带足水、食物及下一段要用的工具，装备余量低于或等于两次时尤其要留意。背包装不下的任务回报可回泊舟岛小屋领取。

表内“前站”指生存模式需要先完成的海域编号。◇ 为选择题，⚔ 为守卫条件，◷ 为限时接力。记录是独立探索项，不会挡住下一关。

|海域|路线 · 前站|地貌 · 天气 · 风险|沿途基础资源|调查顺序|可选记录|
|---|---|---|---|---|---|
|02 白沫浅湾|探路 · 初始|沙湾 · 晴 · 晒滩|漂流木、椰树、虹贝滩、燧石堆、垂丝藤|辨认潮痕 → 捆好缆索 → 放回引航标|破口的油布|
|03 芦汊三角洲|探路 · 02|盐泽 · 雨 · 泥沼|垂丝藤、银叶药草、薄荷丛、野薯苗、椰树|试取水样 → 选择引水口 ◇ → 编滤网|陶缸下的信|
|04 伏松断垣|探路 · 03|山林 · 晴 · 割礁|年轮古木、琥珀木、漂流木、浆果丛、燧石堆、银叶药草|查看伐木账 → 劈开倒木 → 熬制封缝胶 → 升起风向袋|树皮刻字|
|05 残阳盐田|探路 · 04|盐泽 · 晴 · 晒滩|虹贝滩、垂丝藤、燧石堆、椰树、漂流木|量取卤水 → 切断回流 ◇ → 修隔热层 → 取走铅封|油纸上的账目|
|06 双岬分水岭|探路 · 05|峡谷 · 雨 · 湍流|浆果丛、燧石堆、银叶药草、垂丝藤、漂流木、薄荷丛|取西岬方位 → 清出险道 ⚔ → 取东岬记录 → 拼成外海图|折断的钢笔|
|07 钉船墓场|远航 · 06|灯港 · 雨 · 割礁|漂流木、燧石堆、垂丝藤、虹贝滩、年轮古木、椰树|擦亮船厂号 → 撬开压舱箱 ⚔ → 绷紧起重绳 → 拓下龙骨图|船钟|
|08 回鲨环礁|远航 · 07|礁群 · 晴 · 湍流|虹贝滩、椰树、燧石堆、薄荷丛、垂丝藤|点亮西标 → 选择中标颜色 ◇ → 稳住东标 → 确认出水线|呼吸管|
|09 赤松炭谷|远航 · 08|灰烬 · 晴 · 硫雾|年轮古木、漂流木、琥珀木、燧石堆、银叶药草、雾银脉|搜寻隔热布 → 添柴并引火 → 续上窑火 ◷ → 封装焦油|空铁壶|
|10 逆浪风槽|远航 · 09|峡谷 · 风暴 · 寒风|垂丝藤、银叶药草、薄荷丛、漂流木、浆果丛、燧石堆|识读风旗 → 缝补风袋 → 选择背风坡 ◇ → 收下潮汛|裂帆|
|11 鲸骨海门|远航 · 10|礁群 · 雨 · 湍流|虹贝滩、燧石堆、椰树、年轮古木、漂流木、垂丝藤|卸下左闩 → 拉开右闩 → 核对潮流 → 夺回海门 ⚔|鲸须骨笛|
|12 石耳采坑|呼救 · 06|矿脊 · 晴 · 黑潮|雾银脉、燧石堆、星晶簇、残缺刻盘、银叶药草、漂流木|查找轮班表 → 放下矿笼 → 撬开废电机 → 重绕线圈|压扁的帽灯|
|13 折光石林|呼救 · 12|矿脊 · 雨 · 割礁|星晶簇、残缺刻盘、雾银脉、薄荷丛、垂丝藤、椰树|装上原石 → 记录标尺 → 转动镜片 ◇ → 接收闪光|晒白的底片|
|14 雪线驿道|呼救 · 13|冰川 · 寒潮 · 寒风|漂流木、年轮古木、燧石堆、薄荷丛、银叶药草、野薯苗|点燃山脚炉 → 检查防寒层 → 点燃第二炉 → 抵达雪线站|防寒手套|
|15 黑沙缆场|呼救 · 14|灰烬 · 风暴 · 硫雾|雾银脉、残缺刻盘、银叶药草、燧石堆、垂丝藤、琥珀木|拆下绝缘瓷 → 压紧断线 → 接通试灯 → 测试终端 ◷|螺帽串成的环|
|16 静默天台|呼救 · 15|冰川 · 寒潮 · 黑潮|雾银脉、星晶簇、漂流木、银叶药草、残缺刻盘、薄荷丛|架起西天线 → 校准东天线 → 发送回执 ◇ → 取得发射许可 ⚔|台长的眼镜|
|17 潮间药圃|支线 · 03|盐泽 · 雨 · 泥沼|银叶药草、野薯苗、薄荷丛、垂丝藤、椰树|读配药单 → 冲洗药叶 → 清理排水泵|药师的标本|
|18 落星灯船|支线 · 06|灯港 · 风暴 · 湍流|垂丝藤、漂流木、年轮古木、虹贝滩、琥珀木、椰树|绞起尾锚 → 松开左锚 → 放出右锚 ⚔ → 点燃锚灯|带齿钥匙|
|19 旧气象所|支线 · 12|山林 · 寒潮 · 寒风|浆果丛、年轮古木、银叶药草、漂流木、薄荷丛、燧石堆|重置风速盘 → 推算读数 ◇ → 拿回纸轴 → 复原最后一页|半页名册|

在赤松炭谷与黑沙缆场分别有 55 和 64 游戏分钟的接力。超时可以退回上一站重新开始计时。外岛过夜保留该地天气，次日预报属于泊舟岛。

|风险|生存中的影响和应对|
|---|---|
|晒滩|高温耗水，带淡水或薄荷饮，天黑会缓解|
|割礁|尖石划伤皮肤，绕开红褐地带或穿外衣|
|泥沼|陷泥时减速并加重疲劳，沿干地绕行|
|寒风|低温加速失温，穿外衣并吃热食|
|硫雾|烟尘累积内伤，迅速穿过，药汤可调养|
|湍流|浪涌消耗体力与热量，绕开冲刷区|
|黑潮|阴影消耗精神与视野，带一盏灯|

## 浮标、野兽与岛屿乐曲

点击海域可对照[航行手册](https://yangwei251003.github.io/jelly-tide/guide/)的实景和两种地图，查找沿岸新增的可采资源、工具与原声试听。下表按新建世界统计，浮标指相邻岛，生存档还需开通航线。

|海域|浮标相连|常驻威胁|乐曲|
|---|---|---|---|
|[01 泊舟岛](https://yangwei251003.github.io/jelly-tide/guide/#sea-01)|02|礁岸蟹、青藤蝰、野猪、松林虎、刺水母、铃塔守卫|收帆以后|
|[02 白沫浅湾](https://yangwei251003.github.io/jelly-tide/guide/#sea-02)|01、03|礁岸蟹|浪尖拾白|
|[03 芦汊三角洲](https://yangwei251003.github.io/jelly-tide/guide/#sea-03)|02、04、17|湾口鳄、青藤蝰|苇隙的眼睛|
|[04 伏松断垣](https://yangwei251003.github.io/jelly-tide/guide/#sea-04)|03、05|松林虎、野猪|松针下的足迹|
|[05 残阳盐田](https://yangwei251003.github.io/jelly-tide/guide/#sea-05)|04、06|盐池巨蜥、赤尾蝎|盐田里落日两次|
|[06 双岬分水岭](https://yangwei251003.github.io/jelly-tide/guide/#sea-06)|05、07、12、18|岩角羊、野猪、赤腹隼|两侧的风|
|[07 钉船墓场](https://yangwei251003.github.io/jelly-tide/guide/#sea-07)|06、08|白额海鸥、礁岸蟹、舱底大鼠|沉舱敲击|
|[08 回鲨环礁](https://yangwei251003.github.io/jelly-tide/guide/#sea-08)|07、09|环纹海蛇、刺水母、礁岸蟹、白额海鸥|珊瑚环流|
|[09 赤松炭谷](https://yangwei251003.github.io/jelly-tide/guide/#sea-09)|08、10|炭谷豺、洞栖蝠、野猪|微火未灭|
|[10 逆浪风槽](https://yangwei251003.github.io/jelly-tide/guide/#sea-10)|09、11|峡湾海雕、岩角羊、灰脊狼|迎着逆浪|
|[11 鲸骨海门](https://yangwei251003.github.io/jelly-tide/guide/#sea-11)|10|礁岸蟹、刺水母、鲸骨守卫、湾口鳄|鲸骨下的回声|
|[12 石耳采坑](https://yangwei251003.github.io/jelly-tide/guide/#sea-12)|06、13、19|舱底大鼠、矿坑獾、洞栖蝠|盲井|
|[13 折光石林](https://yangwei251003.github.io/jelly-tide/guide/#sea-13)|12、14|赤腹隼、赤尾蝎、岩隙猞猁|折光|
|[14 雪线驿道](https://yangwei251003.github.io/jelly-tide/guide/#sea-14)|13、15|雪线豹、岩角羊、灰脊狼|雪线的红围巾|
|[15 黑沙缆场](https://yangwei251003.github.io/jelly-tide/guide/#sea-15)|14、16|洞栖蝠、炭谷豺、盐池巨蜥|缆车最后一班|
|[16 静默天台](https://yangwei251003.github.io/jelly-tide/guide/#sea-16)|15|驿站棕熊、白夜枭、灰脊狼、守夜者|失声的天台|
|[17 潮间药圃](https://yangwei251003.github.io/jelly-tide/guide/#sea-17)|03|青藤蝰、药圃獴|雨棚下的药草|
|[18 落星灯船](https://yangwei251003.github.io/jelly-tide/guide/#sea-18)|06|舱底大鼠、白额海鸥、刺水母|守灯航班|
|[19 旧气象所](https://yangwei251003.github.io/jelly-tide/guide/#sea-19)|12|灰脊狼、白夜枭、松林虎|雨停之后|

## 泊舟岛与两个结局

|区段|可找到或可进行的内容|进入方式|
|---|---|---|
|泊舟营地|火堆、工作台、小屋、南岸破船|起点，安全半径 6.6，夜袭时例外|
|椰风海岸|木料、椰露、虹贝、燧石、青花鱼|步行|
|薄荷丘陵|薄荷、药草、藤丝、野薯|步行|
|低语雨林|硬木、琥珀树脂、红浆果|漂木断桥 · 木料 ×5、藤丝 ×4|
|石英洞窟|星晶、雾银矿、遗迹碎片、音序|断桥后带煤油提灯，雾锁岩门 · 硬木 ×2、琥珀树脂 ×1|
|风铃高地|三枚风铃、守卫、潮汐信标|读洞窟石碑后修悬铃索桥 · 帆布 ×2、雾银矿 ×3、硬木 ×2|

**潮退时启航**　通过鲸骨海门，回到泊舟岛建修船坞，在破船分四次交料。晴天或雨天 06:00 至 18:00 前脱战后出发。可以提前做船板，分批取仓库里的物资。

|工程|消耗|基础分钟|
|---|---|---:|
|补好龙骨|防水船板 ×3、燧石 ×4|79|
|立桅缝帆|硬木 ×5、帆布 ×4、藤丝 ×4|114|
|封住缝隙|防水船板 ×2、琥珀树脂 ×4、虹贝 ×3|76|
|装载水粮|航海粮 ×4、淡水 ×6、帆布 ×1|45|

**星光有回音**　通过静默天台取得发射许可。在泊舟岛读洞窟石碑，升级工作台制作透镜。修好索桥，在信标嵌入遗迹碎片 ×4、星晶透镜 ×2、雾银矿 ×4。按线索敲响三枚风铃，战胜守卫，交星晶 ×3、琥珀树脂 ×2 充能后发出信号。

达成一个结局后可留岛继续另一条路线。旧版迁移的生存档保留原结局条件，可自选参加外岛航行。新建生存档需完成所选航线。

## 出发前的准备

共 95 种物品，包括 37 种材料、23 种饮食、5 种药品、20 种装备和 10 种加工品。36 类可采资源中有 7 类在水里。新建荒野难度、种子 842719 时，泊舟岛有 105 处采集点。资源采集后按各自周期恢复，雨天有助补给。初始背包负重 44，做藤编背架增加 24。

在格子里选物品可以查看用途、点星收藏、查询在哪里采。拿不下时点“按重量整理”，先存放、使用或丢弃最重的几样。临时整理不会改写上次选择的排序方式。靠近工作台轻点发光处能直接进制作工坊。下面 56 张配方可点名称看食材出处和进一步用途。

|配方|工位|所需物资|基础分钟|
|---|---|---|---:|
|[石刃斧](https://yangwei251003.github.io/jelly-tide/guide/#item-axe)|随身|木料 ×2、燧石 ×1|16|
|[矿镐](https://yangwei251003.github.io/jelly-tide/guide/#item-pick)|工作台|木料 ×2、燧石 ×3、藤丝 ×1|25|
|[石尖长矛](https://yangwei251003.github.io/jelly-tide/guide/#item-spear)|工作台|木料 ×3、燧石 ×2、藤丝 ×1|22|
|[猎弓](https://yangwei251003.github.io/jelly-tide/guide/#item-bow)|工作台|硬木 ×2、藤丝 ×4、琥珀树脂 ×1|34|
|[石箭 ×8](https://yangwei251003.github.io/jelly-tide/guide/#item-ammo)|随身|燧石 ×1、椰露 ×1|9|
|[帆布](https://yangwei251003.github.io/jelly-tide/guide/#item-cloth)|工作台|藤丝 ×3|18|
|[防寒衣](https://yangwei251003.github.io/jelly-tide/guide/#item-coat)|工作台|帆布 ×2、药草 ×2|36|
|[煤油提灯](https://yangwei251003.github.io/jelly-tide/guide/#item-lamp)|工作台|琥珀树脂 ×2、虹贝 ×2、木料 ×1|21|
|[藤编背架](https://yangwei251003.github.io/jelly-tide/guide/#item-pack)|工作台|帆布 ×1、藤丝 ×3、木料 ×2|26|
|[淡水 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-water)|营火|椰露 ×2|12|
|[烤椰露](https://yangwei251003.github.io/jelly-tide/guide/#item-roast)|营火|椰露 ×1|10|
|[鱼薯炖菜](https://yangwei251003.github.io/jelly-tide/guide/#item-stew)|营火|野薯 ×1、青花鱼 ×1、椰露 ×1|24|
|[薄荷饮](https://yangwei251003.github.io/jelly-tide/guide/#item-tea)|营火|淡水 ×1、薄荷 ×2|12|
|[绷带](https://yangwei251003.github.io/jelly-tide/guide/#item-wrap)|随身|藤丝 ×1、药草 ×1|10|
|[药汤](https://yangwei251003.github.io/jelly-tide/guide/#item-broth)|营火|淡水 ×1、药草 ×2、薄荷 ×1|19|
|[风干果片 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-snack)|绒芽|红浆果 ×1、薄荷 ×1|13|
|[防水船板](https://yangwei251003.github.io/jelly-tide/guide/#item-plank)|工作台|硬木 ×3、琥珀树脂 ×1|28|
|[航海粮](https://yangwei251003.github.io/jelly-tide/guide/#item-ration)|营火|鱼薯炖菜 ×1、红浆果 ×1|16|
|[贻贝清汤](https://yangwei251003.github.io/jelly-tide/guide/#item-clamSoup)|营火|贻贝 ×1、淡水 ×1|12|
|[炭烤虾串 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-grilledPrawn)|营火|甜虾 ×2、木料 ×1|10|
|[整蟹焖饭](https://yangwei251003.github.io/jelly-tide/guide/#item-crabRice)|营火|梭子蟹 ×1、野麦 ×2|22|
|[海菜卷 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-algaeRoll)|营火|裙带菜 ×1、野麦 ×2|15|
|[盐焗海胆](https://yangwei251003.github.io/jelly-tide/guide/#item-bakedUrchin)|营火|海胆 ×1、海盐 ×1|14|
|[盐渍鱼干 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-saltFish)|随身|青花鱼 ×2、海盐 ×1|22|
|[青柠水](https://yangwei251003.github.io/jelly-tide/guide/#item-citrusWater)|随身|青柠 ×1、淡水 ×1|4|
|[蜜水](https://yangwei251003.github.io/jelly-tide/guide/#item-honeyWater)|随身|巢蜜 ×1、淡水 ×1|5|
|[山姜茶](https://yangwei251003.github.io/jelly-tide/guide/#item-gingerTea)|营火|山姜 ×1、淡水 ×1|10|
|[莓果麦糊](https://yangwei251003.github.io/jelly-tide/guide/#item-cereal)|营火|红浆果 ×1、野麦 ×1、淡水 ×1|13|
|[蜂蜜麦饼 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-honeyCake)|营火|野麦 ×2、巢蜜 ×1|21|
|[山野菌汤](https://yangwei251003.github.io/jelly-tide/guide/#item-forestSoup)|营火|榛蘑 ×2、野薯 ×1、淡水 ×1|19|
|[果仁叶包 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-trailMix)|随身|胡桃 ×1、红浆果 ×1|7|
|[竹筒鱼](https://yangwei251003.github.io/jelly-tide/guide/#item-bambooFish)|营火|竹筒 ×1、青花鱼 ×1、山姜 ×1|18|
|[青柠拌蟹](https://yangwei251003.github.io/jelly-tide/guide/#item-limeCrab)|营火|青柠 ×1、梭子蟹 ×1|15|
|[鲜虾粥 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-shrimpPorridge)|营火|甜虾 ×1、野麦 ×1、淡水 ×1|19|
|[芦麻绳 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-cord)|随身|芦絮 ×2、藤丝 ×1|9|
|[熟皮 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-leather)|工作台|生皮 ×1、海盐 ×1|21|
|[铜钓钩 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-brassHook)|随身|铜线 ×1、燧石 ×1|7|
|[铁铆钉 ×4](https://yangwei251003.github.io/jelly-tide/guide/#item-rivet)|营火|废铁片 ×1、木料 ×1|16|
|[蜡布 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-oilskin)|营火|兽脂 ×1、巢蜜 ×1、帆布 ×1|18|
|[草木膏 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-salve)|营火|药草 ×1、兽脂 ×1、空罐头 ×1|13|
|[姜莓补剂 ×2](https://yangwei251003.github.io/jelly-tide/guide/#item-tonic)|营火|山姜 ×1、红浆果 ×1、巢蜜 ×1、淡水 ×1|16|
|[加压敷料](https://yangwei251003.github.io/jelly-tide/guide/#item-dressing)|随身|绷带 ×1、帆布 ×1、药草 ×1|9|
|[滤水罐](https://yangwei251003.github.io/jelly-tide/guide/#item-filter)|工作台|空罐头 ×1、木炭 ×2、芦絮 ×1|14|
|[浮力腰带](https://yangwei251003.github.io/jelly-tide/guide/#item-buoybelt)|随身|软木塞 ×3、芦麻绳 ×1|12|
|[黄铜潜镜](https://yangwei251003.github.io/jelly-tide/guide/#item-goggles)|工作台|海玻璃 ×2、铜线 ×1、海珠 ×1|22|
|[长脚蹼](https://yangwei251003.github.io/jelly-tide/guide/#item-flippers)|工作台|蜡布 ×1、竹筒 ×2、芦麻绳 ×1|20|
|[潜水衣](https://yangwei251003.github.io/jelly-tide/guide/#item-wetsuit)|二级工作台|蜡布 ×2、熟皮 ×1、芦麻绳 ×2|38|
|[抄网](https://yangwei251003.github.io/jelly-tide/guide/#item-handnet)|随身|竹筒 ×1、芦麻绳 ×1|11|
|[海钓竿](https://yangwei251003.github.io/jelly-tide/guide/#item-rod)|工作台|竹筒 ×1、芦麻绳 ×1、铜钓钩 ×1|12|
|[芦编斗笠](https://yangwei251003.github.io/jelly-tide/guide/#item-hood)|随身|芦絮 ×3、海鸟羽 ×1|9|
|[防割靴](https://yangwei251003.github.io/jelly-tide/guide/#item-gaiters)|工作台|熟皮 ×1、芦麻绳 ×1、铁铆钉 ×2|24|
|[滤布面罩](https://yangwei251003.github.io/jelly-tide/guide/#item-mask)|工作台|帆布 ×1、木炭 ×1、芦絮 ×1|14|
|[铆钉护臂](https://yangwei251003.github.io/jelly-tide/guide/#item-shield)|工作台|铁铆钉 ×2、熟皮 ×1、废铁片 ×1|22|
|[开路刀](https://yangwei251003.github.io/jelly-tide/guide/#item-cleaver)|工作台|铁铆钉 ×2、废铁片 ×3、硬木 ×1|31|
|[船弩](https://yangwei251003.github.io/jelly-tide/guide/#item-crossbow)|二级工作台|铁铆钉 ×3、硬木 ×2、铜线 ×2、芦麻绳 ×1|42|
|[星晶透镜](https://yangwei251003.github.io/jelly-tide/guide/#item-lens)|二级工作台|星晶 ×3、虹贝 ×3、琥珀树脂 ×1|45|

|设施|建设成本|用途|升级|
|---|---|---|---|
|贝壳床|木料 ×3、藤丝 ×2|睡眠恢复额外提高 36%，不再受地面湿气影响。|绵绵床，恢复提高 68%，睡眠再添 4℃ 暖意。|
|星火篝火|燧石 ×3、木料 ×2|供热、照明和烹煮。|挂锅，烹煮节省 35% 时间，温暖范围扩大。|
|工作台|木料 ×5、燧石 ×3|制作远行工具和船板。|精工台，解锁星晶透镜，工具制作节省 20% 时间。|
|集露器|虹贝 ×3、木料 ×2、燧石 ×2|每 4 小时收集 1 份淡水，最多 4 份。|双层叶杯，每 2 小时一份，最多 8 份。|
|种植盆|木料 ×3、野薯 ×1、药草 ×1|每 8 小时长出块茎和药草，可收获 3 次后再积累。|双层花圃，每 5 小时可收获，多产薄荷。|
|储物箱|木料 ×4、燧石 ×1|提供 50 点营地仓储，不受昏迷和夜袭影响。|每只大箱提供 100 点仓储。|
|木桩围栏|木料 ×2|每段拦截一份夜袭损失，三段即可守住营地。|—|
|修船坞|木料 ×6、燧石 ×4、藤丝 ×2|晾晒船板，在岸边的破船旁开始分段修船。|—|

## 风险与战斗

- 从第 1 天 07:00 开始。教学结束后正常游玩每秒推进 2.46 游戏分钟。制作、修复、调查和睡眠按面板耗时另计。可睡 2、4、8 或 12 小时。
- 泊舟岛前五天依次为晴、雨、寒潮、晴、风暴。第 2 天起每三天及风暴日，如人在泊舟岛，16 时预警，21 时夜袭，23 时结算。围栏、守夜或击退入侵者能减少损失。
- 饱腹低于 16、水分低于 17 会影响行动。注意低于 35℃ 或高于 38.55℃ 的体温，外伤超过 22 会恶化。绷带减外伤 42，药汤减内伤 43。点左上状态看当前原因。昏迷回到所在岛的营地或靠岸点，生命恢复到 65，最多从 3 类普通随身物资各扣 1 件，保留最后一件。
- 24 种敌人有不同的行动方式。避开扇面横扫、直线冲刺和远射落点，反击时注意前摇。猎弓和船弩要备石箭。装备耐久降低时会提醒。
- 三处首领初遇有漫画特写和一声惊叫。选择时暂停计时。点迎战或按 F 留在原地，撤退或按 Esc 回到营地或靠岸点，消耗 12 体力，守卫恢复生命。普通敌人不会触发这段特写。

|武器|距离|伤害|前摇 / 冷却（秒）|击退|新制耐久|
|---|---:|---:|---:|---:|---:|
|徒手|1.56|8|0.12 / 0.54|0.23|—|
|石刃斧|1.91|15|0.22 / 0.71|0.39|26|
|矿镐|1.8|17|0.32 / 0.92|0.44|24|
|石尖长矛|3.03|24|0.21 / 0.78|1.09|38|
|开路刀|2.22|38|0.28 / 0.87|0.9|42|
|船弩|10.3|51|0.42 / 1.64|0.84|38|
|猎弓|8.85|29|0.36 / 1.13|0.42|42|

|岛灵|心愿|作用|
|---|---|---|
|潮团|虹贝 ×1|跟随并提示附近资源。升到二级后，每天第一次睡醒带回一份淡水。|
|绒芽|药草 ×2|赠送风干果片配方。二级后每天帮忙照料一次花圃。|
|铃珠|星晶 ×1|记录铃塔音序。二级后安抚守卫，让它的攻击放慢。|

## 创造模式

从标题选“自由创造”，在初始岛下拉列表或群岛航图选一座岛就能进入。无需先建生存档。用“无敌探索”从编辑视角回到地面，上岸后用“塑形”返回。此模式可以调查、答题、寻找记录和在危险区行走，免伤、免消耗，不靠进度开门。每个档位独立记录造访。新档只把实际落脚的第一座岛计作已到访。

泊舟岛探索率按已踏足的六个陆区计算。外岛按“完成的调查数加已找到的记录数”除以“调查总数加一”计算。全域探索率是 19 座岛探索率的平均值。初始位置、发现、岛间航行与存档不增减生存档的纪念奖励。

每岛 97 × 97 个高度点，间距 0.6。笔刷半径 0.75–11，强度 5%–100%，硬度最高 90%，阶高 0.25–1.4，海平面 −1.8 至 2.6。每岛保留 80 步历史。物件总数上限 1,800，含原生物件。时间、天气、光照与生物活动按岛保存，单独设置，不占撤销次数。

|工具|按下与拖动的结果|
|---|---|
|抬高、降低|向上堆起或向下压低，按住可持续累积|
|平滑|用周围的平均高度柔化陡坡|
|整平|以按下时的高度为基准拉出平台|
|绘制|滩沙、草甸、蒿草、板岩、赤土、松苔、盐壳、积雪、玄武岩、土径、湿泥、砂砾|
|推土|带着地表纹理沿手指方向推移土层|
|开渠|压低中央水道，同时在两侧堆岸|
|筑堤|顺笔迹修连续的堤脊|
|梯田|按阶高把斜坡分成台阶|
|拓印|先点按取样，再到另一处点按或拖动复制地貌|
|还原|只恢复笔刷覆盖区的初始地形与地表。整座岛的其他修改仍在|

## 常用配置

|内容|文件与入口|
|---|---|
|航线、路径节点、前置、地貌、风险与任务条件|[charts.ts](../src/data/charts.ts) 的 `charts`、`permit`、`hazardHelp`|
|关卡生成、上下岛、进度、倒计时|[islands.ts](../src/game/islands.ts)、[voyage.ts](../src/game/voyage.ts)|
|物品、消耗、装备、武器|[catalog.ts](../src/data/catalog.ts) 的 `items`、`recipes`、`weaponStats`|
|时间、资源、建设费用、任务用量、敌人与岛灵|[world.ts](../src/data/world.ts) 的 `tune`、`nodes`、`builds`、`gateCosts`、`boatSteps`、`beaconCost`、`chargeCost`、`enemies`、`spirits`|
|泊舟岛、种子、初始分布与继承|[regions.ts](../src/data/regions.ts) 和 [state.ts](../src/game/state.ts)|
|逐分钟结算、环境和事件|[time.ts](../src/game/time.ts) 和 [actions.ts](../src/game/actions.ts)|
|移动、攻击、结局|[navigation.ts](../src/game/navigation.ts)、[combat.ts](../src/game/combat.ts)、[journey.ts](../src/game/journey.ts)|
|高度场、回弹、笔刷、放置与历史|[terrain.ts](../src/game/terrain.ts)、[elastic.ts](../src/game/elastic.ts)、[editor.ts](../src/game/editor.ts)、[structures.ts](../src/game/structures.ts)|
|校验、压缩、恢复、版本迁移|[save.ts](../src/game/save.ts) 和 [snapshots.ts](../src/game/snapshots.ts)，当前格式为 4|
|大地图、小地图、云层过渡|[cartography.ts](../src/ui/cartography.ts)、[crossing.ts](../src/ui/crossing.ts)|
|难度、游泳与首航|[journey.ts](../src/data/journey.ts)、[swimming.ts](../src/game/swimming.ts)、[guide.ts](../src/game/guide.ts)|
|新物资与物产|[provisions.ts](../src/data/provisions.ts)、[foraging.ts](../src/game/foraging.ts)|
|追击与首领|[pursuit.ts](../src/game/pursuit.ts)、[attacks.ts](../src/game/attacks.ts)、[encounter.ts](../src/game/encounter.ts)|
|分岛音乐与按钮反馈|[score.ts](../src/assets/score.ts)、[ensemble.ts](../src/assets/ensemble.ts)、[contact.ts](../src/ui/contact.ts)、[录制版本](../src/assets/recordings.ts)|
