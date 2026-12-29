# <img src="https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/icons/535930.jpg" width="30" alt=""> 双点医院 · Two Point Hospital

添加 / Added **2026-12-27** · 更新 / Updated **2026-12-27**

[English](#english) · [Steam 商店](https://store.steampowered.com/app/535930/?l=schinese) · [下载 GameGod](https://github.com/DataScientistsMoe/game-god/releases/download/v2.14.0/GameGod-macOS-arm64.zip) · [安装与恢复](https://github.com/DataScientistsMoe/game-god/wiki/Setup) · [游戏语言](https://github.com/DataScientistsMoe/game-god/wiki/Game-Language)

Steam Build **20226401** · GameGod **2.8.0** · 插件 **1.3.0**

扩建医院、治疗怪病，也要让每个岗位都有人能上手。只有一名勤杂工时，先让他学日常维修，还是直接学机器升级？

[![医院布局与后勤组的两项培训缺口](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital.jpg)

游戏场景来自 Steam 商店，功能与确认框为早期适配器 1.0.0 的本机截图。以下步骤按 2.8.0 的界面整理。点图查看大图。

<details>
<summary>查看 2.8.0 实际入口</summary>

[![查看 2.8.0 实际入口](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-window.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-window.jpg)

</details>

## 让现有员工补上两个岗位

1. 「启动模组版」后进入生涯医院，**手动存盘 → 用速度栏暂停 → 关闭菜单**。回 GameGod 刷新，核对医院名和槽位。
2. 打开「科室补缺 → 后勤组」。图中缺 2 人，可补 2 人。建议先让勤杂工学「维修」，让助理学「客户服务」。升级机器需要「机械学」，有第二位勤杂工时再考虑分工。
3. 点「只补可培养 2 人」或逐人「加入」，再点「预览并应用」。核对每人占用的培训槽，确认后回游戏检查、手动保存。

[![医院场景与修改预览，资金从 210000 改到 230000，另有维修和客户服务两项培训](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-review.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-review.jpg)

**两名员工为什么显示三项？** 图中还选了医院资金，从 210,000 变为 230,000。只想培训就返回撤掉金额。每批每人学一项资格，不会自动招聘或调岗。升星后刷新「科室补缺」，可用「一键进阶」沿已有方向继续培训。

## 从候诊到治疗

| 遇到的问题 | 功能 | 生效时机 |
| --- | --- | --- |
| 病人来回排队 | 医院管理 → 一次确诊、必定治愈 | 在实际诊断与标准治疗结算时生效，仍需建房和排班 |
| 机器频繁损坏 | 保持机器耐久、开工即升级 | 先开放许可、付费并派勤杂工开工，完成当前一级 |
| 缺人或缺房 | 员工培训、进度解锁 | 可升星或开放房间、机器许可。升星会重置当级经验 |
| 缺资金或 Kudosh | 医院管理 | 资金只改本院。Kudosh 需在生涯单独提交，同时增加余额和累计获得量 |

恢复会回退该槽位的**全部医院**。未收到回执时先刷新核对。生涯有实机验证，沙盒尚未实机验证。

[完整功能与限制](https://github.com/DataScientistsMoe/game-god/blob/main/docs/two-point-hospital.md) · [返回游戏列表](https://github.com/DataScientistsMoe/game-god/wiki) · [图片来源](https://github.com/DataScientistsMoe/game-god/blob/main/docs/screenshots/README.md)

---

## English

[Steam store](https://store.steampowered.com/app/535930/?l=english) · [Mac download](https://github.com/DataScientistsMoe/game-god/releases/download/v2.14.0/GameGod-macOS-arm64.zip) · [Setup and recovery](https://github.com/DataScientistsMoe/game-god/wiki/Setup#english) · [Game language](https://github.com/DataScientistsMoe/game-god/wiki/Game-Language#english)

Build a hospital, treat unusual illnesses and keep every department running. With just one janitor, should you train for repairs or upgrades first?

[![Hospital overview and two staffing gaps in Operations](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-en.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-en.jpg)

Gameplay comes from Steam. The preview uses the English v2.8.0 UI with anonymized examples. Open any image at full size.

<details>
<summary>Show the v2.8.0 entry screen</summary>

[![Show the v2.8.0 entry screen](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-window-en.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-window-en.jpg)

</details>

### Train two people for two gaps

1. **Launch with mods**, open a career hospital and save manually. Pause with the speed bar, close menus and refresh GameGod. Verify the slot and hospital.
2. Choose **Staffing gaps → Operations**. A lone janitor benefits from Maintenance first. Mechanics covers upgrades. In this example an assistant can also learn Customer Service.
3. Choose **Train eligible only** or add people individually. Use **Review & apply**, check training slots, confirm and save manually in game.

[![Review dialog with a funds edit and two training courses](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-review-en.jpg)](https://raw.githubusercontent.com/DataScientistsMoe/game-god/main/docs/screenshots/hospital-review-en.jpg)

Why three changes for two people? The draft also raises hospital funds from 210,000 to 230,000. Remove that row if you only want training. Each employee can learn one qualification per batch. Assignments and hiring stay manual. After promotions, refresh staffing gaps to advance existing specialties.

### Keep the hospital moving

- **Management** covers diagnosis, treatment, needs and machine wear. Patients still need appointments. Upgrades require permission, payment and a janitor to start work.
- **Progress** unlocks rooms, machine upgrade permits and staff promotions. Promotions reset current-rank XP.
- Funds belong to this hospital. Submit Kudosh alone in career mode. Both balance and lifetime totals increase. Check the balance before retrying after a timeout.

Restoring a slot affects **all hospitals in it**. Career mode has been checked in game. Sandbox has not.

[All games](https://github.com/DataScientistsMoe/game-god/wiki#english) · [Releases](https://github.com/DataScientistsMoe/game-god/releases) · [Screenshot credits](https://github.com/DataScientistsMoe/game-god/blob/main/docs/screenshots/README.md)
