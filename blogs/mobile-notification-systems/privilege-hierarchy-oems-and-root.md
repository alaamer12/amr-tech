---
title: "Privilege Hierarchy, OEM Divergence, Battery Killers & Root Security"
description: "How authority is divided across Android and iOS: Google GMS vs. OEM platform keys vs. third-party sandboxes, Apple's two-tier model, the Standard Contract behind OEM features, Xiaomi/Samsung/Realme battery killers, and Linux UID 0 root vs. SELinux."
date: 2026-12-18
category: "Software Architecture"
tags: ["android-architecture", "oem", "selinux", "root", "battery-optimization", "ios", "security"]
thumbnail: ./_assets/cover-privileges.jpg
order: 4
lang: en
---

Why can Realme's Game Space float WhatsApp inside a freeform window while your app cannot? Why does Google's login confirmation pop up over a running game while your notification stays tucked in the shade? Why does the same app deliver instant push alerts on a Google Pixel and go completely silent on a Xiaomi or Realme phone?

The answer is **privilege topology**. Android distributes authority across **three separate entities**—Google, the device manufacturer (OEM), and third-party developers—whereas Apple merges hardware, operating system, and distribution into one unified first-party layer. Understanding these trust boundaries explains OEM customization, aggressive task killers, battery longevity differences on identical hardware, and what rooting actually unlocks.

> **Key Takeaways**
> - **Android has three privilege tiers; iOS has two:** On Android, Google controls GMS (FCM, Play Integrity), OEMs control AOSP builds and the `Platform Signing Key` (`@SystemApi`, `SystemUI`), and third-party apps run inside the public SDK sandbox. On iOS, Apple is both OS vendor and OEM, leaving only Apple First-Party vs. Third-Party (+ Managed Entitlements).
> - **Standard Contracts decouple apps from OEM skins:** WhatsApp writes zero Realme- or Xiaomi-specific UI code; it publishes standard Android notifications (`MessagingStyle`, `EXTRA_TITLE`, `EXTRA_TEXT`), and OEMs consume that contract inside Game Space, Edge Lighting, or Mini Capsule.
> - **OEM software alters daily battery life, multi-year battery health, and hardware lifespan:** Even on twin hardware, OEM kernel governors, HAL tuning, charging thermal curves, and non-standard task killers (`PowerKeeper`, `Deep Sleeping Apps`, `Athena`) produce radically different behavior—and over-aggressive killing can actually *increase* drain via repeated Cold Starts.
> - **Root (`UID 0`) is stronger than OEM privilege at the kernel level, yet still lacks the OEM Platform Key:** Regular apps cannot grant themselves root; obtaining `UID 0` requires unlocking the bootloader outside Android (`Verified Boot` broken, `Play Integrity` failed), while ADB bridges like **Shizuku (`UID 2000`)** provide a non-root middle ground.

---

## 1. Android's Three-Tier Privilege Pyramid

An **OEM** (*Original Equipment Manufacturer*—Samsung, Xiaomi, OPPO, Realme, Honor) does not write an OS from scratch. It takes open-source **AOSP** from Google, modifies the framework, `WindowManager`, `SystemUI`, and power daemon, signs privileged apps with its own **Platform Signing Key**, pre-installs them inside read-only `/system/priv-app`, and ships the result as One UI, HyperOS, or Realme UI ([Android Developers — Platform Architecture](https://developer.android.com/guide/platform)).

![Official five-layer Android Platform Architecture stack from Linux Kernel and HAL through Native Libraries, ART, Java API Framework, and System Apps](./_assets/android-platform-architecture-layers.png)

### Tier 1: Google Alone (AOSP + Closed-Source Google Play Services / GMS)

To ship Google Play on certified Android hardware, OEMs must include closed-source **Google Play Services (GMS)** with top-tier privileged permissions that OEMs themselves cannot replace:

* **Unified Push Transport (FCM):** The single low-power persistent socket waking sleeping handsets for all apps.
* **Google Sign-In Prompt:** First-party capability to raise an interactive *"Are you trying to sign in?"* activity immediately over any active foreground app without requesting user permission.
* **Play Protect & Play Integrity:** Remote security scanning, bootloader/root attestation, and silent background security module updates.
* **SDK & Play Policy Authority:** Google decides which APIs open or close every annual Android release.

### Tier 2: Google + Device Manufacturers (OEMs with Platform Keys)

Holding the device's **Platform Signing Key** grants OEM apps access to hidden **`@SystemApi`** interfaces and `signature|privileged` allowlists in `/etc/permissions` ([AOSP — Permissions](https://source.android.com/docs/core/permissions)):

* **Direct `SystemUI` & `WindowManager` Control:** Customizing the shade, integrating Bullet Notifications in Game Space, launching arbitrary apps in freeform windows (**Realme FlexDrop**, **Samsung Pop-up View** and **DeX**), and native **Edge Lighting**.
* **Unrestricted Background Launches (`START_ACTIVITIES_FROM_BACKGROUND`):** Opening an activity above another running app (blocked for normal apps since Android 10).
* **Silent App Updates & Permission Grants (`INSTALL_PACKAGES` / `GRANT_RUNTIME_PERMISSIONS`):** Allowing Galaxy Store or Realme App Market to update software silently and pre-authorize built-in apps.
* **Custom Battery Daemons & HAL Tuning:** Deciding which apps get killed in the background and controlling direct camera/telephony hardware hooks.

### Tier 3: Third-Party Developers (The Public SDK Sandbox)

Your app—alongside WhatsApp, Spotify, and Telegram—runs strictly inside an isolated Linux UID sandbox with access to the **Public Android SDK**. Standard templates, PiP, `WorkManager`, and FCM are open by default; sensitive capabilities (`SYSTEM_ALERT_WINDOW`, `NotificationListenerService`, `AccessibilityService`, `Full-Screen Intent`) require explicit user opt-in and face strict Google Play review (detailed in [Chapter 7](./sideloading-vs-google-play-policies.md)).

| Capability / Privilege | Google (GMS) | OEM (Samsung / Xiaomi / Realme) | Third-Party App |
| :--- | :--- | :--- | :--- |
| **FCM persistent pipe & Play Integrity** | Yes | Consumer only | Consumer only |
| **Modify `SystemUI`, `WindowManager` & `@SystemApi`** | Yes (Pixel) | Yes | **Prohibited** |
| **Launch Activity from background over active apps** | Yes | Yes | **Prohibited (Android 10+)** |
| **Silent background APK installation** | Yes | Yes | **Prohibited** |
| **Freeform floating windows for arbitrary apps** | Yes | Yes | **Prohibited** |
| **Standard notifications, PiP video, FCM** | Yes | Yes | **Open** |
| **Overlays, Notification Listener, Full-Screen Intent** | Automatic | Automatic | **Manual user grant + Play policy** |

---

## 2. Apple's Two-Tier Model (No OEM Layer)

Because Apple designs the silicon, writes ==iOS=={ios text}, and operates the App Store, there is **no OEM layer**. Every privilege boundary reduces to Apple First-Party vs. Third-Party Developers (with a narrow middle slice for Apple-approved Managed Entitlements):

* **Tier 1 — Apple First-Party (`Private Frameworks` & `LaunchDaemons`):** Exclusive capabilities that trigger automatic App Store binary rejection if touched by third parties—including Apple Maps' full lock-screen takeover, instant Apple ID 2FA and AirPods pairing sheets, permanent boot-started system daemons (iMessage, Find My, iCloud Photos), and system-wide notification forwarding to Apple Watch.
* **Tier 2a — Third-Party with Managed Entitlements (Written Apple Approval):** Public SDK APIs locked behind an application review form—**Critical Alerts** (bypassing the mute switch), **Family Controls / Screen Time** (parental/content blocking), **CarPlay**, and **CallKit**.
* **Tier 2b — Standard Public iOS SDK:** APNs (requires $99/year Apple Developer membership), `ActivityKit` Live Activities, `UNNotificationServiceExtension`, `WidgetKit`, video PiP, and non-deterministic `BGTaskScheduler`.

| Capability / Privilege | Apple First-Party | Third-Party + Managed Entitlement | Standard Third-Party App |
| :--- | :--- | :--- | :--- |
| **Private APIs, boot launch, persistent `LaunchDaemons`** | Yes | No | **Prohibited** |
| **Lock-screen Maps takeover, AirPods/2FA popups** | Yes | No | **Prohibited** |
| **Arbitrary overlays or reading other apps' notifications** | System only | No | **Prohibited permanently** |
| **Critical Alerts, Family Controls, CallKit** | Yes | **Yes (approval required)** | **Prohibited without approval** |
| **APNs, Live Activities, WidgetKit, video PiP** | Yes | Yes | **Open** |

---

## 3. How Apps Work Across OEMs Without OEM Code: The Standard Contract

Developers often wonder how WhatsApp supports Realme Bullet Notifications, Samsung Edge Lighting, and Wear OS replies without maintaining ten fragmented vendor codebases. The answer is the **Standard Contract** pattern:

```mermaid
flowchart LR
    WA["WhatsApp (Producer)<br/>NotificationManager.notify()"] --> Contract["Standard Android Contract<br/>packageName, EXTRA_TITLE, EXTRA_TEXT,<br/>CATEGORY_MESSAGE, MessagingStyle"]
    Contract --> C1["Realme / OPPO Game Space<br/>Bullet Notifications Allowlist"]
    Contract --> C2["Samsung One UI<br/>Edge Lighting & Brief Pop-up"]
    Contract --> C3["Wear OS / Android Auto<br/>Wrist & Car Voice Replies"]
```

Across the mobile industry, app-to-OEM relationships fall into three buckets:

1. **Standard Android Contract (~95% of integrations):** Apps publish standard `NotificationCompat` fields and stop. OEMs inspect `packageName` and standard extras (`EXTRA_TITLE`, `EXTRA_TEXT`, `MessagingStyle`) to render Bullet Notifications, Edge Lighting, or capsule alerts. When Realme expanded Bullet Notifications to Discord and Snapchat, Discord wrote zero code—Realme simply added `com.discord` to Game Space's allowlist.
2. **Defensive Workarounds (`Build.MANUFACTURER` checks):** Apps inspect the device brand strictly to mitigate OEM breakage—for example, deep-linking Xiaomi or Realme users directly to the vendor's hidden `Autostart` settings screen so background pushes survive.
3. **Direct Hardware SDK Partnerships (Rare):** Only massive platforms (Instagram, Snapchat) integrate vendor-proprietary SDKs such as Samsung S Pen APIs, Galaxy Z Flip cover-screen APIs, or vendor camera pipelines where market volume justifies custom engineering.

When an OEM-pioneered UX succeeds widely, Google standardizes it into AOSP (Chat Heads → `Bubbles API`; Mini Capsule/Now Bar → Android 16 `Live Updates`) so every app builds once and runs everywhere.

---

## 4. OEM Battery Killers & How Software Governs Hardware Lifespan

Stock AOSP already enforces **Doze Mode** and **App Standby Buckets**. Yet most major OEMs layer proprietary, far more aggressive background killers on top—including Xiaomi's **`PowerKeeper`** (MIUI/HyperOS), Samsung's **`Sleeping` / `Deep Sleeping Apps`**, and OPPO/Realme's **`Athena`** background manager.

![Xiaomi MIUI Battery Saver settings showing four OEM-specific restriction levels ranging from No restrictions down to Restrict background apps](./_assets/xiaomi-battery-saver-restrictions.jpg)

### Notification Reliability & Secret Whitelists

On a stock Google Pixel, high-priority FCM messages wake your app reliably. On Xiaomi, Realme, or Huawei devices, the exact same APK may see notifications delayed by 30+ minutes or dropped until the user opens the app manually. Worse, many OEMs embed **secret internal whitelists** exempting global giants (WhatsApp, Facebook, WeChat) from termination while ruthlessly killing smaller commercial apps, automation utilities, and personal sideloaded tools—a divergence tracked continuously by the developer benchmark [Don't Kill My App](https://dontkillmyapp.com/google). *(Beginning with Android 14, Google partnered with OEMs—starting with Samsung—to bring proprietary background killers back into compliance with stock Android APIs).*

### Twin Hardware, Different OEM Software: Three Time-Scale Effects

Even on two phones with **identical SoC, battery cell, display panel, and base Android version**, OEM software reshapes device behavior across three horizons:

| Impact Horizon | Stock Android (Google AOSP) | OEM Customization Layer (Xiaomi / Samsung / Realme) |
| :--- | :--- | :--- |
| **Daily Battery Drain (Screen-On Hours)** | Core job scheduling & Doze windows | **Kernel Governor & DVFS curves** (efficiency vs. boost aggressiveness), display LTPO 1–120 Hz HAL stepping, 5G modem sleep cadence, GPU blur/bloatware load—plus the **Task-Killer Paradox** (killing a frozen RAM app forces an expensive CPU Cold Start 5 minutes later, burning *more* battery). |
| **Multi-Year Battery Health** | Basic battery health reporting | **Thermal charging ceilings** (pushing 67W charging to 44°C for marketing speed vs. throttling at 38°C to protect lithium-ion chemistry), **80% charge caps**, adaptive overnight charging, and **Bypass Charging** during gaming so power feeds the motherboard directly. |
| **Total Device Lifespan (2–5+ Years)** | Annual API & security updates | **Thermal throttling curves** (chronic heat accelerates OLED burn-in and board wear), background log I/O causing **UFS flash wear**, and optimization quality of future OS upgrades on older chips. |

---

## 5. Android's Four Linux UID Tiers: User Apps, ADB/Shizuku, OEM System & Root (`UID 0`)

Apps promising *"one-click root"* on modern Android are scams. Regular user apps live inside kernel-enforced Linux UID sandboxes and cannot escalate themselves via any Android Settings toggle.

![Diagram explaining Android root architecture: isolated app sandboxes by Linux UID, SELinux turnstiles, su bridge, and the Verified Boot hardware vault with bootloader unlock warning](./_assets/android-uid-sandbox-selinux-root.jpg)

Android security operates across **four distinct Linux UID levels**, each bounded further by **SELinux Mandatory Access Control** ([AOSP — SELinux](https://source.android.com/docs/security/features/selinux)) and **Android Verified Boot (AVB)** ([AOSP — Verified Boot](https://source.android.com/docs/security/features/verifiedboot)):

1. **Standard User App (`UID 10000+`, e.g., `uid 10150`):** Every installed app receives a unique UID. Granting all runtime permissions (Camera, Location, Overlay, Notification Listener) never lets the app escape its sandbox or call `@SystemApi`.
2. **ADB / Shell Bridge (`UID 2000`, e.g., ==Shizuku=={amber text}):** Without unlocking the bootloader or rooting, users can pair an app over Android's built-in **Wireless Debugging (ADB)**. Running with `shell` (`UID 2000`) privileges unlocks many hidden `@SystemApi` operations (granting `WRITE_SECURE_SETTINGS`, freezing bloatware, inspecting system state)—while keeping `Verified Boot` and banking apps 100% intact. Its limitation: it resets on reboot and cannot modify read-only system partitions or the kernel.
3. **OEM / System Privileged (`UID 1000`, `system` + `Platform Key`):** Granted exclusively at factory build time through cryptographic platform signing inside `/system/priv-app`. Never requestable by end users.
4. **Root / Superuser (`UID 0` — Magisk / KernelSU):** Acquired *outside* Android by unlocking the bootloader (breaking `Verified Boot` and showing the orange boot warning) and patching the boot image or kernel. `UID 0` exceeds OEM power at the kernel/filesystem level (CPU clocks, `su` execution, injecting into `SystemUI` via Zygisk/LSPosed)—**yet still does not possess the OEM's private Platform Signing Key**. Root apps therefore execute via `su` or systemless Magisk modules rather than standard `signature` permissions, at the cost of breaking **Play Integrity** for banking and payment apps.

| Dimension | User App | ADB Bridge (`Shizuku`) | OEM / System App | Root (`Magisk` / `KernelSU`) |
| :--- | :--- | :--- | :--- | :--- |
| **Linux Identity (`UID`)** | `10000+` | `2000` (`shell`) | `1000` (`system`) + Platform Key | **`0` (`root`)** |
| **User-grantable inside OS?** | **Yes** (Settings / dialogs) | **Yes** (Developer Options / Wireless ADB) | **No** (Factory key only) | **No** (Bootloader unlock + boot/kernel patch) |
| **Access to `@SystemApi` & `SystemUI`** | Blocked | **Partial** (Shell scope) | **Full** (Official) | **Full** (`su` / Zygisk / LSPosed injection) |
| **Modify `/system` & Kernel** | Impossible | Impossible | OEM OTA updates only | **Full control** |
| **Banking / `Play Integrity` impact** | Safe | Safe | Safe | **Broken** (triggers integrity checks) |
| **iOS Equivalent** | App Store app | None | Apple First-Party | **Jailbreak** (no official bootloader unlock; relies on rare kernel/hardware exploits) |

---

## Sources & Primary References

- [Platform Architecture — Android Developers](https://developer.android.com/guide/platform)
- [Android Permissions & Privileged Allowlists — AOSP](https://source.android.com/docs/core/permissions)
- [Application Sandbox — AOSP](https://source.android.com/docs/security/app-sandbox)
- [Security-Enhanced Linux (SELinux) in Android — AOSP](https://source.android.com/docs/security/features/selinux)
- [Verified Boot (AVB) — AOSP](https://source.android.com/docs/security/features/verifiedboot)
- [Don't Kill My App! — OEM Background Restriction Benchmarks](https://dontkillmyapp.com/google)
- [Don't Kill My App! — Samsung OEM Guide](https://dontkillmyapp.com/samsung)
