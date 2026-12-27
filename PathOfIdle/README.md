# 放置之路综合面板

macOS 面板使用 Swift 和 AppKit，游戏内插件使用 C# 和 MelonLoader。`Source/EditorController.swift` 是综合面板入口，`Source/PathOfIdleGameEditor.cs` 和 `Source/BattleMultipliers.cs` 是当前插件源码。`SpeedController.swift` 和 `PathOfIdleSpeedPanel.cs` 是旧版速度面板源码。

2.5.0 插件编译时还需一并包含 `Source/Perfect*.cs`。其中 `PerfectHeroes.cs` 负责名册和创建佣兵，`PerfectTeams.cs` 生成编队方案和当前可用操作，`PerfectFormationApply.cs` 校验名册、执行编队和强化，`PerfectCatalog.cs` 定义补充流派和定位，`PerfectEquipment.cs` 与 `PerfectRunes.cs` 负责配装、词条和镶嵌。新功能入口位于 GameGod 的「完美佣兵」。

本机编译产物在仓库同级的 `Game-God-Builds/PathOfIdle/`。先打开 Steam，再打开其中的 `放置之路综合面板.app`，点击「启动模组版」。运行目录内的 `PathOfIdle.app` 链接指向现有 Steam 安装，面板和插件通过同目录下的 `Control/Editor/` 通信。

`Info.plist` 是面板的应用配置，`UserData/Loader.cfg` 是加载器配置。两个启动脚本部署时需与面板、`Mods/`、`MelonLoader/` 和 `runtime/` 放在同一目录。运行时文件和日志在产物目录产生。
