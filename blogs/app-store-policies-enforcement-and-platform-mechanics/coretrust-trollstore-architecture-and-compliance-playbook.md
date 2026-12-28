---
title: "Inside CoreTrust & TrollStore Signing Internals + Production Dual-Store Compliance Playbook"
description: "Low-level anatomy of Mach-O code signatures (CodeDirectory, CDHash, SuperBlob, CMS BlobWrapper), how the CoreTrust / AMFI logic bug enabled permanent iOS signing in TrollStore, exact iOS version compatibility, and the unified Dual-Store Pre-Submission Checklist."
date: 2026-12-28
category: "Mobile Engineering"
tags: ["coretrust", "trollstore", "mach-o", "amfi", "ios-security", "compliance-checklist"]
thumbnail: ./_assets/cover-coretrust-playbook.jpg
order: 7
lang: en
---

Why could **TrollStore** install unlimited, permanently signed iOS apps—with elevated sandbox-escaping entitlements—without a full kernel jailbreak? The answer lies inside the **Mach-O code-signature structure** and a subtle validation mismatch between Apple's kernel-level **`CoreTrust`** module and **`AMFI` (Apple Mobile File Integrity)**.

This final chapter dissects those signing internals, maps the exact **iOS version compatibility matrix**, and closes the entire eight-part wiki with a **production Dual-Store Pre-Submission Checklist** you can run before every Google Play and Apple App Store release.

> **Key Takeaways**
> - **iOS verifies code integrity via the Mach-O `LC_CODE_SIGNATURE` SuperBlob:** Every executable page is hashed into a **`CodeDirectory` (`CDHash`)**, paired with an **Entitlements** plist and wrapped in a cryptographic **CMS signature (`BlobWrapper`)**.
> - **The CoreTrust bug was a logic flaw, not a memory-corruption exploit:** On vulnerable iOS versions, `CoreTrust` validated a binary containing **multiple CMS signers**—accepting a legitimate Apple-rooted certificate chain in one slot without properly binding the binary's actual `CodeDirectory` hash to that trusted signer, tricking `AMFI` into treating a fake-signed binary as permanently Apple-signed.
> - **Version compatibility is razor-sharp:** TrollStore works on **iOS 14.0b2 – 16.6.1**, **16.7 RC**, and **17.0** (the final unpatched window), while **16.7 final** and **17.0.1+** permanently closed the `CoreTrust` flaw.
> - **Compliance is an engineering discipline, not a last-minute form:** Running a structured pre-submission gate across Account, Binary, Store Listing, and Telemetry prevents 95% of rejections and eliminates Account Termination risk.

---

## 1. Mach-O Code Signatures, `CoreTrust` & `AMFI` Internals

When iOS launches any binary, **`AMFI`** (Apple Mobile File Integrity) delegates certificate-chain verification to **`CoreTrust`**, inspecting the **`LC_CODE_SIGNATURE`** load command embedded at the end of the Mach-O file:

![Diagram illustrating the Mach-O executable layout and the LC_CODE_SIGNATURE load command](./_assets/mach-o-code-signature-structure.png)

Inside `LC_CODE_SIGNATURE` sits a **`SuperBlob`** container bundling four critical structures:
1. **`CodeDirectory` (`CSMAGIC_CODEDIRECTORY`):** Contains SHA-256 hashes of every 4 KB page of executable code plus special-slot hashes (Info.plist, Requirements, Entitlements). Hashing the `CodeDirectory` itself produces the **`CDHash`**.
2. **`Entitlements` (`CSMAGIC_EMBEDDED_ENTITLEMENTS`):** XML plist granting OS capabilities (e.g., iCloud, Push, or—in TrollStore's case—unsandboxed root/helper privileges).
3. **`Requirements`:** Rules defining which signing identity is valid.
4. **`CMS Signature` (`BlobWrapper`):** Cryptographic PKCS#7 / CMS signature proving Apple (or an Apple-issued developer certificate) signed that exact `CDHash`.

![Detailed layout of the Mach-O SuperBlob containing the CodeDirectory, Entitlements, and CMS BlobWrapper signature slots](./_assets/mach-o-superblob-codedirectory-layout.png)

### How the `CoreTrust` Logic Bug Worked
On vulnerable iOS builds, `CoreTrust` permitted a **crafted CMS `BlobWrapper`** carrying **two signers**—one genuine Apple-rooted certificate (extracted from a legitimate Apple binary) and one attacker-controlled self-signed certificate. Because `CoreTrust` checked whether *an* Apple-trusted root chain was present without strictly verifying that the **Apple-trusted signer itself** had signed the binary's modified `CodeDirectory` and `Entitlements`, `CoreTrust` returned *"Valid Apple-signed binary"* to `AMFI`.

The result: iOS cached the binary as **permanently signed** (never expiring after 7 days, never needing a provisioning profile, and honoring arbitrary entitlements)—requiring only a **`Persistence Helper`** (injected into an expendable system app like **Tips**) to refresh app registrations whenever iOS rebuilds its icon cache.

---

## 2. Exact iOS Version Compatibility Map (`TrollStore` / `CoreTrust`)

Because Apple patched the `CoreTrust` flaw in September 2023—right after shipping iOS 17.0—the compatibility boundary is famously non-contiguous:

![Compatibility chart showing supported iOS 14.0b2 to 16.6.1, 16.7 RC, and 17.0 builds versus patched 16.7 final and 17.0.1+ versions](./_assets/trollstore-ios-version-compatibility-map.png)

| iOS / iPadOS Range | CoreTrust Status | Notes |
| :--- | :---: | :--- |
| **iOS 14.0 beta 2 – 16.6.1** | **Vulnerable (Supported)** | Full TrollStore support (`CoreTrust` v1 & v2 bugs). |
| **iOS 16.7 RC (20H18)** | **Vulnerable (Supported)** | Release Candidate shipped before the final patch merged. |
| **iOS 16.7 Final – 16.7.x** | **Patched (Unsupported)** | Apple backported the `CoreTrust` fix before final 16.7 release. |
| **iOS 17.0 (21A329)** | **Vulnerable (Supported)** | Last major iOS build shipping with the unpatched `CoreTrust` v2 logic bug. |
| **iOS 17.0.1+ / iOS 18+ / iOS 26+** | **Patched (Unsupported)** | Permanently fixed; sideloading reverts to AltStore / EU DMA marketplaces. |

---

## 3. Unified Dual-Store Pre-Submission Compliance Playbook

Run this checklist before every major release to **Google Play** and the **Apple App Store**:

| Gate | Pre-Submission Verification Item | Google Play | Apple App Store |
| :--- | :--- | :---: | :---: |
| **1. Account** | Correct tier chosen (**Organization** preferred for brand privacy, regulated categories, and zero 12-tester gate); D-U-N-S matches Payments Profile; never mix client apps on personal accounts | Critical | Critical |
| **2. Identity & IP** | Original app name, icon, and color palette; zero trademarked suffixes (`"Tube"`, `"Insta"`, etc.); zero unowned media/code | Critical | Critical (`4.1`, `5.2`) |
| **3. Auth & Privacy** | **Sign in with Apple** included if any social login exists; **ATT** prompt wired on iOS; working Privacy Policy + **In-App Account Deletion** + **External Web Deletion URL** | Critical | Critical (`4.8`, `5.1.1(v)`, `5.1.2`) |
| **4. Binary & Size** | Heavy media moved to **Play Asset Delivery (`on-demand`)** / **Background Assets**; zero duplicate Offline/Streaming splits; target API 36 / current Xcode; 16 KB page alignment for Android NDK | Critical | Critical (`4.2`, `4.3`) |
| **5. Monetization** | Digital goods routed through `PolicyAdapter` (Store IAP for ROW; compliant US/EU flows where enabled); zero hidden server-side `Bait-and-Switch` payment flags | Critical | Critical (`2.5.19`, `3.1.1`) |
| **6. Testing & Telemetry** | Demo reviewer credentials provided if login-gated; 18–20 real testers recruited if new Google Personal account; Crashlytics/Vitals monitored below **1.09% crash / 0.47% ANR** | Critical | Critical |

Treat store compliance as a first-class architectural boundary—just like authentication, database migrations, or CI/CD—and both storefronts become predictable, durable distribution engines rather than launch-day hazards.
