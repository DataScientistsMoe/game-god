# GameGod

GameGod 是运行在 Mac 本机的 Steam 单机游戏修改器。浏览器显示游戏库和编辑表单，Node.js 服务读取 Steam 清单并调用各游戏的适配器。当前支持《放置之路：古神复苏》（AppID 4243990）。

## 启动

1. 登录 Steam，退出《放置之路》普通版和旧版综合面板。旧面板与网页共用一组请求文件，同一时间使用一个即可。
2. 双击 `../Game-God-Builds/GameGod/启动GameGod.command`，或在仓库根目录执行 `npm start`。打开 [本机页面](http://127.0.0.1:42731)，保留终端窗口。按 Ctrl+C 停止网站。
3. 在游戏页点击「启动游戏」。游戏显示主菜单后选择「继续游戏」，进入城镇，再刷新需要的分类。请在编辑前确认赛季与存档槽位。倍率可提前调整，连接后点击「一键应用」才写入游戏。
4. 「角色与天赋」先选佣兵，在同一页修改经验、品级、属性、天赋点和天赋等级。切换佣兵或分类时保留草稿，底部只应用当前佣兵的修改。其他页面按当前分类应用。点待应用项数可逐项查看或撤销，搜索不会缩小应用范围。
5. 批量修改按顺序执行，遇到失败会停止，已生效的修改不会回滚。连接中断或切换存档时会清除原草稿，请先刷新核对结果再继续。
6. 如果加载器卡在启动阶段，退出该游戏后重试。写入超时时先刷新核对结果，避免重复增加数值。

## 背包和物品库筛选

- 背包和物品库可切换奇物、符文、资源和道具，点衣服图标分别进入已有装备或装备库。符文可按攻击、防御和品质筛选。
- 已有装备按实际品质、质量、部位和套装筛选。装备品质包括传说、神话等，装备质量包括普通的、优质的、极品的。装备库按模板支持的品质筛选，生成前可在行内确认品级。选项来自游戏表及当前列表。
- 同一行多选可匹配其中任一项，不同行之间要同时满足。搜索框可用空格组合名称、套装、词条或 ID。已有装备的词条默认折叠，搜索命中时会展开。
- 在同一存档中切换页面会保留各页筛选和草稿。当前页内筛选隐藏的修改仍会一起应用，底部可点「查看全部修改」核对。重置筛选不会撤销草稿。

## 从源码构建

使用 Node.js 22.14 或更高版本，在仓库根目录依次执行 `npm ci`、`npm run build`、`npm start`。构建脚本将网页和本机服务打包到同级的 `Game-God-Builds/GameGod/`。服务只监听 `127.0.0.1:42731`，从 Steam 默认目录及其 libraryfolders.vdf 发现已安装游戏，从本机缓存加载图片。

《放置之路》需要另行准备[游戏插件及其运行环境](PathOfIdle/README.md)。本机构建目录结构如下。

```text
Game-God-Builds/
  GameGod/
    启动GameGod.command
    server.mjs
    web/
  PathOfIdle/
    启动放置之路模组版.command
    melonloader-launch.sh
    PathOfIdle.app -> Steam 安装的游戏
    Mods/PathOfIdleGameEditor.dll
    MelonLoader.Bootstrap.dylib
    MelonLoader/
    runtime/
    UserData/Loader.cfg
```

## 分类筛选与批量编辑回归测试

在仓库根目录执行以下命令。测试使用内存中的模拟适配器，不连接游戏。

```sh
./node_modules/.bin/esbuild tests/*.test.ts --bundle --platform=node --format=esm --outdir=../Game-God-Builds/tests --out-extension:.js=.mjs
node --test ../Game-God-Builds/tests/*.test.mjs
```

## 接入其他游戏

1. 按 Steam AppID 新增模块，实现 [Adapter](server/adapter.ts)。参考 [pathOfIdle.ts](server/pathOfIdle.ts) 定义分类、倍率范围和启动入口，在 [server/index.ts](server/index.ts) 的 adapters 数组注册。
2. 游戏端负责读取和修改游戏状态。实现 `status`、`launch`、`request`，把数据转换为 [Row、Action 和字段](shared/model.ts)。同一通信协议可复用 [JsonEditor](server/jsonEditor.ts)，其他协议可以单独实现。工具和依赖放在独立的游戏运行目录。
3. 读取时返回当前会话和存档的 token。写入时由游戏端再次核对 token、操作及数值范围。测试新建会话、切换存档、断线与恢复，避免向旧存档重放指令。
4. 重新构建并重启服务。游戏列表和编辑表单自动使用适配器返回的数据。

游戏加载方案取决于引擎。当前项目使用 [MelonLoader](https://github.com/LavaGang/MelonLoader) 对接 Unity。若扩展到《星露谷物语》，可使用 [SMAPI](https://github.com/Pathoschild/SMAPI) 开发独立模组。
