# 安装与恢复 · Setup & recovery

[ZIP](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip) · [SHA-256](https://github.com/DataScientistsMoe/game-god/releases/latest/download/SHA256SUMS.txt) · [版本 / Releases](https://github.com/DataScientistsMoe/game-god/releases)

## 中文

1. 使用 Apple 芯片 Mac，macOS 14 或更新版本。已打包 Node.js 和插件。保留整个解压目录，游戏需要自行在 Steam 安装。部分游戏和加载器需要 Rosetta 2。
2. 首次设置前退出游戏。双击 `Setup.command`，按 Steam 清单匹配版本并联网校验所需依赖。已完成的项目会跳过。游戏新增后可再次运行。更换发行版时解压到新文件夹。
3. 打开 `GameGod/GameGod.app`，或用旁边的启动脚本打开本机浏览器页面。应用采用本地签名，未经 Apple 公证。若系统拦截，请核对来源和校验和，保留系统保护。
4. 操作前独立备份。内置备份来自磁盘存档，可能不含尚未存盘的进度。退出游戏并等待云同步结束，再在对应游戏的备份页核对槽位和时间。放置之路请按[专项恢复步骤](https://github.com/DataScientistsMoe/game-god/blob/main/PathOfIdle/README.md)处理。旧包的备份保留在原目录。

**打开后先看游戏状态。** 下图是 2.8.0 的角斗士页面。「离线可编辑」时可以改名册。上方战斗开关要启动模组版、连接游戏后才可用。

[![GameGod 2.8.0 · Gladiator Guild Manager](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/guild-window.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/guild-window.jpg)

## English

1. Use an Apple silicon Mac running macOS 14 or newer. The ZIP includes Node.js and the plugins. Keep the entire extracted folder together. Install games through Steam. Some titles and loaders require Rosetta 2.
2. Close games and run `Setup.command`. It matches installed builds and downloads verified dependencies. Rerun when installing another game. Extract updates to a new folder.
3. Open `GameGod/GameGod.app` or the browser launcher beside it. The app is ad hoc signed and unnotarized. Verify the source and checksum. Keep system protections enabled.
4. Keep independent backups. Disk snapshots exclude unsaved play. Exit and wait for cloud sync before selecting a backup. Check the slot and timestamp. Restore Path of Idle only with the game closed, using the matching season and slot. Retain the previous package’s Backups directory.

**Check the game state first.** This v2.8.0 guild screen allows offline roster edits. Battle switches above the roster require an active mod connection.

[![GameGod 2.8.0 · Gladiator Guild Manager](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/guild-window-en.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/guild-window-en.jpg)

## 校验下载 · Verify your download

Save both files in the same directory. 在两个文件所在目录运行以下命令。

```sh
shasum -a 256 -c SHA256SUMS.txt
```

[返回 / Home](https://github.com/DataScientistsMoe/game-god/wiki)
