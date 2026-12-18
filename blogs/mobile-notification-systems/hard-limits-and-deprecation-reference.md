---
title: "The Complete Reference: Android vs. iOS Hard Limits, Quotas & Deprecated APIs"
description: "An exhaustive engineering reference mapping the four restriction enforcement layers plus five deep quota matrices across Android and iOS: Foreground Services, WorkManager, FCM/APNs, Live Activities, Widgets, Overlays, Geofencing, Sideloading, and eleven retired legacy APIs."
date: 2026-12-18
category: "Software Architecture"
tags: ["mobile-limits", "android", "ios", "foreground-service", "workmanager", "fcm", "apns", "reference"]
thumbnail: ./_assets/cover-limits.jpg
order: 6
lang: en
---

Saying a mobile API is "restricted" without specifying **who enforces the restriction** creates endless confusion. A ceiling enforced inside the OS kernel behaves completely differently from a rule enforced by a Google Play human reviewer—especially when comparing personal sideloaded APKs against commercial store releases.

This chapter establishes the **four enforcement tiers** that govern every mobile restriction, followed by **five exhaustive reference matrices** cataloging only APIs and surfaces that carry concrete numeric, temporal, or policy caps across ==Android=={android text} and ==iOS=={ios text}.

> **Key Takeaways**
> - **Every mobile restriction belongs to one of four distinct enforcement gates:** OS Technical Gate (applies even to sideloaded APKs), Store Policy Gate (applies only to Play/App Store distribution), Pre-Approval Entitlement Gate (open to individuals after formal review), or Platform/OEM/Enterprise Lock (cryptographically closed).
> - **Background execution is systematically converging on tight bounded budgets:** Android 14–15 caps `shortService` at **3 minutes**, `dataSync` and `mediaProcessing` at **6 hours per 24 hours**, `WorkManager` periodic intervals at **15 minutes minimum**, and Doze exact alarms at **~9 minutes**; iOS caps `beginBackgroundTask` and `BGAppRefreshTask` near **~30 seconds**.
> - **Push and extension ceilings are strict and unforgiving:** Both FCM and APNs cap standard payloads at **4 KB**, iOS `UNNotificationServiceExtension` dies after **30 seconds** or **~24 MB RAM**, iOS Live Activities expire after **8h live + 4h pinned**, and local iOS scheduled notifications silently drop past **64 pending**.
> - **Eleven legacy workarounds are formally dead or killed by the OS:** Unbound background `Service`, `IntentService`, `Notification Trampolines`, `READ_SMS` (Play), `Background Fetch`, `Today Extensions`, and silent iOS `VoIP Push` without `CallKit` all fail or crash on modern releases.

---

## 1. The Four Enforcement Gates (What "Restricted" Actually Means)

Before checking a quota below, classify which gate enforces it—illustrated with a concrete example of an individual developer building a caller-ID app like **Truecaller**:

| Enforcement Gate | Works in Sideloaded APK? | Open to Individual Developers? | How It Is Enforced | Real-World Examples (incl. Truecaller) |
| :--- | :--- | :--- | :--- | :--- |
| **1. OS Technical Gate** | **Only if code satisfies OS rule** | **Yes** | Runtime OS ignores the call, throws an exception, or kills the process | `setColorized(true)` requires active FGS; iOS kills apps ignoring `CallKit` on VoIP Push; Android 15 6-hour `dataSync` cap |
| **2. Store Policy Gate** | **Yes — unrestricted locally** | **Yes** (within approved domain) | OS executes it freely; Google Play / App Store rejects non-compliant apps | `specialUse` FGS, `USE_FULL_SCREEN_INTENT` outside calls/alarms, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` |
| **3. Pre-Approval / Entitlement Gate** | **No** (locked until granted) | **Yes** (via application form) | API exists in Public SDK but stays disabled without signed approval | iOS `Critical Alerts` & `Family Controls`; Play `CALL_LOG` / `READ_SMS` declarations for Truecaller-class dialers |
| **4. System / OEM / Enterprise Lock** | **No** (requires Root or MDM) | **No** | Locked behind `Platform Key`, private frameworks, or `Device Owner` MDM | `@SystemApi`, `IA_SETTINGS`, `Google Prompt`, Realme `FlexDrop`, Apple Maps lock-screen takeover (blocked even for Truecaller) |

---

## 2. Background Execution, Foreground Services & Scheduled Work

Android forces every background workload down one of three tracks depending on whether it finishes in seconds, requires immediate user-visible continuity, or can be deferred:

```mermaid
flowchart TD
    Start["Background Work Needed (Android)"] --> Q1{"Finishes in a few seconds<br/>while user interacts?"}
    Q1 -->|Yes| Async["Asynchronous Work<br/>Kotlin Coroutines / Thread Pool"]
    Q1 -->|No| Q2{"Immediate, user-perceptible,<br/>must not be deferred?"}
    Q2 -->|Yes| FGS["Foreground Service (FGS)<br/>Declared Type + Visible Notification<br/>(6h cap dataSync/mediaProcessing; 3m shortService)"]
    Q2 -->|No| Sched["Task Scheduling APIs<br/>WorkManager (15m min periodic / 10m max run)<br/>or Exact Alarm (calls/alarms/calendar)"]
```

| Android API / Mechanism | Current Status | Version History | Hard Android Limits (Time / Count / Rule) | Gate Tier | iOS Counterpart | Hard iOS Limits & Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **FGS — `dataSync`** | Heavily restricted (migrate away) | Type Android 10; mandatory 14; **6h cap Android 15** | Max **6 hours per 24-hour window** shared across all app `dataSync` services; invokes `onTimeout()` seconds before ANR; cannot restart until user foregrounds app | OS + Play | `BGProcessingTask` + Background `URLSession` | iOS 13+: Non-deterministic (usually charging + idle), a few minutes; `URLSession` transfers managed by `nsurlsessiond` |
| **FGS — `mediaProcessing`** | Active (time-capped) | Introduced **Android 15 (API 35)** | Max **6 hours per 24 hours** (separate budget from `dataSync`); must stop immediately on `onTimeout()` | OS | `BGContinuedProcessingTask` (iOS 26+) / `BGProcessingTask` | Strictly finite user-initiated tasks with visible progress; aborted under thermal/battery pressure |
| **FGS — `shortService`** | Active (brief) | Introduced **Android 14 (API 34)** | Max **3 minutes** per launch; ignores `START_STICKY`; cannot restart from background; ANR if not stopped on `onTimeout()` | OS | `beginBackgroundTask` | Shrunk from **10 min** (iOS 4–6) → **3 min** (iOS 7–12) → **~30 seconds** (iOS 13+) before watchdog kill (`0x8badf00d`) |
| **FGS — `specialUse`** | Active (Play review) | Introduced **Android 14 (API 34)** | **No OS time cap**; requires `PROPERTY_SPECIAL_USE_FGS_SUBTYPE`; rejected on Play without video proving no standard alternative | Play *(open sideload)* | **No counterpart** | Completely prohibited at OS level — no generic persistent background service exists |
| **Launching FGS from Background** | Blocked (narrow exemptions) | Restricted **Android 12**, tightened **14 & 15** | Throws `ForegroundServiceStartNotAllowedException`; Android 15 blocks `BOOT_COMPLETED` from starting `dataSync`, `camera`, `microphone`, `mediaPlayback`, `phoneCall`, `mediaProjection` | OS | `Suspended` App State | Blocked since iOS 4: apps cannot self-wake from suspension without OS trigger (Push / Location / BLE) |
| **`WorkManager` Periodic (`PeriodicWorkRequest`)** | Active (min floor) | Android 5 `JobScheduler` / Jetpack | Hardcoded **15-minute minimum interval** (**5 min** flex min); **10-minute max** single execution; deferred in Doze | OS | `BGAppRefreshTask` | iOS 13+: No guaranteed cadence (`earliestBeginDate` is advisory only); **~30s runtime**; halted if swiped away or Low Power Mode active |
| **`WorkManager` Expedited (`setExpedited`)** | Active (quota-bound) | Introduced **Android 12 (API 31)** | Bounded by `App Standby Bucket` execution quotas; short bursts of a few minutes | OS | `beginBackgroundTask` | Restricted to ~30s transition window when leaving foreground |
| **`App Standby Buckets`** | Mandatory | Android 9; `Restricted` added **11/12** | 5 tiers: **Active** (unthrottled), **Working Set** (<=2h job delay), **Frequent** (<=8h), **Rare** (<=24h, ~5 high-priority FCM/day), **Restricted** (1 job & 1 alarm/day) | OS | `dasd` (`Duet Activity Scheduler`) | iOS 13+: Closed-source scoring engine throttling/dropping background tasks & silent pushes by usage, battery, thermals |
| **Exact Alarms (`AlarmManager`)** | Strictly gated | `SCHEDULE_EXACT_ALARM` Android 12 (denied default **14+**); `USE_EXACT_ALARM` **13+** | In Doze, `setExactAndAllowWhileIdle` throttled to **~1 alarm per 9 minutes** per app (unless battery-exempt); Play restricts `USE_EXACT_ALARM` to clocks/calendars | OS + Play | `UNCalendarNotificationTrigger` / `AlarmKit` | Local pending notifications strictly capped at **64 per app** (overflow silently dropped); cannot execute background code |
| **`Doze Mode`** | Mandatory | Introduced **Android 6 (API 23)** | Halts network, WakeLocks, and jobs when stationary/screen-off/on-battery; maintenance windows back off exponentially (**1h → 2h → 4h → up to 6h**) | OS *(manual whitelist)* | Suspension + Low Power Mode | iOS suspends apps ~30s after leaving screen regardless of motion; halts background work under Low Power Mode |
| **`BroadcastReceiver.onReceive`** | Active (brief) | Implicit Manifest broadcasts blocked **Android 8** | Hard **~10s foreground / ~60s background** timeout before ANR (even with `goAsync()`) | OS | **No counterpart** | No generic system broadcast bus or `BOOT_COMPLETED` for third-party apps |

---

## 3. Notifications, Push Pipelines (`FCM` / `APNs`) & Live Surfaces

| Android Mechanism | Current Status | Version History | Hard Android Limits | Gate Tier | iOS Counterpart | Hard iOS Limits & Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Active Notification Count & Rate Limit** | Hard-capped | Reduced 50 → **25 in Android 12+**; `Cooldown` in **15** | Max **25 active notifications** per app in shade (excess dropped); ~5 updates/sec enqueue throttle; Android 15 auto-lowers volume during rapid bursts | OS | Notification Center + Local Queue | Max **64 pending local notifications** per app; OS auto-collapses repetitive alerts |
| **Action Buttons & Custom Layouts (`RemoteViews`)** | Strictly caged | Framed & capped **Android 12 (API 31)** | **3 actions max** (**5 fixed slots** in `MediaStyle` 13+); `RemoteViews` max **64dp collapsed / 252dp expanded**; no `EditText`/`WebView`/Scroll; **1 MB Binder** IPC limit | OS | `UNNotificationCategory` + `ContentExtension` | **4 actions recommended** (only **first 2** in compact surfaces); no custom collapsed UI; expanded extension capped at **~24–50 MB RAM** |
| **Full-Card Color (`setColorized`)** | Conditional | Android 8; custom-view restricted **12+** | Silently ignored unless bound to an **active Foreground Service** with a standard template | OS + Play | Standard Card Background | **Prohibited** on standard notifications; custom backgrounds allowed only in Live Activities / Content Extensions |
| **Notification Permission (`POST_NOTIFICATIONS`)** | Mandatory Opt-In | Introduced **Android 13 (API 33)** | Zero alerts without explicit grant; after 2 denials, OS suppresses further in-app prompts | OS | `requestAuthorization` | Mandatory since early iOS (plus silent **Provisional** delivery to Notification Center since iOS 12) |
| **Notification Channels** | Mandatory & Immutable | Introduced **Android 8 (API 26)** | Alerts without a Channel are dropped; app **cannot programmatically raise importance/sound** once created | OS | **No counterpart** | App-wide all-or-nothing OS toggle |
| **OTP Notification Redaction** | Mandatory | **Android 15 (API 35)**; 3h SMS delay **Android 17** | Automatically redacts OTP text from untrusted `NotificationListenerService` apps | OS | Built-in Isolation | Third-party notification listeners never existed on iOS |
| **`Full-Screen Intent`** | Calls & Alarms | Auto-grant revoked **Android 14 (API 34)** | Launches full-screen **only when locked**; auto-granted and Play-approved strictly for calls & alarms | OS + Play | **`CallKit` + `PushKit`** | Locked strictly to real VoIP calls; no general full-screen wake API for alarms/alerts |
| **Cloud Push (`FCM` vs. `APNs`)** | Quota-capped | Ongoing server & OS throttling | **4 KB max payload**; max **4 `collapse_key`s** per device; up to **100 offline stored messages** (max **28-day TTL**); collapsible burst 20 (refill 1/3 min); high-priority deprioritized if no visible alert shown | FCM + OS | **`APNs`** | **4 KB max payload** (**5 KB** VoIP); offline stores only **1 newest** message per collapse/device; silent push (`priority: 5`) recommended <= **2–3/hour** & dropped in Low Power; VoIP Push without `CallKit` crashes & revokes service (iOS 13+) |
| **Pre-Display Push Processing** | Time/RAM capped | Ongoing / iOS 10+ | `FirebaseMessagingService.onMessageReceived` gets short wake window (**~10–20s**) | OS | `UNNotificationServiceExtension` | Hard **30-second timeout** & **~24 MB RAM cap**; attachment limits: **5 MB audio / 10 MB image / 50 MB video** |
| **Live Surfaces (`Live Updates` vs. `Live Activities`)** | Scoped & Capped | **Android 16 (API 36)** / **iOS 16.1+** | Ongoing time-bound journeys only (delivery, rides, navigation, calls); no custom `RemoteViews`; status chip ~7 chars | OS + Play | **`ActivityKit` Live Activities** | Max **8 hours live updates** + **4 hours static** on lock screen (**12h total**); **4 KB** payload; **~30 MB RAM**; system-throttled update budget |
| **Bypassing Mute / DND** | User / Policy gated | Android 6+ (`ACCESS_NOTIFICATION_POLICY`) | Requires manual DND grant or call/alarm category | OS + Play | **`Critical Alerts`** | iOS 12+: Locked behind **written Apple Entitlement approval** (medical, security, public safety only) |

---

## 4. Widgets, Floating Surfaces, Location & Sideloading Limits

| Android Mechanism | Current Status | Version History | Hard Android Limits | Gate Tier | iOS Counterpart | Hard iOS Limits & Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Home-Screen Widgets (`AppWidget` / Glance)** | Cadence-capped | Android 1.5+ / Jetpack Glance | Minimum auto-update interval (`updatePeriodMillis`) clamped to **30 minutes**; `RemoteViews` only (no free canvas/video); bitmap cap ~1.5× screen, **1 MB Binder** | OS | **`WidgetKit`** | iOS 14+ (interactive 17+): Budget **~40–70 reloads / 24h** (~15–60 min); **~30 MB RAM cap**; discrete `AppIntent` buttons/toggles only (no scroll/text) |
| **Draw Over Apps (`SYSTEM_ALERT_WINDOW`)** | Hardened (off in Go) | Manual Android 6; tightened **10 & 12** | No background Activity launch (10+); hidden over permission/security dialogs (12+); **0.8 max opacity** for touch-passthrough; disabled on **Android Go** | OS + Play | **No counterpart** | **Permanently prohibited** for all third-party apps |
| **Chat Bubbles (`Bubbles API`)** | Scoped & Fixed | Introduced **Android 11 (API 30)** | Max **5 visible orbs** in stack (rest overflow); requires `MessagingStyle` + long-lived Shortcut; zero physics/stacking/dismiss customization | OS | **No counterpart** | **Not available** on iOS |
| **Picture-in-Picture (`PiP`)** | Ratio-locked | Introduced **Android 8 (API 26)** | Aspect ratio strictly bounded to **`1:2.39` – `2.39:1`** (`0.418`–`2.39`, crashes outside); ~3 custom actions max | OS | `AVPictureInPictureController` | iPad iOS 9+, iPhone **iOS 14+**; strictly video playback and video calls only |
| **Geofencing** | Count-capped | Android 4.3 Play Services; bg perm **10/11** | Max **100 active geofences** per app; recommended min radius **100–150m**; 2–3 min background latency; requires `ACCESS_BACKGROUND_LOCATION` | OS + Play | `CoreLocation` Region Monitoring | Hard cap of **20 active regions** per app; requires two-step "Always" location authorization (iOS 13+) |
| **Background Location** | Throttled | Throttled **Android 8**; Settings-only grant **11+** | Without `location` FGS, throttled to **a few updates/hour**; Android 11+ forbids direct "Always" popup (must open Settings); Play video review | OS + Play | `CoreLocation` (`location` bg mode) | Continuous requires "Always" or visible blue indicator; Significant-Change wakes only every **~500m / ~5 min** |
| **Personal Sideloading** | Open + Security Gate | **Restricted Settings** from **Android 13 (API 33)** | **Zero expiration** and **unlimited apps**; sideloaded APKs from browsers/file managers lock `Accessibility`/`NotificationListener` until manually unlocked in App Info (bypassed by `adb install`) | OS | Xcode / Free Apple ID Sideloading | Free Apple ID: max **3 active apps**, **expires every 7 days**, **10 App IDs / 7 days**, **zero APNs Push entitlement** (requires **$99/year** account for 1-year signing + Push) |

---

## 5. Deprecated & Removed Legacy APIs (The Graveyard)

| Retired Legacy API | Platform | Lifespan | What Happened | Modern Replacement |
| :--- | :--- | :--- | :--- | :--- |
| **Unbound Background `Service` (`startService`)** | Android | Android 1 → **Blocked Android 8 (API 26)** | Throws `IllegalStateException` from background; killed ~1 min after leaving foreground | `WorkManager` or typed Foreground Service |
| **`IntentService`** | Android | Android 1.5 → **Deprecated Android 11** | Bound by Android 8 background bans; formally retired | `WorkManager` / Kotlin Coroutines |
| **Visual Status-Bar Ticker (`Notification.setTicker`)** | Android | Android 1.5–4.4 → **Removed visually Android 5.0** | No longer scrolls text across the status bar; accessibility readout only | Heads-Up Notifications (or OEM/Listener Bullet overlays) |
| **Notification Trampolines** | Android | Through Android 11 → **Blocked Android 12 (API 31)** | Taps routing through `BroadcastReceiver`/`Service` to start an `Activity` silently fail | Direct `Activity` `PendingIntent` |
| **Background Custom Toasts (`Toast.setView`)** | Android | Through Android 10 → **Blocked/Deprecated Android 11** | Custom-view Toasts from background silently dropped | Standard notifications or in-app `Snackbar` |
| **General `READ_SMS` & `CALL_LOG`** | Android (Play) | Through 2018 → **Banned on Play Jan 2019** | Restricted strictly to default SMS/Phone handlers & narrow exceptions | `SMS Retriever API`, `SMS User Consent API`, `CallScreeningService` |
| **Screen-Wake Locks (`SCREEN_BRIGHT_WAKE_LOCK`)** | Android | Deprecated since **Android 4.2** | Unreliable/deprecated for waking locked displays from background | `setTurnScreenOn(true)` + `Full-Screen Intent` |
| **Legacy `Background Fetch`** | iOS | iOS 7 → **Deprecated iOS 13** | Replaced by unified scheduler with ~30s opportunistic execution | `BGAppRefreshTask` (`BGTaskScheduler`) |
| **`UILocalNotification`** | iOS | iOS 4 → **Deprecated iOS 10** | Replaced by unified framework (64-pending cap retained) | `UNUserNotificationCenter` (`UserNotifications`) |
| **Silent VoIP Push without Call UI** | iOS | iOS 8–12 → **OS Termination since iOS 13** | Abused to wake background apps; iOS now crashes app and revokes VoIP pushes | Standard APNs or `CallKit` for real VoIP calls |
| **`Today Extensions` Widgets** | iOS | iOS 8 → **Deprecated iOS 14, Removed iOS 18** | Legacy unconstrained Today screen views deleted completely | `WidgetKit` |

---

## The Unifying Trajectory

Across all 40+ quotas above, Android and iOS are moving in lockstep: **converting open-ended background freedom into narrow, auditable, time-bounded contracts** (3-minute `shortService`, 6-hour `dataSync`, 15-minute `WorkManager`, 30-minute widgets, 4 KB pushes, 30-second iOS refreshes). The **only** execution pattern that remains completely free of time caps and battery throttling on both platforms simultaneously is running continuous watching off-device (on a server or desktop) and waking the handset strictly via a visible push notification when a genuine event occurs.

---

## Sources & Primary References

- [Foreground Service Timeouts — Android Developers](https://developer.android.com/develop/background-work/services/fgs/timeout)
- [Changes to Foreground Service Types for Android 15 — Android Developers](https://developer.android.com/about/versions/15/changes/foreground-service-types)
- [Define Work Requests (`WorkManager`) — Android Developers](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work)
- [Optimize for Doze and App Standby — Android Developers](https://developer.android.com/training/monitoring-device-state/doze-standby)
- [App Standby Buckets — Android Developers](https://developer.android.com/topic/performance/appstandby)
- [`BGTaskScheduler` — Apple Developer Documentation](https://developer.apple.com/documentation/backgroundtasks/bgtaskscheduler/shared)
- [FCM Throttling and Quotas — Firebase Documentation](https://firebase.google.com/docs/cloud-messaging/throttling-and-quotas)
- [Sending Notification Requests to APNs — Apple Developer Documentation](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns)
