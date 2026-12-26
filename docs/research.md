# 两个会影响实现的边界问题

先从 [开源游戏目录](https://github.com/bobeff/open-source-games/tree/3a9ab8fc892a2cdadf8989a72ba7624a11e39cec) 筛选了 Cataclysm: DDA、OpenTTD 和 Veloren。前两者分别对应资源消耗和地形编辑，第三个项目的多人架构不适用于本作。以下为源码走查，未运行第三方游戏。

## 一次制作能否在材料发生变化后重复提交

查看 [Cataclysm: DDA 0.H](https://github.com/CleverRaven/Cataclysm-DDA/tree/5d069f2eaccd125d22b53617ba73ce7fab157a9f) 的 README、CMakeLists、LICENSE.txt、src/craft_command.cpp 中的 execute 和 create_in_progress_craft、src/crafting.cpp 中的 can_start_craft 与 consume_items，以及 tests/crafting_test.cpp 的用料、工具和配方案例。选择和执行之间重新核验组件。果冻屿在命令提交时按现存库存复查总量、工位、容量和已装备物，整笔结算。测试覆盖资源不足、快速重复、工具耗尽。原项目主体和内容按 CC BY-SA 3.0 授权，字体、库等有各自许可。未复制代码、文字或资产。

## 一次雕刻如何在不破坏邻格的情况下撤回

查看 [OpenTTD 14.1](https://github.com/OpenTTD/OpenTTD/tree/61342620bc4c0971b28b3578379b53d04d2f11f1) 的 README、CMakeLists、COPYING.md、src/terraform_gui.cpp 和 src/terraform_cmd.cpp。选择区域后提交地形命令，TerraformTileHeight 先记录影响面，CmdTerraformLand 验证再更新，CmdLevelLand 处理高差。果冻屿使用连续高度、软边笔刷与单笔差量，物体按地面取高并检查足迹。测试覆盖海岸、坡面和连续撤销恢复。原项目主体 GPL-2.0，图像、音乐、声音资源另行提供，均未取用。

另外抽看了[岛屿光影](https://www.bilibili.com/video/BV1TjywzjERS/)、[生存流程](https://www.bilibili.com/video/BV1DA4m1L7bh/)和[软体动作](https://www.bilibili.com/video/BV1v3CVzsE2Y/)三段参考视频中的部分画面，用于理解分层水色、行动耗时与受力表现。没有完整观看，也未取用其中的模型、图像、音乐、数值或文案。游戏的几何、材质、图标和声音均独立制作。
