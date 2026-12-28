---
title: "App Size Ceilings, Asset Delivery (PAD / BAA), Repetitive Content & Idea vs. Expression"
description: "Separating technical upload size ceilings (200 MB cellular warnings, 500 MB Google Base Module, 4 GB iOS bundles, 34 GB Play Asset Delivery) from Repetitive Content and Reskinning policy bans, plus the legal boundary between Idea vs. Expression."
date: 2026-12-28
category: "Mobile Engineering"
tags: ["play-asset-delivery", "app-bundle", "reskinning", "repetitive-content", "copyright", "mobile-architecture"]
thumbnail: ./_assets/cover-size-antispam.jpg
order: 3
lang: en
---

Developers building media-heavy apps—such as audiobook libraries, podcast hubs, or large offline learning suites—frequently tangle two completely unrelated concepts: **technical binary size limits** (which simply block an upload until you package assets properly) and **anti-spam / duplication policies** (which can suspend your package or terminate your developer account).

This chapter separates those two domains cleanly, shows how to deliver multi-gigabyte media libraries for free using official store asset delivery, and draws the exact line between **legitimate competitive inspiration** and **Copycat / Impersonation violations**.

> **Key Takeaways**
> - **Size limits are technical ceilings, never policy strikes:** Both stores warn mobile-data users above **200 MB**, while hard base ceilings sit at **500 MB** (Google Play Base Module) and **4 GB** (Apple App Store bundle).
> - **Use Play Asset Delivery (`on-demand`) instead of splitting Offline vs. Streaming apps:** Google hosts up to **34 GB** total (4 GB `install-time` + 30 GB `fast-follow`/`on-demand`) for free—letting one lightweight 20 MB app stream by default and download full audio libraries on demand without paying third-party CDN bills.
> - **Never publish duplicate apps with minor feature tweaks or per-narrator splits:** Publishing an "Offline Edition" alongside a "Streaming Edition"—or one app per author/narrator—violates Google's **Repetitive Content / Reskinning** policy and Apple's **Guideline 4.3 (Spam)**.
> - **Ideas and standard OS patterns are free; Brand Identity and unique Trade Dress are protected:** Copying a proven workflow using standard Material/iOS components is legal, whereas copying a competitor's name, icon, bespoke layout, or proprietary assets triggers **Copycats (`4.1`)** and **Impersonation** bans.

---

## 1. Technical Size Ceilings & Official Asset Delivery (`PAD` / `BAA`)

Large mobile games (2 GB–10 GB+) do not cram every texture and audio file into the base executable. Instead, they split code from heavy media using official store delivery systems (or external game CDNs):

![Diagram illustrating how Android App Bundles (AAB) separate the core Base Module from heavy audio and media Asset Packs delivered via Play Asset Delivery](./_assets/aab-play-asset-delivery-packs.png)

| Technical Limit | Google Play (Android `.aab`) | Apple App Store (iOS) |
| :--- | :--- | :--- |
| **Cellular Download Warning** | Above **200 MB** *(user prompt only, not a rejection)* | Above **200 MB** compressed *(warning icon + user prompt)* |
| **Max Base Executable / Module** | **500 MB** compressed Base Module *(100 MB legacy APK)* | **4 GB** total uncompressed app bundle (**500 MB** `__TEXT` executable cap) |
| **Max `install-time` Bundled Assets** | **4 GB** combined (`Base` + `install-time` packs; max 1.5 GB per pack) | **4 GB** inside main bundle |
| **Free Official Media Hosting** | **Play Asset Delivery (PAD):** up to **30 GB** extra (`on-demand` / `fast-follow`) = **34 GB total** | **Background Assets / On-Demand Resources (ODR)** hosted on Apple's CDN |

**Practical UX Rule for Media Apps:** Even though `install-time` packs let you ship a 1.5 GB offline audio library in one tap, huge initial download sizes tank install conversion on cellular connections. Default to **`on-demand` Asset Packs**: ship a fast 20 MB base app that streams immediately, and let users tap *"Download Full Library"* or *"Download Chapter"* inside the app—with Google or Apple serving the gigabytes free of charge.

---

## 2. Why Splitting Apps Triggers Spam & Reskinning Bans

Publishing two apps that deliver the same core content—for example, *AudioLib Online* and *AudioLib Offline*, or separate apps for Narrator A, Narrator B, and Narrator C—is one of the fastest ways to lose a Google Play account:

* **Offline vs. Streaming is a feature, not a new product:** Both Google Play (**Repetitive Content / Spam**) and Apple (**Guideline 4.3**) expect a single unified app with an in-app toggle or download manager. (Even `Lite` vs. `Pro` editions now require substantial architectural or monetization differences.)
* **Reskinning makes it worse:** Changing colors, icons, or layout spacing while keeping the same core content/codebase is explicitly flagged as **Reskinning**—an attempted policy circumvention that escalates from app suspension to account termination.
* **When Two Apps *Are* Legitimate:** Each app must serve a genuinely distinct user job and workflow—for example, App 1 as a full **reading, annotation, and audio library**, and App 2 as a dedicated **spaced-repetition study & quiz trainer** (or 24/7 live radio player).

Consolidating into **one strong app** also concentrates all downloads, ratings, and keyword authority on a single store listing, dramatically improving **ASO** ranking.

---

## 3. Idea vs. Expression: Copying Competitors Without Getting Banned

Both app stores enforce copyright and trademark law through one foundational principle: **Ideas are not protected; specific Expression and Brand Identity are.**

| What You Reuse From Another App | Store Policy Verdict | Why |
| :--- | :---: | :--- |
| **Core Concept & Standard UX Patterns** *(e.g., list view, search bar, favorites, mini audio player)* | **Allowed** | No developer owns a product category or standard navigation patterns. |
| **Native OS UI Kits** *(Material Design / SwiftUI / UIKit)* | **Allowed** | Standard platform components naturally make simple utility apps look similar. |
| **App Name, Icon, or Store Identity** | **Banned (`Impersonation`)** | Anything likely to confuse users into thinking your app is official or affiliated gets rejected/suspended. |
| **Pixel-for-Pixel Bespoke UI With Tweaked Colors** | **Banned (`Copycats 4.1` / `Trade Dress`)** | Apple explicitly prohibits cloning a successful app's distinctive visual design with minor color/name tweaks. |
| **Proprietary Assets & Code** *(illustrations, paid fonts, licensed audio, decompiled code)* | **Banned (`IP Infringement`)** | Triggers immediate DMCA / copyright takedowns and account strikes. |

**Safe Competitive Formula:** Study proven workflows in your category, build an **independent visual identity** (original name, icon, color palette, and licensed assets), and add 1–2 genuine user-value features (bookmarking, progress tracking, sleep timers, Android Auto / CarPlay, or widgets) that differentiate your app immediately to both reviewers and users.
