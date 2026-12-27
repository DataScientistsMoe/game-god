<div align="center">

<img src="web/logo.svg" alt="GameGod" width="76">

# GameGod

**为 Mac 上的 Steam 单机游戏准备的本地修改器**

A local trainer and save editor for four Steam games on Apple silicon.

[**下载 macOS 版 · Download**](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip)　·　[English guide](README.en.md)　·　[Wiki](https://github.com/DataScientistsMoe/game-god/wiki)　·　[版本记录](https://github.com/DataScientistsMoe/game-god/releases)

macOS 14+　/　Apple 芯片　/　中文 & English　/　v2.8.0

</div>

![GameGod 游戏库与放置之路的四项倍率](docs/screenshots/idle.png)

## 直接使用

1. **[下载 GameGod-macOS-arm64.zip](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip)**，完整解压到可写目录。已包含桌面应用、Node.js 和四款插件，无需编译。GitHub 下方的 `Source code` 供开发者使用。
2. 在 Steam 安装想玩的游戏，打开一次，保存后退出。双击解压目录里的 **`Setup.command`**。首次设置需联网，按本机游戏版本下载并校验加载器。部分游戏需要 Rosetta 2。
3. 打开 **`GameGod/GameGod.app`**，右上角切换中英文。先看下表，确认游戏需要在何种状态下编辑。也可以用应用旁的 `.command` 打开浏览器版。

应用采用本地签名，未经 Apple 公证。请核实[发行页](https://github.com/DataScientistsMoe/game-god/releases/latest)与 [SHA-256 校验和](https://github.com/DataScientistsMoe/game-god/releases/latest/download/SHA256SUMS.txt)，保留系统安全保护。更新请解压到新目录，保留旧目录里的 `Backups`。安装包不含游戏本体、个人存档或备份。

## 四款游戏能做什么

| 游戏与已核对的 Steam Build | 主要功能 | 什么时候用 |
| --- | --- | --- |
| [放置之路：古神复苏](PathOfIdle/README.md) · 27492202 | 倍率、装备与符文筛选、完美佣兵、3–5 人编队、进度解锁、魔偶升级、异界符石补给 | 模组版进入城镇，先结算冒险 |
| [角斗士公会经理](docs/gladiator-manager.md) · 23600457 | 流派、编队、装备升品、公会建设、锁血、耐力、秒杀、变速、金币返还 | 名册编辑先退出，实时辅助用模组版 |
| [星露谷物语](docs/stardew-valley.md) · 16826371 | 四季备种、自动钓鱼、机器加速、动物照料、六处瞬移、天气与村民好感 | 模组版载入单人农场，睡觉存盘 |
| [双点医院](docs/two-point-hospital.md) · 20226401 | 批量培训、科室补缺、一次确诊、必定治愈、机器耐久、升级和 Kudosh | 进院保存，用速度栏暂停，关菜单后刷新 |

### 从这里找到功能

| 角斗士 · 战斗和消费开关 | 星露谷 · 地图、天气与好感 |
| --- | --- |
| [![角斗士实时开关](docs/screenshots/guild.png)](docs/screenshots/guild.png) | [![地图与社交](docs/screenshots/farm.png)](docs/screenshots/farm.png) |
| **双点医院 · 管理与诊疗** | **放置之路 · 倍率与批量应用** |
| [![医院管理](docs/screenshots/hospital.png)](docs/screenshots/hospital.png) | [![玩法倍率](docs/screenshots/idle.png)](docs/screenshots/idle.png) |

截图来自实际界面，使用示例数据，点击可看大图。界面语言可以切换，游戏内名称和用户自定义名称可能保留原文。关闭局内辅助只停止后续效果。Kudosh 属于整个生涯，恢复医院槽位会影响其中的所有医院。

[完整中文指南](docs/guide.zh-CN.md) · [功能对照与验证范围](docs/trainer-comparison.md) · [安装与恢复](https://github.com/DataScientistsMoe/game-god/wiki/Setup) · [源码构建](docs/guide.zh-CN.md#从源码构建)

## 使用声明

仅供个人研究和获得许可的单机使用。请遵守 [Steam 订户协议](https://store.steampowered.com/subscriber_agreement/#4)和各游戏条款，勿用于联机、竞技或反作弊环境。项目与 Valve 及游戏厂商无关联，按现状提供，不保证兼容性或存档安全。请先独立备份并自行评估风险。

## English

[Download the Mac app](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip) · [English features, screenshots and setup](README.en.md) · [Wiki](https://github.com/DataScientistsMoe/game-god/wiki)

Extract the entire ZIP, run `Setup.command` and open `GameGod/GameGod.app`. Requires macOS 14+ on Apple silicon and compatible Steam builds. For personal research and permitted solo play only. Follow platform and publisher terms. Back up your saves first.
