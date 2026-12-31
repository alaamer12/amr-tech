---
title: "Store Telemetry, Android Vitals, ASO Ranking Signals & Off-Store Sideload Visibility"
description: "How star ratings, uninstall velocity, refunds, Android Vitals thresholds (1.09% crash / 0.47% ANR), Play Console vs. App Store Connect retention metrics, ASO ranking algorithms, and Google Play Protect telemetry operate."
date: 2026-12-28
category: "Mobile Engineering"
tags: ["android-vitals", "aso", "telemetry", "play-protect", "play-console", "app-store-connect"]
thumbnail: ./_assets/cover-telemetry-aso.jpg
order: 4
lang: en
---

Passing initial store review is only half the battle. Once an app goes live, both Google Play and Apple App Store continuously evaluate **post-launch telemetry**—crashes, freezes (`ANRs`), early uninstalls, session retention, refund spikes, and user reviews—to decide whether to promote your app in search results, display a public warning banner on your listing, or trigger a manual fraud investigation.

This chapter maps the exact thresholds behind **Android Vitals**, compares **Play Console** vs. **App Store Connect** engagement tracking, explains how behavioral metrics drive **ASO (App Store Optimization)**, and clarifies what Google can (and cannot) observe about **sideloaded APKs** installed outside the Play Store.

> **Key Takeaways**
> - **Bad reviews alone do not ban an account—fraud and severe technical brokenness do:** A 2.1-star rating buries an app in search without terminating the developer account, whereas high refund spikes or users reporting *"Scam / Malware"* trigger immediate policy review.
> - **Watch Google Play's two hard Android Vitals ceilings:** Exceeding **1.09%** user-perceived crash rate or **0.47%** user-perceived ANR rate puts an app in "Bad Behavior," depressing search visibility and displaying a yellow warning banner on affected device models.
> - **Retention and early uninstalls are major ASO ranking signals:** Both stores heavily reward apps that users keep and open regularly (`Day 1 / Day 7 Retention`, `Active Devices`) and demote apps that get uninstalled within 24–48 hours.
> - **Google Play Protect still sees sideloaded APKs—without mixing them into Play Console:** Installing an APK from APKPure or a website stays invisible to Play Console's install charts, yet Play Protect still hashes/scans it for malware and your own Firebase/Crashlytics SDK still reports events normally.

---

## 1. Ratings, Crashes, Refunds & Android Vitals Thresholds

| Signal | Impact on the App | Impact on the Developer Account |
| :--- | :--- | :--- |
| **Low Star Rating (1–2★)** | Severe drop in ASO search rank and store conversion; zero editorial featuring | None by itself (unless reviews allege fraud, scams, or malware) |
| **Crash / ANR Spikes** | Drops search rank; triggers Google Play's public *"Recent data from similar devices shows that this app may stop working"* banner | Severe unfixed brokenness violates **Minimum Functionality (`4.2`)** / **Broken Functionality** and can lead to `Removal` |
| **High Refund Rate** | Triggers automated billing/quality review; lowers trust score | High refund velocity signals deceptive subscriptions (`Dark Patterns`) and risks account suspension |
| **Mass 1-Star Review Bombing** | Both stores deploy anti-spam filters to remove coordinated unnatural review spikes | Typically neutral once filtered |

![Android Vitals dashboard illustrating the 1.09 percent crash rate and 0.47 percent ANR bad-behavior thresholds](./_assets/android-vitals-bad-behavior-thresholds.png)

---

## 2. Play Console vs. App Store Connect: Tracking Retention & Uninstalls

Both platforms track post-install behavior natively at the OS/store level without requiring third-party analytics SDKs—though Apple enforces a stricter privacy boundary:

![Google Play Console dashboard showing engagement, daily active users, and retention analytics](./_assets/google-play-console-engagement-metrics.jpg)

| Metric | Google Play Console | Apple App Store Connect |
| :--- | :--- | :--- |
| **Install / Uninstall Velocity** | Tracks exact `Installs`, `Uninstalls`, and **Early Uninstalls** (removed within 24–48h) | Tracks `Downloads` and **`Deletions`** |
| **Retention & Active Users** | `DAU`, `MAU`, `Active Devices`, and `2-day / 7-day / 30-day Retention` | `Active Devices`, `Sessions`, and `Retention` |
| **Data Completeness Caveat** | Near-complete across Play Services devices | **Opt-in only** — Apple only reports `Deletions` and `Sessions` for users who enabled *"Share with App Developers"* in iOS Privacy settings (often 30–40% of users) |
| **Time Spent Inside App** | Measured implicitly via OS usage/session telemetry | Measured via opt-in `Sessions` |

---

## 3. How Behavioral Telemetry Drives ASO Ranking

Keywords in your title and description tell the store *what* your app is about; **behavioral telemetry** tells the store *whether users actually like it*:

![Comparison of App Store Optimization ranking signals between Google Play and the Apple App Store](./_assets/google-play-vs-app-store-aso-signals.png)

* **Positive ASO Boosters:** High store-listing conversion rate, strong Day-1 and Day-7 retention, steady ratings velocity, and clean Android Vitals (`< 1.09%` crash / `< 0.47%` ANR).
* **Negative ASO Penalties:** High install-then-immediate-uninstall rate (signals misleading screenshots or clickbait keywords), frequent crashes, or prolonged periods of zero updates.

---

## 4. What Google Sees on Sideloaded APKs (Off-Store Visibility)

Distributing an Android APK through your own website, GitHub Releases, or third-party portals like APKPure changes *where* telemetry goes, not *whether* the OS observes the binary:

![Diagram of Google Play Protect scanning sideloaded Android APKs on-device and in the cloud](./_assets/google-play-protect-scanning-pipeline.jpg)

1. **Google Play Console (Blind):** Sideloaded installs, uninstalls, and crashes **do not** appear in Play Console charts and do not affect your Play Store ASO ranking.
2. **Google Play Protect (Active):** On any Google-certified Android device, Play Protect inspects sideloaded APKs (checking signatures, permissions, and known malware/PHA hashes) and can block installation with *"Blocked by Play Protect"* if the app mimics a protected brand or exhibits suspicious behavior.
3. **Your Own Telemetry (Active):** SDKs embedded inside your APK—such as **Firebase Analytics**, **Crashlytics**, or **Sentry**—work identically regardless of whether the user installed the app from Google Play or a direct `.apk` download.

---

## 5. In-App Advertising, Pricing Models & Platform Rules

In-app ads pay across **5 pricing models** unified by **eCPM** (*effective Cost Per Mille*, or revenue per 1,000 impressions): **CPM** (per impression), **CPC** (per click), **CPI** (per install), **CPV** (per video view), and **CPA** (per action).

- **Typical 2026 eCPM ranges (indicative):** Middle East averages ~$1.70–$2.40 (Android) and ~$3.30–$8.40 (iOS) for interstitial/rewarded formats; North America reaches ~$8.90–$13.60 (up to $10–$30+ for top-tier rewarded video).
- **Invalid Traffic trap:** Clicking your own ads, placing banners flush against primary buttons, or rewarding users for *clicking* triggers **AdMob account suspension (often 30 days) or permanent termination** and violates Apple **`Guideline 3.2.2(iii)`**. Always use **Test Ads** during development.

![The four core in-app ad formats: Banner, Interstitial, Native Ads, and Rewarded Video](./_assets/in-app-ad-formats.jpg)

Both Google Play and Apple App Store take **0% commission** on in-app ad revenue (the ad network takes its share—estimated ~60% developer share on AdMob, up to ~70% on Unity/Meta). Developers monetize ad inventory via three channels on **both** stores: **Ad Networks & Mediation** (AdMob, AppLovin MAX, Unity Ads, ironSource, Meta), **Direct Deals / Sponsorships**, and **In-House Cross-Promotion**.

| Dimension | Google Play (Android) | Apple App Store (iOS) |
| :--- | :--- | :--- |
| **Platform Ad Network** | Google owns **AdMob** (supports Android & iOS) | Apple shut down **iAd** in 2016; third-party SDKs only |
| **Store Commission on Ads** | **0%** | **0%** |
| **Tracking Identifier** | `AAID` (declared in Data Safety; no linking to IMEI/MAC) | Strict **`ATT`** opt-in required for **`IDFA`** |
| **Privacy-Safe Attribution** | Contextual ads & standard reports work without personalization | **`SKAdNetwork`** / **`AdAttributionKit`** |
| **Placement & Anti-Spam** | **`Better Ads Experiences`** (no surprise interstitials; 15s close rule) | **`Guideline 2.5.18`** (main app only—no widgets/notifications/extensions) |
| **Ad-Only Apps** | **Made for Ads** policy blocks spammy interstitial loops | **`Guideline 3.2.2(iii)`** rejects ad-only apps |
| **Rewarded Incentives** | Allowed if clearly opt-in | **`Guideline 3.2.2(x)`** allows watching ads for rewards; bans forced ratings/installs |
| **Kids / Families** | **Families** policy requires compliant SDKs | **`Guideline 1.3`** largely bans third-party tracking/ad SDKs |

![How Apple SKAdNetwork delivers privacy-preserving install attribution postbacks with Crowd Anonymity](./_assets/ios-skadnetwork-flow.png)

---

## 6. Store Advertising, Organic Featuring & MMP Attribution

Neither Google Play nor Apple App Store pays developers directly for free app downloads or usage time. The only direct usage-based payouts are curated subscription bundles: **Google Play Pass** (recurring engagement-based share) and **Apple Arcade** (selected games: upfront funding + bonus pool).

To promote your app **inside** the stores:
- **`Apple Ads`** *(renamed from Apple Search Ads in April 2025)*: 4 placements — **Search Tab**, **Search Results** *(expanding to 2 slots in markets like UK & Japan in March 2026)*, **Today Tab** (via Custom Product Page), and **Product Pages** (*You Might Also Like*).
- **`Google App Campaigns`** *(run from Google Ads, not Play Console)*: Automated distribution across **Google Search**, **In-App**, **YouTube**, and **Google Play** (`App Installs`, `App Engagement`, `Pre-registration`).
- **Organic visibility:** ASO, **In-App Events** (iOS) / **Promotional Content** (Android), and **Featuring Nominations** (2–3 weeks lead time on Apple; 14+ days on Google Play with quarterly quotas).

![Apple Ads placement locations across the iOS App Store](./_assets/apple-ads-placements.jpg)

![Google App Campaigns distribution across Search, YouTube, In-App, and Google Play](./_assets/google-app-campaigns.jpg)

### Linking Third-Party Attribution (`MMPs`) & Marketing Agencies

To track which external ad (TikTok, Meta, influencer) drove each install and purchase, teams integrate **Mobile Measurement Partners (MMPs)** such as AppsFlyer, Adjust, Singular, or Branch:

- **Android:** `Google Play Install Referrer API` stores the campaign `referrer` string for up to **90 days** and returns it on first app open.
- **iOS:** `AdServices` handles **`Apple Ads`** attribution directly *(including engagement timestamps as of Sep 1, 2026, independent of ATT)*, while third-party networks rely on **`SKAdNetwork` / `AdAttributionKit`** or App Store Connect **Campaign Links** (`pt=...&ct=...&mt=8`).

![How MMP attribution works using the Google Play Install Referrer flow](./_assets/mmp-install-referrer-flow.png)

> **Security Rule for Agencies:** Never share your primary developer account password. Grant scoped **role-based permissions** (`Marketing` / `App Manager` in App Store Connect, `Campaign Group` + `Agency Permission` in Apple Ads, or `Manager Account` / read-only marketing role in Google Ads & Play Console).

---

## 7. Why "One-Minute" Novelty Apps Still Rank—and Day-0 Monetization

Novelty prank apps (e.g., virtual cigarette, lighter, or hair clipper) often generate tens of millions of downloads despite users deleting them after 1–2 minutes. That happens because store algorithms evaluate **4 separate metric groups**, not retention alone: **Install Velocity & Conversion**, **Retention & Uninstalls**, **Technical Health (`Android Vitals`)**, and **Ratings & Keyword Relevance**.

![Retention curve comparing healthy long-term retention against a sharp Day-0 drop-off novelty app](./_assets/retention-curve-comparison.png)

Five mechanics keep them ranking on Google Play *(while Apple largely blocks new clones under `Guideline 4.2` & `4.3`)*:
1. **Peer-group comparison:** Play benchmarks prank apps against other prank apps, where steep drop-offs are normal.
2. **Search vs. Browse:** Strong keyword match + high install conversion lets them rank **#1 in Search**, even though low retention hurts **Explore / For You**.
3. **Near-zero crash rates:** Simple offline code easily passes Android Vitals (`<1.09%` crash / `<0.47%` ANR).
4. **Expectation match:** Users know it's a 60-second gag, leaving 4.2–4.6★ ratings before uninstalling.
5. **Legacy authority & viral loops:** Years of cumulative installs plus TikTok/Shorts trends supply constant organic traffic.

### Day-0 Monetization (Two Engines)

Because **60%–85%** of mobile users never return after Day 1, **Day-0 Monetization** designs unit economics to recoup cost in **Session 1**:

| Dimension | Long-Term LTV Model | Day-0 Monetization |
| :--- | :--- | :--- |
| **Core Bet** | Users stay for weeks/months (`D7 / D30 Retention`) | Revenue extracted in Session 1 (first 24 hours) |
| **Cash Flow** | Slow payback over months | Immediate payback (enables rapid paid scaling) |
| **Examples** | Spotify, Duolingo, RPGs, note apps | Prank apps, PDF/AI utilities, Hyper-Casual games |
| **Primary Risk** | Collapses if retention drops | Policy strikes / bad reviews if overly aggressive |

1. **Ad-Driven Day-0:** Combines an **App Open Ad**, a safe-spaced **Banner**, a natural-break **Interstitial**, and optional **Rewarded Video**. At 2 ads × $5 eCPM, `D0 ARPU = $0.01/user`—viable only when `CAC ≈ $0` (10,000 organic installs/day = ~$3,000/mo; 50,000/day = ~$15,000/mo).
2. **Paywall-Driven Day-0:** Used by AI photo/PDF tools and fitness apps via **Onboarding Quiz → Trial Timeline → Clear Paywall → Exit-Intent Offer**. If 4% buy a $30/yr plan (~$25.50 net after 15% store fee), `D0 ARPU = $1.02/user`, allowing profitable paid UA whenever `CPI < $1.02`.

![Google AdMob App Open Ad placement with clear transition bar](./_assets/admob-app-open-ad.jpg)

![Multi-step onboarding paywall flow showing trial timeline, pricing comparison, and restore button](./_assets/onboarding-paywall-flow.png)
