---
title: "Agentic E2E Bot QA: Why Human TUIs Fail Agents, Verified Agentic Rankings & MCP Architectures"
description: "Why interactive TUIs fail coding agents, the platform rule blocking bot-to-bot interaction testing, README-verified Tier S/A/B/F agentic rankings across CLIs, MCP servers, and simulators, and the recommended autonomous QA architecture."
date: 2026-12-28
category: "Software Architecture"
tags: ["agentic-qa", "mcp", "coding-agents", "telegram-mcp", "discord-mcp", "simcord", "e2e-testing"]
thumbnail: ./_assets/cover-agentic-qa.jpg
order: 3
lang: en
---

When you shift from human split-terminal testing to **autonomous AI coding agents** (Claude Code, Gemini CLI, Codex, Cursor, OpenCode) executing a continuous **edit → restart → E2E test → verify → fix** loop, the star rankings from [Chapter 2](./terminal-clients-and-community-rankings.md) invert almost completely.

Most high-star terminal clients (`discordo`, `nchat`, `concord`, `tgt`, `rtg`, `tuigram`) are **human-only interactive TUIs**—trying to drive a raw ncurses or Ratatui screen over a fake PTY is brittle and burns context tokens. Meanwhile, one immovable platform constraint shapes every agentic QA architecture: **neither Telegram nor Discord permits one bot to click another bot's inline buttons or invoke its `/slash` commands.**

> **Key Takeaways**
> - **Agents require non-interactive CLIs, MCP servers, or deterministic test runners—never raw TUIs:** Popular human TUIs drop straight to **Tier F** for autonomous workflows.
> - **Telegram supports live user-account QA via MTProto; Discord blocks it:** Always use **MTProto User-Account** tools (`better-tg-cli`, `chigwell/telegram-mcp`, `Fire162/telegram-bot-mcp`) to test Telegram bots—skip Bot-API MCPs (which authenticate via `@BotFather` so the agent *acts as a bot* rather than testing yours).
> - **Discord Bot-API MCPs cannot fire user interactions:** Even Tier S Discord MCPs (`cappyeo/discord-mcp`, `wjrosa/discord-mcp`) authenticate with a Bot Token (`DISCORD_TOKEN`), so they can verify server/channel/role side effects but **cannot** execute `/slash` commands, click buttons, or submit modals on your bot.
> - **README-Verified Tier S Winners:** **`TheVilfer/better-tg-cli`** and **`Fire162/telegram-bot-mcp`** lead on Telegram; **`SilentHacks/simcord`** leads on Discord (`discord.py`), paired with Playwright or a Discord MCP only for live smoke/server-state verification.

---

## 1. How MCP Bridges Coding Agents to Local & Remote QA Tools

Rather than scraping interactive terminal buffers, coding agents speak the **Model Context Protocol (MCP)**—or run token-efficient, `--json`-emitting non-interactive CLIs guarded by strict exit codes and write allowlists.

![Model Context Protocol (MCP) architecture showing a coding agent Host communicating over MCP with both local tools/data sources and remote cloud web APIs](./_assets/mcp-agent-architecture.jpg)

Notice the right-hand architectural split: an MCP server or CLI can wrap either a **Local Data Source / Simulator** (zero rate limits, zero auth) or bridge across the internet via **Web APIs** to a **Remote Service** (Telegram MTProto user session or Discord Bot API).

---

## 2. README-Verified Agentic Rankings (Tier S → Tier F)

Every repository below is ranked strictly on **verified agentic design in its actual README and documentation**—non-interactive CLIs, MCP servers, `SKILL.md`/plugin installers, write guardrails, and documented agent workflows. Where repository snippets did not expose full tool details, that **verification gap** is called out explicitly rather than guessed.

### Tier S — Built Explicitly for AI Coding Agents (Verified in README/Docs)

| Rank | Tool | Platform | Verified Agentic Design in README / Docs | Honest Catch for E2E Bot QA |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **[`TheVilfer/better-tg-cli`](https://github.com/TheVilfer/better-tg-cli)** | Telegram *(User MTProto)* | Dedicated *"Made for agents"* README section; compact off-TTY CLI + single-line JSON dropping empty fields + `--max-text` + 3-tool stdio MCP (`telegram_help`, `telegram_read`, `telegram_write`); **explicitly supports pressing bot buttons (`click`) and walking menus**; ships `SKILL.md` + 5 reference docs with installs for Claude Code (`/plugin`), Gemini CLI (`gemini extensions install`), Cursor, Codex, and Hermes; `127.0.0.1` human-only onboarding, `TG_READ_ONLY=1`, `audit.jsonl`, and prompt-injection security guide. | Default `ask` mode blocks unattended writes until a human runs `telegram write-access on` once on a dedicated test profile (`TG_PROFILE`). |
| **2** | **[`SilentHacks/simcord`](https://github.com/SilentHacks/simcord)** | Discord *(Offline `discord.py`)* | Top-level **`AI coding agents`** section in both GitHub README and ReadTheDocs with copy-pasteable project instructions and anti-pattern list; 100% deterministic `pytest` CLI execution, zero `asyncio.sleep`, instant `env.advance_time()`, real `/slash` commands/buttons/modals, HTTP 500 `inject_error()`, auto-attached REST + Gateway `transcript()` on failure, and loopback `preview.screenshot`. | Python (`discord.py`) only; no MCP server (driven via shell `pytest`). |
| **3** | **[`Fire162/telegram-bot-mcp`](https://github.com/Fire162/telegram-bot-mcp)** | Telegram *(User MTProto)* | Purpose-built **exclusively for automated Telegram bot QA**; includes `AGENT.md` and `.agents/plugins/telegram-bot`; QA-native tools: `telegram_send_command`, `telegram_click_inline_button`, `telegram_send_and_verify`, `telegram_run_test_suite` (declarative JSON steps), `telegram_clear_chat`, `TELEGRAM_TEST_MODE`, and `telegram_execute_code`. | Very low adoption; requires one-time manual `login.py`; `telegram_execute_code` runs arbitrary Python on the live Telethon client—isolate strictly to a test account. |
| **4** | **[`cappyeo/discord-mcp`](https://github.com/cappyeo/discord-mcp)** | Discord *(Bot API)* | Setup docs for Claude, Codex, Cursor, VS Code/Copilot, Windsurf, Cline, Roo Code, Continue, Zed, OpenCode, and Devin Local; ships `@discord-mcp/cli`, 222 typed tools, `MCP_WRITE_MODE=preview` default, guild/category allowlists, resumable checkpoints, and readback Activity Evidence. | **Bot-token only** — cannot trigger another bot's `/slash` commands or click buttons; best for verifying server/role/channel side effects. |
| **5** | **[`wjrosa/discord-mcp`](https://github.com/wjrosa/discord-mcp)** | Discord *(Bot API)* | Agent-friendly inputs (URLs, `#name` ignoring emoji prefixes, relative times `2h`/`7d`), compact output, workflow tools (`permissions_explain`, `wait_for_reply`, `wait_for_reaction`, `ask_buttons`), `DISCORD_MCP_READ_ONLY=1`, toolset filters, and all four MCP safety hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`). | Same **Bot-token** platform ceiling as `cappyeo/discord-mcp`. |

### Tier A — Real Agent Interfaces (MCP or Skill), With Clear Gaps

| Rank | Tool | Platform | Verified Agentic Surface | Honest Catch / Gap |
| :---: | :--- | :--- | :--- | :--- |
| **6** | **[`chigwell/telegram-mcp`](https://github.com/chigwell/telegram-mcp)** | Telegram *(User)* | ~2.2k stars; Python/Telethon (`uv`), stdio / Streamable HTTP / SSE; strong guardrails (`TELEGRAM_ALLOWED_CHAT_IDS`, `TELEGRAM_EXPOSED_TOOLS=read-only`, `TELEGRAM_ALLOWED_FOLDERS`, `TELEGRAM_SERVER_ROOTS_ONLY=1`), `wait_for_events`, `incoming_feed.jsonl`, and inline button tools. | MCP-only (no standalone CLI or `SKILL.md`); 80+ tool schema uses more agent context than `better-tg-cli`. |
| **7** | **[`overpod/mcp-telegram`](https://www.npmjs.com/package/@overpod/mcp-telegram)** | Telegram *(User)* | TypeScript/GramJS (`npx`); explicitly supports inline bots, pressing callback buttons, stateless agent-owned cursor polling (`{pts, qts, date}`), and QR login. | MCP-only; README lacked documented chat-ID allowlists or per-write approval guards. |
| **8** | **[`paul-nameless/tg`](https://github.com/paul-nameless/tg)** | Telegram *(User)* | Tagline: *"TUI, CLI and an agent skill"*; `--json` CLI, `tg skill install` (`SKILL.md` for Claude Code/Codex/OpenCode), `CLI_SEND = True` + `CLI_SEND_ALLOWLIST`. | **Inline button clicks (`x`) are TUI-only**; CLI aborts with exit code `6` if the TUI is running. |
| **9** | **[`SaseQ/discord-mcp`](https://github.com/SaseQ/discord-mcp)** | Discord *(Bot API)* | Setup docs for Claude Code, Codex CLI, Cursor, Claude Desktop, OpenClaw, and n8n (Docker HTTP + stdio). | Bot-token only; heavier Java/Docker stack; lacks preview mode and MCP safety hints. |
| **10** | **[`sorokin-vladimir/tele`](https://github.com/sorokin-vladimir/tele)** | Telegram *(User)* | Dedicated *"Command line and AI agents"* docs + `--json` over shared daemon (CLI and TUI coexist cleanly). | Verified in Issue #181: `v2.1` CLI covers only `chats`, `topics`, `show`, and `send` (search, file sends, `--follow`, and button clicks deferred to `v2.2+`). |
| **11** | **[`kfastov/tgcli`](https://mcpservers.org/servers/kfastov/telegram-mcp-server)** | Telegram *(User)* | Ships `AGENTS.md`, `docs/cli.md`, sync CLI, and optional built-in local MCP server over MTProto. | **Verification gap:** Full CLI/MCP tool list and inline button/allowlist support were not exposed in verification snippets. |

### Tier B — Scriptable or Partial (Not Agent-First)
* **[`@robojs/mock`](https://www.npmjs.com/package/@robojs/mock)** *(Discord.js)* — Scriptable CLI + programmatic `@robojs/mock/testing` API, but pre-1.0 (`0.1.1-next.1`) with no documented AI-agent workflow/skill.
* **[`tegal1337/telegram-cli`](https://github.com/tegal1337/telegram-cli)** — Bundles `tele-tui`, `telegram-mcp`, and `telegram-api` over one session, but early stage with unverified guardrails (**verification gap**).
* **[`positron48/telegram-emulator`](https://github.com/positron48/telegram-emulator)** & **[`skrashevich/telegram-mock-ai`](https://github.com/skrashevich/telegram-mock-ai)** — Local HTTP endpoints scriptable via `curl`, zero native MCP or agent docs (**verification gap** on `telegram-mock-ai` README body).
* **[`sparklost/endcord`](https://github.com/sparklost/endcord)** & **[`spacebarchat/server`](https://github.com/spacebarchat)** — Python extension API / self-hosted server, not agent harnesses.

### Tier F — Zero Agentic Support (Strictly Human TUIs / Daemons)
Verified directly from READMEs—no headless command surface, no MCP, no agent docs: **`discordo`** *(separate fork `vitorpy/discordo-mcp` is read-only + ToS-risky)*, **`concord`**, **`tgt`**, **`rtg`**, **`nchat`** *(its `AUTOCOMPOSE.md` only suggests replies for a human inside the TUI)*, **`tuigram`**, **`rdircd`**, and **`vimcord`**. *(Experimental note: `@craftsamo/discord-tools` on the Official MCP Registry is a user-account Discord MCP with per-toolset skills and bounded write grants, but carries Discord's user-token ban risk and near-zero adoption.)*

---

## 3. Recommended Autonomous Agentic E2E QA Architecture

```mermaid
flowchart LR
    Agent["AI Coding Agent<br/>(Edit -> Restart -> Test -> Verify)"] --> TG{"Telegram Bot QA"}
    Agent --> DC{"Discord Bot QA"}
    TG -->|"95% Fast Inner Loop (Zero Flood)"| TGMock["Local Mock Server<br/>telegram-mock-ai / localhost"]
    TG -->|"Live E2E + Inline Buttons"| TGLive["better-tg-cli / chigwell/telegram-mcp<br/>(Test Account + Chat Allowlist)"]
    DC -->|"95% Fast Inner Loop (ms, Zero ToS Risk)"| DCMock["SimCord (pytest) / @robojs/mock<br/>(Real /slash, Buttons, Modals)"]
    DC -->|"Final 5% Live Smoke"| DCLive["Playwright on discord.com/app<br/>+ Optional cappyeo/wjrosa MCP State Readback"]
```

Pairing **local offline simulators for 95% of rapid agent iterations** with **sandboxed live verification for the final 5%** keeps your autonomous agent fast, deterministic, and safely shielded from flood waits and account bans.
