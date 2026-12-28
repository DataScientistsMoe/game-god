# Release packaging · 发布包

Use the [prebuilt download](https://github.com/DataScientistsMoe/game-god/releases/latest) for normal use. The commands below are for maintainers on Apple silicon. All build products live in `../Game-God-Builds/`.

1. Install Node.js 22.14+ and Xcode Command Line Tools. Install the ten supported Steam builds. Quit the games. Run `npm ci` and `mkdir -p ../Game-God-Builds`.
2. Prepare the [Path of Idle](../PathOfIdle/README.md) MelonLoader 0.7.5 x64 installation. To bootstrap with a previous release, run its setup and start the modded game once to generate local interop assemblies. Place the resulting PathOfIdle runner in the sibling build directory if it does not already exist. Close the game. The project targets .NET 6 for this loader. Keep this legacy runtime scoped to the runner.
3. Run `npm run build:idle`, `npm run build:battle`, `npm run build:farm`, `npm run build:workshop` and `npm run build:hospital`. These require matching local game assemblies. All except the Path of Idle script can also use the `DOTNET` environment variable. Run the [tests](../docs/guide.zh-CN.md#分类筛选与批量编辑回归测试).
4. Run `npm run release:mac`. This rebuilds the web bundle, Node server and desktop app and packages the ten previously built plugins. Outputs are `Releases/GameGod-macOS-arm64.zip` and `SHA256SUMS.txt`. Verify with `shasum -a 256 -c SHA256SUMS.txt` in that folder. Test an extraction in a fresh directory.
5. Attach only the ZIP and checksum file to a GitHub Release. Keep the filenames stable for the latest-download links. The normal build folders contain personal data, game files and generated bindings and must stay local.

Run `node --test tests/build.test.mjs` to check replacement and rollback. Use `bash release/package.sh` to repackage an existing app of the same version without rebuilding it. Both commands for packaging use the same fixed filenames. Build tools are cached under `~/Library/Caches/GameGod/build`. The build never rotates or packages `Backups/`.

Only one build can use `.building/` at a time. If a hard interruption leaves it behind, check for an active build first. Inspect `.building/.previous/` for recoverable files before moving the staging folder aside.

Vengeance uses the server for settings and a build-specific arm64 clock adapter compiled by Workshop/build.sh. The clock is loaded only when launching a sped-up local game copy. The two LÖVE adapters are original Lua scripts. No Steam game files are bundled.

The package includes the official Node binary and license, third-party web component notices and GameGod’s own compiled adapters. [Setup](setup.mjs) downloads and verifies [SMAPI](https://github.com/Pathoschild/SMAPI), [BepInEx](https://github.com/BepInEx/BepInEx), [MelonLoader](https://github.com/LavaGang/MelonLoader) and the .NET runtime as required. It links the local Unity games and creates an isolated copy of the installed Stardew Valley executable directory. Keep the game installations in place.

## 中文

开发者请先阅读[源码构建指南](../docs/guide.zh-CN.md#从源码构建)，在本机生成十个游戏插件，再执行 `npm run release:mac`。该命令重新编译网页、服务与桌面应用，并将已有插件打包。发行包只取指定文件，严禁直接压缩整个构建目录。解压到新目录验证后，仅向 Release 附加 ZIP 与校验文件。Wiki 的 Markdown 源文件保存在 [docs/wiki](../docs/wiki)。
