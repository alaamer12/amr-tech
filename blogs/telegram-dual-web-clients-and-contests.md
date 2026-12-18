---
title: "Inside Telegram's Dual Web Clients & Contests: A Complete Q&A Guide"
description: "How Telegram maintains two competing official web clients (Web A with Teact vs. Web K with Vanilla TS + SolidJS) and hires top engineers through anonymous global contests on contest.com."
date: 2026-12-16
category: "Software Architecture"
tags: ["telegram", "web-architecture", "solidjs", "virtual-dom", "mtproto", "engineering-culture", "contests"]
lang: en
thumbnail: ../../assets/blogs/telegram-dual-web-clients-and-contests/cover.jpg
---

# Inside Telegram’s Dual Web Clients & Contests: A Complete Q&A Guide

Telegram is famous for running a massive global messaging platform—serving nearly a billion users—with a tiny core engineering team. Two of its most fascinating and unconventional strategies are maintaining **two completely separate official web clients** built on opposite architectures, and replacing traditional HR interviews with **open global coding and design contests**.

This guide breaks down everything you need to know about Telegram Web A vs. Web K, their open-source repositories, and how Telegram’s `contest.com` ecosystem actually works.

> **Key Takeaways**
> - **Two official web clients, opposite architectures:** **Web A (`telegram-tt`)** uses a custom React-like Virtual DOM (`Teact` + `Fasterdom`), while **Web K (`tweb`)** started in pure Vanilla TypeScript with direct DOM manipulation and later integrated **SolidJS** for newer modals and screens.
> - **Internal competition by design:** Telegram adopted both winners of its 2019–2020 JS contest in April 2021 so both teams keep pushing performance, bundle size, and UX.
> - **`contest.com` replaces traditional HR:** Contests are announced on demand on `@contest`, judged anonymously, and pay out broad prize pools in **USDT on TON** (not Telegram Stars).
> - **Design vs. Engineering contests:** UI/UX contests ask for static mockups (`.zip` of Figma/UI designs), whereas coding contests (like iOS Contest 2025's Metal Liquid Glass engine) require cloning the open-source repo and submitting production builds.

---

## Part 1: Telegram Web A vs. Telegram Web K

### Q1: Don't Telegram Web A and Web K use the same codebase?

No—they are built on **opposite architectural philosophies** while targeting the exact same product features and user experience. Both are completely open-source and available to study on GitHub:

* **Telegram Web A (Official GPL-v3 Client):** [github.com/Ajaxy/telegram-tt](https://github.com/Ajaxy/telegram-tt)
* **Telegram Web K (Official GPL-v3 Client, ships with production source maps):** [github.com/morethanwords/tweb](https://github.com/morethanwords/tweb)

In **2019–2020**, Telegram ran a JavaScript contest to replace its legacy web client. Two independent developers reached the top with radically different approaches. Instead of picking one and discarding the other, Telegram adopted both officially in April 2021 under its **Internal Competition** philosophy (the same strategy behind having two macOS apps and two Android apps).

| Comparison | Telegram Web A (`telegram-tt`) | Telegram Web K (`tweb`) |
| :--- | :--- | :--- |
| **UI Architecture** | Custom lightweight React-like Virtual DOM framework called **Teact** | Started as **Vanilla TypeScript** (direct DOM manipulation, no Virtual DOM); later integrated **SolidJS** for newer modals and screens |
| **Networking (MTProto)** | Uses **GramJS** running inside a dedicated Web Worker | Custom MTProto implementation (evolved from legacy Webogram) using Shared Workers & Service Workers |
| **Original Name** | Formerly **Web Z** | Evolved from **Webogram** roots |
| **Mental Model** | Component-based Virtual DOM + custom global state | Direct DOM + fine-grained reactivity (SolidJS) |

### Q2: Is there an official benchmark showing Web K is faster because it uses SolidJS?

**There is no official benchmark from Telegram** declaring a winner, and both teams continue to develop in parallel (with separate contests still held for each).

In practice, **Web K** often feels lighter and uses less RAM on lower-end devices, while many users prefer **Web A** for its smooth animations and UX polish. There are two important architectural nuances behind this:

1. **Web K's speed isn't just SolidJS:** The original contest banned ready-made UI frameworks, so Web K’s core was written in pure **Vanilla TypeScript** manipulating the DOM directly. SolidJS was vendored later (`src/vendor/solid`) to make building new UI components faster while keeping the zero-Virtual-DOM philosophy.
2. **Web A isn't "heavy React":** Web A’s custom **Teact** framework includes aggressive performance engineering:
   * **`Fasterdom`:** Separates DOM reads (`requestMeasure`) from DOM writes (`requestMutation`) within the same frame to eliminate layout thrashing.
   * **Signals:** Used on hot paths (typing, caret movement, animations) to bypass component re-renders.
   * **60fps Protection:** Mechanisms like `beginHeavyAnimation` and `onFullyIdle` defer non-essential updates during heavy animations.

Furthermore, in a massive chat app, the UI framework is only one piece of the puzzle. Real-world speed depends heavily on **MTProto encryption in Web Workers**, **WebAssembly (`rlottie`) for animated stickers**, **`IndexedDB` caching**, and **Virtual Scrolling**. You can benchmark both yourself by opening the same media-heavy chat in `/a/` and `/k/` and recording a **Performance Trace** and **Memory Heap Snapshot** in Chrome DevTools.

---

## Part 2: How Telegram Contests (`contest.com`) Actually Work

### Q3: What was this JavaScript contest, and did the judges just fail to pick a winner?

Telegram founder Pavel Durov avoids traditional HR departments, CVs, and whiteboard interviews. Instead, Telegram runs **`contest.com`**—open, global challenges where participants build real features or apps under strict constraints.

* **The 2019–2020 JS Contest:** Spanned 3 stages with **\$200,000+** in total prizes. Ready-made UI frameworks were strictly banned. Submissions were judged anonymously under random codenames (like `Jolly Cobra` and `Posh Ram`) based on **speed, bundle size, and attention to detail**.
* **Did the judges fail to decide?** No—there was a clear ranking (1st, 2nd, 3rd, etc.) and everyone was paid accordingly. Adopting both Web A and Web K was a deliberate strategic choice to keep both teams pushing performance to the limit. As Telegram joked in its official announcement: *"Our inner demon of internal competition kept whispering: why have one web version when you can have two?"*

### Q4: Isn't spending 3 weeks on a contest with no guarantee of getting hired a bad deal?

For many senior engineers with full-time jobs or families, yes—it is a risky, unappealing trade-off. The model makes sense when viewed from two perspectives:

* **Why Telegram loves it:** Telegram runs a tiny core team (~30 engineers supporting nearly a billion users). They aren't hiring "good" engineers; they are hunting for the **top 0.1%** who can own an entire client. Paying \$100k–\$200k in contest prizes is cheaper than a single bad senior hire and lets them see real production code under pressure.
* **Why developers still enter:**
  1. **Broad prize pools:** Money isn't just for 1st place—Telegram typically pays the top 10, 20, or even 30 finishers. Placing 10th can still earn \$5k–\$10k for three weeks of work, and top spots can reach \$30k–\$50k.
  2. **Pure meritocracy:** No degree, resume, or Big Tech pedigree is required. Anonymous judging lets a 20-year-old self-taught developer beat anyone on code quality alone.
  3. **The alternative is also costly:** Preparing for Big Tech interviews often takes 3–6 months of LeetCode and System Design prep with \$0 compensation if rejected.
* **The catch:** The system naturally favors younger developers without full-time jobs or family obligations who can code 14–16 hours a day for three weeks straight.

### Q5: Are contests held annually or randomly? And what do you mean by "different fields" if it's all tech?

There is **no fixed annual schedule**. Contests are launched on demand whenever Telegram needs a new feature, redesign, or hire—averaging roughly **6 to 10 contests per year**. They are announced suddenly on the official **`@contest`** Telegram channel, usually lasting **10 days to 3 weeks**, and larger coding contests are often split into **Round 1** and **Round 2**.

While everything serves a tech product, not all contests are for programmers:

* **Non-Coding Creative Tracks:**
  * **Artists & Motion Graphics:** Drawing and animating Collectible Gifts and stickers (e.g., *Contest for Artists*, \$50k pool).
  * **Video & Content Creators:** Promotional or awareness videos (e.g., *Content Creators* ~\$81.8k pool, *Digital Freedom* \$200k pool).
  * **UI/UX Design:** Submitting Figma files or static mockups to improve app interfaces with zero code.
* **Separate Engineering Tracks:** Android (Java), iOS (Swift), JavaScript/Web, C/C++, Machine Learning, and TON Blockchain.

### Q6: How is the prize money paid? Is it given as Telegram Stars?

No. Prizes from `contest.com` are **not** paid in Telegram Stars.

* **Direct Payouts in USDT on TON:** Through Telegram’s **Contest Rewards** system, winners are paid in **USDT on the TON blockchain** (a stablecoin pegged 1:1 to the US Dollar). This allows instant global payouts without international bank wire delays.
* **Receiving Funds:** Winners receive USDT in a TON-compatible wallet such as **`@wallet`** inside Telegram or **Tonkeeper**, and can then convert or withdraw it according to local options.
* **How Telegram Stars differ:** Stars are an in-app currency for bots, digital goods, and channel giveaways. Even for bot developers and channel owners who earn Stars, they aren't trapped in the app—they can be withdrawn as **Toncoin (TON)** via **Fragment** (subject to a 1,000-Star minimum and a 21-day hold).

### Q7: A contest asks to "Identify weak spots in existing features... and propose improvements." Does that mean reverse-engineering Telegram for security bugs? And how do you tell UI/UX contests from coding contests like iOS Contest 2025?

No reverse-engineering or security hacking is involved:

1. **"Developer Challenges" is just the site-wide header:** On `contest.com`, that title appears above *every* contest, whether it is coding, illustration, or UI/UX.
2. **Full rules live on `@contest`:** The website only shows a brief summary. In **Design Contest 2026, Round 2**, "weak spots" and "flaws" refer to **UX friction and outdated interfaces** (hence *"more elegant, convenient, simple, clear, or even more modern"*). The required submission was a `.zip` file of **static UI mockups**, not code.
3. **Telegram clients are already Open-Source:** You don't need to reverse-engineer Telegram's official Android, iOS, or Desktop apps—their source code is public on GitHub. Actual security vulnerabilities belong to Telegram's separate **Bug Bounty** program.

#### Contrast: `iOS Contest 2025` (Actual Heavy Engineering)

Unlike the Design Contest, **iOS Contest 2025** was a hardcore coding challenge:

* **The Task:** *"Implement custom liquid glass effects and related interface flows in Telegram for iOS, ensuring compatibility with **iOS 18 and older**."* (Note: *older*, not newer.)
* **The Context:** Apple introduced native Liquid Glass APIs in **iOS 26**, leaving devices on iOS 13–18 without them.
* **The Execution:** Developers cloned `Telegram-iOS` from GitHub and built a custom real-time Liquid Glass engine using **Metal** and low-level UIKit techniques (like `_UIPortalView`) to maintain smooth frame rates on older iOS versions. The contest distributed **\$53,000** in prizes (\$7,000 for 1st place, \$4,500 for 2nd, \$3,000 for 3rd).

**Quick Rule of Thumb when browsing `contest.com`:**
* **"Propose improvements"** (Design Contests) = UI/UX mockups and prototypes, no code.
* **"Implement..."** (iOS / Android / JS Contests) = Clone the repo, write production code, and submit a working build.

