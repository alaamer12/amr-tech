---
title: "Authentication Models & How Local Protocol Emulators Work (Without Calling Vendor Servers)"
description: "Comparing zero-auth local sandboxes, Telegram Test DCs, and live cached sessions; Telegram Session Strings vs. Bot Tokens vs. Discord User Tokens; Base-URL mock servers vs. SimCord in-process seam swapping; the official tdlib/telegram-bot-api trap; and public contracts vs. reverse engineering."
date: 2026-12-28
category: "Software Architecture"
tags: ["authentication", "emulators", "simcord", "mtproto", "discord-gateway", "testing", "security"]
thumbnail: ./_assets/cover-auth-emulators.jpg
order: 4
lang: en
---

When developers discover local bot emulators like `SimCord`, `@robojs/mock`, `telegram-emulator`, and `telegram-mock-ai`, two sharp engineering questions follow immediately: **what credentials (if any) do each of these testing tiers require**, and **how on earth do emulators talk to Telegram or Discord without authenticating—did their authors reverse-engineer the platforms?**

The answer demystifies both bot security and local simulation architecture.

> **Key Takeaways**
> - **Local emulators never contact Telegram or Discord servers:** There is no unauthenticated backdoor—an emulator **replaces** the vendor backend locally (either via a **`localhost` Base-URL swap** or **in-process transport seam swapping** with zero TCP sockets).
> - **Treat Telegram Session Strings and Discord User Tokens as master keys:** Both bypass password and 2FA until explicitly revoked; never pass personal credentials to an AI agent without dedicated test accounts and chat allowlists.
> - **Do not confuse a Local Mock Server with Telegram's official `tdlib/telegram-bot-api`:** Both listen on `http://localhost:8081` and swap your bot's `base_url`, yet `tdlib/telegram-bot-api` is a live MTProto proxy requiring real credentials, whereas a mock server is 100% offline.
> - **Bot emulators are 80–90% public contract implementation, not reverse engineering:** Authors implement published Bot API specs and inspect open-source SDKs (`discord.py`, `discord.js`), closing the remaining 10–20% semantic edge cases via black-box probing ([Chapter 6](./black-box-probing-and-emulator-parity.md)); true DevTools reverse engineering happens primarily in full **user-client clones** like **Spacebar**.

---

## 1. Three Tiers of Authentication & Credential Anatomy

Whether you must supply a phone number, a Bot Token, or nothing at all depends on **live vs. local execution** and **user vs. bot identity**:

1. **Tier 1 — Zero Auth / Fake Local Accounts:** `SimCord` (zero network, zero tokens), `@robojs/mock` (fake local `mock:abc123` session tokens + auth simulator), and `telegram-emulator` / `telegram-mock-ai` (any dummy token and fake `from_user_id` on `localhost`).
2. **Tier 2 — Telegram Isolated Test DCs:** Telegram operates separate Test Data Centers isolated from production chats—though as detailed in [Chapter 5](./telegram-test-dcs-deep-study.md), synthetic `+99966XYYYY` numbers are now disabled, requiring one-time registration via an official mobile app. Discord has **no** equivalent public sandbox server.
3. **Tier 3 — One-Time Real Auth with Cached Sessions:** All live TUIs, CLIs, and MCPs (`better-tg-cli`, `chigwell/telegram-mcp`, `tg`, `tgt`, `discordo`, `cappyeo/discord-mcp`, `wjrosa/discord-mcp`) authenticate once and persist a local session or token.

### Credential Requirements by Platform & Identity

| Tool Category | Examples | Required Credentials | Phone Number Needed? |
| :--- | :--- | :--- | :--- |
| **Telegram User Client / User MCP** | `better-tg-cli`, `chigwell/telegram-mcp`, `overpod/mcp-telegram`, `tg`, `tgt`, `tele`, `nchat`, `Fire162/telegram-bot-mcp` | App credentials (`api_id` + `api_hash` from `my.telegram.org`) **+** User login (Phone + OTP + 2FA **or** QR scan) | Optional for login if QR scan is supported (`better-tg-cli` even offers a `--login-key --qr` broker), though creating your own `api_id`/`api_hash` requires one real Telegram account once. |
| **Telegram Bot API** | Your bot process or Bot-API MCPs | `@BotFather` **Bot Token** only *(plus `api_id`/`api_hash` if using MTProto)* | **No** |
| **Discord Bot MCP / Bot API** | `cappyeo/discord-mcp`, `wjrosa/discord-mcp`, `SaseQ/discord-mcp`, your bot | **Bot Token** (`DISCORD_TOKEN`) from Discord Developer Portal | **No** |
| **Discord User TUI / Unofficial User Tools** | `discordo`, `concord`, `endcord` | QR scan, Email + Password (+ 2FA), or raw client **User Token** | **No** *(violates Discord ToS if automated)* |

### Three Credential Nuances That Catch Teams Off Guard
* **`api_id` + `api_hash` identify the client app, not your personal account:** You can reuse one `api_id`/`api_hash` pair across multiple test accounts (Telegram grants one `api_id` per phone number).
* **Telegram Session Strings bypass 2FA:** Once minted after phone/QR login, a Telethon/GramJS session string stays valid indefinitely until manually terminated under *Settings → Privacy & Security → Active Sessions*. Store it in an OS Keychain or isolated secret vault, never in Git.
* **Discord has no official "User API Token" for chatting:** Official OAuth2 user tokens only expose narrow scopes (`identify`, `guilds`). Any tool acting as a real Discord user relies on an unofficial client User Token that violates Discord's self-bot policy.

---

## 2. How Local Protocol Emulators Work Under the Hood

Your bot library (`python-telegram-bot`, `aiogram`, `telegraf`, `discord.py`, `discord.js`) cannot tell whether responses come from Telegram/Discord's cloud or a local process—so long as HTTP routes, WebSocket opcodes, and JSON payloads match the contract.

![Diagram showing Discord's two external protocol seams—REST API and WebSocket Gateway—which completely hide Discord's internal services and database from bot clients](./_assets/discord-rest-and-gateway-seams.png)

Notice that **Your Client** only ever crosses **two external doors**: the **REST API** and the **Gateway**. Emulators intercept those exact doors using two distinct architectures:

### Architecture A: Local Mock Server (Base URL Swap)
*Used by `telegram-mock-ai`, `telegram-emulator`, and `@robojs/mock`.*

You point a single config value—the library's `base_url`—at `localhost`:

```python
# python-telegram-bot redirected to a local mock server
app = (
    ApplicationBuilder()
    .token("ANY_FAKE_TOKEN")
    .base_url("http://localhost:8081/bot")
    .build()
)
```

1. **Fake Auth Acceptance:** The local server serves standard routes (`/getMe`, `/sendMessage`, `/getUpdates`, `/getFile`), accepts any dummy token, and auto-registers your bot in local memory or SQLite.
2. **Fake User Injection:** A control API (e.g., `localhost:8082/api/...`) or local browser UI lets scripts or agents create virtual users and inject synthetic Telegram `Update` payloads.
3. **Local WebSocket Emulation (Discord):** Servers like `@robojs/mock` speak Discord's real Gateway v10 WebSocket protocol locally—sending `Hello` (opcode `10`), answering `Heartbeat` packets, and dispatching `Dispatch` (opcode `0`) message and button events.

### Architecture B: In-Process Transport Seam Swapping (Zero Network)
*Used by `SimCord` for `discord.py`.*

`SimCord` does not even open a `localhost` TCP port. It exploits the fact that `discord.py` talks to the outside world through just **two internal seams**:
1. Outgoing REST calls pass through `HTTPClient.request`.
2. Incoming Gateway events enter through `ConnectionState.parsers`.

`SimCord` replaces `HTTPClient` with an in-memory `FakeHTTPClient` route table and injects Discord-shaped JSON payloads straight into `ConnectionState.parsers`. Every piece of `discord.py`'s real machinery—caches, converters, command trees, views, permission checks—executes unmodified in memory, throwing real error codes (`50013` Missing Permissions, `40060` double-acknowledged interaction) and catching forgotten `tree.sync()` calls in milliseconds.

---

## 3. The `localhost:8081` Trap: Mock Server vs. Official Local Bot API Server

It is notoriously easy to confuse a **mock server** with Telegram's **official** open-source `tdlib/telegram-bot-api` server because both listen on `http://localhost:8081` and swap `base_url`:

```mermaid
flowchart LR
    subgraph Offline["100% Offline (Zero Auth / Zero Vendor Calls)"]
        Bot1["Bot Code"] -->|"base_url=localhost:8081"| Mock["Mock Server<br/>(telegram-mock-ai / @robojs/mock)"]
        Bot2["discord.py Bot"] -->|"In-Memory Seam Swap"| Sim["SimCord<br/>(FakeHTTPClient + Parsers)"]
    end
    subgraph Live["Talks to Real Vendor Cloud (Real Auth Required)"]
        Bot3["Bot Code"] -->|"base_url=localhost:8081"| LocalAPI["Official tdlib/telegram-bot-api<br/>(MTProto Proxy for 2GB Files)"] --> TGCloud["Real Telegram Servers"]
    end
```

| Setup | Contacts Real Vendor Servers? | Mechanism | Real Auth Needed? |
| :--- | :---: | :--- | :---: |
| **Mock Server** (`telegram-mock-ai`, `@robojs/mock`) | **No** | Reimplements HTTP / WebSocket endpoints on `localhost` | **No** — dummy token works |
| **In-Process Simulator** (`SimCord`) | **No** | Swaps library's internal HTTP/Gateway seams in memory | **No** — zero tokens |
| **Official Local Bot API Server** (`tdlib/telegram-bot-api`) | **Yes** *(over MTProto)* | Self-hosted proxy raising cloud limits (2 GB uploads, local file paths, higher webhook concurrency) | **Yes** — real `api_id`, `api_hash`, and `@BotFather` token |
| **Live TUI / User MCP** (`better-tg-cli`, `chigwell/telegram-mcp`) | **Yes** | Connects as a real user client to production or Test DCs | **Yes** — real user login / session |

---

## 4. Public Contracts vs. Reverse Engineering: How Emulators Are Built

Building a bot emulator is far closer to building a **flight simulator** than cracking proprietary backend code: you do not need Telegram's or Discord's internal clusters or storage engines—only a lightweight local state machine matching the cockpit controls and physics rules.

1. **Public API Contracts & Open-Source SDKs (80–90% of the work):** Telegram publishes its complete Bot API reference on `core.telegram.org`, and Discord publishes REST/Gateway docs plus an official OpenAPI spec (`discord/discord-api-spec`). Better yet, because `discord.py`, `discord.js`, and `python-telegram-bot` are open source, emulator authors inspect exact `HTTPClient` `Route(...)` declarations and feed synthetic JSON straight through the SDK's real parsers.
2. **Black-Box Probing for Undocumented Quirks (10–20% of the work):** Public specs omit strict validation bounds, flag meanings, and error precedence rules—emulator maintainers discover and codify those via controlled experiments against real test servers ([Chapter 6](./black-box-probing-and-emulator-parity.md)).
3. **Where Actual Reverse Engineering Happens:** True DevTools traffic inspection enters when projects clone **unofficial user apps**, such as **Spacebar** reimplementing Discord's private web/desktop client endpoints (Spacebar's own contributing docs instruct contributors to inspect `Discord.com` DevTools traffic). Telegram avoids this because MTProto and TDLib are officially open.
