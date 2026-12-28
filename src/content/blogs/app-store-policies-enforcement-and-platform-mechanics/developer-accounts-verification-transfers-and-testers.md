---
title: "Developer Accounts, Inactivity Termination, One-Way Upgrades, Multi-Account Rules & The 12-Tester Gate"
description: "Complete guide to Google Play and Apple Developer account tiers, why Organization accounts bypass Google's 12-tester gate, one-way Personal-to-Organization upgrades, multi-account disclosure (Account Group / ADAs), inactivity termination rules, and recruiting real closed testers."
date: 2026-12-28
category: "Mobile Engineering"
tags: ["developer-accounts", "google-play", "app-store", "duns", "closed-testing", "account-termination"]
thumbnail: ./_assets/cover-accounts-testers.jpg
order: 2
lang: en
---

Many mobile releases stall—or accounts get permanently terminated—not because of a bug in the app, but because the developer picked the wrong **account tier**, misunderstood **inactivity thresholds**, or accidentally triggered **Associated Accounts** enforcement.

This chapter breaks down every developer account type on Google Play and Apple App Store, explains the **one-way upgrade rule**, clarifies multi-account legal boundaries, documents exact **inactivity and termination mechanics**, and provides a practical playbook for clearing Google Play's **12-tester closed-testing gate**.

> **Key Takeaways**
> - **Organization accounts cost the exact same fee ($25 on Google / $99/yr on Apple) and unlock major advantages:** They are **exempt from Google's 12-tester gate**, required for regulated categories (finance, crypto, medical/health, VPN, government), display your company brand rather than your personal legal name, and protect personal residential addresses.
> - **Account upgrades are strictly a One-Way Switch:** Both stores let you upgrade **Personal/Individual → Organization** in-place without paying new fees or losing apps, but **downgrading Organization → Personal is blocked** (requiring a brand-new account and an **App Transfer**).
> - **1,000 lifetime installs protect Google Play accounts from inactivity closure:** Inactive termination applies only when an account has zero apps after 1 year, OR under 1,000 lifetime installs + unverified contact details + 180 days without Play Console activity.
> - **Testers are a per-app release gate, not account verification—and geographic location does not exempt you:** Recruit **18–20 real Android users** (never fake paid tester farms) so early drop-offs never dip you below 12 during the 14-day window.

---

## 1. Developer Account Tiers: Google Play vs. Apple App Store

![Comparison of Personal versus Organization developer accounts on Google Play highlighting D-U-N-S verification and closed-testing exemptions](./_assets/google-play-personal-vs-org-account.jpg)

### Google Play Account Types
| Dimension | Personal | Organization | Managed Google Play (EMM) |
| :--- | :--- | :--- | :--- |
| **Fee** | **$25 one-time** *(no prepaid cards)* | **$25 one-time** *(identical fee)* | **$0** |
| **Verification** | Gov ID + address proof + email/phone + **real Android device verification** | Free **D-U-N-S number** + legal docs + official website + authorized rep ID | Google Workspace / EMM |
| **12 Testers / 14 Days Gate** | **Mandatory per new app** *(created after Nov 13, 2023)* | **Completely exempt** — direct Production release | N/A (internal only) |
| **Public Distribution** | Yes | Yes | **No** — internal employees only; cannot convert to public |
| **Restricted Categories** | Blocked for banking, finance, crypto, medical/health, VPN, government | **Required** for all regulated categories | Internal only |

![Comparison of Apple Developer account levels from Free Personal Team to Paid Individual, Organization, and Enterprise memberships](./_assets/apple-developer-account-tiers.png)

### Apple Developer Account Types
| Dimension | Free (Personal Team) | Individual | Organization | Non-Profit / Edu / Gov (Fee Waiver) | Enterprise |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Fee** | **$0** | **$99 / year** | **$99 / year** | **$0 / year** | **$299 / year** |
| **Public App Store** | No *(7-day sideload, 3 devices)* | Yes + TestFlight + Unlisted | Yes + TestFlight + Unlisted | Yes | **No** *(internal 100+ employees only)* |
| **Displayed Seller Name** | N/A | **Personal legal name only** | **Company legal name** | Organization name | Internal |
| **Team & Certificates** | Self only | Limited (no cert/profile team roles) | Full multi-role team & Account Holder transfer | Full team | Internal |

*(Note: **D-U-N-S numbers are 100% free** through Dun & Bradstreet—never pay third-party brokers, and ensure your D&B street address matches your Google/Apple Payments Profile character-for-character to avoid verification loops.)*

---

## 2. One-Way Upgrades, Multi-Account Rules & Associated Accounts

### Account Conversion Matrix (`One-Way Switch`)
* **Personal/Individual → Organization:** **Supported in-place** on both stores (Google's `Change account type` flow; Apple Developer Support) with **no duplicate registration fee** and zero app transfers.
* **Organization → Personal/Individual:** **Blocked on both stores.** You must open a new personal account ($25 / $99) and execute an **App Transfer** (note: transferring an iOS app can disrupt shared Keychain / `App Groups` access, forcing users to log in again).
* **Internal (Managed / Enterprise) → Public Store:** **Blocked.** Moving off Apple Enterprise ($299) to a public Developer account requires publishing under a brand-new `Bundle ID`.

### Owning Multiple Developer Accounts
Owning more than one developer account is **not a violation by itself** when backed by a legitimate reason (e.g., separating personal projects from a registered company, or operating distinct legal entities)—subject to strict rules:
1. **Separate Credentials & Fees:** Each account needs its own Google Account / Apple ID and separate $25 / $99 fee (though one email can be invited as an Admin/team member across accounts).
2. **Mandatory Small-Business Cap Disclosure:** Both Google (`Account Group` / `Associated developer accounts`) and Apple (`Associated Developer Accounts` / `ADAs`) aggregate revenue across **all linked accounts** against the **$1M / 15% commission threshold**. Splitting apps across accounts to dodge the 30% tier violates both agreements.
3. **The Associated Accounts Contagion Risk:** If *any* Google Play account is terminated for policy violations, Google fingerprints its identity, card, IP, hardware, and signing keystore—automatically terminating linked accounts (even a friend's or client's account where you were added as an Admin). Never host a client's app on your personal account.

---

## 3. Account Termination, Inactivity Math & What Happens to Users

### How Google Play Calculates Inactivity (`Dormant Accounts`)
Not shipping an update for 12 months does **not** automatically close an active account. Google classifies an account as dormant only under two exact conditions:
1. **Zero apps ever uploaded** for **>1 year** after account creation.
2. **Published apps exist, AND all three hold:** `< 1,000` **total lifetime installs** across all apps + unverified phone/email in Account Details + **180 days** with zero Play Console activity.

Google sends warnings at **60 days, 30 days, and 7 days** before closure. Simply logging in is *not* enough—you must verify contact info **and** upload a build (even to `Internal Testing`). Crucially, **inactivity closure does not trigger an Associated Accounts ban**—you may open a fresh account later, though **the new personal account does NOT inherit any pre-Nov 2023 tester exemption** and the original **$25 (or Apple's $99/yr) fee is non-refundable**.

### Impact on Existing Users When an Account Is Terminated
* **On the Store:** All apps vanish immediately from search; ratings, install history, and `Package Name` are lost permanently; recurring subscriptions stop renewing.
* **On Users' Devices:** Already-installed apps **are NOT deleted automatically** and keep running (if offline or backend-supported), though they will never receive updates again. The sole exception is **Malware/PHA termination**, where **Google Play Protect** pushes a removal warning to users' devices.

---

## 4. Clearing Google Play's 12-Tester / 14-Day Closed Testing Gate

This rule applies **globally regardless of country**—only **account type** (Organization) or **legacy creation date** (pre-Nov 13, 2023) grants exemption.

| Recruitment Channel | Cost | Practical Guidance |
| :--- | :---: | :--- |
| **Friends, Family, Colleagues** | Free | Highest retention and genuine feedback; lowest spam-detection risk. |
| **Target Niche Communities** *(Discord, Telegram, Reddit, LinkedIn)* | Free | Ideal source of real domain feedback you can cite in Google's Production Access questionnaire. |
| **Developer Exchange Communities** (`r/testerscommunity`, `r/alphaandbetausers`) | Free | Fast way to reach 12+ Android users via mutual testing; monitor engagement closely. |
| **Paid Tester Farms** | ~$10–$20 | **High risk** — Google tracks real installs and daily interaction and routinely rejects farms with *"More testing required."* |

**Execution Checklist:** Always recruit **18–20 Android users** on Day 1 (buffer against drop-offs), ensure every tester officially clicks the Play Console **Opt-in** link (installing a raw APK does not count), ship at least 1–2 feedback-driven updates during the 14 days, and answer the Production Access form with specific bugs fixed from tester feedback.
