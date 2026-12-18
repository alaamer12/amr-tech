---
title: "Production Decision Matrix, Failure Modes & Migration Playbook"
description: "An actionable architecture decision tree, consolidated Brownfield failure-mode catalog, and pre-migration operational checklist for engineering teams evaluating native, Surgical C++/Rust, Brownfield, or full cross-platform mobile stacks."
date: 2026-12-18
category: "Software Architecture"
tags: ["decision-matrix", "anti-patterns", "failure-modes", "mobile-architecture", "brownfield", "migration"]
thumbnail: ./_assets/cover-playbook.jpg
order: 7
lang: en
---

Across the previous six chapters, every mechanism of mobile Brownfield and multi-runtime architecture—packaging, layout trees, state bridges, GPU compositing, native heaps, Super App hubs, and team economics—converges on one practical question: **which architecture should your team actually choose, and what breaks if you get the boundary wrong?**

This closing reference condenses the entire wiki into a single **Decision Flow**, a **Stack Comparison Matrix**, a **Consolidated Failure-Mode Catalog**, and a **Pre-Migration Playbook**.

> **Key Takeaways**
> - **Default to the lowest runtime count that satisfies your real bottleneck:** Pure Native (Swift/Kotlin) carries zero bridge tax; **Surgical C++/Rust** solves shared compute and memory/GC walls without duplicating UI engines; full cross-platform avoids permanent three-platform splits.
> - **Treat Brownfield UI strictly as either a time-boxed bridge or a dedicated platform-team investment:** Never enter a hybrid UI migration without declaring upfront whether you are executing a temporary **Strangler Fig** exit or funding permanent platform engineering for bounded product verticals.
> - **Enforce six hard architectural guardrails before shipping:** Single-owner state, fixed-bound Guest containers, zero vertical Runtime Matryoshka, `onTrimMemory()` native cache eviction, explicit lifecycle teardown (or `IBinder.linkToDeath()`), and Host-only ownership of OS identity and background work.

---

## 1. Architecture Decision Flow

```mermaid
flowchart TD
    Start["Starting or Evolving a Mobile App"] --> Q1{"Is the bottleneck shared compute,<br/>crypto, media, or ART Heap/GC?"}
    Q1 -->|Yes| Surg["Native UI (Swift/Kotlin)<br/>+ Surgical C++ / Rust Core<br/>(Zero extra UI runtime)"]
    Q1 -->|No| Q2{"Can your team afford dual Native<br/>(incl. AI-assisted Swift/Kotlin parity)?"}
    Q2 -->|Yes| PureNative["Pure Native (Swift + Kotlin)<br/>Lowest latency, zero bridge tax"]
    Q2 -->|No| Q3{"Do you already have a large<br/>legacy Native app in production?"}
    Q3 -->|No| FullCP["Single Cross-Platform Stack<br/>(Flutter or React Native New Arch)"]
    Q3 -->|Yes| Q4{"Will you fully migrate OR fund<br/>a dedicated Platform/Bridge team?"}
    Q4 -->|Yes| BF["Disciplined Brownfield<br/>(Strangler Fig or Bounded Verticals<br/>+ Single-Owner State + Design Tokens)"]
    Q4 -->|No| Stop["Avoid Permanent UI Brownfield!<br/>Use Native + SDUI or isolated WebView<br/>for low-churn secondary flows"]
```

---

## 2. Production Architecture Decision Matrix

| Architecture Strategy | Live Runtimes (Android) | Ideal Scenario | Hidden Tax / Risk |
| :--- | :---: | :--- | :--- |
| **Pure Native (Kotlin + Swift)** | **1** (`ART` / Native) | Highest UX fidelity, rapid access to new OS APIs, teams leveraging AI agents for cross-platform parity (Shopify 2026 model) | Dual UI codebases if no shared specification/testing discipline exists |
| **Native UI + Surgical C++ / Rust** | **1** + Zero-Runtime Native Lib | Shared cryptography, sync (`TDLib`), audio/video (`FFmpeg`/`Oboe`), AI inference (`llama.cpp`), bypassing `ART` Heap | JNI/NDK debugging complexity; requires native memory discipline (`onTrimMemory`) |
| **Native UI + Go Networking Core** | **2** (`ART` + Go Runtime) | VPN, P2P, proxy, and mesh networking cores (**Tailscale**, **WireGuard**, **Sing-box**) | +3–6 MB binary baseline, second GC, `cgo` overhead if called chatty per-frame |
| **Single Cross-Platform (Flutter / RN)** | **2** (`ART` + Dart/Hermes) | Greenfield products optimizing for one UI team and unified delivery | Dependency on framework release cycles for bleeding-edge OS features |
| **Time-Boxed Brownfield (Strangler Fig)** | **2** *(temporary)* | Migrating an existing native app incrementally without halting releases | Fails catastrophically if the migration stalls halfway (the Airbnb 3-platform trap) |
| **Horizontal Super App Hub (3+ Runtimes)** | **3–4** *(lazy-loaded)* | Mega-ecosystems (**Alibaba**, **Facebook**, **TikTok**, **WeChat**) with independent vertical orgs and dedicated infra teams | Prohibitive RAM/tooling cost for small or mid-sized teams |

---

## 3. Consolidated Failure Modes & Anti-Patterns Catalog

| # | Failure Mode / Anti-Pattern | Symptom in Production | Root Cause | Concrete Fix |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Permanent Unfunded Brownfield** | Feature velocity drops below pure native; constant cross-team resentment | Maintaining 3 platforms (iOS + Android + Guest) plus bespoke bridge glue with no dedicated platform team | Either commit to a full migration deadline or keep the app native + targeted SDUI/WebView |
| 2 | **Runtime Matryoshka (Vertical Nesting)** | Extreme RAM spikes, sluggish multi-hop interactions, impossible crash traces | Nesting WebView inside Flutter/RN/MAUI inside Native simultaneously | Flatten to a **horizontal hub** off the Native Host; unmount transient WebViews immediately |
| 3 | **Cross-Boundary Layout Jump & Animation Lag** | Sibling native cards snap downward after render; 1–2 frame drag lag | Async height callbacks (`wrap_content`) or synchronizing two render engines per `VSync` | Give Guests fixed/full-screen bounds, adopt synchronous Fabric where available, keep gesture choreography inside one runtime |
| 4 | **Infinite State Sync Loops & Chatty Bridges** | CPU spikes to 100%, dropped frames while typing or scrolling | Two-way mutable mirrors echoing updates back across JSON/JNI bridges | Enforce **Single-Owner State** (Host or C++ Brownie store) with unidirectional Write/Intent and coarse snapshots |
| 5 | **Silent `lmkd` / `Jetsam` OOM Kills** | App vanishes silently in background or heavy screens with zero Java stack trace | Native heaps (C++/Rust/Go/Flutter/Hermes) bypass `ART` `OutOfMemoryError` and hit OS memory pressure | Budget caches against `ActivityManager.getMemoryInfo()`, set `GOMEMLIMIT`, and flush native caches in `onTrimMemory()` |
| 6 | **Leaked Guest Threads & Orphan `:sidecar` Services** | Battery drain and delayed crashes *after* closing a Guest screen or Host crash | Unmounting Guest UI without stopping timers/Goroutines/`pthread`s, or using `startService()` on a `:sidecar` | Tie teardown to Host lifecycle, join/detach C++ `pthread`s, use `bindService()` + **`IBinder.linkToDeath()`** |
| 7 | **Guest Hijacking OS Identity** | Broken Status Bar color on Host screens; unexpected process restarts on icon swap | Letting Guest plugins directly mutate OS chrome or `activity-alias` without Host coordination | Keep Splash, App Icons, Permissions, Status Bar restoration, and Deep Links strictly behind Host-approved APIs |

---

## 4. Pre-Migration Brownfield Checklist

Before shipping a single Brownfield screen to production, verify these seven non-negotiable gates:

1. **Declare Your End State in Writing:** Is this a *temporary Strangler Fig migration* (with a retirement date for the old stack) or a *permanent multi-runtime vertical* (with a funded Platform team)?
2. **Lock Host Ownership Boundaries:** Confirm the Host owns `Application` startup, `AndroidManifest.xml`/`Info.plist`, OS Splash dismissal, Permissions, Push/Deep-Link routing, and all OS-managed background tasks (`WorkManager`/`BGTaskScheduler`).
3. **Choose Explicit Bootstrap & Teardown Policy:** Decide per Guest module between Pre-warming vs. Lazy Loading, and verify Level 1/Level 2 teardown frees threads, listeners, and GPU surfaces cleanly.
4. **Establish One Canonical State Store:** Define typed schemas (via C++/JSI like Brownie, SQLite, or Host-owned singletons) with pull-on-mount + push-on-change semantics—never dual mutable mirrors.
5. **Automate Design Tokens at Build Time:** Generate Host and Guest colors, spacing, and typography from one token source and broadcast runtime theme/font-scale changes from Host to Guest.
6. **Instrument Multi-Runtime Memory & Exit Telemetry:** Track `dumpsys meminfo` (Java + Native + Graphics), `ApplicationExitInfo` (`REASON_LOW_MEMORY`), and iOS `MetricKit` Jetsam reports from Day 1.
7. **Audit Against Vertical Nesting:** Block PRs that mount heavy WebViews inside Guest feeds or execute high-frequency per-frame calls across async bridges.

---

## Final Architectural Takeaway

Every question in mobile Brownfield engineering—from reverse-engineering Facebook to debugging a leaked C++ `pthread` or evaluating Shopify's 2026 native pivot—reduces to **ownership**: the operating system grants identity, screen composition, memory limits, and hardware access to **one Host process**. Keep the Host firmly in command of lifecycle, state truth, OS identity, and memory pressure, add a secondary runtime *only* when the economic or compute payoff decisively outweighs its permanent bridge tax, and never stack runtimes vertically when a flat boundary or surgical native library solves the problem cleanly.
