---
title: "Terminal Clients (TUIs) for Bot Testing: Telegram vs. Discord Ecosystem & 2026 Maintenance Rankings"
description: "Why Telegram and Discord lack official developer CLIs, how split-terminal testing works with community TUIs, paul-nameless/tg vs. FedericoBruzzone/tgt, and December 2026 rankings by GitHub stars and commit freshness."
date: 2026-12-28
category: "Software Architecture"
tags: ["tui", "telegram-cli", "discord-cli", "tgt", "discordo", "nchat", "bot-testing"]
thumbnail: ./_assets/cover-terminal-clients.jpg
order: 2
lang: en
---

Neither **Telegram** nor **Discord** provides an official developer CLI client (unlike Microsoft's Bot Framework Emulator) that lets you watch bot logs in one terminal pane while chatting with your bot in a second pane.

To get that **split-terminal workflow**—keeping the exact live platform backend while swapping out the heavy phone/desktop UI—the open-source community built a deep catalog of **Terminal User Interface (TUI)** clients. Before installing one, however, two realities matter: Telegram and Discord take **opposite legal/ToS stances** on third-party user clients, and several widely recommended repositories have gone stale or archived.

> **Key Takeaways**
> - **Protocol openness splits the two platforms:** Telegram officially documents **MTProto** and open-sources **TDLib** to encourage third-party clients (making Telegram TUIs completely safe), whereas Discord **forbids all unofficial user clients** under its Terms of Service (requiring a disposable test account—or an offline simulator—to protect your main account).
> - **`paul-nameless/tg` and `FedericoBruzzone/tgt` are completely unrelated projects:** `tg` is a Unix-focused Python + TDLib TUI **and scriptable CLI** that clicks inline bot buttons via `x`, whereas `tgt` is a newer Rust + TDLib **TUI-only** client with TOML config and native Windows binaries.
> - **Actively maintained leaders (verified Dec 2026):** **`nchat`** (~2.1k stars), **`tg`** (~1.2k), **`tgt`** (~1.1k), and **`tele`** (~284) on Telegram; **`discordo`** (~5.9k), **`concord`** (~1.7k), and **`endcord`/Donacord** (~1.1k) on Discord; and **`spacebarchat/server`** (~2.2k) + **`SimCord`** for offline/local backends.
> - **Skip archived/abandoned staples:** **`oxicord`** (archived Nov 5, 2026), **`dpytest`** (last PyPI release June 2023), **`telegram-test-api`** (abandoned 5–6 years), and **`terminal-discord`** (deprecated).

---

## 1. Split-Terminal Workflows: Telegram Freedom vs. Discord ToS Risk

In a split-terminal setup, **Pane 1** tails your hot-reloading bot server logs and **Pane 2** runs a keyboard-driven TUI chat client. Messages still round-trip through Telegram's or Discord's live servers; only the GUI disappears.

* **Telegram (Officially Encouraged & Safe):** Telegram opens MTProto and ships TDLib explicitly so third-party clients thrive. Running `tg`, `tgt`, `nchat`, or `tele` on your account complies with Telegram's rules.
* **Discord (ToS Ban Risk):** Discord bans unofficial user clients and self-bots. Running `discordo`, `concord`, or `endcord` on your primary Discord account risks suspension. Isolate any Discord TUI strictly to a **disposable test account**, keep official Discord Web/Desktop on a second display, or rely on offline simulators ([Chapter 4](./authentication-models-and-local-emulators.md)).

![Tuigram terminal UI rendering Telegram chats, inline media, and Vim keyboard shortcuts inside a single terminal window](./_assets/tuigram-terminal-ui.jpg)

![Discordo terminal UI displaying Discord guild and channel trees alongside a fuzzy channel switcher](./_assets/discordo-fuzzy-switcher.png)

---

## 2. Clearing Up `tg` vs. `tgt` (Separate Projects, Not Aliases)

Because both sit on **TDLib** and share nearly identical names, developers frequently assume `tg` and `tgt` are the same tool. They are completely independent projects built for different environments:

![paul-nameless/tg minimalist split-pane terminal UI displaying chat list on the left and timestamped messages on the right](./_assets/tg-minimalist-split-pane.jpg)

| Feature | [`paul-nameless/tg`](https://github.com/paul-nameless/tg) | [`FedericoBruzzone/tgt`](https://github.com/FedericoBruzzone/tgt) |
| :--- | :--- | :--- |
| **Language** | Python (`conf.py`) + TDLib | Rust (`tdlib-rs` wrapper) |
| **Created** | 2020 | 2024 |
| **Modes** | **TUI + scriptable CLI** (`tg watch`, `tg send`, `--json`) + agent skill | **TUI only** (chat list, conversation pane, input bar) |
| **Configuration** | Python (`~/.config/tg/conf.py`) + Unix tools (`fzf`, `mailcap`, `vim`) | Modular TOML files (themes, keybindings, proxies, logging) |
| **OS Support** | Linux & macOS (Unix / WSL) | **Windows**, macOS, and Linux (prebuilt binaries + `cargo install tgt`) |
| **Bot-Testing Edge** | Click **inline bot buttons** directly via `x` (`fzf`) + scriptable CLI checks | Clean cross-platform chat testing on native Windows without WSL |

---

## 3. Verified December 2026 Maintenance & Star Rankings

Filtering strictly by GitHub adoption and verified recent commit/release activity (as of December 2026) separates reliable tools from unmaintained experiments.

### Telegram Terminal Clients (TUI / CLI)

| Rank | Repository | Stars | Last Activity | Status & Takeaway |
| :---: | :--- | :---: | :---: | :--- |
| **1** | [`d99kris/nchat`](https://github.com/d99kris/nchat) | **~2.1k** | Dec 2026 (`v5.21.36`) | **Most mature & consistent.** C++ multi-protocol TUI (Telegram, WhatsApp, Signal) shipping monthly releases. Linux & macOS only. |
| **2** | [`paul-nameless/tg`](https://github.com/paul-nameless/tg) | **~1.2k** | Dec 2026 (`v0.34.0`) | **Best specifically for bot testing.** Inline bot button presses (`x`) in TUI plus scriptable `--json` CLI commands. |
| **3** | [`FedericoBruzzone/tgt`](https://github.com/FedericoBruzzone/tgt) | **~1.1k** | Dec 2026 | **Best cross-platform Rust TUI.** Active maintenance and native builds across Windows, macOS, and Linux. |
| **4** | [`sorokin-vladimir/tele`](https://github.com/sorokin-vladimir/tele) | **~284** | Dec 2026 (`v2.1.10`) | **Best rising star.** Pure Go MTProto (no TDLib build headaches), single static binary, background daemon + TUI + scriptable CLI. Linux, macOS, SSH. |
| **5** | [`bercly0b/rtg`](https://github.com/bercly0b/rtg) | **~29** | Dec 2026 | **Active but young.** Rust Ratatui Vim-style client (~301 commits) with a native Windows PowerShell installer. |
| **6** | [`tegal1337/telegram-cli`](https://github.com/tegal1337/telegram-cli) | **~23** | Early stage (32 commits) | **Experimental Go bundle.** Ships `tele-tui`, local `telegram-api`, and `telegram-mcp` together. |
| **7** | [`leonid-shutov/tuigram`](https://github.com/leonid-shutov/tuigram) | **~2** | Dec 2026 (`tuigram-cli`) | **Very early.** Rust + TDLib with QR login and inline media; minimal community backing yet. |

### Discord Terminal Clients (TUI & Bridges)

| Rank | Repository | Stars | Last Activity | Status & Takeaway |
| :---: | :--- | :---: | :---: | :--- |
| **1** | [`ayn2op/discordo`](https://github.com/ayn2op/discordo) | **~5.9k** | Nov 2026 | **Clear #1.** Go-based, largest community, prebuilt binaries for Windows (including Scoop), macOS, and Linux. |
| **2** | [`chojs23/concord`](https://github.com/chojs23/concord) | **~1.7k** | Dec 2026 | **Fastest-moving Rust TUI.** Native Windows (`concord.exe`), messaging, voice, and screen sharing (keybindings still evolve). |
| **3** | [`sparklost/endcord`](https://github.com/sparklost/endcord) *(Donacord)* | **~1.1k** | Dec 2026 | **Most feature-packed.** Python/ncurses + optional GTK3 window, extensions, Kitty/Sixel images, Spacebar support; intentionally omits high-ban-risk actions (friend requests/new DMs). |
| **4** | [`mk-fg/rdircd`](https://github.com/mk-fg/reliable-discord-client-irc-daemon) | **~100** | Dec 2026 | **Maintained niche bridge.** Connects Discord into classic terminal IRC clients (WeeChat / Irssi). |
| **5** | [`YetAnotherMechanicusEnjoyer/vimcord`](https://github.com/YetAnotherMechanicusEnjoyer/vimcord) | **~21** | Mid-2026 | **Low momentum.** Minimal text-only Rust TUI; no strong advantage over Concord. |

### Local Bot Emulators & Offline Test Frameworks (By Stars & Velocity)

| Rank | Repository | Stars | Last Activity | Status & Takeaway |
| :---: | :--- | :---: | :---: | :--- |
| **1** | [`spacebarchat/server`](https://github.com/spacebarchat) | **~2.2k** *(6.7k org)* | Dec 2026 | **Only high-star active local server.** Full self-hostable open-source Discord backend (heavier than a mock, genuinely maintained). |
| **2** | [`@robojs/mock`](https://www.npmjs.com/package/@robojs/mock) (`Wave-Play/robo`) | **~92** | May 2026 (`0.1.1-next.1`) | **Early pre-release.** Local Discord.js Gateway v10 + REST mock with an interactive browser Stage UI (`localhost:3000/mock/stage`). |
| **3** | [`SilentHacks/simcord`](https://github.com/SilentHacks/simcord) | **~13** | Dec 2026 (`v4.0.1`) | **Low star count, high velocity (34+ releases).** Offline in-memory `discord.py` simulator effectively replacing stale `dpytest`. |
| **4** | [`positron48/telegram-emulator`](https://github.com/positron48/telegram-emulator) | **~13** | 2025 | **Cooling off.** Complete local Go + SQLite + React Telegram Bot API sandbox; no commits across 2026. |
| **5** | [`skrashevich/telegram-mock-ai`](https://github.com/skrashevich/telegram-mock-ai) | **~5** | Early stage (25 commits) | **Experimental.** Local `api.telegram.org` mock with HTTP update injection and optional LLM test replies. |

### Skip These (Archived, Stale, or Deprecated)
* **[`linuxmobile/oxicord`](https://github.com/linuxmobile/oxicord):** **Archived read-only on November 5, 2026.**
* **[`CraftSpider/dpytest`](https://github.com/CraftSpider/dpytest)** (~121 stars): **Stale** — last PyPI release (`0.7.0`) was June 19, 2023.
* **[`jehy/telegram-test-api`](https://github.com/jehy/telegram-test-api)** (~108 stars): **Abandoned** — last commits 5–6 years ago.
* **[`xynxynxyn/terminal-discord`](https://github.com/xynxynxyn/terminal-discord):** **Deprecated** and unmaintained.
