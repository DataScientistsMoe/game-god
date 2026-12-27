# 插件对照和验证记录

## GameGod 2.10.0 · 2026-12-27

| 游戏与对照 | 已接入 | Mac 实测与范围 |
|---|---|---|
| [Balatro · WeMod](https://www.wemod.com/cheats/balatro-trainers) · [DebugPlus](https://github.com/WilsontheWolf/DebugPlus) | 出牌、弃牌、资金、免费刷新、槽位、目标分数、牌型等级、流派发牌、多彩和图鉴 | Build 17459173。新档进入小盲注，目标 300 降至 150，手牌 11 张、资金 777，蓝图、男爵和默剧演员入场，弃牌后恢复次数。全解锁标志在测试档中回读成功。未逐一验证所有牌组和挑战规则。 |
| [Alliance · WeMod](https://community.wemod.com/t/kingdom-rush-5-alliance-td-cheats-and-trainer-for-steam/321878) · [社区模组](https://www.nexusmods.com/kingdomrush5alliancetd/mods/1) | 金币保底、生命、主动技能、回血、普通敌人生命、战斗速度、编队、英雄技能、补给与主线 | Build 22337238。副本回读 19 份英雄记录，经验阈值 115,300，宝石 12,345，已有道具补至 38。第 5 关验证双龙和先锋两队，金币分别为 5,432 与 3,210。未遍历全部英雄技能和首领。 |
| [Vengeance · WeMod](https://community.wemod.com/t/kingdom-rush-vengeance-tower-defense-cheats-and-trainer-for-steam/190142) · [Ironhide 官方恢复档](https://support.ironhidegames.com/support/solutions/articles/4000179442-lost-my-steam-save-game-) | 开局金、赏金、低造价、漏怪保护、高生命、经验与伤害倍率、技能和科技点、低冷却、普通敌人 1 血、刷怪节奏、编队、基础战役与挑战 | Build 22944017。新档核对 96 星、两类挑战各 31 关，第 18 关确认阿斯拉 10 级和五座塔都可选。再次启动已验证原配置不会叠乘。保留 DLC 购买状态和扩展关卡。 |

《复仇》使用 Mac 版的配置和本地存档。金币由开局补足、低造价和赏金组合提供，生命强化仍可能受伤，波次控制调整出兵间隔，不改变全局时钟。未实测所有关卡、所有技能的倍率和极端数值。测试使用隔离用户目录，未覆盖云端同步。

## GameGod 2.9.0 · 2026-12-27

采用各游戏可用的本地接口。下表对照公开功能分类，数值和触发时机可能与其他平台不同。

| 游戏和参照 | GameGod 操作 | 验证范围 |
|---|---|---|
| [Hades · WeMod](https://community.wemod.com/t/hades-cheats-and-trainer-for-steam/103880) | 免伤、金币保底与消费返还、快速击杀。另有进房回血、两种祝福组合、资源和武器、形态、圣镜解锁 | 在 Build 10929685 的独立副本进入冥王殿，黑暗由 10 补至 12,345。Lua 测试覆盖空槽保留、跨房补给、伤害来源、金币返还、双面天赋与形态。未逐一实战验证祝福和首领 |
| [Terraria · WeMod](https://www.wemod.com/cheats/terraria-trainers) | 生命、魔力、呼吸、移速、穿墙、高跳、堆叠与三类伤害。另有召唤、探矿、职业套装、物品、永久增益与旅行研究 | Build 27049944 新建本地经典角色和世界。验证职业包、空位变化、辅助关闭、拒绝经典角色全研究、保存退出后角色列表 500 生命和 200 魔力。未实测旅行角色研究全表 |
| [Stardew Valley · WeMod](https://www.wemod.com/cheats/stardew-valley-trainers) · [CJB](https://github.com/CJBok/SDV-Mods/blob/master/CJBCheatsMenu/docs/README.md) · [原生命令](https://stardewvalleywiki.com/Modding:Console_commands) | 17 种局内辅助、26 种独立操作、配方、上限和堆叠数量。清理只移除杂物，箱子选最近的普通箱，现有配方记录与作物保留 | Build 16826371 独立新档测试 SMAPI 连接、十项辅助与四项进度一起提交、上限和齐钻回读、背包扩容至 36 格、赌场币、发色、核桃、时间、降雨和出货箱。位置、季节限定动作未逐项验证 |
| [News Tower · WeMod](https://community.wemod.com/t/news-tower-cheats-and-trainer-for-steam/373712) · [社区模组](https://www.nexusmods.com/newstower/mods/3) | 经营、招聘、员工需求、技能、采编、耐久、照明与物料。另有地图和建造解锁 | Build 26082946 用复制的报社验证连接、经营数值、员工和地图功能批量提交。订阅从 900,020 设为 920,001，重复提交保持不变，下调至 910,000。未跨完整报纸周核对所有持续效果 |

自动化覆盖版本能力、数值边界、互斥、单操作限制、英文本地化和原有功能。执行方式如下。

```sh
npm ci
node_modules/.bin/tsc --noEmit
node_modules/.bin/esbuild tests/*.test.ts --bundle --platform=node --format=esm --out-extension:.js=.mjs --outdir=../Game-God-Builds/tests/unit
node --test ../Game-God-Builds/tests/unit/*.mjs
lua tests/hades.lua
```

首次加载游戏副本前要有充足磁盘空间。备份只覆盖游戏写到本机的文件。《泰拉瑞亚》测试中直接关闭窗口曾触发音频模块退出异常，请走「设置 → 保存并退出」，回到标题页再退出游戏。

## 旧版适配器验证记录

此前的验证范围为《角斗士公会经理》《星露谷物语》和《双点医院》。三款适配器均更新至 1.3.0。《放置之路》保留 2.7.1。下列公开页面用于核对功能范围，GameGod 仍使用本机 Mac 游戏的存档或独立模组。

| 游戏与参考 | 已有 | 1.2.0 | 1.3.0 |
| --- | --- | --- | --- |
| [角斗士公会经理 · WeMod 功能表](https://community.wemod.com/t/gladiator-guild-manager-cheats-and-trainer-for-steam/318868) | 7 项公会资源、个人属性点、等级、流派招募、编队、设施解锁 | 筛选后的成员批量补等级和属性点，资源按目标补足，112 种装备可检索补入，仓库通用装备可原位升品 | 模组版提供我方锁血、无限耐力、金币消费返还、一击致命和战斗变速 |
| [星露谷物语 · CJB 官方文档](https://github.com/CJBok/SDV-Mods/blob/master/CJBCheatsMenu/docs/README.md)及[模组说明](https://www.curseforge.com/stardewvalley/mods/cjb-cheats-menu) | 金钱、单次恢复、技能、部分施工和特殊物品、物品库与出行包 | 持续回血、保持体力、暂停时钟、主农场自动浇水 | 六处瞬移、咬钩后自动提竿与钓鱼条、村民好感、明日天气、机器加速和自动照料动物 |
| [双点医院 · WeMod 功能表](https://community.wemod.com/t/two-point-hospital-cheats-and-trainer-for-steam/88028) | 资金、即时培训、升星、房间与机器升级许可 | 员工精力和幸福感，患者健康和幸福感，全院人员个人卫生、饥渴及如厕需求 | 保持机器耐久、开工即升级、必定治愈、一次确诊、生涯 Kudosh 补足 |

## 使用与限制

- [角斗士公会经理](gladiator-manager.md)的战斗与消费开关在模组连接后直接切换，游戏内暂停仍生效。余额不足时不能购买，返还保留支出记录。原有公会编辑在保存退出后操作。装备以实际仓库空位为限，升品不消耗格子。修改可以合并预览，编队仍需单独提交。
- [星露谷物语](stardew-valley.md)在「农夫与工具」设置局内辅助，在「地图与社交」设置瞬移、好感和明日天气。瞬移须单独提交。[双点医院](two-point-hospital.md)保存后暂停，关闭菜单，在「医院管理」设置。Kudosh 只能在生涯单独提交，会增加整个槽位的余额和累计点数。两款游戏的局内开关默认关闭。启用和停用都要预览并确认。关闭 GameGod 页面不会卸载正在运行的游戏模组。
- 开关只保存在当前游戏会话。游戏内的购买、奖励与结算仍可能随游戏保存。恢复后的数值和浇水结果会参与游戏正常保存。停用不会追溯已发生的效果。

## 1.2.0 验证记录

| 范围 | 检查结果 |
| --- | --- |
| 网页与规则 | 75 项自动化测试通过。临时浏览器以模拟接口在 1280、1024、390 像素宽度检查开关启停、提交、装备列表与升品草稿 |
| 公会 Build 23600457 | 在 36 格已满的本机战役副本验证超量拦截、原位升品、属性点修改、回读、备份恢复和逐字节比对。测试数据逐项核对 112 种装备可生成并读回 |
| 星露谷 Build 16826371 | 使用编译后的模组和游戏程序集构造内存对象，核对生命、体力、计时器、停用和干地浇水 |
| 双点医院 Build 20226401 | 使用编译后的模组和游戏程序集核对属性补满、饥饿、口渴、如厕、卫生与经验不变 |

## 1.3.0 验证记录

- 共 78 项自动化测试通过。临时浏览器在 1280、1024、390 像素宽度用模拟接口检查了新开关、数值输入、页签和战斗设置复位。
- 角斗士独立测试插件使用临时战斗对象，检查了启停回执、扣血、耐力补满、敌方受击参数、金币返还和战斗结束时从 4 倍恢复原速。
- 星露谷临时农场验证了传送请求、天气、村民好感、加工计时、钓鱼条和连续两次动物照料。未测试完整收鱼、跨日结算或全部落脚点。
- 双点医院用独立对象验证诊断值、治疗结果、机器磨损、升级进度、暂停保护及 Kudosh 余额和累计记录。
- Steam 在测试时另行打开的两个原版游戏进程已正常退出。没有用正式存档进行验证。上述测试未覆盖完整实战、医院任务结算或正式存档重载。
