<div align="center">

![GameGod for Steam on Mac](docs/screenshots/gamegod.jpg)

**Try a new party, field a different build or spend the morning fishing instead of watering crops.**

[**Download for Mac**](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip) · [Install](#install-and-back-up) · [Developer blog](https://fly-zhaojiaqi.com/en/build/games/gamegod/) · [Wiki](https://github.com/DataScientistsMoe/game-god/wiki#english) · [Releases](https://github.com/DataScientistsMoe/game-god/releases) · [简体中文](README.md)

macOS 14+ / Apple silicon / English & Chinese / v2.8.0

</div>

GameGod is a local trainer and save editor for single-player Steam games. The ZIP includes the app and all four plugins. Select a game or an image for a walkthrough, screenshots and save instructions.

> **What should I play next?** I focus on single-player Steam games with a Mac version. I’ll share plans and test notes on [my blog](https://fly-zhaojiaqi.com/en/build/games/gamegod/). [Suggest a game](https://github.com/DataScientistsMoe/game-god/issues/new?title=%5BMac%5D%20) with its Steam link and the feature you want most. If the price is right, I’ll buy it myself and try building a plugin. If the price wins round one, we’ll have a rematch at the Steam sale.

[Path of Idle: Old Gods Rising](https://github.com/DataScientistsMoe/game-god/wiki/Path-of-Idle#english) · [Gladiator Guild Manager](https://github.com/DataScientistsMoe/game-god/wiki/Gladiator-Guild-Manager#english) · [Stardew Valley](https://github.com/DataScientistsMoe/game-god/wiki/Stardew-Valley#english) · [Two Point Hospital](https://github.com/DataScientistsMoe/game-god/wiki/Two-Point-Hospital#english)

## Path of Idle · Grow a party of three into a team of five

[![Five-person teams and active stage limits](docs/screenshots/idle-en.jpg)](https://github.com/DataScientistsMoe/game-god/wiki/Path-of-Idle#english)

**Keep your core and fill the gaps.** Open **Elite mercenaries**, choose five seats and check the current lineup. Members who cannot enter the stage yet wait in reserve. After unlocking a specialization, optimize skills and levels while keeping gear, runes and positions.

You can also tune loot and XP separately, filter equipment by set and stock the right types and qualities of runes for Otherworld slots.

[**Open walkthrough →**](https://github.com/DataScientistsMoe/game-god/wiki/Path-of-Idle#english) · [Steam store](https://store.steampowered.com/app/4243990/) · [View current UI](docs/screenshots/idle-window-en.jpg)

## Gladiator Guild Manager · Rush the enemy or outlast them?

[![Arena combat and two three-person lineups](docs/screenshots/guild-en.jpg)](https://github.com/DataScientistsMoe/game-god/wiki/Gladiator-Guild-Manager#english)

**Spearhead brings a berserker to break the line. Shield & Bow brings a priestess to protect the archer.** Browse 29 builds or start with five presets. Check which fighters will return and how many new beds you need before committing.

Save, exit and wait for Steam Cloud before changing the roster. For HP, stamina, speed or gold refunds, launch with mods. Connected battle switches send changes immediately.

[**Open walkthrough →**](https://github.com/DataScientistsMoe/game-god/wiki/Gladiator-Guild-Manager#english) · [Steam store](https://store.steampowered.com/app/1043260/) · [View current UI](docs/screenshots/guild-window-en.jpg)

## Stardew Valley · Buy yourself a morning off

[![Spring crops and a parsnip seed top-up](docs/screenshots/farm-en.jpg)](https://github.com/DataScientistsMoe/game-god/wiki/Stardew-Valley#english)

**Planting 30 tiles with 12 parsnip seeds in your pack?** Choose **Top up to** and enter 30. The preview shows 18 new seeds. Pack for a mine run or a fishing trip, then leave watering and animal care to the farm assists.

Load a solo farm and close menus. Cast the rod yourself to start assisted fishing. Check your changes in game and **sleep to save**.

[**Open walkthrough →**](https://github.com/DataScientistsMoe/game-god/wiki/Stardew-Valley#english) · [Steam store](https://store.steampowered.com/app/413150/) · [View current UI](docs/screenshots/farm-window-en.jpg)

## Two Point Hospital · Who can fix the machines?

[![Hospital overview and two staffing gaps in Operations](docs/screenshots/hospital-en.jpg)](https://github.com/DataScientistsMoe/game-god/wiki/Two-Point-Hospital#english)

**Staffing gaps** shows how many people you need and who can train now. In this hospital, one janitor can learn Maintenance and one assistant can learn Customer Service. Review them together. Management also covers diagnosis, treatment and machine wear.

Save, pause with the speed bar and close menus before editing. Save manually after checking the result. **Restoring a slot rolls back every hospital in it.**

[**Open walkthrough →**](https://github.com/DataScientistsMoe/game-god/wiki/Two-Point-Hospital#english) · [Steam store](https://store.steampowered.com/app/535930/) · [View current UI](docs/screenshots/hospital-window-en.jpg)

## Install and back up

1. Install a supported game through Steam, launch it once, save and exit. Let Steam Cloud finish and keep an independent backup.
2. [Download GameGod-macOS-arm64.zip](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip) and extract the entire folder to a writable location. Open `Setup.command`. Initial setup downloads and verifies matching loaders. Some titles require Rosetta 2. The separate GitHub source archives are for developers.
3. Open `GameGod/GameGod.app`. Pick a game on the left and a language at the top right. The script beside the app opens browser mode. Extract updates to a new folder and keep the old `Backups` directory.

The app is ad hoc signed and has not been notarized by Apple. Check the [release](https://github.com/DataScientistsMoe/game-god/releases/latest) and [SHA-256 checksum](https://github.com/DataScientistsMoe/game-god/releases/latest/download/SHA256SUMS.txt). Keep system protections enabled. Games, saves and personal backups are excluded. Disabling an assist stops future effects only.

[Setup & recovery](https://github.com/DataScientistsMoe/game-god/wiki/Setup#english) · [Test coverage (中文)](docs/trainer-comparison.md) · [Building adapters](release/README.md)

### Build from source

Use Node.js 22.14+ and run `npm ci`. Create the sibling directory `../Game-God-Builds`, then run `npm run build` and `npm start`. The local service listens on `127.0.0.1:42731`.

### Screenshots and use

Path of Idle was captured locally. Other game scenes come from the linked Steam stores. The images pair gameplay with separate GameGod panels. The previews show the English v2.8.0 interface with anonymized examples. **View current UI** opens the launch screen. In your own save, custom names and some game labels may retain their original language. [Credits and versions](docs/screenshots/README.md)

For personal research and permitted single-player use only. Follow the [Steam Subscriber Agreement](https://store.steampowered.com/subscriber_agreement/#4) and publisher terms. Avoid multiplayer, competitive and anti-cheat environments. Unaffiliated with Valve or the publishers. Provided as is, without guarantees of compatibility or save integrity. Keep independent backups.
