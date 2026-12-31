---
title: "Google Play vs. Apple App Store: Shared Laws, Divergent Rules, 2026 Regional Shifts & Dual-Store Architecture"
description: "Complete comparative compliance matrix for Google Play and Apple App Store: shared rules, asymmetric allowances, 2025-2026 US and EU payment shifts, retroactive policy enforcement, formal Intent vs. Actual state machines, and the Strictest-Common-Core + Policy Adapter architecture."
date: 2026-12-28
category: "Mobile Engineering"
tags: ["google-play", "app-store", "compliance", "att", "data-safety", "dma", "state-machines"]
thumbnail: ./_assets/cover-policy-matrix.jpg
order: 1
lang: en
---

Building one cross-platform codebase (Flutter, React Native, or shared backend APIs) for both **Google Play** and the **Apple App Store** quickly exposes a painful truth: the two stores agree on broad user-protection principles, yet **enforce sharply divergent technical and legal rules** on authentication, tracking, WebViews, pricing, account deletion, and regional payments.

Designing for Google Play first and porting naively to iOS—or shipping one identical build everywhere—guarantees avoidable rejections. This chapter maps every shared law, every asymmetric rule, the **2025–2026 US and EU regulatory shifts**, how retroactive policy changes work, and the dual-store architecture that keeps one codebase compliant on both platforms.

> **Key Takeaways**
> - **Five distinct compliance domains govern your release:** Account & Identity, Binary & Runtime, UX & Functionality, Distribution & Monetization, and Privacy & Data Governance—each owned by a different enforcement mechanism.
> - **Apple is stricter on UX, login symmetry, and runtime engines; Google is stricter on web deletion links, pricing locks, and account-level bans:** Never assume a feature approved on one store is legal on the other.
> - **Monetization rules are now geographically fragmented (2025–2026):** External web payment links are open in the US (post-Epic ruling) and multi-track in the EU/EEA (DMA), while the rest of the world remains on the traditional 30% / 15% Small Business IAP model.
> - **Adopt `Strictest-Common-Core + Policy Adapter`:** Build your core app to the strictest shared baseline (Apple UX + Google privacy/web-deletion), then isolate platform and regional switches (`iOS`/`Android` × `US`/`EU`/`ROW`) behind a single `PolicyAdapter` boundary.

---

## 1. Shared Compliance Laws (Enforced by Both Stores)

Violating any rule below triggers rejection or removal on **both** Google Play and the Apple App Store:

| Compliance Domain | Shared Rule | Google Play Enforcement | Apple App Store Enforcement |
| :--- | :--- | :--- | :--- |
| **In-App Account Deletion** | Any app supporting account creation must offer permanent account and data deletion (temporary deactivation is insufficient) | Requires in-app deletion **plus** an external web deletion URL | Requires in-app deletion (`Guideline 5.1.1(v)`) |
| **Privacy Policy & Disclosures** | Working Privacy Policy link + honest disclosure covering all third-party SDKs (Firebase, AdMob, analytics) | **Data Safety** form in Play Console | **App Privacy** nutrition labels + `PrivacyInfo.xcprivacy` manifest |
| **Digital vs. Physical Goods** | Digital content/features (subscriptions, ad removal, virtual currency) must use store IAP (outside US/EU exceptions); physical goods/real-world services must *not* use store IAP | Google Play Billing | Apple In-App Purchase (`3.1.1`) |
| **IP & Impersonation** | No unauthorized trademarks, confusing icons, or copyrighted audio/video/books | Automated + human review; DMCA/trademark takedowns | `Guideline 4.1` (Copycats) & `5.2` (IP) |
| **User-Generated Content (UGC)** | Any chat, comments, or posts require content filtering, reporting, user blocking, and Terms of Use | UGC Policy | `Guideline 1.2` |
| **No Dynamic Native Code** | Downloading executable native binaries (`.dex`, `.so`, `.jar`, native code) to alter app behavior post-review is banned | Malware / Device & Network Abuse | `Guideline 2.5.2` & `2.5.19` (Bait-and-Switch) |
| **Ratings & Metadata Integrity** | No incentivized 5-star reviews, fake ratings, misleading screenshots, or keyword stuffing | Metadata & Spam policies | `Guideline 2.3` & `5.6` |
| **Annual SDK / Target Upgrades** | Submissions must target current OS toolchains | Must target **Android 16 (API 36)** for updates (since Aug 2026) | Must build with current **Xcode / iOS SDK** |

---

## 2. Asymmetric Rules: Where the Two Stores Diverge

### Allowed on Google Play — Banned or Heavily Restricted on Apple App Store

| Capability / Rule | Google Play | Apple App Store |
| :--- | :--- | :--- |
| **Google / Facebook Login Without Apple Login** | Allowed freely | **Banned (`Guideline 4.8`)** — any third-party social login mandates **Sign in with Apple** with equal prominence |
| **Thin WebViews & PWAs** | Allowed for owned sites + official **Trusted Web Activities (TWA)** | **Banned (`Guideline 4.2`)** — Minimum Functionality rejects website wrappers lacking native value |
| **Ad Tracking Without OS Prompt** | Allowed via `AD_ID` + Data Safety disclosure | **Restricted (`5.1.2`)** — mandatory system **App Tracking Transparency (ATT)** prompt; app must work if denied |
| **Public Beta / Early Access on Store** | Supported via **Open Testing / Early Access** | **Banned** — betas must stay inside **TestFlight** |
| **Third-Party Ads in Kids Apps** | Allowed using **Families Self-Certified Ads SDKs** | Heavily restricted (`1.3` Kids Category) |
| **Alternative Browser Engines & JIT Emulators** | Allowed globally (Blink/Gecko; JIT emulators without pirated ROMs) | **WebKit required globally** (EU DMA exception only); JIT restricted |
| **Keeping Apps Live Without Annual Fee** | **$25 one-time fee** for life | **$99/year** mandatory renewal (lapsing removes all apps immediately) |

![Diagram illustrating the mandatory iOS App Tracking Transparency (ATT) permission states and user consent flow](./_assets/ios-att-tracking-permission-flow.png)

### Allowed on Apple App Store — Banned or Restricted on Google Play

| Capability / Rule | Apple App Store | Google Play |
| :--- | :--- | :--- |
| **Converting Free App → Paid App** | **Allowed anytime** in App Store Connect (and reversible) | **Permanently banned** — once published Free, an app can never become Paid |
| **Direct Release for New Individual Accounts** | **Immediate** (zero tester gate) | **Blocked** — requires **12 opted-in testers for 14 consecutive days** (accounts after Nov 13, 2023) |
| **Unlisted Production Apps** | **Officially supported** (live via direct link only, hidden from search) | No identical public unlisted production mode |
| **Resetting Star Ratings on Major Update** | **Allowed** in App Store Connect | **Not available** (historical ratings persist) |
| **In-App Account Deletion Without Web URL** | **Allowed** (`5.1.1(v)`) | **Banned** — Google mandates an external web deletion link in Data Safety |
| **Native 16 KB Memory Page Mandate** | Standard on Apple Silicon historically | **Mandatory on Android** for native C/C++ libraries (enforced for updates starting Feb 2027) |

![Screenshot of Google Play's Data Safety section highlighting the mandatory external web account-deletion link requirement](./_assets/google-play-data-safety-deletion.png)

---

## 3. 2025–2026 Regional Payment Shifts & Retroactive Policies

| Region | Apple App Store (Dec 2026) | Google Play (Dec 2026) |
| :--- | :--- | :--- |
| **United States (US)** | Post-Epic ruling (May 2025): external web payment buttons/links allowed without prior entitlement | Expanding external billing & steering flexibility under ongoing court remedies |
| **European Union (EU / EEA)** | DMA multi-track model (updated Oct 2026): standard IAP (26% / 15% Small Business), alternative in-app billing, external links, or alternative marketplaces (Notarization) | DMA user-choice billing & external offers programs |
| **Rest of World (ROW)** | Traditional **30%** commission (**15%** Small Business Program under $1M/yr) | Traditional **30%** (**15%** on first $1M/yr enrolled) |

### Do New Policies Apply Retroactively to Old Accounts & Live Apps?
**Yes—almost always.** Your developer agreement (`DDA` / `DPLA`) grants both stores unilateral authority to update rules. Enforcement follows three predictable patterns:
1. **Identity, Tax, Security & Inactivity Rules (Apply to Everyone With a Deadline):** Google's D-U-N-S/identity verification (2023–2025) and Android **Package Registration** (Sept 2026) applied to legacy and new accounts alike; missing the deadline removes apps or restricts accounts.
2. **Rare Grandfathering Exemptions:** Only specific anti-spam gates—most notably Google Play's **12-tester / 14-day rule**—explicitly exempt legacy personal accounts created before **November 13, 2023**.
3. **Live Privacy/Safety & Next-Submission Gates:** Privacy/safety rules carry a **30–90 day grace window** before temporary `Removal`; design and SDK upgrades are enforced strictly **on your next update submission**, even for a one-line typo fix.

---

## 4. Dual-Store Architecture & Formal Enforcement State Machines

To ship one codebase safely across both stores and all regions, adopt **`Strictest-Common-Core + Policy Adapter`**: build your shared core to satisfy Apple's UX/completeness bar plus Google's web-deletion and privacy disclosures, and isolate platform/regional toggles (`SignInWithApple`, `ATT`, `BillingProvider`, `ExternalWebLink`) behind a single `PolicyAdapter` interface.

```mermaid
stateDiagram-v2
    [*] --> CLOSED_TEST_GATE: Google New Personal Account (12 testers / 14d)
    [*] --> IN_REVIEW: Apple / Google Org / Legacy Personal
    CLOSED_TEST_GATE --> IN_REVIEW: Production Access Approved
    IN_REVIEW --> LIVE: Approved
    IN_REVIEW --> REJECTED: Guideline Violation (Old build stays live)
    REJECTED --> IN_REVIEW: Fix & Resubmit
    LIVE --> REMOVED: Missed 30-90d Policy Deadline / Lapsed $99 Fee
    REMOVED --> IN_REVIEW: Remediated Build
    LIVE --> SUSPENDED: Severe / Repeated Google Violation (Package Dead + Strike)
    SUSPENDED --> TERMINATED: Repeated Strikes / Associated Account / Fraud
```

Never hide unreviewed features behind remote flags (`Bait-and-Switch` / `Guideline 2.5.19`)—that single anti-pattern escalates straight from `REJECTED` to permanent `TERMINATED`.

---

## 6. Empty Paid Apps, Broken Premium Promises & Fleeceware Pricing

Both stores enforce strict rules against paid apps that deliver little or no real value—and against subscriptions whose advertised features fail to unlock.

### Empty Paid Apps (The *I Am Rich* Precedent)

The classic cautionary case is **I Am Rich** (2008): a $999.99 iPhone app displaying nothing but a glowing red gem. Apple removed it within 24 hours, and both platforms have hardened their policies since:

- **Apple App Store:** Rejected immediately under **`Guideline 4.2` (Minimum Functionality)**. Overpriced empty shells also trigger **`Guideline 2.3` (Accurate Metadata)** and **`Guideline 5.6` (Developer Code of Conduct)**. Hiding fake features behind Remote Config during review is classified as **Bait-and-Switch**, escalating directly to permanent account termination and payout forfeiture.
- **Google Play:** Enforced under **Minimum Functionality** and **Deceptive Behavior / Fraud**. Any wave of refunds or fraud reports triggers automated **App Suspension** or permanent **Account Termination** cascading to **Associated Accounts**.

![Conceptual illustration of the historic empty paid diamond app I Am Rich](./_assets/i-am-rich-empty-app.jpg)

### Premium Plans Whose Features Don't Unlock (Intentional vs. Bug)

Every feature listed on a **Paywall** or store listing is treated as a binding technical promise the moment a user pays.

| Scenario | Apple App Store Response | Google Play Response |
| :--- | :--- | :--- |
| **Empty paid app (no real functionality)** | Immediate **Rejection** (`Guideline 4.2`); **Termination** if reviewer deceived | **Removal** under Minimum Functionality; **Termination** on fraud reports |
| **Premium advertises missing / "Coming Soon" features** | **Rejection** (`Guideline 2.1` + `3.1.2`); removal & refunds if post-launch | **Policy Violation / Removal**; **Suspension** & payout hold if deceptive |
| **Bug prevents unlocking features after payment** | Usually **Rejection** or fix request if resolved promptly | High risk: spike in **Refunds** and 1-star "scam" reviews triggers automated **Suspension** |

Three automatic consequences hit production even before a formal policy strike: **refund/chargeback waves** deducted from your payout balance, **ASO ranking collapse** from 1-star "scam" reviews, and **payout holds** under `DDA` / `DPLA` while funds are reserved for affected buyers.

**Safe engineering checklist:**
- Never list "Coming Soon" features on an active paywall.
- Always expose a working **Restore Purchases** button.
- Run server-side **reconciliation / retry** against Google Play Billing or StoreKit 2 so a network drop never leaves a paying user locked out.

### Weak Value vs. High Price: *Irrationally High Prices* & *Fleeceware*

What if you **deliver** what you promised—for example, giving free users 6 hours/day and charging Premium for 7 hours/day?

- **Apple App Store:** Reviewers apply a **Rip-off Test** under **`Section 3: Business` (`Irrationally High Prices`)**. A reasonable price (e.g., $3–$10/mo) for a modest perk usually passes, though auto-renewable subscriptions must deliver **ongoing value** (`Guideline 3.1.2(a)`) rather than locking an offline timer behind a recurring fee. An extreme price (e.g., $30–$100/wk) for trivial value is rejected outright.
- **Google Play:** Google does not price-regulate honest, transparent apps, but actively removes **Fleeceware**—apps that technically work yet charge predatory subscriptions ($50–$100/mo) paired with short 3-day free trials designed to trap forgetful users.

![Examples of transparent paywall screens displaying price, billing cycle, included features, and restore actions](./_assets/transparent-paywall-examples.jpg)

| Pricing & Clarity Level | Apple App Store | Google Play |
| :--- | :--- | :--- |
| **Moderate price ($3–$10/mo)** clearly stating "+1 extra hour/day" | Usually passes (unless flagged under `3.1.2(a)` ongoing-value rule) | Passes; market conversion decides |
| **Extreme price ($30/wk or $100/mo)** for trivial value | Rejected under **`Irrationally High Prices`** | **Fleeceware** removal risk, especially with free trials + refunds |
| **Exaggerated copy** (claiming "Unlimited power" for +1 hour) | Rejected (`Guideline 2.3` + `3.1.2`) | **`Misleading Claims`** removal or suspension |
