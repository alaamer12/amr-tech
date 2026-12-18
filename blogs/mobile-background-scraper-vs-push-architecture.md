---
title: "Why Your 1-Minute Desktop Scraper Breaks on Mobile—And How to Architect It Right"
description: "Learn why iOS and Android block 1-minute background polling, when an Android Foreground Service works for sideloaded APKs vs. Google Play, how WhatsApp wakes sleeping phones via FCM/APNs, and how to build a decoupled scraper-to-push architecture."
date: 2026-12-17
category: "Software Architecture"
tags: ["android-foreground-service", "mobile-architecture", "web-scraping", "firebase-cloud-messaging", "google-play-policy"]
lang: en
thumbnail: ../../assets/blogs/mobile-background-scraper-vs-push-architecture/cover.jpg
---

# Why Your 1-Minute Desktop Scraper Breaks on Mobile—And How to Architect It Right

Running a local web scraper on a desktop computer is straightforward: spin up a background loop, check a target URL every 60 seconds, and leave it running indefinitely. The moment you try to port that exact workflow into a mobile app, you hit a brick wall built by Apple and Google to protect battery life and cellular radios.

If you are building a mobile companion for an existing desktop scraper, you need to navigate two separate rulebooks: what the **mobile operating system** physically allows, and what the **app store review team** permits you to publish. This guide breaks down the hard technical limits on Android and iOS, the exact blueprint for running a personal sideloaded Android scraper, why Google Play rejects polling apps even when they mimic music players, and how apps like WhatsApp deliver instant updates without burning through battery.

> **Key Takeaways**
> - **1-minute background polling is blocked on standard mobile APIs:** Android's `WorkManager` enforces a hardcoded 15-minute minimum interval for periodic jobs and defers execution during Doze mode, while iOS `BGTaskScheduler` is entirely non-deterministic and grants roughly 30 seconds per opportunistic refresh.
> - **Distribution channel dictates your architecture:** A personal, sideloaded Android APK can run a 60-second loop using a `specialUse` Foreground Service and battery whitelisting, whereas a Google Play release faces manual declaration reviews, mandatory demo videos, and strict policy bans on background polling.
> - **Instant apps do not poll—they push:** Apps like WhatsApp sleep completely when closed and rely on one shared, OS-managed pipe—Firebase Cloud Messaging (FCM) on Android and Apple Push Notification service (APNs) on iOS—to wake the device only when new data exists.
> - **Never use push notifications just to trigger on-device scraping:** FCM deprioritizes high-priority messages that fail to show user-visible notifications, and Apple's `dasd` daemon throttles or drops silent background pushes under Low Power Mode.
> - **The cleanest production design splits watching from viewing:** Keep the 1-minute scraping loop off the phone (on your existing desktop PC or a small VPS) and send a free FCM/APNs push notification the instant a real change is detected.

---

## Why Desktop Background Loops Fail on Android and iOS

Mobile operating systems are engineered around one assumption: background processes are hostile to battery life until proven otherwise. Unlike Windows, macOS, or Linux—where a background script can wake the CPU and fire HTTP requests every 60 seconds all day—both Android and iOS aggressively freeze apps shortly after they leave the screen.

On Android, standard background scheduling runs through Jetpack `WorkManager`. Google hardcodes `PeriodicWorkRequest.MIN_PERIODIC_INTERVAL_MILLIS` to **15 minutes**, making a 1-minute repeating job impossible with standard periodic work. Even at 15-minute intervals, Android's **Doze mode** pauses network access and defers scheduled jobs whenever the device sits stationary with the screen off, batching all pending work into brief, infrequent maintenance windows.

![Android Doze mode batching background network activity into infrequent maintenance windows](../../assets/blogs/mobile-background-scraper-vs-push-architecture/android-doze-mode.png)

On iOS, background restrictions are even tighter. Once a user leaves an app, the `beginBackgroundTask` API provides roughly 30 seconds of grace time before the system suspends the process. For recurring updates, developers must submit requests to `BGTaskScheduler` (`BGAppRefreshTaskRequest` or `BGProcessingTaskRequest`), setting an `earliestBeginDate` (commonly at least 15 minutes ahead). Crucially, iOS treats that date as a suggestion, not a schedule: execution is non-deterministic and governed by Low Power Mode, thermal state, battery level, and machine-learned predictions of when the user typically opens the app—granting only around 30 seconds of runtime when an app refresh actually fires.

| Platform | Official Background Scheduler | Minimum Interval & Timing | Can It Reliably Scrape Every 1 Minute? |
| :--- | :--- | :--- | :--- |
| **iOS** | `BGTaskScheduler` (`BGAppRefreshTask` / `BGProcessingTask`) | Non-deterministic; OS-controlled based on usage habits, battery, and thermals (~30s runtime for refreshes) | **No.** Apple blocks 1-minute polling and rejects workarounds during App Review. |
| **Android (Standard)** | `WorkManager` / `JobScheduler` | Hardcoded 15-minute minimum; delayed into Doze maintenance windows when idle | **No.** Cannot be lowered below 15 minutes. |
| **Android (Persistent)** | Foreground Service (`specialUse`) + Battery Whitelist | Continuous execution with a visible ongoing notification | **Yes, on sideloaded personal APKs only**—with noticeable battery drain and OEM caveats. |

---

## The Android Foreground Service Blueprint (How Music Apps Stay Alive)

If you have ever closed a music player, VPN, or GPS navigation app from your phone's Recents screen and watched it keep working via a persistent notification in your status bar, you have seen an **Android Foreground Service** in action. Swiping away an app's UI destroys the visible Activity, but a Foreground Service stays alive in memory until the user taps an explicit "Stop" action inside the notification itself.

For a **personal, sideloaded Android APK**, you can adapt this exact pattern to run a 60-second scraping loop locally—provided you engineer around four modern Android (Android 14–16+) constraints.

### 1. Choose `specialUse` Instead of `dataSync`

Starting with Android 14, every Foreground Service must declare a specific `foregroundServiceType` in `AndroidManifest.xml` along with its matching permission; calling `startForeground()` without them throws a `SecurityException`.

While `dataSync` sounds like the obvious fit for fetching remote data, **Android 15 introduced a strict 6-hour timeout per 24-hour window** for `dataSync` (and `mediaProcessing`) foreground services. When that 6-hour budget expires, Android invokes `Service.onTimeout(int, int)` and gives the service only a few seconds to call `stopSelf()` before triggering a system failure or ANR. Trying to restart a `dataSync` service after the limit is exhausted throws `ForegroundServiceStartNotAllowedException` until the user manually brings the app back to the foreground. For an always-on personal scraper, declaring `android:foregroundServiceType="specialUse"` (with `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_SPECIAL_USE`) avoids that 6-hour cap.

### 2. Survive Swiping Away the UI

- Return `START_STICKY` from `onStartCommand()` so Android automatically recreates the service if the system reclaims it under memory pressure.
- Attach a **Stop** button directly to the notification using a `PendingIntent` that triggers `stopForeground(STOP_FOREGROUND_REMOVE)` followed by `stopSelf()`.
- Remember that on Android 14 and higher, users can dismiss ongoing foreground notifications with a swipe even when `setOngoing(true)` is set—the service continues running underneath, so a clean notification control prevents accidental orphan loops.

### 3. Prevent Timer Drift During Doze Mode

A naive `Handler.postDelayed()` or Kotlin coroutine `delay(60_000)` stalls or drifts wildly once the screen locks and the CPU enters deep sleep. Keeping a true 60-second cadence requires one of two mechanisms:

- **Scheduled wake-ups (balanced battery):** Schedule each next tick with `AlarmManager.setExactAndAllowWhileIdle()`, run the scrape, and immediately reschedule the next 60-second alarm.
- **Continuous wake lock (highest accuracy, highest battery cost):** Acquire a `PowerManager.PARTIAL_WAKE_LOCK` inside the service so the CPU stays awake continuously while the scraper is active.

### 4. Whitelist Against Aggressive OEM Task Killers

Even with a valid Foreground Service, custom Android skins from Xiaomi (MIUI/HyperOS), Samsung (One UI), and Oppo (ColorOS) routinely terminate long-running background processes to extend standby time. On a personal APK, you can launch `Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` to place your app in the **Unrestricted** battery tier and lock the app card in the Recents switcher.

---

## Sideloaded APK vs. Google Play: Two Separate Layers of Restrictions

A common point of confusion for mobile developers is assuming that if the Android OS technically executes an API, you can ship it on Google Play. In reality, Android development is governed by **two independent gates**:

1. **The Android OS layer:** Technical rules enforced locally on the handset (affecting every APK, sideloaded or store-installed).
2. **The Google Play Policy layer:** Automated checks and human reviews inside Google Play Console (affecting *only* apps distributed on the Play Store).

Many of the exact permissions that make a 1-minute local scraper possible on your own phone will get your release rejected—or your account flagged—on Google Play.

| Capability / Permission | Sideloaded APK (Personal Use) | Published on Google Play |
| :--- | :--- | :--- |
| **`specialUse` Foreground Service** | Runs without the 6-hour `dataSync` cap once declared in the manifest. | Requires Play Console declaration and manual review with a demo video; periodic scraping/polling does not qualify. |
| **`dataSync` Foreground Service** | Capped at 6 hours per 24-hour window by Android 15+ OS rules. | Same 6-hour OS cap, plus Play Console requires video proof of direct user-initiated transfers—not automatic background tasks. |
| **Battery Exemption (`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`)** | You can prompt yourself directly to grant Unrestricted battery access. | Prohibited by Play policy for most apps unless the app's core functionality fits narrow approved exemptions. |
| **Exact Alarms (`USE_EXACT_ALARM` / `SCHEDULE_EXACT_ALARM`)** | You grant permission once on your own device. | `USE_EXACT_ALARM` is restricted strictly to alarm clocks, timers, and calendar apps; `SCHEDULE_EXACT_ALARM` is denied by default on Android 14+. |
| **Target API Level** | You choose when (or if) to bump `targetSdkVersion`. | Google Play mandates annual target SDK upgrades, forcing adoption of every new OS restriction. |

---

## Inside Google Play's Foreground Service Review: The Demo Video and Policy Trap

Developers targeting Android 14 or newer on Google Play encounter a mandatory **Foreground Service declaration** inside Play Console's **App content** section. That review exists specifically to prevent apps from abusing persistent notifications as a loophole to run indefinite background loops.

### What Is the Mandatory Demo Video?

The demo video is **not** a walkthrough of your source code. It is a short screen recording (typically submitted via an unlisted YouTube URL or shareable video link) captured on a real device or emulator showing:

- The exact in-app taps a user performs to initiate the feature.
- The visible ongoing notification appearing in the status bar as the feature runs.
- How the user interacts with or stops the task.

Alongside the video, Google Play Console requires you to select a specific use case, describe the feature in writing, and explain **what breaks for the user if the Android OS defers or interrupts the task**.

### Why a 1-Minute Polling Scraper Fails Review

Google Play's **Device and Network Abuse** policy limits Foreground Services to user-perceptible work that satisfies three strict criteria:

1. **Immediate user impact if delayed or paused:** Turn-by-turn GPS navigation, an active voice call, or audio playback breaks immediately if the OS pauses it for five minutes. Checking a website for updates every 60 seconds does not qualify; Google explicitly classifies periodic network fetching as deferrable work.
2. **Bounded execution:** A Foreground Service must stop as soon as its active user-initiated task completes—it cannot stay open permanently as a 60-second timer.
3. **No standard API alternative:** Even for `TYPE_DATA_SYNC`, Google Play's official table specifies that the demo video must show a direct user-initiated action (such as manually tapping to back up selected files) and explicitly forbids automatic background syncs. Similarly, `specialUse` is reserved for rare edge cases where neither `WorkManager` nor server-driven push notifications can solve the problem. Because checking remote data is the textbook use case for server-to-device push notifications, reviewers reject polling scrapers outright.

When you sideload an APK directly onto your own phone, you bypass Google Play Console completely—no declaration form, no video review, and no policy gate.

---

## How ==WhatsApp=={preset="whatsapp" variant="text" font="chrome" weight="800"} Knows a New Message Arrived Without Polling

If mobile OSes ban apps from checking servers every minute, how does WhatsApp notify you within a second of a friend hitting send—even when the app has been swiped closed for hours?

==WhatsApp does not poll.=={preset="whatsapp" variant="soft" font="chrome" weight="700"} The moment you minimize or close WhatsApp, the app goes completely to sleep. Instead of letting 40 installed apps wake your CPU and cellular modem every 60 seconds, Android and iOS maintain **one single, low-power, OS-level persistent connection** shared by every app on the phone:

- **On ==Android=={android text}:** Managed by Google Play Services via **==Firebase Cloud Messaging (FCM)=={firebase text}**.
- **On ==iOS=={ios text}:** Managed by Apple's operating system via **==Apple Push Notification service (APNs)=={ios text}**.

### The 4-Stage Push Pipeline

![Firebase Cloud Messaging 4-stage pipeline from message building and FCM backend to OS transport layers and client SDKs](../../assets/blogs/mobile-background-scraper-vs-push-architecture/fcm-pipeline.png)

1. **The remote server detects the event:** Your friend sends a message to WhatsApp's servers. Your phone is asleep and completely unaware anything happened.
2. **The server pings Google or Apple:** WhatsApp's backend sends a tiny, high-priority push payload (standard APNs payloads are capped at 4 KB) to FCM or APNs addressed to your device's push token.
3. **The shared OS transport delivers the packet:** Google or Apple pushes that tiny packet down the single always-open connection maintained by the phone's OS.
4. **The OS briefly wakes the app:** Android or iOS wakes the WhatsApp client for a few seconds to decrypt/render the notification, then puts the app straight back to sleep.

WhatsApp only opens a direct live socket to its own servers while you actively have the app on screen. By shifting from **client polling** ("Anything new yet?" every 60 seconds) to **server push** (silence until an event occurs), mobile operating systems preserve battery life across dozens of installed apps simultaneously.

---

## The Recommended Production Architecture: Decoupling Scraping from Mobile

To make a 1-minute scraper work reliably on **both Android and iOS**, pass Google Play and App Store reviews cleanly, and cause near-zero battery drain, separate the **watcher** from the **viewer**.

![Decoupled client-server architecture separating background ingestion and storage from mobile clients](../../assets/blogs/mobile-background-scraper-vs-push-architecture/decoupled-push-architecture.jpg)

Firebase Cloud Messaging (FCM) is free to use for message delivery, and APNs is included with an Apple Developer account. However, FCM and APNs are strictly **delivery pipes**, not watchers—target websites will not notify Google or Apple when their HTML changes. Something outside your phone still needs to execute the 60-second loop and call the push API whenever new data appears.

### Two Ways to Run the Watcher Outside Your Phone

| Hosting Option | How It Works | Best For | Trade-Offs |
| :--- | :--- | :--- | :--- |
| **1. Your Existing Desktop PC** *(Zero Cloud Cost)* | Keep running your existing desktop scraper locally and add a few lines of Firebase Admin SDK (or FCM REST API) code to fire a push notification whenever a new match appears. | Solo personal use when your PC is already powered on during working hours. | Completely free and fast to wire up; alerts pause whenever your PC sleeps, shuts down, or loses internet. |
| **2. A Small Cloud VPS / Server** *(24/7 Production)* | Move your scraper script to an always-on VPS or cloud worker. Store results in a lightweight database (SQLite/PostgreSQL), send FCM/APNs alerts on changes, and let the mobile app fetch full records on tap. | 24/7 reliability, cross-platform Android + iOS support, or publishing to other users. | Small monthly server cost and basic backend maintenance, but scales cleanly and passes all app store policies. |

### The Critical Anti-Pattern: Never Use Push Just to Wake the Phone to Scrape

A tempting shortcut is running a tiny cloud cron job that sends a silent "wake up" push every 60 seconds so the phone itself performs the scraping. Both platforms actively break this workaround:

- **Android FCM throttling:** High-priority FCM messages are allowed to wake sleeping Doze-mode devices specifically to deliver immediate, user-visible notifications. Google explicitly warns that if your app receives high-priority FCM messages without displaying a visible notification to the user, FCM automatically **deprioritizes** future messages from your app—causing severe delivery delays whenever the device is in Doze mode. Firebase also recommends embedding the notification content directly inside the push payload rather than making extra network round-trips before showing the alert.
- **iOS APNs throttling:** Silent background pushes on iOS require `apns-push-type: background` with `apns-priority: 5` (sending `apns-priority: 10` with `content-available: 1` is rejected outright by APNs). Apple classifies priority-5 background pushes as best-effort: they may be grouped, delayed, or throttled by iOS's `dasd` discretionary budget daemon, and they are the first notifications dropped whenever Low Power Mode is active. Attempting to abuse VoIP pushes (`PKPushRegistry`) to bypass this fails immediately—since iOS 13, an app that receives a VoIP push without presenting a CallKit incoming-call UI is terminated and flagged for App Store rejection.

The rule is unambiguous: **the machine outside the phone must run the scrape, filter for real changes, and send a user-visible push notification only when there is actual news to report.**

---

## Why iOS Is Stricter Than Android (Even When Sideloaded)

Only the **server-to-push part** is the same—almost none of the local Android workarounds (Foreground Services, persistent notifications, or sideloading escape hatches) exist on iOS.

On Android, the OS lets you run a 1-minute local scraper if you sideload the APK and only Google Play blocks it. On iOS, **the operating system itself** blocks it, even on your own iPhone.

![Apple iOS app lifecycle state transitions from Active to Background, Suspended, and Not running](../../assets/blogs/mobile-background-scraper-vs-push-architecture/ios-app-lifecycle.png)

Look at what happens in Apple's app lifecycle above when you leave an app: it moves from **Active** to **Background** for only about 30 seconds of grace time, and then iOS freezes it in **Suspended** (or kills it back to **Not running** to reclaim RAM). Unlike Android, iOS gives you no general-purpose Foreground Service to keep a timer alive in that **Background** state.

### Android vs. iOS: What Changes and What Stays the Same

| Concept | Android | iOS |
| :--- | :--- | :--- |
| **Music-App Style Persistent Service** | **Exists** (`Foreground Service` with ongoing notification). Works for arbitrary background loops on sideloaded APKs. | **Does not exist.** iOS has no generic Foreground Service. Music apps stay alive *only* while actively outputting audio under the `audio` background mode—the second audio stops, iOS suspends them. |
| **Sideloading for Personal Use** | **Unlocks workarounds.** Sideloading an APK skips Google Play review, letting you use `specialUse`, exact alarms, and Unrestricted battery. | **Does not unlock OS limits.** Installing straight from Xcode still hits the exact same iOS suspension rules—plus apps signed with a free Apple ID expire every **7 days** (paid \$99/yr Developer account lasts 1 year). |
| **Swiping the App Away** | A `START_STICKY` Foreground Service survives being swiped out of Recents. | Swiping an app out of the App Switcher tells iOS to kill it completely and **suppress background refreshes and silent pushes** until you manually open the app again. |
| **Standard Periodic Scheduler** | `WorkManager`: 15-minute minimum (delayed by Doze mode). | `BGTaskScheduler`: **no guaranteed interval.** iOS decides *if and when* to wake your app (often hours later or only while charging) for ~30 seconds. |
| **WhatsApp-Style Push Pipe** | **Same concept.** Uses **FCM** (Firebase Cloud Messaging) over one shared OS connection. | **Same concept.** Uses **APNs** (Apple Push Notification service) over one shared OS connection. |
| **Using Silent Push to Wake & Scrape** | **Throttled.** FCM deprioritizes high-priority pushes that don't show a visible notification. | **Throttled / Blocked.** APNs delays or drops silent background pushes (`apns-priority: 5`), especially in Low Power Mode—and abusing VoIP pushes without a real call UI gets the app killed by iOS. |

### Two Common iOS Misconceptions

- **"What about Live Activities (Dynamic Island / Lock Screen bars)?"** Live Activities look like Android's persistent notifications, but they do **not** keep your app running in the background. They are strictly UI displays updated either while the app is open or via push notifications sent from an external server.
- **"Can't I hack a personal iPhone app by playing silent audio forever?"** Developers sometimes try looping a silent MP3 under the `audio` background mode (or faking continuous GPS tracking) on a personal sideloaded iOS app. In practice, it drains battery fast, breaks or gets paused whenever you take a phone call or play Spotify/YouTube, still gets killed by iOS under memory pressure, and is an automatic App Store rejection.

### Four Practical Differences Beyond Background Loops

Even when you adopt the decoupled **watcher + push** architecture, four practical differences affect personal iOS builds (and note that **FCM supports iOS too**, automatically forwarding iPhone targets to APNs behind the scenes):

1. **Native Push Notifications Cost \$99/Year on iOS (Free on Android):** A sideloaded Android APK can receive FCM pushes for free without Google Play. On iOS, Xcode blocks signing the Push Notifications entitlement on a free Apple ID—you need the **\$99/year Apple Developer Program** even for personal builds.
2. **Sideloading Expiration & Build Tooling:** Android APKs compile on Windows, Linux, or macOS and never expire. Native iOS apps require macOS + Xcode, and free Apple ID sideloads are capped at **3 apps per device** and **expire every 7 days** (paid accounts last 1 year).
3. **Swiping the App Closed Behaves Differently:** Swiping an Android app out of Recents leaves a `START_STICKY` Foreground Service running. Swiping an iOS app out of the App Switcher halts `BGTaskScheduler` refreshes and suppresses silent background pushes until you manually reopen it (regular user-visible APNs alerts still arrive).
4. **Continued Background Work APIs Are Finite:** Newer APIs like iOS 26's **`BGContinuedProcessingTask`** are strictly limited to finite, user-initiated jobs (like exporting a file or finishing a render) that report measurable progress toward completion—not an infinite 60-second scraping loop.

| Practical Factor | Android (Personal Sideload) | iOS (Personal Sideload) |
| :--- | :--- | :--- |
| **1-Minute Local Scraping** | Possible via `specialUse` Foreground Service | Blocked by the OS itself |
| **Native Push Notifications** | Free via FCM (no Play Store required) | Requires **\$99/yr** Apple Developer account |
| **Build Machine** | Windows, Linux, or macOS | macOS + Xcode (or paid cloud build) |
| **App Expiration** | Does not expire | **7 days** on free Apple ID (1 year if paid) |
| **Swipe-Away Behavior** | Foreground Service keeps running | Halts scheduled background tasks & silent pushes |

### One Free Loophole for iPhone Alerts (No Mac, No \$99 Fee)

If you want push alerts on an iPhone without paying Apple \$99/year or touching Xcode, skip a native iOS app and build a **Progressive Web App (PWA)** instead. Since iOS 16.4, once you tap **Share → Add to Home Screen** in Safari, a PWA can receive standard **Web Push notifications** directly on the iPhone lock screen—no Apple Developer account required—as long as every push displays a visible notification. Alternatively, your desktop/VPS scraper can simply push alerts to an existing App Store app like a Telegram bot or Discord channel.

---

## Frequently Asked Questions

### Can I keep an Android Foreground Service running forever if I only install the APK on my own phone?

Yes, with caveats. If you sideload the APK onto your own Android phone, use `foregroundServiceType="specialUse"` (avoiding Android 15+'s 6-hour `dataSync` limit), add a persistent notification with a Stop button, schedule wake-ups carefully, and set the app's battery setting to **Unrestricted**, it will run continuously. Expect higher battery drain and occasional interference from aggressive OEM battery managers on brands like Xiaomi, Samsung, or Oppo.

### Does Firebase Cloud Messaging (FCM) cost money if my scraper sends alerts all day?

No—Firebase Cloud Messaging delivery itself is free. Your only potential infrastructure cost is hosting the scraper script if you choose a 24/7 VPS instead of running the script on your own desktop PC.

### Why can't I just use `WorkManager` and chain one-time workers every 60 seconds?

Although developers sometimes try chaining `OneTimeWorkRequest` jobs with a 1-minute delay to sidestep `WorkManager`'s 15-minute `PeriodicWorkRequest` minimum, Android's Doze mode and App Standby buckets still throttle and defer those jobs into maintenance windows whenever the screen is off. It will not hold a reliable 1-minute cadence.

### What if I want both an Android app and an iPhone app?

Skip on-device scraping entirely. iOS provides no sideload-friendly Foreground Service equivalent for 1-minute background HTTP polling. Hosting your scraper externally (on your PC or a VPS) and delivering updates via FCM and APNs is the only architecture that works consistently across both platforms.

---

## Choosing Your Next Step

Your technical path comes down to a single fork in the road:

- **Building a quick, Android-only tool strictly for yourself?** Sideload an APK using a `specialUse` Foreground Service, a persistent notification with a Stop action, `AlarmManager.setExactAndAllowWhileIdle()`, and Unrestricted battery settings—accepting the battery cost in exchange for zero server setup.
- **Building a reliable 24/7 app, supporting iOS, or planning to publish on Google Play?** Leave the 1-minute loop off the handset. Keep your existing desktop scraper running on your PC (or move it to a lightweight VPS), wire in Firebase Cloud Messaging to push real-time alerts when new items appear, and keep your mobile app thin, fast, and battery-friendly.

