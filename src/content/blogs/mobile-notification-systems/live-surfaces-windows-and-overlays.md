---
title: "Live Surfaces, Chat Bubbles, Overlays, Bullet Notifications, PiP & Multi-Window"
description: "An architectural guide to mobile surfaces outside standard notifications: iOS Dynamic Island and Live Activities, Android 16 Live Updates, Bubbles API vs. manual WindowManager overlays, Bullet Notifications, Flash Alerts automation, PiP, and tablet multi-window."
date: 2026-12-18
category: "Software Architecture"
tags: ["dynamic-island", "live-activities", "android-bubbles", "overlays", "pip", "multi-window", "oem"]
thumbnail: ./_assets/cover-live-surfaces.jpg
order: 2
lang: en
---

Not everything that appears over your active screen is a notification card. Live ride trackers wrapped around the front camera, draggable chat orbs, horizontal marquee tickers flying over games, camera-flash alerts, floating video windows, and desktop-class tablet workspaces all live **outside** the standard notification shade.

This chapter maps every ambient, floating, and windowing surface across ==Android=={android text} and ==iOS=={ios text}—explaining which ones are system-owned live views, which ones require sensitive listener/overlay permissions, and where developers trade total UI control for platform safety.

> **Key Takeaways**
> - **Dynamic Island & Live Activities are not background services:** They are system-owned SwiftUI surfaces rendered by iOS `SpringBoard` and updated via zero-CPU timers or ActivityKit push tokens while your app sleeps.
> - **Android 16 `ProgressStyle` Live Updates unify what OEM capsules fragmented:** Realme `Mini Capsule`, Samsung `Now Bar`, and OPPO `Live Alerts` were vendor-locked; Android 16 introduces an official cross-OEM status-bar chip and promoted progress card.
> - **`Bubbles API` trades physics control for zero overlay permissions:** Android `SystemUI` strictly owns bubble spring momentum, cross-app stacking (max 5), and magnetic `X` dismissal; custom physics or fan-out menus still require `SYSTEM_ALERT_WINDOW` + `WindowManager`.
> - **OEM Bullet Notifications and Play Store Flash Alerts share one pattern:** Both intercept standard OS notifications via `NotificationListenerService` and transform them into touch-passthrough overlays or hardware triggers (`CameraManager.setTorchMode`)—impossible on iOS.
> - **Multi-window control belongs strictly to the user and OS:** Even on Android tablets (Samsung DeX, Android 15/16 Desktop Windowing) and iPadOS (Split View, Slide Over, Stage Manager), third-party apps cannot spontaneously launch themselves as floating windows over another app.

---

## 1. Live Surfaces: iOS Dynamic Island & Live Activities vs. Android Live Updates

Standard push notifications are static snapshots that disappear into the shade. For real-time, time-bounded journeys—food delivery, rideshare pickups, live sports scores, or countdown timers—both ecosystems created dedicated **Live Surfaces**.

![Comparison of three iPhone lock screens contrasting a persistent iOS Live Activity delivery tracker, a text-only Standard push, and a media-heavy Rich push notification](./_assets/ios-live-activity-vs-push-types.jpg)

### How iOS Dynamic Island & Live Activities Work (`ActivityKit`)

Introduced with iPhone 14 Pro and **iOS 16.1**, the ==Dynamic Island=={ios text} turns the front camera and Face ID cutout into a live, morphing system surface managed entirely by `SpringBoard`. Crucially, a Live Activity is **neither a standard notification, nor an overlay, nor a background service** keeping your app alive:

* **Rendering & Sleep:** Your app registers lightweight SwiftUI templates via `ActivityKit` and immediately goes to sleep. Updates arrive either via a zero-CPU OS countdown (`Text(timerInterval:)`) or an **ActivityKit Push Token** sent through APNs (max 4 KB payload; up to **8 hours** of live updates plus **4 hours** pinned on the lock screen).
* **Four Morphing States:**
  1. **Idle:** Minimal black pill covering the sensor array.
  2. **Compact:** Expands left (`Leading` icon/art) and right (`Trailing` timer/waveform) for one active task.
  3. **Minimal (Split):** Splits into a primary pill plus a detached circular island when **two** Live Activities run concurrently (e.g., Spotify + Timer).
  4. **Expanded:** Triggered by a **long-press**, expanding downward to expose interactive controls (pause/cancel timer, playback buttons) without leaving your current app. A quick single tap launches the parent app. *(When the screen locks, the exact same Live Activity renders as a full-width lock-screen card).*

![Side-by-side iPhone screens showing the Dynamic Island Timer in its compact 2:51 pill state on the left and its expanded long-press state with pause and cancel buttons on the right](./_assets/ios-dynamic-island-compact-expanded.jpg)

### Android's Three-Tier Answer: OEM Capsules, Android 16 Live Updates & Simulators

Because Android's ecosystem spans multiple tiers (explained in [Chapter 4](./privilege-hierarchy-oems-and-root.md)), Dynamic Island equivalents emerged across three layers:

1. **Vendor-Locked OEM Capsules:** Realme (`Mini Capsule` for SUPERVOOC charging, step counters, and music), OPPO/OnePlus (`Live Alerts`), Honor (`Magic Capsule`), Xiaomi (`HyperIsland`), and Samsung (`Now Bar` in One UI 7+). Historically, these were restricted to first-party system apps and select partners.

![Realme smartphone top bezel displaying the OEM Mini Capsule expanding around the front camera punch-hole with SUPERVOOC 33W charging status and 99 percent battery](./_assets/realme-mini-capsule.jpg)

2. **Official Cross-OEM Standard — ==Android 16 `ProgressStyle` Live Updates=={android text}:** Introduced in Android 16 (API 36), `Notification.ProgressStyle` (paired with `setRequestPromotedOngoing`) provides a single AOSP API for segmented progress trackers (points, segments, tracker icon) that appear as a live **Status Bar Chip** (~7-character budget) beside the clock and a promoted top card on the lock screen—strictly scoped to ongoing time-sensitive journeys like deliveries, rideshares, navigation, and calls ([Android Developers — Progress-Centric Notifications](https://developer.android.com/about/versions/16/features/progress-centric-notifications)).

![Android 16 ProgressStyle Live Update notification progression for a Jetsnack cupcake order advancing from order placed to on its way and complete](./_assets/android-16-progress-style-live-updates.png)

3. **Third-Party Play Store Simulators (e.g., `dynamicSpot`):** On older Android phones (including Android 10–11 devices), third-party apps replicate Dynamic Island by combining `NotificationListenerService` (to read active alerts/media) with an overlay drawn around the punch-hole camera.

| Comparison Axis | iOS Dynamic Island & Live Activities | OEM Capsules (Mini Capsule / Now Bar) | Android 16 Live Updates (`ProgressStyle`) | Third-Party Simulators (`dynamicSpot`) |
| :--- | :--- | :--- | :--- | :--- |
| **Controller** | Apple (OS + hardware cutout) | Device Manufacturer (OEM) | Google (Official AOSP SDK) | Third-party app |
| **Third-Party Developer API** | Universal via `ActivityKit` | Restricted to system & select partners | Open for rides, delivery, navigation, calls | Reads standard notifications from any app |
| **Keeps App Awake in Background?** | **No** (APNs push or OS timer) | System-managed | Ongoing notification / FGS or push | Relies on source app notifications |
| **Legacy Device Reach** | iPhone 14 Pro+ (Lock Screen iOS 16.1+) | Brand/model-specific | Android 16+ only | Works across most Android versions |

### Live Turn-by-Turn GPS Navigation Surfaces

Navigation apps combine multiple layers so drivers never lose route guidance:

* **On Android:** Google Maps runs a `location` Foreground Service tied to a colorized (`setColorized(true)`) ongoing notification on the shade and lock screen, and automatically transitions into a floating **Picture-in-Picture (PiP)** map window via `onUserLeaveHint()` the moment you press Home.
* **On iOS:** **Apple Maps** holds a private first-party privilege allowing it to take over the entire lock screen and wake the display before turns. Third-party navigation apps (**Google Maps, Waze**) are barred from lock-screen takeover and instead render upcoming maneuvers inside **Live Activities** and the **Dynamic Island**, accompanied by iOS's blue background-location pill.

---

## 2. Floating Chat Surfaces: `Bubbles API` vs. Manual `WindowManager` Overlays

Floating chat heads popularized by Facebook Messenger illustrate the classic mobile trade-off between **system-managed safety** and **custom interaction physics**.

![Android smartphone displaying a floating circular chat bubble with a temporary message preview flyout over the home screen](./_assets/android-bubbles-overview.jpg)

### What Android Owns Inside `Bubbles API` (Android 11+)

When a messaging app attaches `BubbleMetadata` to a `MessagingStyle` notification backed by a long-lived `ShortcutInfo`, Android's `SystemUI` takes complete control of four behaviors—exposing **zero customization hooks**:

1. **Spring Physics & Momentum:** Drag resistance, fling velocity, edge-snapping magnets, and screen-edge bounce are hardcoded inside `SystemUI`.
2. **Magnetic Dismiss Target (`X`):** Dragging a bubble spawns the bottom `X` circle with magnetic pull and haptics. You cannot relocate it or add swipe-left/swipe-right gesture zones.
3. **Cross-App Stacking:** Android merges bubbles from WhatsApp, Telegram, and Messenger into **one shared stack** capped at **5 visible orbs** (extras spill into an `Overflow` tray).
4. **Transient Flyout Preview:** The white message snippet appearing beside a newly arrived bubble is animated and dismissed by the OS.

![Three-step Android Bubbles lifecycle showing the incoming message flyout, dragging the bubble as the bottom X dismiss target appears, and magnetic snapping into the X to dismiss](./_assets/android-bubbles-flyout-dismiss.jpg)

### What Your App Controls in `Bubbles API` vs. `WindowManager`

Inside `Bubbles API`, your app configures only static metadata (`setIcon`, `setDesiredHeight`, `setIntent`, `setAutoExpandBubble`, `setSuppressNotification`) plus a single lifecycle callback—`setDeleteIntent(pendingIntent)`—notifying your code *after* the user dismisses the orb. However, once tapped open, the expanded viewport is **100% your own real `Activity`** (requiring `resizeableActivity="true"` and `allowEmbedded="true"`), where `isLaunchedFromBubble()` lets you tailor a compact UI.

If your product genuinely demands custom drag physics, non-circular floating toolbars, app-isolated stacks, or directional swipe gestures (which is why Meta clung to legacy Chat Heads for years), `Bubbles API` cannot do it. You must drop down to **`SYSTEM_ALERT_WINDOW` + `WindowManager`** and hand-build touch tracking (`OnTouchListener`), fling momentum (`VelocityTracker`), spring snapping (`SpringAnimation`), and custom dismiss hit-testing.

| Capability | ==`Bubbles API`=={terracotta text} (Android 11+) | `WindowManager` Overlay (Manual) |
| :--- | :--- | :--- |
| **Physics, momentum & edge snapping** | **0% control** (owned by `SystemUI`) | **100% control** (`VelocityTracker` + `SpringAnimation`) |
| **Stacking behavior** | **0% control** (shared across all apps, max 5) | **100% control** (app-isolated or custom fan-out) |
| **Dismiss gestures** | Callback notification only (`deleteIntent`) | **100% control** (custom drop zones and gestures) |
| **Expanded content UI** | **100% control** (real embedded `Activity`) | **100% control** (custom `View` hierarchy) |
| **Requires `SYSTEM_ALERT_WINDOW`?** | **No** | **Yes** (manual user grant + Play scrutiny) |
| **Non-chat use cases** | Restricted (`MessagingStyle` + long-lived Shortcut) | Open (screen recorders, floating calculators, tools) |

---

## 3. Bullet / Marquee Notifications & `NotificationListenerService` Automation

In Android 1.5 through 4.4 KitKat, **every** notification scrolled across the status bar as marquee text via `setTicker()`. Android 5.0 replaced visual tickers with Heads-Up banners (leaving `setTicker()` strictly for screen readers), which frustrated mobile gamers whenever banners blocked touch controls.

### OEM Bullet Notifications & Why Messenger Still Floats

OPPO, OnePlus, and Realme revived the ticker inside Game Space as **Bullet Notifications** (inspired by Asian *Danmaku* video overlays).

![Realme Games app Settings showing Notification style configured to Bullet notifications so messages scroll right-to-left across landscape games](./_assets/realme-game-space-bullet-notifications.jpg)

Crucially, **WhatsApp contains zero Realme-specific code** (the underlying Standard Contract architecture is analyzed in [Chapter 4](./privilege-hierarchy-oems-and-root.md)). Game Space intercepts standard notifications from allowlisted packages (`com.whatsapp`, `org.telegram.messenger`, `com.facebook.orca`), suppresses the default Heads-Up banner, and renders the text across a **`FLAG_NOT_TOUCHABLE` overlay** so taps pass straight through to game buttons underneath. Because Messenger's legacy **Chat Heads** run as a separate `SYSTEM_ALERT_WINDOW` overlay rather than a standard notification banner, Chat Heads keep popping over games even when Game Space converts regular banners into Bullet text.

### Building Custom Display & Hardware Triggers on Android

Any third-party Android developer can build a standalone **Bullet Notification** app (like *Noticker*), a custom **Edge Lighting** tool, or a **Flash Alerts / Tasker / MacroDroid** automation engine—without root or OEM privileges—using a three-stage pipeline:

```mermaid
flowchart LR
    Post["Any App Posts Standard Notification"] --> NLS["NotificationListenerService<br/>onNotificationPosted(sbn)"]
    NLS --> Filter["Filter Rules<br/>Package Name, Sender, Keywords, Silent Mode"]
    Filter --> A1["Touch-Passthrough Marquee Overlay<br/>WindowManager + FLAG_NOT_TOUCHABLE"]
    Filter --> A2["Hardware Trigger<br/>CameraManager.setTorchMode / VibrationEffect"]
    Filter --> A3["Automation Action<br/>TTS Readout, RemoteInput Auto-Reply, Webhook"]
```

```kotlin
class BulletNotificationListener : NotificationListenerService() {

    private val allowedApps = setOf("com.whatsapp", "org.telegram.messenger")

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName !in allowedApps) return

        val extras = sbn.notification.extras
        val sender = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: return
        val message = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString() ?: return

        // Render as a touch-passthrough marquee overlay (FLAG_NOT_FOCUSABLE | FLAG_NOT_TOUCHABLE)
        BulletOverlayManager.showMarquee(
            context = applicationContext,
            text = "$sender: $message"
        )
    }
}
```

* **Suppressing Duplicate Banners:** Unlike an OEM modifying `SystemUI`, third-party Bullet apps prevent double banners by either guiding users to disable *Pop on screen* per chat app, requesting `ACCESS_NOTIFICATION_POLICY` (DND suppression during games), or calling `cancelNotification()` (which also clears the shade).
* **Flash Alerts & Hardware Triggers:** Starting with Android 6, `CameraManager.setTorchMode(cameraId, true/false)` flashes the rear LED **without even requiring the `CAMERA` permission**, and `VibrationEffect.createWaveform()` creates per-app Morse-style vibration patterns.

### Native OS Flash Alerts vs. Third-Party Apps (Android 14+ vs. iOS)

Both Google (**Android 14+ Accessibility → Flash notifications**, supporting Camera Flash and colored Screen Flash) and Apple (**iOS Accessibility → Audio/Visual → LED Flash for Alerts**) now ship built-in flash alerts—yet both are strictly **all-or-nothing global toggles**.

![Android 14 Accessibility Flash notifications settings showing Camera flash and yellow Screen flash toggles with Preview button](./_assets/android-14-flash-notifications.jpg)

![iOS Accessibility Audio/Visual settings highlighting the LED Flash for Alerts and Flash on Silent toggles](./_assets/ios-led-flash-for-alerts.jpg)

On Android, Google Play apps thrive because `NotificationListenerService` allows granular per-app, per-contact, keyword, and schedule filtering (subject to Android 15's OTP redaction and Play Store privacy rules requiring local-only processing). On **iOS**, third-party flash/notification automation apps are **structurally impossible**: iOS has no `NotificationListenerService`, blocks background apps from firing the camera torch, and Apple's own Shortcuts app exposes no generic *"when any app receives a notification"* trigger.

---

## 4. Picture-in-Picture (PiP) & Multi-Window Workspaces (Phones & Tablets)

Floating video players and resizable multi-app windows belong entirely to the **Window Manager**, never the Notification Manager.

### Picture-in-Picture (`PiP`)

* **Android (Android 8.0+):** Supports video players, video calls, and live navigation maps via `enterPictureInPictureMode()`. Aspect ratios are strictly enforced between **`1:2.39` and `2.39:1`** (`0.418` to `2.39`)—passing an out-of-range ratio throws a runtime exception.
* **iOS (`AVPictureInPictureController`):** Available on iPad since iOS 9 and on **iPhone since iOS 14**, strictly scoped to video playback and video calls (arbitrary UI or map views are disallowed).

![iPhone running Messages with a floating iOS Picture-in-Picture video call window pinned to the top right corner](./_assets/ios-14-picture-in-picture.jpg)

### Multi-Window Across Phones & Tablets: Android / Samsung DeX vs. iPadOS

Apple draws a hard hardware line: **iPhone supports zero split-screen or floating app windows** (aside from video PiP), reserving multitasking strictly for **iPadOS**. Android supports multi-window across both phones and tablets, scaling up to full desktop ergonomics:

* **iPadOS Multitasking:** Offers classic **Split View** (side-by-side) and **Slide Over** (an iPhone-width floating column sliding over active apps), alongside modern **Windowed Apps** and **Stage Manager** (overlapping resizable windows grouped into workspace sets).

![iPadOS Multitasking and Gestures settings illustrating Full Screen Apps, Windowed Apps, and Stage Manager workspace modes](./_assets/ipados-multitasking-stage-manager.jpg)

* **Android & Samsung Galaxy Tab:** Ships native **Split Screen** since Android 7.0 (up to **3 simultaneous apps + App Pairs** on Samsung), **Pop-up View / Freeform** floating windows with adjustable transparency, an official **Android 12L Taskbar**, stock **Android 15/16 Desktop Windowing** for all large-screen tablets, and **Samsung DeX** (overlapping desktop windows, multiple workspaces, right-click mouse support, and drag-and-drop directly on-tablet).

| Multi-Window Capability | ==iPhone (iOS)=={ios text} | Android Phone | ==iPad (iPadOS)=={ios text} | Android Tablet (Stock / Galaxy Tab) |
| :--- | :--- | :--- | :--- | :--- |
| **Split Screen** | Not supported | 2 apps (Android 7+) | 2 apps (Split View) | 2 apps (up to **3 apps** on Samsung) |
| **Floating / Freeform Windows** | Not supported | OEM skins (FlexDrop, Pop-up View) | Slide Over + Windowed Apps | Pop-up View + Freeform + Desktop Windowing |
| **Persistent Taskbar / Dock** | Not supported | Foldables only | Dock | Android 12L+ Taskbar + Samsung extensions |
| **Desktop Workspace Mode** | Not supported | External monitor DeX (select Samsung) | Stage Manager | **Samsung DeX** (on-device) + Android 15/16 Desktop Windowing |

**The universal developer rule across both tablets and phones:** Only the **user and the OS** decide when to float or split an app. Your engineering responsibility is supporting responsive resizing (`resizeableActivity="true"`—enforced on large screens in Android 16—and iPadOS `Multiple Scenes`) rather than trying to force floating windows programmatically.

---

## Sources & Primary References

- [Displaying Live Data with Live Activities (`ActivityKit`) — Apple Developer Documentation](https://developer.apple.com/documentation/activitykit/displaying-live-data-with-live-activities)
- [Progress-Centric Notifications (`ProgressStyle` / Android 16) — Android Developers](https://developer.android.com/about/versions/16/features/progress-centric-notifications)
- [Use Notification Bubbles for Conversations — Android Developers](https://developer.android.com/develop/ui/compose/notifications/bubbles)
- [Use Picture-in-Picture (PiP) — Android Developers](https://developer.android.com/develop/ui/views/picture-in-picture)
