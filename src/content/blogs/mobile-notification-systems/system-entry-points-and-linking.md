---
title: "OS Shell Entry Points: App Shortcuts, System Settings Slots, Quick Tiles, Widgets & Deep Linking"
description: "How mobile apps extend into the OS shell outside notifications: Static, Dynamic, and Pinned App Shortcuts vs. iOS Quick Actions, System Settings slots and Settings.bundle, Quick Settings Tiles vs. ControlWidget, Widgets, and verified Deep Linking."
date: 2026-12-18
category: "Software Architecture"
tags: ["app-shortcuts", "widgets", "widgetkit", "deep-linking", "universal-links", "quick-settings", "android", "ios"]
thumbnail: ./_assets/cover-entry-points.jpg
order: 3
lang: en
---

Well-integrated mobile applications feel native not only when they send notifications, but when they plug cleanly into the **OS shell**—home-screen long-press menus, Quick Settings / Control Center toggles, system Settings pages, home-screen widgets, and verified URL routing.

Every one of these surfaces is strictly permissioned by ==Android=={android text} and ==iOS=={ios text}. This chapter documents which shell entry points are open to third-party developers, which system Settings areas are permanently off-limits, and how to route notification taps directly to target screens without hitting Android's ban on Notification Trampolines.

> **Key Takeaways**
> - **Home-screen shortcut menus never auto-generate:** Apps like WhatsApp, Telegram, and YouTube populate long-press actions explicitly via XML/code (`Static`, `Dynamic`, and `Pinned` shortcuts on Android; `UIApplicationShortcutItem` on iOS, both practically capped at **4 visible items**).
> - **Third-party apps cannot inject arbitrary rows into System Settings:** Android's `IA_SETTINGS` injection requires OEM/system signing. Instead, both OSes expose **Designated System Slots** (VPN, Keyboard, Accessibility, Call Blocking) plus iOS's **`Settings.bundle`** for native app-scoped toggles.
> - **Quick Settings and Control Center are open to everyone:** Android `TileService` (Android 7+) and iOS **`ControlWidget`** (iOS 18+) let standard apps place first-class hardware-style controls in the system shade and lock screen.
> - **Widgets are snapshot timelines, not live apps:** Android Glance/AppWidgets enforce a **30-minute minimum** auto-update floor, while iOS `WidgetKit` pre-computes static `TimelineProvider` snapshots under a ~40–70 refresh/day budget.
> - **Avoid Notification Trampolines and use verified links:** Android 12+ silently blocks notification taps that route through intermediate `BroadcastReceiver`/`Service` trampolines—wire `PendingIntent` directly to an `Activity` or verified App Link / Universal Link.

---

## 1. App Shortcuts vs. iOS Home Screen Quick Actions

When you long-press a brand-new custom app on Android, the launcher displays only the OS **system toolbox** (*App Info*, *Uninstall*, *Widgets*). Apps like WhatsApp, Telegram, and YouTube show rich extra menus (*Camera*, *New Chat*, *Frequent Groups*, *Shorts*, *Search*) because their developers explicitly declare **App Shortcuts** (Android 7.1+) or **Home Screen Quick Actions** (iOS 9+).

![iOS home screen showing a long-press Quick Actions context menu on an app icon containing one app action alongside Edit Home Screen, Require Face ID, and Remove App](./_assets/ios-long-press-quick-actions.jpg)

### Android's Three Shortcut Types

1. **Static Shortcuts (`res/xml/shortcuts.xml`):** Fixed, version-bound actions declared once in XML and linked via `<meta-data android:name="android.app.shortcuts" />` inside the launcher `Activity` (e.g., WhatsApp *Camera*, Telegram *New Chat*, YouTube *Search*).
2. **Dynamic Shortcuts (`ShortcutManagerCompat.pushDynamicShortcut`):** Published and updated programmatically at runtime based on user behavior—allowing WhatsApp and Telegram to surface your most frequent contacts and groups.
   * *Architectural link to [Chapter 2](./live-surfaces-windows-and-overlays.md):* Marking a dynamic shortcut with `setLongLived(true)` is the exact prerequisite that surfaces that contact in Android's **Direct Share** sheet and unlocks **`Bubbles API`** promotion.
3. **Pinned Shortcuts (`requestPinShortcut` — Android 8.0+):** Users can drag any shortcut out of the long-press menu onto the home screen as an independent icon, or the app can prompt the user to pin one directly.

```xml
<!-- res/xml/shortcuts.xml — Static App Shortcut definition -->
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
    <shortcut
        android:shortcutId="new_task"
        android:enabled="true"
        android:icon="@drawable/ic_add"
        android:shortcutShortLabel="@string/shortcut_new_task">
        <intent
            android:action="android.intent.action.VIEW"
            android:targetPackage="com.example.app"
            android:targetClass="com.example.app.NewTaskActivity" />
    </shortcut>
</shortcuts>
```

```kotlin
// Publishing a Dynamic Shortcut safely across Android versions via AndroidX
val shortcut = ShortcutInfoCompat.Builder(context, "chat_123")
    .setShortLabel("Alex")
    .setLongLived(true) // Enables Direct Share and Bubbles API eligibility
    .setIcon(IconCompat.createWithBitmap(userAvatarBitmap))
    .setIntent(
        Intent(context, ChatActivity::class.java).apply {
            action = Intent.ACTION_VIEW
            putExtra("chat_id", "123")
        }
    )
    .build()

ShortcutManagerCompat.pushDynamicShortcut(context, shortcut)
```

| Shortcut Capability | ==Android (`App Shortcuts`)=={android text} | ==iOS (`Home Screen Quick Actions`)=={ios text} |
| :--- | :--- | :--- |
| **Supported types** | `Static` + `Dynamic` + `Pinned` | `Static` (`Info.plist`) + `Dynamic` (`UIApplication.shared.shortcutItems`) |
| **Visible menu cap** | **4 shortcuts** in most launchers (`pushDynamicShortcut` may store more for Direct Share/Assistant; launcher shows top 4 by `rank`) | **4 shortcuts hard cap** (Static items take slots first; Dynamic fills remainder up to 4) |
| **Drag onto home screen as standalone icon** | **Yes** (`Pinned Shortcuts`) | **No** |
| **Co-displays live notification preview** | **Yes** (shortcuts + active notifications stack together) | **No** (shortcuts + OS app actions only) |
| **Background update limits** | `setDynamicShortcuts` rate-limited in background; prefer `pushDynamicShortcut` | Dynamic shortcut updates allowed only while app is in the foreground |

---

## 2. System Settings Integration: Why Arbitrary Injection Is Blocked & Where Apps *Can* Appear

Third-party apps **cannot** insert new rows into the main System Settings list or into unrelated OS menus (such as iOS *Audio/Visual* or Android *Display*). On Android, seeing standalone sections like *Google* or *Digital Wellbeing* inside Settings relies on **`com.android.settings.action.IA_SETTINGS` (Settings Injection)**—a platform-signature lock restricted strictly to `/system/priv-app` and OEM-signed packages. Any unsigned third-party app attempting `IA_SETTINGS` is silently ignored.

Instead, both operating systems expose **Designated System Slots** that automatically list your app when you declare the matching system service or extension:

### Designated Settings Slots on Android

* **Accessibility → Installed Apps:** Declaring an `AccessibilityService` with `android:settingsActivity` inserts your app and a direct link to its configuration screen.
* **Passwords & Accounts:** Registering an `AccountAuthenticator` (like WhatsApp or Telegram) or `AutofillService` surfaces your app under system Accounts/Autofill.
* **Specialized Service Pages:** Declaring `VpnService` (Network → VPN), `InputMethodService` (Keyboards), `PrintService` (Printing), or `DreamService` (Screen Saver) registers your app in the corresponding Settings subpage.
* **In-App Notification Settings Link:** Adding `<category android:name="android.intent.category.NOTIFICATION_PREFERENCES" />` to a settings `Activity` causes Android to render an **"Additional settings in the app"** row directly inside your app's system Notification Settings page.

### Designated Settings Slots & `Settings.bundle` on iOS

* **System Extension Pages:** Registering a `Call Directory Extension` places your toggle inside **Settings → Phone → Call Blocking & Identification** (used by caller-ID apps like Truecaller). Safari Web Extensions appear under **Settings → Safari → Extensions**, while VPN, Keyboards, and Credential Provider extensions register under their dedicated system menus.
* **Native Settings Controls via `Settings.bundle`:** Unlike Android's App Info screen (which exposes only OS permissions), iOS allows developers to bundle a **`Settings.bundle`** (`Root.plist`) inside their app. iOS reads that plist and renders native toggles, sliders, text inputs, and multi-value pickers directly inside **Settings → Apps → [Your App]** ([Apple Developer Archive — Settings Bundle](https://developer.apple.com/library/archive/documentation/Cocoa/Conceptual/UserDefaults/Preferences/Preferences.html)).

---

## 3. Quick Settings Tiles (`TileService`) vs. iOS 18 `ControlWidget`

The closest legal way to inject a first-class control directly into the OS system shade is through Quick Settings / Control Center extensions:

![Android Quick Settings panel illustrating a custom third-party VPN TileService toggling between active On and inactive Off states](./_assets/android-quick-settings-tile.png)

* **==Android `TileService`=={android text} (Android 7.0+):** Any app can publish a custom interactive tile that users place alongside Wi-Fi, Bluetooth, and Flashlight in the Quick Settings panel. Tapping executes quick toggle logic (`onClick()`); long-pressing automatically opens the app's registered settings `Activity` ([Android Developers — Quick Settings Tiles](https://developer.android.com/develop/ui/views/quicksettings-tiles)).
* **==iOS `ControlWidget`=={ios text} (iOS 18+):** Built on `WidgetKit` and `AppIntents`, `ControlWidget` allows third-party apps to add native buttons and toggles directly into **Control Center**, the **Lock Screen** corner slots, and the **Action Button** ([Apple Developer — ControlWidget](https://developer.apple.com/documentation/widgetkit/creating-controls-to-perform-actions-across-the-system)).

| System Integration Surface | ==Android (Third-Party App)=={android text} | ==iOS (Third-Party App)=={ios text} |
| :--- | :--- | :--- |
| **Inject row into main Settings or unrelated OS page** | **Blocked** (`IA_SETTINGS` requires OEM/system signature) | **Blocked** (Apple first-party only) |
| **Appear in specialized OS Settings pages** | **Yes** (VPN, Accessibility, Keyboard, Accounts, Print) | **Yes** (Call Blocking, Safari Extensions, VPN, Keyboard, Autofill) |
| **Custom app toggles rendered inside System Settings** | **No** (can only link out to an in-app settings Activity) | **Yes** via `Settings.bundle` (`Root.plist`) |
| **Custom toggle in Quick Settings / Control Center** | **Yes** (`TileService`, Android 7+) | **Yes** (`ControlWidget`, iOS 18+) |

---

## 4. Home-Screen & Lock-Screen Widgets: Glance vs. `WidgetKit`

Widgets are frequently mistaken for miniature always-running apps. Architecturally, **neither Android nor iOS lets a widget run continuous UI loops**—both render static snapshots pushed into the launcher process.

![Apple WidgetKit architectural flow connecting Widget body to Configuration, Timeline Provider generating entries, and Entry View rendering snapshots](./_assets/ios-widgetkit-architecture.jpg)

* **==iOS `WidgetKit`=={ios text} (iOS 14+; Interactive in iOS 17+):** A `TimelineProvider` pre-computes an array of timestamped entries (`Entry View`) and hands them to `SpringBoard`, then terminates. iOS strictly budgets refreshes to roughly **40–70 reloads per 24 hours** (typically every 15–60 minutes), enforces a **~30 MB memory ceiling**, and limits interactivity strictly to discrete `AppIntent` buttons and toggles (no scrolling lists or free-form text inputs). Server-triggered refreshes use `apns-push-type: widgets` ([Apple Developer — WidgetKit](https://developer.apple.com/documentation/widgetkit)).
* **==Android `AppWidgetProvider` / Jetpack Glance=={android text}:** Renders through the same `RemoteViews` serialization bridge as custom notifications (1 MB Binder transaction limit; bitmap memory capped near ~1.5× screen size; no continuous animations or `WebView`). Android enforces a hardcoded **30-minute minimum** on `updatePeriodMillis`—any smaller interval is automatically clamped up to 30 minutes by the OS ([Android Developers — GlanceAppWidget](https://developer.android.com/develop/ui/compose/glance/glance-app-widget)).

---

## 5. Deep Linking, Trampoline Bans & Deferred Deep Linking

Every notification tap, App Shortcut, and widget click ultimately routes the user to an internal screen. Getting that routing layer wrong silently breaks clicks on modern OS versions.

### 1. Never Use Notification Trampolines (Banned on Android 12+)

Historically, Android apps wired notification `PendingIntent`s to a `BroadcastReceiver` or `Service` that logged analytics and then called `startActivity()`. Starting in **Android 12 (API 31)**, Android blocks these **Notification Trampolines** to eliminate tap latency: clicking the notification does nothing and drops an error in Logcat. Always point notification `PendingIntent`s **directly at the destination `Activity`** (or a verified deep-link `Activity`).

### 2. Verified App Links vs. Universal Links vs. Deferred Deep Linking

Standard custom URL schemes (`myapp://order/42`) are vulnerable to hijacking by other installed apps and break if the app is not installed. Production systems use cryptographically verified HTTPS links:

* **==Android App Links=={android text}:** Host `/.well-known/assetlinks.json` containing your package name and SHA-256 signing certificate fingerprint so Android opens your app directly without a disambiguation dialog (Android 15 adds Dynamic App Links for server-updated path rules) ([Android Developers — App Links](https://developer.android.com/training/app-links/about)).
* **==iOS Universal Links=={ios text}:** Host `/.well-known/apple-app-site-association` (AASA) and enable the Associated Domains entitlement (`applinks:example.com`) so iOS routes HTTPS links straight into `NSUserActivity` ([Apple Developer — Universal Links](https://developer.apple.com/documentation/xcode/supporting-universal-links-in-your-app)).
* **Deferred Deep Linking (When the App Isn't Installed Yet):** Plain App Links and Universal Links lose context the moment an un-installed user is diverted to the Play Store or App Store. **Deferred Deep Linking** services (such as Branch or AppsFlyer, or Play Install Referrer on Android) preserve the link payload across the store install so the user still lands on the exact intended screen on first launch.

![Flowchart comparing standard Non-Branch Universal Links and App Links that lose deep-linking context after app store installation against Branch deferred deep links that preserve destination routing](./_assets/deferred-deep-linking-branch-vs-standard.png)

---

## Sources & Primary References

- [`ShortcutManager` API Reference — Android Developers](https://developer.android.com/reference/android/content/pm/ShortcutManager)
- [Create Custom Quick Settings Tiles (`TileService`) — Android Developers](https://developer.android.com/develop/ui/views/quicksettings-tiles)
- [Manage and Update `GlanceAppWidget` — Android Developers](https://developer.android.com/develop/ui/compose/glance/glance-app-widget)
- [About Android App Links — Android Developers](https://developer.android.com/training/app-links/about)
- [WidgetKit Framework — Apple Developer Documentation](https://developer.apple.com/documentation/widgetkit)
- [Updating Widgets with WidgetKit Push Notifications — Apple Developer Documentation](https://developer.apple.com/documentation/WidgetKit/Updating-widgets-with-widgetkit-push-notifications)
- [Creating Controls to Perform Actions Across the System (`ControlWidget`) — Apple Developer Documentation](https://developer.apple.com/documentation/widgetkit/creating-controls-to-perform-actions-across-the-system)
- [Supporting Universal Links in Your App — Apple Developer Documentation](https://developer.apple.com/documentation/xcode/supporting-universal-links-in-your-app)
- [Implementing an iOS Settings Bundle — Apple Developer Archive](https://developer.apple.com/library/archive/documentation/Cocoa/Conceptual/UserDefaults/Preferences/Preferences.html)
