---
title: "Notification Anatomy, Templates, Action Limits, Media & Lock-Screen Wake Controls"
description: "Inside mobile notification cards on Android and iOS: delivery sources, presentation surfaces, two-level grouping, CallStyle vs. CallKit, 5-slot MediaStyle vs. Now Playing, action button limits, custom layouts, and lock-screen wake rules."
date: 2026-12-18
category: "Software Architecture"
tags: ["android", "ios", "notifications", "callkit", "media-controls", "push-notifications", "ux"]
thumbnail: ./_assets/cover-anatomy.jpg
order: 1
lang: en
---

A modern mobile notification is not a plain text toast—it is a **system-owned interactive card** with a strict lifecycle, rigid layout cages, and platform-enforced contracts. Everything that happens *inside* the notification shade, lock screen, status bar, and app icon badges is governed by the anatomy and template rules detailed in this chapter.

*(For surfaces that float outside the notification card—such as Dynamic Island, Chat Bubbles, Overlays, Bullet Notifications, and PiP—see [Chapter 2: Live Surfaces, Chat Bubbles & Overlays](./live-surfaces-windows-and-overlays.md). For exact numeric caps on payload bytes, active counts, and memory budgets, see [Chapter 6: Hard Limits Reference](./hard-limits-and-deprecation-reference.md).)*

> **Key Takeaways**
> - **Four classification axes govern every notification:** Delivery source (local, remote push, silent, pre-display encrypted, Cell Broadcast, or kernel/system), template style, presentation surface, and interruption/wake level.
> - **Domain-locked templates carry OS privileges and cannot be repurposed:** Android's `CallStyle`, `MediaStyle`, and `MessagingStyle`—and iOS's completely separate `CallKit` and `Now Playing` frameworks—are enforced by both runtime code and store review.
> - **Action buttons follow deterministic ordering, never randomness:** Android caps standard cards at **3 actions** (`MediaStyle` uses **5 fixed slots** on Android 13+), while iOS takes an ordered `actions` array of up to **4 buttons** and displays strictly `actions[0]` and `actions[1]` in compact spaces.
> - **Full-card background colorization is technically gated:** Calling `setColorized(true)` on Android is silently ignored by the OS unless the notification is attached to an active Foreground Service; iOS forbids custom card backgrounds altogether on standard notifications.
> - **Apps can silence a notification, but rarely force a locked screen awake:** Both platforms give developers explicit quiet channels (`IMPORTANCE_LOW` on Android, `Passive` on iOS), while forceful lock-screen wakeups are restricted to real calls, alarms, and first-party OS apps.

---

## 1. Delivery Sources: Where Notifications Originate

Every notification arriving on a handset enters the OS notification manager from one of six distinct delivery paths, ranging from local timers to carrier-level cellular radios.

| Delivery Source | Android Mechanism | iOS Mechanism | Key Architectural Behavior |
| :--- | :--- | :--- | :--- |
| **Local / Scheduled** | `WorkManager`, `AlarmManager`, or Geofencing | `UNTimeIntervalNotificationTrigger`, `UNCalendarNotificationTrigger`, `UNLocationNotificationTrigger` | Generated entirely on-device without a backend server; ideal for reminders, alarms, and geofence entry alerts. |
| **Remote Push** | ==FCM=={firebase text} (`FirebaseMessagingService`) | ==APNs=={ios text} (direct or routed via FCM) | Delivered over one shared, OS-managed low-power persistent socket; payload capped at 4 KB. |
| **Silent / Data-Only Push** | FCM `data` payload without `notification` block | APNs `content-available: 1` (`apns-priority: 5`) | Wakes app silently to sync caches with zero UI or sound; heavily throttled by OS power schedulers (Doze / `dasd`). |
| **Pre-Display Rich Processing** | `FirebaseMessagingService.onMessageReceived` | `UNNotificationServiceExtension` (`mutable-content: 1`) | Intercepts encrypted push payloads (e.g., WhatsApp end-to-end encrypted messages) to decrypt text or download rich media before the OS renders the card. |
| **Cell Broadcast / Emergency Alerts** | AOSP `CellBroadcast` Module (Hardware/Modem) | Government Alerts / Enhanced Safety Alerts | Broadcast directly over cellular radio towers (WEA, AMBER, earthquake alerts) with **zero internet and zero app dependency**; bypasses mute switches. |
| **System / Kernel Alerts** | `android` / `SystemUI` privileged packages | SpringBoard / iOS system daemons | USB charging mode, low storage, thermal warnings, USB debugging—signed by the platform key and impossible for third-party apps to forge. |

![iOS Notifications Settings showing Enhanced Safety Alerts and Government Alerts toggles for AMBER, Emergency, Public Safety, and Test Alerts](./_assets/ios-government-emergency-alerts.jpg)

---

## 2. Presentation Surfaces: Where a Single Notification Appears

A single notification object can manifest simultaneously across up to six OS surfaces depending on its priority, channel configuration, and user preferences:

1. **Status Bar Icon (Android only):** Monochrome small icon rendered beside the clock. iOS deliberately omits notification icons from the status bar.
2. **Heads-Up / Banner:** Floating banner dropping from the top edge while the screen is unlocked. Triggered automatically by `IMPORTANCE_HIGH` channels on Android (often styled as slimmer *Mini Banners* or Samsung *Brief Pop-ups* by OEM skins) and by `Active` / `Time-Sensitive` alerts on iOS.
3. **Notification Shade / Notification Center:** Pull-down list holding active, grouped, and expandable cards.
4. **Lock Screen & Always-On Display (AOD):** Ambient lock-screen card or minimal AOD icon/edge glow, subject to privacy redaction rules.
5. **App Icon Dots, Badges & Long-Press Previews:** Home-screen indicators showing unread activity (detailed below).
6. **Dynamic Island (Modern iPhones) / Status Bar Chips (Android 12+ Calls & Android 16 Live Updates):** Covered in depth in [Chapter 2](./live-surfaces-windows-and-overlays.md).

### App Icon Indicators: Android Dots vs. iOS Red Badges

Android and iOS diverge sharply in how home-screen icons surface unread notifications:

* **==Android=={android text} (`Notification Dot` + Long-Press Preview):** Launchers draw a small tinted dot derived automatically from the app icon's palette (OEM skins like Samsung One UI and Realme UI let users switch dots to numeric counts). Long-pressing the app icon opens a hybrid popover containing **both** app shortcuts at the top and a live **`Notifications`** card below where users can read and swipe away active notifications without pulling down the shade.

![Android home screen showing tinted notification dots on app icons and a long-press popover displaying both a shortcut and live notification preview](./_assets/android-notification-dot-long-press.jpg)

* **==iOS=={ios text} (`Badge Number` without Notification Preview):** iOS displays a red circular counter driven explicitly by the app or the APNs payload (`"badge": 4`) rather than automatically counting active shade cards. Long-pressing an iOS icon shows only Quick Actions and system actions (`Edit Home Screen`, `Require Face ID`, `Remove App`)—never notification text (see [Chapter 3](./system-entry-points-and-linking.md) for the iOS long-press menu).

![iOS home screen showing red numeric notification badges on Messages and Reminders alongside iOS Notifications settings](./_assets/ios-app-icon-badge-numbers.jpg)

---

## 3. Two-Level Expansion: Grouping, Bundling & Card Collapse

Users often notice a single Gmail card with a chevron that expands into three messages, each with its own chevron revealing full text and buttons. This is **Two-Level Expansion**:

![Android Gmail notification group transitioning from a collapsed summary card with a +1 counter to an expanded stack of three individual email cards](./_assets/android-grouped-notifications.jpg)

1. **Level 1 — Grouping / Bundling:**
   * **Android:** Developers assign related alerts a shared key via `setGroup("KEY")` paired with a summary card (`setGroupSummary(true)`). Even if a developer never implements grouping, Android 7.0+ enforces **Auto-Bundling**: the moment any app posts **4 or more active notifications**, the OS automatically collapses them into a single expandable bundle to prevent shade clutter ([Android Developers — Notification Groups](https://developer.android.com/develop/ui/views/notifications/group)).
   * **iOS:** Developers group related conversations using `threadIdentifier`, while users can override grouping globally per app in Settings (`Automatic`, `By App`, or `Off`).
2. **Level 2 — Individual Card Expansion (Collapsed vs. Expanded):**
   * Every card renders a compact **Collapsed** summary (1–2 lines plus optional thumbnail) and expands via the chevron (or two-finger pull-down on Android / long-press on iOS) to expose full text, widescreen images, conversation history, or action buttons.

---

## 4. Standard Templates, Direct Reply & Rich Media

Android divides `NotificationCompat.Style` into **domain-agnostic templates** (open to any app) and **domain-locked templates** (restricted to specific use cases because they receive elevated OS placement).

### Domain-Agnostic Templates (Open for General Reuse)

* **Standard & `BigTextStyle`:** Expands short alerts into multi-paragraph text (ideal for email previews or long alert bodies).
* **`InboxStyle`:** Summarizes multiple short lines inside one card (typically used for group summary cards).
* **`BigPictureStyle` (Rich Media):** Displays a square `LargeIcon` thumbnail when collapsed and expands into a full-width 16:9 image—plus animated GIF/WebP support and `showBigPictureWhenCollapsed(true)` on Android 12+.

![Android BigPictureStyle notification showing collapsed thumbnail layout at the top and expanded full-width image with SHARE and DELETE buttons below](./_assets/android-bigpicture-collapsed-expanded.jpg)

* **iOS Rich Attachments (`UNNotificationAttachment`):** Processed before display via `UNNotificationServiceExtension`, iOS surpasses Android's standard card media by rendering high-resolution images, GIFs, audio clips, and **auto-playing silent MP4 video loops** (such as security-camera motion clips) directly inside the expanded notification.

### `MessagingStyle` + `RemoteInput` (Direct Reply & Smart Actions)

Both **Shade Direct Reply** and **Heads-Up Quick Reply** rely on the exact same mechanism introduced in Android 7.0: attaching a `RemoteInput` input field to a notification action inside `MessagingStyle`.

![Android Messages notification showing REPLY and ARCHIVE actions on the left expanding into an inline RemoteInput reply text field on the right](./_assets/android-direct-reply-remoteinput.jpg)

When the user taps **Reply** from either the notification shade or a floating Heads-Up banner, **the messaging app's UI never opens**. Android's `SystemUI` renders the inline text box itself and dispatches the submitted text in the background via a `PendingIntent` to a `BroadcastReceiver` or `Service`, which sends the message and updates the notification in place.

Since **Android 10**, Android's on-device `NotificationAssistantService` also injects **System-Generated Smart Actions** even when the developer wrote zero code for them—automatically surfacing buttons like **"Copy code"** on OTP texts, **"Open in Maps"** on street addresses, and contextual quick-reply chips. On **iOS**, inline typing works identically via `UNTextInputNotificationAction` when pulling down a banner or long-pressing a card.

---

## 5. Domain-Locked Templates: Calling (`CallStyle` vs. `CallKit`) & Media (`MediaStyle` vs. `Now Playing`)

When a notification style receives privileged OS chrome—such as top-of-shade pinning, status-bar call chips, or lock-screen media carousels—both Google and Apple lock that template strictly to its intended domain.

### Incoming & Ongoing Calls: Android `CallStyle` vs. iOS `CallKit`

On ==Android 12+=={android text}, `Notification.CallStyle` standardizes VoIP call alerts through three rigid factory constructors: `forIncomingCall()`, `forOngoingCall()`, and `forScreeningCall()`. It mandates a `Person` object, renders color-coded Answer/Decline/Hang-up pill buttons, requires either a `Full-Screen Intent` (incoming) or an active Foreground Service (ongoing), and automatically promotes active calls to a timed **status-bar Call Chip**.

![Android CallStyle notification showing incoming call heads-up with Decline, Screen call, and Answer pill buttons alongside an ongoing call card with a Hang up button](./_assets/android-callstyle-notification.png)

* **Can you repurpose `CallStyle` for urgent non-call alerts?** No. Both the Android SDK (which forces handset icons and answer/decline semantics) and Google Play policy (`FOREGROUND_SERVICE_PHONE_CALL` / `USE_FULL_SCREEN_INTENT`) prohibit using it outside genuine VoIP calls.
* **Pre-Android 12 compatibility:** Calling `android.app.Notification.CallStyle` directly on Android 10–11 crashes the app. Using `NotificationCompat.CallStyle` (AndroidX) automatically renders native `CallStyle` on Android 12+ and gracefully falls back to a compatible styled notification on older devices without crashing.

On ==iOS=={ios text}, calls are **not notifications at all**. Since iOS 10, Apple isolates VoIP calling inside the **`CallKit`** framework paired with **`PushKit` (VoIP Push)**. Whether a call originates from Apple's built-in Phone app, WhatsApp, or your own VoIP client, iOS renders the exact same native full-screen lock-screen ringer, logs the call into iOS Recents, and integrates with CarPlay and Bluetooth headsets.

![Diagram of Apple CallKit framework unifying the native incoming call interface across the iOS Phone app, WhatsApp, and third-party VoIP apps](./_assets/ios-callkit-incoming-call.jpg)

> **Hard Runtime Enforcement on iOS 13+:** Every `PushKit` VoIP push **must** immediately invoke `CXProvider.reportNewIncomingCall`. If an app receives a VoIP push without presenting a CallKit screen, iOS **intentionally terminates (crashes) the app** and eventually revokes its VoIP push delivery altogether ([Apple Developer — PushKit](https://developer.apple.com/documentation/pushkit/responding-to-voip-notifications-from-pushkit)).

### Media Playback: Android 13+ Fixed 5-Slot `MediaStyle` vs. iOS `Now Playing`

Users frequently count six or seven tappable controls on Spotify's lock-screen player and wonder how apps exceed the 5-button media ceiling—or whether an ellipsis (`...`) button opens a custom dropdown menu. The answer lies in splitting **OS-owned chrome** from **app-controlled slots**.

![Android 13 Quick Settings media player showing Spotify playback with the OS-owned This phone output switcher, wavy seek bar, and five fixed app action slots](./_assets/android-13-media-player-slots.jpg)

On **==Android 13+=={android text}**, Google stopped letting apps arbitrarily stack buttons via `addAction()`. Instead, `SystemUI` constructs the media card automatically from `MediaSession` `PlaybackState` using **exactly 5 fixed app slots**—while the OS independently draws the **`This phone` Output Switcher**, the **wavy seek bar**, and the tappable **album-art backdrop** (none of which count against the 5-button cap):

1. **Slot 1 (Primary square button):** Play / Pause (mandatory).
2. **Slot 2 (Left of seek bar):** Previous track (or custom fallback if disabled).
3. **Slot 3 (Right of seek bar):** Next track (or custom fallback if disabled).
4. **Slot 4:** `Custom Action 1` (e.g., Shuffle in Spotify).
5. **Slot 5:** `Custom Action 2` (e.g., Like/Heart in Spotify). Any 3rd or 4th custom action is ignored on the phone shade.

On **==iOS=={ios text}**, media playback is completely decoupled from `UNUserNotificationCenter` and lives inside the **`MediaPlayer`** framework: the app sends metadata to `MPNowPlayingInfoCenter` and enables standard commands in `MPRemoteCommandCenter`. iOS itself renders the **Now Playing** lock-screen and Control Center card—including the **AirPlay** output button (an OS control, not an app slot) and adaptive buttons (e.g., switching Prev/Next to ±15s skip buttons for podcasts).

![iOS lock screen displaying the system-managed Now Playing media widget highlighted with playback controls, progress scrubber, Favorite star, and AirPlay output icon](./_assets/ios-now-playing-lock-screen.jpg)

* **The `...` Ellipsis Myth:** Neither Android `SystemUI` nor the iOS lock screen allows an app to open a free-form custom popup menu from a media card. If an Android app places a `...` icon in a custom slot, tapping it either opens the app itself or cycles an inline toggle (like playback speed `1x → 1.5x → 2x`). The only true `...` overflow menus are OS-generated: **Android Auto** adds an overflow button for extra `PlaybackState` custom actions, and **iOS** groups multiple enabled standard rating commands (`likeCommand`, `dislikeCommand`, `bookmarkCommand`) under one OS-controlled button.

---

## 6. Action Button Limits, iOS Priority Ordering & Custom Layouts

### Action Button Ceilings & Deterministic Ordering

* **Android:** Standard notifications support up to **3 action buttons** (`addAction()`), displayed in insertion order; legacy Android 12 and older `MediaStyle` allowed up to 5 expanded (3 compact via `setShowActionsInCompactView`).
* **iOS:** Developers register an ordered `actions` array of up to **4 buttons** inside `UNNotificationCategory`. **iOS never picks buttons randomly**: in compact surfaces (like banners or Apple Watch), iOS strictly displays **`actions[0]` and `actions[1]`**, revealing the rest on long-press ([Apple Developer — Actionable Notifications](https://developer.apple.com/documentation/usernotifications/declaring-your-actionable-notification-types)). Note that swiping horizontally on modern iOS cards reveals *system* actions (`Options` to mute, and `Clear`), whereas *app* actions appear on long-press or banner pull-down.

```swift
// iOS prioritizes buttons strictly by array order: actions[0] and actions[1] appear in compact spaces
let reply  = UNTextInputNotificationAction(identifier: "REPLY", title: "Reply", options: [])
let read   = UNNotificationAction(identifier: "READ", title: "Mark as Read", options: [])
let snooze = UNNotificationAction(identifier: "SNOOZE", title: "Snooze", options: [])
let delete = UNNotificationAction(identifier: "DELETE", title: "Delete", options: [.destructive, .authenticationRequired])

let category = UNNotificationCategory(
    identifier: "CHAT_MSG",
    actions: [reply, read, snooze, delete],
    intentIdentifiers: [],
    options: []
)
```

![iOS lock screen notification swiped sideways revealing system-level Options and Clear actions with mute duration popover](./_assets/ios-notification-swipe-actions.jpg)

### Custom UI Cages (`RemoteViews` vs. `UNNotificationContentExtension`) & Background Colorization

Because notifications render inside privileged OS processes (`SystemUI` / `SpringBoard`), arbitrary UI code could crash the entire phone. Both platforms enforce strict visual cages:

| Customization Dimension | ==Android=={android text} | ==iOS=={ios text} |
| :--- | :--- | :--- |
| **Custom Layout Mechanism** | `DecoratedCustomViewStyle` + `RemoteViews` (`TextView`, `ImageView`, `Button`, `ProgressBar`, `Chronometer`, `ViewFlipper`) | **None when collapsed/banner.** On long-press, an isolated **`UNNotificationContentExtension`** (`UIViewController`) can render interactive maps, charts, or carousels. |
| **Prohibited Components** | No `EditText` (must use `RemoteInput`), no `RecyclerView`/scrolling lists, no `WebView` or `VideoView` | No free-form keyboard outside official reply input; strict extension memory ceiling (~24–50 MB) |
| **Frame & Height Rules** | Android 12+ bans fully raw custom views—all custom layouts sit inside the official OS header/chevron chrome; capped at **64dp collapsed / 252dp expanded** | System controls collapsed banner appearance completely |
| **Full-Card Background Colorization** | **`setColorized(true)`** works **only when bound to an active Foreground Service** with a standard template; silently ignored on regular `notify()` calls | **Prohibited** on standard notifications (frosted glass light/dark theme only); custom colors allowed only inside Live Activities or Content Extensions |

```kotlin
val notification = NotificationCompat.Builder(this, CHANNEL_ID)
    .setSmallIcon(R.drawable.ic_status)
    .setContentTitle("Active Monitor Running")
    .setColor(Color.parseColor("#1B5E20"))
    .setColorized(true)
    .setOngoing(true)
    .build()

// Silently ignores setColorized(true) — even in a sideloaded APK:
notificationManager.notify(1, notification)

// Renders full green background because it is bound to an active Foreground Service:
startForeground(1, notification)
```

---

## 7. Overlooked Notification Engine Superpowers

Beyond visual styles, five underappreciated OS capabilities separate polished production apps from noisy amateur implementations:

1. **Zero-Battery Live Chronometers (`setUsesChronometer` / `timerInterval`):** Timers, calls, and voice recorders count every second (`00:01 → 00:02`) without waking your app. You pass a single start/end timestamp once (`setUsesChronometer(true)` on Android, `Text(timerInterval:)` in iOS Live Activities), and the OS ticks the display locally at zero app CPU cost.
2. **In-Place Updates Without Spam (`Same ID` / `collapse_key` / `apns-collapse-id`):** Live sports scores and stock tickers replace the previous alert instead of flooding the shade by reusing the same local Notification ID or push collapse key—paired with `setOnlyAlertOnce(true)` on Android so only the first arrival rings or wakes the screen.
3. **Lock-Screen Privacy Redaction (`VISIBILITY_*`):** Android lets every notification choose `VISIBILITY_PUBLIC` (show full text), `VISIBILITY_PRIVATE` (hide body and display a redacted public placeholder like *"New message"* until unlocked), or `VISIBILITY_SECRET` (omit entirely on lock screen). Android 15 further redacts OTP codes from untrusted notification listeners (detailed in [Chapter 5](./otp-security-and-version-compatibility.md)).
4. **Notification Snoozing & 24-Hour History (Android Only):** Android lets users half-swipe any card to snooze it for 15 minutes to 2 hours, and Android 11+ ships an opt-in **Notification History** log preserving dismissed alerts for 24 hours. **iOS provides no system history for dismissed notifications.**

![Three-step Android Settings flow navigating from Settings to Notifications and toggling Use notification history to reveal recently dismissed WhatsApp alerts](./_assets/android-notification-history-settings.jpg)

5. **Cross-Device Dismiss Sync & Wearable/Car Extenders:** Reading a WhatsApp or Gmail message on desktop clears the phone notification within seconds via a silent push invoking `cancel(notificationId)`. Developers can also attach `WearableExtender` or `CarAppExtender` metadata so Android Auto / CarPlay reads messages aloud and Wear OS / Apple Watch renders wrist-optimized actions.

---

## 8. Lock-Screen Wake Controls, Sensory Alerts & Edge Lighting

Developers **can** control whether a notification arrives silently or requests a screen wake—but forcing a locked display awake against user settings is tightly locked down on both platforms.

### iOS: Four Interruption Levels (`iOS 15+`)

Third-party iOS apps have no `wakeScreen()` API. Instead, the developer tags each alert with an **Interruption Level**, and iOS decides whether to illuminate the display (automatically staying dark if the phone is face-down, in a pocket, or paired with an unlocked Apple Watch):

* **`Passive`:** Delivers silently into Notification Center **without lighting the screen or playing sound** (ideal for non-urgent weather or score updates).
* **`Active`:** Standard behavior—illuminates the lock screen unless Focus Mode or Scheduled Summary holds it.
* **`Time-Sensitive`:** Breaks through Focus Mode and Scheduled Summary (e.g., ride arrival, security login alert) and wakes the display.
* **`Critical Alerts`:** Breaks through both Focus Mode **and the physical silent switch** at full volume—strictly locked behind written Apple entitlement approval (medical monitors, fire/home security, severe weather).
* *(Live Activity updates refresh silently by default unless the server attaches an explicit `alert` object).*

### Android: Channels, User Wake Toggles, AOD & Edge Lighting

On Android, waking the lock screen depends on the intersection of **Channel Importance** and the user's **Wake screen for notifications** toggle (plus OEM skins offering **Always-On Display** or colored **Edge Lighting** instead of lighting the full panel):

![Three dark Android phones demonstrating Always-On Display clock and colored Edge Lighting notification effects](./_assets/android-aod-edge-lighting.jpg)

* **`IMPORTANCE_HIGH` / `IMPORTANCE_DEFAULT`:** Requests a screen wake (subject to the user's lock-screen wake toggle) or triggers AOD / Edge Lighting.
* **`IMPORTANCE_LOW` / `IMPORTANCE_MIN`:** **Never wakes the screen**—sits silently in the shade.
* **Forcing a Locked Screen Awake:** Officially permitted only via `Full-Screen Intent` + `setTurnScreenOn(true)` + `setShowWhenLocked(true)` (restricted to calls and alarms on Android 14+ and Google Play). Legacy `PowerManager.WakeLock` flags (`SCREEN_BRIGHT_WAKE_LOCK | ACQUIRE_CAUSES_WAKEUP`) are deprecated and unreliable in production store builds.

| Lock-Screen Wake Scenario | ==Android=={android text} | ==iOS=={ios text} |
| :--- | :--- | :--- |
| **Important normal alert** | Wakes display **only if** user enabled "Wake screen" (otherwise plays sound/AOD/Edge Lighting) | Wakes display **by default** (suppressed if face-down, Focus active, or Apple Watch worn) |
| **Quiet alert (never wakes screen)** | Channel `IMPORTANCE_LOW` / `MIN` or `setOnlyAlertOnce(true)` updates | `Passive` interruption level (iOS 15+) or `Scheduled Summary` |
| **Silent background sync** | Data-only FCM — screen stays off | Silent Push (`content-available: 1`) — screen stays off |
| **Force display awake regardless of settings** | `Full-Screen Intent` + `setTurnScreenOn` (calls/alarms on Play; manual toggle on sideloaded APK) | **Blocked for third parties** (only `CallKit` for real calls, or Apple's first-party Apple Maps) |

---

## Frequently Asked Questions

### Why does Android show 6 or 7 controls on Spotify's media card if the documented limit is 5?
Only **5 slots** belong to the app (`Play/Pause`, `Previous`, `Next`, plus at most **2 custom actions** on Android 13+). The `This phone` output switcher pill, the wavy seek bar, and the album-art tap target are drawn and owned directly by Android's `SystemUI`, so they do not count against the app's 5-action ceiling.

### Can an app programmatically raise an Android Notification Channel's sound or importance after creating it?
No. Once a `NotificationChannel` is registered on Android 8+, the user permanently owns its importance, sound, and vibration settings. Calling `createNotificationChannel()` again with a higher importance is silently ignored by the OS; apps can only lower importance or direct the user to the OS channel settings screen.

---

## Sources & Primary References

- [About Notifications — Android Developers](https://developer.android.com/develop/ui/compose/notifications)
- [Create a Group of Notifications — Android Developers](https://developer.android.com/develop/ui/views/notifications/group)
- [Create a Call-Style Notification (`CallStyle`) — Android Developers](https://developer.android.com/develop/ui/compose/notifications/call-style)
- [CellBroadcast Module — AOSP](https://source.android.com/docs/core/ota/modular-system/cellbroadcast)
- [Declaring Your Actionable Notification Types — Apple Developer Documentation](https://developer.apple.com/documentation/usernotifications/declaring-your-actionable-notification-types)
- [`UNNotificationServiceExtension` — Apple Developer Documentation](https://developer.apple.com/documentation/usernotifications/unnotificationserviceextension)
- [CallKit Framework — Apple Developer Documentation](https://developer.apple.com/documentation/callkit)
- [Responding to VoIP Notifications from PushKit — Apple Developer Documentation](https://developer.apple.com/documentation/pushkit/responding-to-voip-notifications-from-pushkit)
- [`MPNowPlayingInfoCenter` — Apple Developer Documentation](https://developer.apple.com/documentation/mediaplayer/mpnowplayinginfocenter)
- [`MPRemoteCommandCenter` — Apple Developer Documentation](https://developer.apple.com/documentation/mediaplayer/mpremotecommandcenter)
