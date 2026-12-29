# <img src="https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/icons/2379780.jpg" width="24" alt=""> 小丑牌 · Balatro

[English](#english) · [Steam](https://store.steampowered.com/app/2379780/?l=schinese) · [下载 / Download](https://github.com/DataScientistsMoe/game-god/releases/download/v2.13.0/GameGod-macOS-arm64.zip) · [Wiki](https://github.com/DataScientistsMoe/game-god/wiki) · [游戏语言](https://github.com/DataScientistsMoe/game-god/wiki/Game-Language)

GameGod `main` · Steam Build **17459173** · 添加 / Added **2026-12-27** · 更新 / Updated **2026-12-29**

[安装与恢复](https://github.com/DataScientistsMoe/game-god/wiki/Setup)

> 成就、特殊牌组和逐项解锁已加入 [main 分支](https://github.com/DataScientistsMoe/game-god/tree/main)，v2.13.0 安装包尚未包含这些更新。

### 成就 · 自动对局

从模组主菜单或游戏关闭状态开始。打开「成就」→「待完成」，核对档案，勾选目标后点「完成所选」。想一次处理全部目标，直接点「一键完成剩余」。确认列表后点「备份并开始」。

游戏关闭时显示本机历史，模组连上后核对 Steam 的 31 项成就。Steam 成就在账号下共享，金注胜场、金标和挑战进度按档案统计。已经在别的档拿到成就，也能在当前档补齐这些进度。

- **只差挑战** · 选「规则破坏者」，会跳过已通关的挑战。挑战尚未开放时先用不同牌组赢够场次。
- **金注和金标一起打** · 同时选「完美主义者+」和「完美主义者++」。自动选缺胜场的牌组，最多 20 个小丑槽，最后一关优先带上缺金标的小丑。跳过小盲和大盲，不重掷商店。
- **对局会改哪些内容** · 临时配牌、使用 15 级牌型，按需开放牌组和赌注。选择累计出牌或弃牌会先将不足的对应计数补到 2,499，再实际出牌或弃牌。选图鉴会逐项写入收藏。

**自动开新局会替换当前续局。** 期间不要切换档案或手动出牌。点「停止自动对局」可接手当前局，已保存的进度会保留。练习档和已停用成就的档案不运行自动对局。游戏负责判定并同步成就，恢复本地备份无法撤销 Steam 成就。

### 留住手里的 K，打一张高牌

选「王者留手」后，蓝图复制右侧男爵，默剧演员让留在手中的 K 再次触发。手牌上限保底 11，小丑槽位保底 8。确认保存，启动模组版，在可出牌阶段查看新增卡。

想从「王者留手」改玩「顺同花」？直接切换预览，手牌和小丑槽位会跟着换。只选一套小丑牌，取消流派也会取消附带的多彩选项。

[![出牌与弃牌 · 三套流派](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-zh.png)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-zh.png)

### 搭配与升级

「小牌成长」用蓝图、斐波那契、烂脱口秀演员和小小丑反复打 2。「顺同花」组合四指、捷径和模糊小丑。每局只发一套，已有同名卡会跳过。手里已有小丑时，请调整顺序，让蓝图紧挨要复制的牌。

[![组合](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-build-zh.png)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-build-zh.png)

只想多试几手？选「慢慢选牌」，会补回出牌和弃牌次数。资金、牌型等级和槽位都按最低目标补足。目标分数按百分比降低，每回合只处理一次。另可单独开启免费刷新和新发小丑多彩。

### 商店与卡包

选「逛遍商店」可免费刷新、将货架补至 5 格、把资金补到 100。新开的卡包允许逐张选完，也可以提前跳过。

### 特殊牌组

启动模组版，等手牌发完后打开「特殊牌组」。选好组合点「备份并应用」，然后回游戏自己出牌。每次只处理当前牌组，后来加入的新牌需要再应用一次。

| 玩法 | 怎么打 |
| --- | --- |
| 玻璃同花 | 整副牌变红桃玻璃牌，补齐六六大顺、血石、未断选票和玻璃小丑。每手打五张，试试一次碎两张，再看还差多少张能减到 20。碎牌后不会自动补回。 |
| 万能同花 | 整副变万能牌，搭配四指、捷径、部落和秩序。想打普通同花，挑五张点数分散的牌，看清预览再出。 |
| 传奇召唤 | 获得一张「灵魂」，在游戏中使用它来召唤传奇小丑。 |
| 金注接力 | 非种子、非挑战的金注局中，补到五张缺少金标的小丑。带它们赢下本局，再换下一组。 |

整副转换会覆盖已有强化，保留现有小丑。下方折叠区另有单手配牌、直接精简和补金标。**直接补金标会修改档案里的金注胜场**，与金注接力分开。Steam 成就由游戏判定。

### 图鉴解锁

**赌注** · 勾选「赌注」，选「只升一级」或「逐级到金注」，再点「解锁所选」。例如当前能选绿注，升一级就能选黑注。各牌组独立计算，已开放的等级会跳过。「全部解锁」会逐级开放到金注。

完成后重新打开「新游戏」选牌页。赌注权限随档案保存，仅在 GameGod 模组版生效，不补胜场或标贴。单独开放赌注不会解锁牌组本身。

游戏关闭时，先选独立练习档或当前档案。新版模组运行时，核对「已连接」旁的档案，勾选一类或多类后点「解锁所选」。也可点「全部解锁」。两种方式都跳过已有项，按 5 毫秒间隔逐张处理，实际速度受帧率影响。看到「已保存」后重新打开图鉴，牌组可在下一局选择。

解锁期间也能在「局内辅助」点「核对变更」→「应用并保存」。如果本局已经发过流派卡，新流派会在下一局发放。

独立练习档停用 Steam 成就。写入当前档案会修改收藏进度，可能影响成就。GameGod 会先备份已有存档。

### 实机画面

测试局中能看到 777 资金、11 张手牌、3 张流派小丑和 150 分小盲注。

[![测试局中能看到 777 资金、11 张手牌、3 张流派小丑和 150 分小盲注。](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-game.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-game.jpg)

## English

[Steam](https://store.steampowered.com/app/2379780/?l=english) · [Setup & recovery](https://github.com/DataScientistsMoe/game-god/wiki/Setup#english) · [Download](https://github.com/DataScientistsMoe/game-god/releases/download/v2.13.0/GameGod-macOS-arm64.zip) · [Game language](https://github.com/DataScientistsMoe/game-god/wiki/Game-Language#english)

> Achievements, special decks and individual unlocks are on the [main branch](https://github.com/DataScientistsMoe/game-god/tree/main). The v2.13.0 download predates these changes.

### Achievements and autoplay

Close the game or return to the modded main menu. Open **Achievements → Remaining**, verify the profile, pick your goals and click **Complete selected**. To run the entire list, click **Complete remaining** without selecting anything. Review the changes and choose **Back up & start**.

The offline view uses local history. Connect the mod to check all 31 Steam achievements. Steam unlocks are shared across profiles. Deck wins, Joker stickers and challenges are tracked per profile, so you can finish those milestones on another save.

- **Challenges only** · Choose **Rule Breaker** to skip completed challenges. If Challenge mode is locked, GameGod wins with different decks first.
- **Gold wins and stickers** · Select **Completionist+** and **Completionist++** together. GameGod chooses unfinished decks, opens up to 20 Joker slots and adds missing Jokers before the last Boss. It skips Small and Big Blinds and never rerolls the shop.
- **What changes** · Autoplay prepares cards, uses level 15 hands and opens decks and stakes as needed. Selected career counters below 2,499 are raised to 2,499 before a play or discard. Collection goals save individual entries.

**A new run replaces your existing run.** Avoid changing profiles or playing manually during autoplay. Use **Stop autoplay** to take over without losing saved progress. Practice and achievement-disabled profiles are excluded. The game checks and syncs achievements. Restoring a local backup cannot reverse Steam unlocks.

### Hold Kings, play High Card

Choose Kings in hand. Blueprint copies Baron on its right, and Mime retriggers Kings held in hand. This sets floors of 11 cards and 8 Joker slots. Save, launch with mods and enter a playable hand.

Switch from the Kings preview to a straight flush to adjust hand size and Joker slots together. Only one Joker build can be active. Removing it clears its Polychrome option.

[![Hands · Joker builds](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-en.png)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-en.png)

### Builds and progression

Little giants combines Blueprint, Fibonacci, Hack and Wee Joker for repeated 2s. Easy straights uses Four Fingers, Shortcut and Smeared Joker. One kit is dealt per run. Existing Jokers are kept, so move Blueprint immediately left of the card you want to copy.

[![Build](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-build-en.png)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-build-en.png)

Take your time refills hands and discards. Money, hand levels and slot limits are floors. The blind percentage applies once per round. Free rerolls and Polychrome for newly dealt Jokers are separate options.

### Shop and packs

Choose **Shop spree** for free rerolls, at least five shop slots and a $100 cash floor. Pick every card in a new pack or skip the remaining choices.

### Special decks

Launch with mods and wait for a playable hand. Open **Special decks**, choose a combination and click **Back up & apply**. Play the hand yourself. Cards added later keep their original enhancements unless you apply the deck again.

| Build | How to play |
| --- | --- |
| Glass Hearts | Convert the deck to Glass Hearts with Oops! All 6s, Bloodstone, Hanging Chad and Glass Joker. Play five at a time and track the shrinking deck down to 20. Shattered cards stay gone. |
| Wild Flush | Turn every card Wild with Four Fingers, Shortcut, The Tribe and The Order. For a plain Flush, spread the five ranks out and check the preview. |
| Legendary summon | Use The Soul in game to summon a Legendary Joker. |
| Gold Stake relay | In an unseeded, non-challenge Gold Stake run, bring up to five Jokers missing gold through a win, then repeat with a new group. |

Full-deck changes replace enhancements and keep existing Jokers. Expand **Single hands & direct edits** for prepared hands, trimming and stickers. **Filling stickers directly changes profile win records.** The game decides Steam achievement eligibility.

### Collection

**Stakes** · Select **Stakes**, choose **Next stake only** or **Step up to Gold**, then **Unlock selected**. A deck with Green available advances to Black. Each deck starts at its own limit. **Unlock all** opens each level through Gold.

Reopen **New Run** to refresh the picker. Extra stakes persist per profile and work only with the GameGod mod. This adds no wins or stickers and leaves locked decks locked.

With the game closed, choose a separate practice save or your current profile. While the updated mod is running, check the connected profile and choose **Unlock selected** or **Unlock all**. Both skip owned items and process missing entries individually at 5 ms intervals. Actual speed depends on frame rate. Reopen the collection when the progress bar says **Saved**. New decks are available next run.

During an unlock, use **Review → Apply & save** to update your loadout. If you already received a build this run, the new build will be dealt next run.

Practice disables Steam achievements. Updating your regular profile changes collection progress and may affect achievements. GameGod backs up existing saves first.

### In game

The test run shows $777, 11 cards in hand, three build Jokers and a 150-chip Small Blind.

[![The test run shows $777, 11 cards in hand, three build Jokers and a 150-chip Small Blind.](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-game.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/balatro-game.jpg)
