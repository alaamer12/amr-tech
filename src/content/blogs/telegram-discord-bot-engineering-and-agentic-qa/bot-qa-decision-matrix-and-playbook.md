---
title: "Production Bot QA & Hosting Playbook: Unified Decision Matrix, Anti-Patterns & Pre-Release Checklist"
description: "Unified decision matrices for Telegram and Discord developer tooling, autonomous AI-agent QA stacks, test environments, and databases, paired with a consolidated anti-pattern catalog, pre-release checklist, and progressive engineering exercises."
date: 2026-12-28
category: "Software Architecture"
tags: ["playbook", "decision-matrix", "anti-patterns", "checklist", "telegram-bots", "discord-bots", "agentic-qa"]
thumbnail: ./_assets/cover-qa-playbook.jpg
order: 7
lang: en
---

Across the previous six chapters, we dissected bot infrastructure from the wire layer up—3-party transports, weak-VPS offloading, SQLite WAL vs. PostgreSQL concurrency, split-terminal TUIs, verified Tier S agentic QA tools, zero-auth local protocol emulators, Telegram Test DCs in 2026, and budget-guarded black-box parity probing.

This closing playbook consolidates every architectural choice into one **end-to-end decision matrix**, a **catalog of production anti-patterns**, a **pre-release checklist**, and **two progressive hands-on engineering exercises**.

> **Key Takeaways**
> - **Match every QA layer to its exact job:** Pure unit tests for logic, local protocol emulators (`SimCord`, `@robojs/mock`, `telegram-mock-ai`) for 95% of fast deterministic E2E & agentic loops, and tightly scoped live smoke checks (`better-tg-cli` / `chigwell/telegram-mcp` on Telegram; Playwright + optional `cappyeo`/`wjrosa` MCP on Discord) for the final 5%.
> - **Default to SQLite WAL for single-process MVPs and same-VPS / same-region PostgreSQL as soon as workers, shards, or payments appear:** Never place a database in a different cloud region than your bot.
> - **Automate isolation, never trust discipline:** Enforce chat allowlists, separate session namespaces, epoch tokens, OS lockfiles, and invalid-request circuit breakers in code before handing any tool to an AI coding agent.

---

## 1. Unified Decision Matrix Across the Full Stack

| Engineering Dimension | Best Choice for Telegram | Best Choice for Discord | Key Constraint to Remember |
| :--- | :--- | :--- | :--- |
| **Fastest Inner Dev Loop (Human & CI)** | Decoupled pure services + `watchfiles`/`tsx watch` + `telegram-mock-ai` (`localhost:8081`) | Decoupled pure services + **`SimCord`** (`discord.py` + `pytest`) or **`@robojs/mock`** (`discord.js`) | Zero network, zero real tokens, zero rate limits, millisecond feedback. |
| **Human Split-Terminal Live Client** | **`paul-nameless/tg`** (Linux/macOS/WSL, inline buttons via `x`) or **`tgt`** (native Windows) or **`nchat`** / **`tele`** | **`discordo`** or **`concord`** *(disposable test account only!)* — safer default: official Discord Web/Desktop | Telegram encourages MTProto/TDLib clients; Discord bans unofficial user clients in ToS. |
| **Autonomous AI-Agent E2E QA** | **`TheVilfer/better-tg-cli`** (CLI + 3-tool MCP + `SKILL.md` + button clicks) or **`chigwell/telegram-mcp`** (`TELEGRAM_ALLOWED_CHAT_IDS`); **`Fire162/telegram-bot-mcp`** for assertion suites | **95%:** `SimCord` (`pytest`) / `@robojs/mock` <br/> **5% live smoke:** Playwright on `discord.com/app` + **`cappyeo/discord-mcp`** or **`wjrosa/discord-mcp`** for server-state checks | Neither platform lets one bot invoke another bot's buttons or `/slash` commands. |
| **Live Staging Environment** | **Private Production Staging Bot** (most bots & real Stars) OR **Test DC** (only for HTTP-without-TLS Mini Apps & unreleased features) | **Dedicated Private Test Guild** with disposable test bot token | Telegram `+99966XYYYY` synthetic numbers are disabled; Test DC still enforces flood limits and bans. |
| **Event Delivery Transport** | Long Polling (`getUpdates`) in dev → **Webhooks** in production | **WebSocket Gateway** in dev & production | Defer Discord interactions in <3s; offload FFmpeg/AI/scraping to async queues + workers. |
| **Persistence & Ephemeral State** | **SQLite (`WAL` + `busy_timeout`)** on single-VPS MVP → **Same-VPS / Same-Region PostgreSQL** (`asyncpg`/`pg`, `JSONB`, `SKIP LOCKED`) for workers/Mini Apps/payments + optional **Redis** for FSM/cooldowns | Same — move to **PostgreSQL** early once sharding, multi-worker queues, or XP/economy concurrent writes begin | Cross-region managed DBs (50–150 ms/query) destroy Discord's 3-second deadline on N+1 queries. |

---

## 2. Consolidated Anti-Pattern Catalog

| Anti-Pattern | Failure Mechanism | Concrete Fix |
| :--- | :--- | :--- |
| **Debugging business logic through the live phone app** | Conflates logic bugs with network RTT, restarts, and rate limits | Extract pure services + unit tests + local simulator; reserve live client for final 5% smoke test. |
| **Pointing an AI agent at a raw human TUI (`tgt`, `discordo`)** | Fragile PTY screen scraping, broken focus, massive token burn | Use non-interactive `--json` CLIs, MCP servers, or deterministic `pytest` simulators (`SimCord`). |
| **Using a Bot-API MCP to test user flows** | Platforms block bots from clicking another bot's buttons or `/slash` commands | Use MTProto **user-account** tools on Telegram and offline simulators / Playwright on Discord. |
| **Hardcoding `+99966XYYYY` or signing up via TDLib/Desktop** | Disabled since late 2024 (`PHONE_CODE_INVALID`); non-mobile SMS blocked | Bootstrap 1–3 real numbers once on iOS Debug Menu or Android Beta APK; cache sessions out-of-band. |
| **Sharing one session directory across Prod & Test DC** | Cryptographic auth key mismatch (`AUTH_KEY_UNREGISTERED`) or accidental prod spam | Enforce strict `EnvProfile` namespaces and synchronous startup URL/path validation. |
| **Fixed `sleep(3)` waits in E2E bot tests** | Flaky under latency spikes; stale replies bleed into the next test | Use event-driven waiters (`wait_for_events`) with monotonic `epoch` + `baseline_message_id` guards. |
| **Silent `200 {}` fallbacks in local emulators** | Passes offline CI while causing deployment safety violations in production | Fail loudly with `RouteNotImplemented`; verify rules via normalized live-oracle snapshots + post-state `GET`s. |
| **Unthrottled negative-case probing against live Discord** | `401`/`403`/`429` burn Discord's 10,000/10-min Cloudflare IP ban budget | Serialize 1 worker/token, honor `X-RateLimit-Reset-After`, and hard-abort at 200 invalid responses / 10 min. |
| **Running blocking FFmpeg, sync HTTP, or cross-region N+1 queries in handlers** | Starves single-threaded event loop; trips Discord's 3-second timeout | Defer immediately, push heavy tasks to async worker queues, index DB tables, co-locate Postgres in-region. |

---

## 3. Pre-Release Production Checklist

* **Architecture & Hosting**
  * [ ] All business logic runs cleanly under offline unit tests without network credentials.
  * [ ] Discord `/slash` and component handlers acknowledge or defer in **under 1 second** (safely inside the 3-second ceiling).
  * [ ] Heavy CPU/IO jobs (FFmpeg, PDF generation, scraping, slow AI chains) execute in isolated async background workers rather than the main bot event loop.
  * [ ] Telegram production deployment uses **Webhooks** with secret-token verification (or single-instance polling guarded against `409 Conflict`).
* **Database & Concurrency**
  * [ ] If using **SQLite**: `PRAGMA journal_mode=WAL;` and `PRAGMA busy_timeout=5000;` are active, lookup columns are indexed, and only one process mounts the file.
  * [ ] If using **PostgreSQL**: hosted on the same VPS or same cloud region (<5 ms RTT), using native async drivers (`asyncpg`/`pg`) and row-level locks (`SELECT ... FOR UPDATE`) for reward/payment mutations.
* **Security & Agentic QA Guardrails**
  * [ ] No personal Telegram Session Strings or Discord User Tokens exist in `.env` files committed to Git or accessible to unrestricted agents.
  * [ ] Every live agentic QA tool runs on a **dedicated test account** locked by explicit chat/guild allowlists (`TELEGRAM_ALLOWED_CHAT_IDS`, `CLI_SEND_ALLOWLIST`, `MCP_WRITE_MODE=preview`).
  * [ ] Final 5% live smoke test passed on real Telegram/Discord clients verifying inline button layouts, Markdown escaping, embeds, and error handling.

---

## 4. Progressive Engineering Exercises (Solutions Withheld)

### Track A — Build an Environment-Safe Telegram QA Harness
1. **Level 1 (Isolation Guard):** Implement an `EnvProfile` loader supporting `local_mock` and `telegram_test_dc` that derives `/test/` automatically and synchronously rejects any `prod` session directory paired with Test DC in under 5 ms.
2. **Level 2 (Epoch-Guarded Lease):** Implement `acquireLease` / `releaseLease` with monotonic `epoch`, `baseline_message_id`, and cooperative timeout cancellation (`AbortSignal` / `asyncio.timeout`). Inject a synthetic 2-second delay into `/report` with a 200 ms timeout and prove `/ping` passes 50 consecutive runs with zero stale-reply leaks.
3. **Level 3 (`FLOOD_WAIT` & Quarantine):** Add `COOLDOWN` on `420 FLOOD_WAIT_X` and terminal `REVOKED_OR_BANNED` on `400 PHONE_CODE_INVALID` / `USER_DEACTIVATED_BAN` with zero automatic retry storms.

### Track B — Build a Black-Box Emulator Parity Probe Harness
1. **Level 1 (Single-Variable Boundary Probe):** Probe and codify one undocumented quirk (Discord whitespace-only embed field `50035` or Telegram identical-text edit `message is not modified`) across `--record` and `--replay`, ensuring unimplemented local routes raise `RouteNotImplemented`.
2. **Level 2 (Normalization & Post-State Diff):** Build an ordered normalizer (`<snowflake:1>`, `<iso8601>`) and mandatory post-state `GET` check; inject a bug where the local emulator returns `50013` yet still adds the role, and verify your harness catches the hidden state divergence across 50 zero-flake runs.
3. **Level 3 (Bucket Pacer & Circuit Breaker):** Implement dynamic `X-RateLimit-Bucket` pausing and a sliding 10-minute `401`/`403`/`429` counter that aborts via cancellation token at threshold and runs deterministic fixture cleanup with **0 leaked requests** post-trip.
