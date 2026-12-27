# GameGod

GameGod 是运行在 Mac 本机的 Steam 单机游戏修改器。浏览器显示游戏库和编辑表单，Node.js 服务读取 Steam 清单并调用各游戏的适配器。当前支持《放置之路：古神复苏》（AppID 4243990）。

## 启动

1. 登录 Steam，退出《放置之路》普通版和旧版综合面板。旧面板与网页共用一组请求文件，同一时间使用一个即可。
2. 双击 `../Game-God-Builds/GameGod/启动GameGod.command`，或在仓库根目录执行 `npm start`。打开 [本机页面](http://127.0.0.1:42731)，保留终端窗口。按 Ctrl+C 停止网站。
3. 在游戏页点击「启动游戏」。游戏显示主菜单后选择「继续游戏」，进入城镇，再刷新需要的分类。请在编辑前确认赛季与存档槽位。倍率可提前调整，点击「应用」才写入游戏。
4. 如果加载器卡在启动阶段，退出该游戏后重试。写入超时时先刷新核对结果，避免重复增加数值。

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

## 接入其他游戏

1. 按 Steam AppID 新增模块，实现 [Adapter](server/adapter.ts)。参考 [pathOfIdle.ts](server/pathOfIdle.ts) 定义分类、倍率范围和启动入口，在 [server/index.ts](server/index.ts) 的 adapters 数组注册。
2. 游戏端负责读取和修改游戏状态。实现 `status`、`launch`、`request`，把数据转换为 [Row、Action 和字段](shared/model.ts)。同一通信协议可复用 [JsonEditor](server/jsonEditor.ts)，其他协议可以单独实现。工具和依赖放在独立的游戏运行目录。
3. 读取时返回当前会话和存档的 token。写入时由游戏端再次核对 token、操作及数值范围。测试新建会话、切换存档、断线与恢复，避免向旧存档重放指令。
4. 重新构建并重启服务。游戏列表和编辑表单自动使用适配器返回的数据。

游戏加载方案取决于引擎。当前项目使用 [MelonLoader](https://github.com/LavaGang/MelonLoader) 对接 Unity。若扩展到《星露谷物语》，可使用 [SMAPI](https://github.com/Pathoschild/SMAPI) 开发独立模组。
