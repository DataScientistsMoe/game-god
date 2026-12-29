# 游戏语言 · Game language

[English](#english) · [全部游戏 / All games](https://github.com/DataScientistsMoe/game-god/wiki) · [安装与恢复 / Setup](https://github.com/DataScientistsMoe/game-god/wiki/Setup)

## 中文

**适用版本**　自 v2.13.0 起可用。[下载 GameGod v2.14.0](https://github.com/DataScientistsMoe/game-god/releases/download/v2.14.0/GameGod-macOS-arm64.zip)

### 想让星露谷的村民说中文？

1. 保存并正常退出游戏，等 Steam 云同步完成。
2. 在 GameGod 左侧选《星露谷物语》，在标题下方的「游戏语言」点 **简体中文**。
3. 看到「已保存，下次启动生效」后打开游戏。想切回英文，按同样步骤点 **English**。

![星露谷物语的游戏语言已保存为简体中文](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/game-language-zh.png)

10 款游戏都能单独设置。右上角的中文和 EN 只控制 GameGod 界面。切换《双点医院》的文字时会保留配音，《哈迪斯》则跟随当前档案。

### 按钮无法点击怎么办？

| 看到的情况 | 下一步 |
|---|---|
| 语言已高亮 | 这是当前设置，直接启动游戏即可。 |
| 游戏默认 / 其他语言 | 游戏可能跟随 Steam 或系统，也可能使用第三种语言。点想要的语言可明确指定。 |
| 提示游戏运行中或设置已变化 | 退出游戏，等同步完成，点语言旁的刷新按钮再选。 |
| 提示缺少设置或有多个档案 | 先在游戏内选好档案并正常退出。若仍无法判断该改哪个账号，请在游戏内切换。 |
| 版本不匹配或无法识别设置 | 检查 Steam 更新是否完成。若仍不支持，请保留原文件，使用游戏自带的语言选项。 |

### 备份与切回

GameGod 在写入前会备份已有设置，每个设置文件只保留上一份副本，位置为 `Backups/GameLanguage/<Steam App ID>/`。《新闻大厦》只备份语言编号。《放置之路》和《角斗士公会经理》的语言与其他全局数据共用文件。**只想改回语言时，直接点原来的语言**，用旧文件覆盖可能回退其他进度。

## English

**Availability**　Available since v2.13.0. [Download GameGod v2.14.0](https://github.com/DataScientistsMoe/game-god/releases/download/v2.14.0/GameGod-macOS-arm64.zip)

### Play Stardew Valley in Chinese while keeping GameGod in English

1. Save and quit the game. Wait for Steam Cloud to finish syncing.
2. Select Stardew Valley in GameGod. Under **Game language**, click **简体中文** (Simplified Chinese).
3. When you see **Saved for next launch**, start the game. To switch back, follow the same steps and choose **English**.

![English GameGod interface with Simplified Chinese selected for Stardew Valley](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/game-language-en.png)

Each of the ten supported games has its own setting. The top-right switch controls GameGod’s interface. Two Point Hospital keeps your voice-over selection. Hades uses the active profile.

### What if the control is unavailable?

| What you see | What to do |
|---|---|
| A highlighted language | That language is already selected. Start the game. |
| Game default or Other language | The game may follow Steam or macOS, or use a third language. Pick either button to set an explicit preference. |
| Game running or settings changed | Quit the game, wait for sync, then click the refresh icon beside the language buttons. |
| Missing settings or multiple profiles | Open the game, select a profile and quit normally. If GameGod still cannot identify the account, change the language in the game. |
| Unrecognized settings or unsupported build | Check that Steam has finished updating. If the build is still unsupported, leave the files intact and use the in-game menu. |

### Backups and switching back

Before writing, GameGod backs up existing settings in `Backups/GameLanguage/<Steam App ID>/`. It keeps one previous copy per settings file. News Tower stores just the language index in the backup. Path of Idle and Gladiator Guild Manager share their language file with other global data. **To switch back, select your previous language.** Restoring an older file could also roll back progress.
