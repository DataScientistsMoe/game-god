<div align="center">

<img src="web/logo.svg" alt="GameGod" width="76">

# GameGod

**A local trainer and save editor for four single-player Steam games on Mac**

[**Download for Apple silicon**](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip) · [中文](README.md) · [Wiki](https://github.com/DataScientistsMoe/game-god/wiki) · [Release notes](https://github.com/DataScientistsMoe/game-god/releases)

macOS 14+ · Apple silicon · English & Chinese · v2.8.0

</div>

![GameGod library and Path of Idle multipliers](docs/screenshots/idle-en.png)

## Install without compiling

1. [Download GameGod-macOS-arm64.zip](https://github.com/DataScientistsMoe/game-god/releases/latest/download/GameGod-macOS-arm64.zip) and extract the entire folder to a writable location. The ZIP includes the app, Node.js and four compiled plugins. The separate GitHub “Source code” archives are for developers.
2. Install your games in Steam, launch each once, save and exit. Open **`Setup.command`**. Setup checks local builds and downloads the matching loaders and runtimes over the internet. Some games require Rosetta 2.
3. Open **`GameGod/GameGod.app`**. Use the top-right language switch to change languages. For browser mode, use the neighboring `.command` launcher.

The app is ad hoc signed and has not been notarized by Apple. Check the [release](https://github.com/DataScientistsMoe/game-god/releases/latest) and [SHA-256 checksum](https://github.com/DataScientistsMoe/game-god/releases/latest/download/SHA256SUMS.txt). Keep system protections enabled. Extract updates into a new folder and keep your previous `Backups`. The download excludes games, saves and personal backups.

## Supported games

| Game and tested Steam build | What you can change | When to edit |
| --- | --- | --- |
| [Path of Idle: Old Gods Rising](https://github.com/DataScientistsMoe/game-god/wiki/Path-of-Idle) · 27492202 | Speed, loot, damage, XP, equipment, runes, elite builds, teams of 3–5, progression, golems and Otherworld runes | Launch with mods, collect rewards and return to town |
| [Gladiator Guild Manager](https://github.com/DataScientistsMoe/game-god/wiki/Gladiator-Guild-Manager) · 23600457 | Builds, gear, squads, facilities, allied HP, stamina, one-hit kills, speed and gold refunds | Exit to edit the roster. Launch with mods for live assists |
| [Stardew Valley](https://github.com/DataScientistsMoe/game-god/wiki/Stardew-Valley) · 16826371 | Seasonal kits, fishing, animal care, machines, six destinations, tomorrow’s weather and friendship | Load a solo farm with mods. Sleep to save |
| [Two Point Hospital](https://github.com/DataScientistsMoe/game-god/wiki/Two-Point-Hospital) · 20226401 | Staff training, qualifications, diagnosis, treatment, machine wear, upgrades and Kudosh | Save, pause with the speed bar and close menus |

## Screenshots

| Gladiator Guild Manager · Battle controls | Stardew Valley · Travel & social |
| --- | --- |
| [![Battle controls](docs/screenshots/guild-en.png)](docs/screenshots/guild-en.png) | [![Travel and weather](docs/screenshots/farm-en.png)](docs/screenshots/farm-en.png) |
| **Two Point Hospital · Management** | **Path of Idle · Multipliers** |
| [![Hospital management](docs/screenshots/hospital-en.png)](docs/screenshots/hospital-en.png) | [![Multipliers](docs/screenshots/idle-en.png)](docs/screenshots/idle-en.png) |

Actual interface with sample data. Click an image to enlarge it. Game-supplied labels and custom names may stay in their original language. Turning off an assist stops future effects. Kudosh is career-wide and restoring a hospital slot rolls back every hospital in it.

## Build from source

Use Node.js 22.14+ and `npm ci`. Create the sibling directory `../Game-God-Builds`, then run `npm run build` and `npm start`. The local service listens on `127.0.0.1:42731`. See [adapter and packaging instructions](release/README.md) for the native app and game-specific dependencies.

## Notice

For personal research and permitted single-player use only. Follow the [Steam Subscriber Agreement](https://store.steampowered.com/subscriber_agreement/#4) and publisher terms. Avoid multiplayer, competitive and anti-cheat environments. Unaffiliated with Valve or the publishers. Provided as is, without guarantees of compatibility or save integrity. Make independent backups and assess the risks before use.
