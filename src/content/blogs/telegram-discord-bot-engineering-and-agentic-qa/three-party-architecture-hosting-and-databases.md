---
title: "3-Party Bot Architecture, Transport Modes, Modest Hosting & Database Selection (SQLite vs. PostgreSQL)"
description: "How Telegram and Discord bots operate across three parties, Long Polling vs. Webhooks vs. WebSocket Gateways, how weak VPS hardware affects user experience (Discord's 3-second rule, async worker queues), and choosing between SQLite WAL, PostgreSQL, and Redis."
date: 2026-12-28
category: "Software Architecture"
tags: ["bot-architecture", "webhooks", "websockets", "queues", "sqlite", "postgresql", "redis", "hosting"]
thumbnail: ./_assets/cover-architecture-db.jpg
order: 1
lang: en
---

When engineers deploy a bot onto a modest $5 VPS, two architectural questions surface immediately: **how much of the user experience depends on Telegram or Discord versus my own server**, and **should I run an embedded local database like SQLite for zero network latency or choose PostgreSQL/MySQL?**

Both answers become clear once you trace the exact **3-party message circuit** and compare real database query overhead against platform network round-trip budgets.

> **Key Takeaways**
> - **Users never talk directly to your bot server:** Every bot operates across **three parties** (`User <-> Telegram/Discord Cloud <-> Your Bot Server`), with **Telegram Mini Apps** as the lone exception where the embedded WebView loads directly from your host.
> - **Platforms absorb UI, sockets, and CDN load for free; your server owns latency and availability:** A 512 MB–1 GB RAM VPS handles thousands of daily users effortlessly when code is non-blocking/async—until blocking CPU tasks (FFmpeg, scraping, heavy sync queries) freeze the event loop and trip Discord's hard **3-second timeout** (`The application did not respond`).
> - **Offload heavy work to Async Queues + Background Workers:** Acknowledge commands immediately (`Defer` on Discord), push heavy jobs to a queue, and let isolated worker processes post final results asynchronously.
> - **Network round-trips are rarely why bots lag—concurrency and deployment model decide SQLite vs. PostgreSQL:** Same-VPS Postgres (~0.5–1 ms) and same-region Managed Postgres (~1–5 ms) vanish next to Telegram/Discord's 50–300 ms chat RTT; pick **SQLite (WAL + `busy_timeout`)** for single-process low-RAM bots and **PostgreSQL** (`MVCC`, `SELECT ... FOR UPDATE`, `asyncpg`, `JSONB`, `SKIP LOCKED`) once you need concurrent writes, multi-worker queues, shards, or blue/green container deploys.

---

## 1. The 3-Party Message Path & Transport Modes

Every time a user sends `/start` or taps an inline button, the event completes a 4-hop circuit across **three independent parties**—with the messaging platform acting as a permanent middleman:

![Architecture diagram illustrating the 3-party message lifecycle between User, Platform Cloud Servers, and Your Bot Server](./_assets/three-party-bot-message-flow.png)

1. **User → Platform Cloud:** The user's mobile or desktop app delivers the command or interaction to Telegram's or Discord's cloud servers.
2. **Platform Cloud → Your Bot Server:** The platform notifies your backend through one of three transport models (**Long Polling**, **Webhooks**, or **WebSocket Gateway**).
3. **Your Bot Server → Platform Cloud:** Your code parses the command, reads/writes your database or external APIs, and calls the platform's **Bot API** with the reply.
4. **Platform Cloud → User:** Telegram or Discord renders the response, updates inline components, and dispatches native push notifications.

*(The single exception is a **Telegram Mini App**: chat messages still route through Telegram's servers, while the web app opened inside Telegram's WebView fetches HTML/JS/API responses straight from your hosting.)*

### Comparing Event-Delivery Transports: Long Polling vs. Webhooks vs. WebSockets

![Comparison of Polling where the bot repeatedly asks the platform for updates versus Webhooks where the platform pushes events immediately](./_assets/polling-vs-webhook-delivery.png)

![Diagram contrasting half-duplex HTTP Long Polling used in local Telegram development against full-duplex persistent WebSockets used by Discord's Gateway](./_assets/http-long-polling-vs-websockets.jpg)

| Transport Mode | Primary Platform & Stage | Mechanics | Operational Trade-Off |
| :--- | :--- | :--- | :--- |
| **HTTP Long Polling (`getUpdates`)** | Telegram *(Local Dev)* | Half-duplex loop: your server repeatedly opens requests asking *"any new messages?"* | Zero public URL or TLS needed on `localhost`; chatty and higher overhead at scale. |
| **Webhooks (`HTTP POST`)** | Telegram *(Production)* | Platform pushes an HTTPS `POST` to your server URL the instant an event arrives | Minimal idle cost (fits serverless/auto-scaling cleanly); requires public HTTPS endpoint. |
| **WebSocket Gateway** | Discord *(Dev & Production)* | Full-duplex persistent tunnel streaming real-time JSON opcodes and heartbeats | Instant bidirectional event delivery; requires an always-on process maintaining heartbeats and reconnect/resume state. |

In production webhook architectures, heavy media should also stay off the main bot request path—storing generated files in object storage (S3/R2) served via CDN rather than proxying large downloads through a tiny bot container:

![Production 3-party Telegram webhook architecture showing API Gateway and Lambda handling chat events while heavy converted media is stored in an object bucket and served via CloudFront](./_assets/telegram-webhook-serverless-architecture.png)

---

## 2. Weak Hosting Impact: What the Platform Absorbs vs. What Breaks

Because Telegram and Discord operate the client UI, animations, push notifications, media CDN (`file_id` caching), and millions of concurrent user sockets for free, **your bot server experiences zero load until a user actively triggers a command**.

![Visual comparison separating responsibilities handled for free by Telegram and Discord platforms from latency, timeouts, and uptime governed by your bot server](./_assets/platform-vs-bot-server-responsibilities.png)

When your server *is* underpowered or runs blocking synchronous code on its main loop, the Telegram/Discord app itself remains instant—but your bot degrades in three visible ways:

1. **Response Latency & Queue Buildup:** If 30 users click buttons simultaneously while your CPU stalls or a synchronous call blocks the event loop, replies queue up for 5–10+ seconds.
2. **Discord's Hard 3-Second Failure Rule:** Discord strictly enforces a **3-second acknowledgement deadline** on every `/slash` command and button click (at minimum a *"Thinking… / Defer"* response). Exceed 3 seconds and Discord cancels the interaction and displays a red **`The application did not respond`** error.
3. **Out-of-Memory (OOM) Crashes & Stale Floods:**
   * **On Discord:** Your bot immediately shows Offline and drops incoming interactions until restarted.
   * **On Telegram:** Users see silence while Telegram buffers undelivered updates for up to **24 hours**—and when your server recovers, the entire stale backlog hits your bot simultaneously.

### Keeping Modest Servers Fast: Async Queues & Background Workers

A modest **512 MB–1 GB RAM, 1 vCPU VPS** comfortably serves thousands of daily text/database/external-AI-API users (calling OpenAI or Gemini APIs is I/O-bound, not CPU-bound, provided your HTTP client is `async`). You only need stronger hardware—or decoupled background workers—in four scenarios: **heavy local CPU work** (FFmpeg transcoding, image/PDF rendering, heavy scraping), **large file bandwidth proxying**, **slow queries / hundreds of concurrent commands per second**, or **local ML inference**.

```mermaid
flowchart LR
    Platform["Telegram / Discord Platform"] -->|"Command / Button Event"| Bot["Thin Async Bot Handler<br/>(Acks / Defers in <200ms)"]
    Bot -->|"Enqueue Job"| Queue["Async Queue<br/>(Redis / Postgres SKIP LOCKED)"]
    Queue --> W1["Worker 1 (FFmpeg / Media)"]
    Queue --> W2["Worker 2 (Scraping / AI)"]
    W1 -->|"POST Final Reply"| Platform
    W2 -->|"POST Final Reply"| Platform
```

![Asynchronous task queue pattern offloading heavy bot workloads from the main handler into independent background worker processes](./_assets/async-queue-background-workers.jpg)

---

## 3. Database Selection for Bots: Local SQLite vs. PostgreSQL vs. Redis

A common instinct is to assume an embedded local database (**SQLite**) makes a bot dramatically faster because it eliminates network round-trips. Real latency numbers tell a different story—every button click already spends **50–300 ms** crossing Telegram's or Discord's cloud:

| Database Topology | Typical Query Latency | Impact vs. 50–300 ms Chat RTT |
| :--- | :---: | :--- |
| **SQLite (In-Process)** | ~0.05–0.2 ms | Negligible |
| **PostgreSQL / MySQL (Same VPS via `localhost` / Unix socket)** | ~0.2–1 ms | Negligible |
| **Managed PostgreSQL (Same Cloud Region, Private Network)** | ~1–5 ms | Negligible |
| **Managed PostgreSQL (Cross-Region)** | **50–150 ms per query** | **Dangerous** — 10 sequential queries burn 1+ second and trip Discord's 3-second limit |

The real engineering trade-off is therefore **RAM footprint and simplicity** versus **write concurrency, multi-process sharing, and container deployment safety**.

### When Embedded SQLite Wins (and Mandatory Bot Tuning)
On a 512 MB–1 GB VPS, PostgreSQL or MySQL can reserve 100–250 MB of RAM idling. SQLite lives inside your bot's process with near-zero RAM overhead and serves thousands of users reliably **provided you configure two guardrails**:
* **Enable WAL Mode + Busy Timeout:** Execute `PRAGMA journal_mode=WAL;` and `PRAGMA busy_timeout=5000;` so concurrent readers never block a writer and brief write contention waits cleanly instead of raising `database is locked`.
* **Protect the Event Loop:** Standard drivers (`sqlite3` in Python, `better-sqlite3` in Node) are **synchronous**. An unindexed full-table scan or slow disk `fsync` freezes your single-threaded bot for *all* users simultaneously. Keep transactions short, index every lookup column, or move heavy queries off the main thread.

### Five Concrete Reasons Production Bots Choose PostgreSQL
1. **True Concurrent Writes (No Single-Writer Bottleneck):** Even in WAL mode, SQLite permits **one writer at a time**. If 30 users press *"Claim Reward"* simultaneously—or a Discord XP bot writes on every chat message—SQLite forces all 30 writes into single file. PostgreSQL uses **MVCC** and row-level locking so distinct rows update in parallel, while `SELECT ... FOR UPDATE` prevents double-spend exploits when a user double-clicks a button.
2. **Multi-Process Shared State:** The moment you add **background workers** (FFmpeg, scraping, AI), a **web admin dashboard**, a **Telegram Mini App backend**, or **multiple Discord shards**, sharing one SQLite file across containers breaks down; PostgreSQL natively serves dozens of concurrent clients.
3. **Container & Zero-Downtime Deployment Safety:** Modern container/serverless hosts wipe local filesystems on redeploy unless persistent volumes are mounted—and during **blue/green deployments** (where old and new containers briefly overlap), two containers cannot safely write one SQLite file concurrently.
4. **Truly Non-Blocking Async I/O:** Network drivers (`asyncpg` in Python, `pg` in Node/TS) integrate natively with the event loop; while Postgres executes heavy queries on its own cores, your bot stays free to answer `/slash` commands inside Discord's 3-second deadline.
5. **Bot-Friendly Postgres Features:** `JSONB` stores flexible per-guild settings and conversation states without constant schema migrations, and `FOR UPDATE SKIP LOCKED` lets PostgreSQL act as a durable lightweight job queue before you even introduce Redis.

### Database Decision Summary

| Option | Query Latency | Weak VPS Friendly? | Multi-Worker / Shards? | Best Fit |
| :--- | :---: | :---: | :---: | :--- |
| **SQLite (WAL Mode)** | Sub-ms | **Best** (tiny RAM) | No (single process / disk) | Single-VPS MVPs, moderate writes, tight budgets, fast prototyping |
| **Self-Hosted Postgres (Same VPS)** | ~0.5–1 ms | Needs ≥1–2 GB RAM | **Yes** (same machine) | Best balance of near-zero latency + concurrent writes + local workers/Mini App |
| **Managed Postgres (Same Region)** | ~1–5 ms | **Yes** (offloads RAM/CPU) | **Yes** (multi-server / blue-green) | Production bots with payments, heavy writes, container deploys, automated backups |
| **Redis (In-Memory)** | ~0.2–1 ms | Needs dedicated RAM | **Yes** | **Ephemeral state only** — multi-step FSM wizard flows, cooldowns, rate limits, caching (paired with SQLite or Postgres) |

Before blaming any database engine, audit for **missing indexes**, **N+1 loops** firing sequential queries across a remote region, and **blocking I/O on the main event loop**—those three defects cause far more real-world bot lag than database choice.
