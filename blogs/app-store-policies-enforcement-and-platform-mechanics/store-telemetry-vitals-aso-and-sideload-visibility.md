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
