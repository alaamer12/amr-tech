---
title: "Host-vs-Guest Mechanics: Packaging, Bootstrap, Shutdown, OS Identity & Background Execution"
description: "Under the hood of mobile Brownfield binaries: APK/IPA packaging, ART vs. iOS runtime counts, explicit Guest bootstrap, in-process vs. OS background execution, three-tier shutdown, and Host ownership of Splash Screens, App Icons, and permissions."
date: 2026-12-18
category: "Software Architecture"
tags: ["brownfield", "host-guest", "android-art", "react-native", "flutter", "lifecycle", "splash-screen"]
thumbnail: ./_assets/cover-host-guest.jpg
order: 1
lang: en
---

Before a single pixel renders from an embedded React Native, Flutter, or Ionic screen, the operating system must package, boot, authorize, and eventually tear down the secondary runtime inside a host app it treats as one single process.

This chapter maps the complete operational contract between the **Host** and the **Guest**: what sits inside the compiled binary, how the Host wakes and invokes the Guest, why React Native is actually two runtimes on Android, what "background execution" really means for a Guest, how deeply a Guest can be shut down, and why OS identity (Splash Screens, App Icons, Permissions, Deep Links) belongs exclusively to the Host.

> **Key Takeaways**
> - **A Brownfield APK is one ZIP containing three merged layers:** Native bytecode (`classes.dex`), compiled C/C++ runtime engines (`lib/*.so` such as Hermes or `libflutter.so`), and Guest payload bundles (`assets/index.android.bundle` or `flutter_assets`).
> - **Android React Native runs two distinct VMs before you even add a WebView:** `ART` executes Java/Kotlin UI and native modules while `Hermes` executes your JavaScript logic—yet React Native's Java/Kotlin native modules share the exact same `ART` heap as your Host app with zero cross-runtime bridge between them.
> - **The Host explicitly controls Bootstrap:** Guests stay completely dormant until Host code boots them—choosing between eager **Pre-warming** (`Application.onCreate`), **Lazy Loading** on button tap, or first-View attach.
> - **Guest shutdown happens across three depth levels:** Unmounting UI (instant, keeps engine warm), destroying the Guest runtime (possible for Flutter/WebView/Hermes, practically impossible for `.NET CLR`), and full OS process death (required to clear `.so` mappings and allocator fragmentation).
> - **The Host is the app's sole legal identity to the OS:** Guests cannot directly alter static OS Splash Screens, swap launcher icons, or claim manifest permissions; libraries that appear to do so from Guest code actually inject native Host code at build time and call it across the bridge at runtime.

---

## 1. Packaging: What Actually Lives Inside a Brownfield Binary

Because every mobile framework on Android ultimately compiles down to the same OS primitives (`ART`, `JNI`, `android.view.View`, and native `.so` libraries) and on iOS to native Mach-O binaries and `UIView`/`UIViewController`, integrating a Guest runtime means packaging it as a standard library—an **`.aar`** on Android or an **`XCFramework`** on iOS—and linking it into the Host build.

Inside a typical **Android Host + React Native Guest APK**, Gradle merges three distinct layers into one archive:

1. **Host & Glue Bytecode (`classes.dex`):** Your existing Java/Kotlin app plus the `react-android` Java/Kotlin glue classes (`ReactHost`, `ViewManagers`, `TurboModules`).
2. **Compiled Native Engines (`lib/arm64-v8a/*.so`):** The C++ engine powering the Guest—for example, `libhermes.so` and React Native's Fabric/JSI core, or `libflutter.so` and `libapp.so` for Flutter.
3. **Guest Application Assets (`assets/`):** Your compiled JavaScript bytecode bundle (`assets/index.android.bundle`), Flutter AOT assets, or Ionic web assets (`public/`).

![Official Flutter Architectural Overview diagram showing Design languages and Framework in Dart layered over the C/C++ Engine and Platform-specific Embedder](./_assets/flutter-architectural-layers.webp)

Notice how Flutter's official layered architecture above illustrates the exact Brownfield seam: the **Platform-specific Embedder** (bottom layer) is the integration surface your Android `Activity` or iOS `UIViewController` plugs into, isolating the **C/C++ Engine** and **Dart Framework** behind a clean native host boundary ([Flutter Architectural Overview](https://docs.flutter.dev/resources/architectural-overview)).

---

## 2. The React Native Runtime Count Nuance (Android vs. iOS) & Native Module Paths

A common misconception is that React Native "compiles JavaScript down to Kotlin or Swift," leaving only one runtime. In reality, React Native maps **UI views** (`<View>` → `android.view.View` / `UIView`) and **OS API calls**, while your application logic, state, and closures remain JavaScript executing continuously inside **Hermes**.

That creates a subtle architectural asymmetry between Android and iOS:

* **On ==Android=={android text}:** A standard React Native app runs **two managed runtimes side by side**—**`ART`** (with its own heap and garbage collector for Kotlin/Java views and modules) and **`Hermes`** (with its own JS heap and garbage collector).
* **On ==iOS=={ios text}:** Swift and Objective-C compile ahead-of-time to native ARM64 machine code with Reference Counting (ARC) and no virtual machine—so a React Native iOS app runs **native compiled code + one VM (`Hermes`)**.

### Zero-Bridge Sharing Between Host Kotlin and React Native Native Modules

When you embed React Native inside an existing Kotlin/Java Android app, developers often worry that React Native's native Java/Kotlin modules sit behind a "third runtime." They do not. Both your Host Kotlin code and React Native's Java/Kotlin TurboModules live inside the **exact same `ART` process and heap**:

| Communication Path Inside Android Brownfield RN | Underlying Mechanism | Overhead & Notes |
| :--- | :--- | :--- |
| **Host Kotlin/Java ↔ RN Java/Kotlin TurboModule** | Direct in-process JVM/ART method call | **Zero bridge overhead**—same heap, same classloader (if packaged cleanly without duplicate `.aar` dependency conflicts). |
| **Host Kotlin/Java ↔ RN C++ Core (JSI/Fabric)** | `JNI` call | Standard native boundary; fast when batched. |
| **RN JavaScript (Hermes) ↔ Host Kotlin/Java** | `JS (Hermes) → JSI (C++) → JNI → Host Kotlin/Java` | Crosses the managed runtime seam; keep calls coarse-grained rather than chatty per-frame loops. |

---

## 3. Explicit Bootstrap, Calling Into the Guest & Background Execution

Neither the compiler nor the operating system boots a Guest runtime automatically. Until your Host code explicitly initializes it, the Guest is inert binary bytes sitting on disk—meaning **adding a Guest imposes zero cold-start penalty** if you choose Lazy Loading.

```mermaid
flowchart LR
    Launch["App Cold Start (Host ART / Swift)"] --> Strategy{"Host Bootstrap Strategy"}
    Strategy -->|"Pre-warm (Application.onCreate)"| Eager["Boot Guest Engine Immediately<br/>(Instant Guest open; pays startup RAM/CPU)"]
    Strategy -->|"Lazy Load (On Feature Tap)"| Lazy["Zero Cold-Start Tax<br/>(Pays ~150-500ms first-open init)"]
    Strategy -->|"On View Attach"| ViewInit["Initialize when ReactRootView /<br/>FlutterView mounts"]
    Eager --> Active["Guest Active & Callable by Host"]
    Lazy --> Active
    ViewInit --> Active
```

Once booted, the Host can invoke Guest functions directly—via `MethodChannel.invokeMethod()` in Flutter, emitting JSI/DeviceEventEmitter events or calling registered JS functions in React Native, or `evaluateJavascript()` in a WebView—while retaining 100% control over when the Guest enters or leaves memory.

### In-Process Workers vs. OS-Managed Background Execution

Developers often confuse two completely different meanings of "background work" in Brownfield apps:

| Background Category | When It Runs | Who Can Run It? | What Happens When the User Leaves the App? |
| :--- | :--- | :--- | :--- |
| **In-Process Async / Worker** (`async/await`, Dart `Isolates`, JS timers, Coroutines) | While the app is foregrounded, off the UI thread | **Both Host and Guest** | **Frozen or killed within seconds** once the user backgrounds the app and the OS reclaims CPU. |
| **OS-Managed Background Task** (`WorkManager`, Android Foreground Services, `BGTaskScheduler`, FCM/APNs wakeups) | While the app is minimized or terminated | **Host directly** (Guest only if Host explicitly wakes a headless Guest engine like Flutter's headless isolate or RN Headless JS) | Managed by OS power policy. Waking a heavy Guest VM just to run a 2-second sync wastes RAM and risks OOM kills—production teams keep OS background workers strictly in **native Host code**. |

---

## 4. The Three-Level Guest Shutdown Model

Can the Host shut down the Guest at any time and continue running pure native? **Yes—but teardown happens across three distinct depths**, and not every runtime supports Level 2 cleanly:

| Shutdown Level | What Gets Destroyed | Memory Reclaimed | Practical Runtime Support |
| :--- | :--- | :--- | :--- |
| **Level 1: Unmount Guest UI** | Removes `FlutterView`, `ReactRootView`, or `WebView` from the Host screen | Destroys component tree & screen GPU textures; keeps Guest engine **warm** for instant re-entry | **All frameworks** (instant, safe) |
| **Level 2: Runtime Shutdown** | Calls `FlutterEngine.destroy()`, `ReactHost.destroy()`, or `WebView.destroy()` | Frees Guest heap, stops Guest threads/event loops, and releases most VM memory | **Flutter, React Native (Hermes), WebView** support clean teardown; **`.NET CLR` (MAUI)** and **Go runtimes** stay resident once initialized until process exit |
| **Level 3: Complete Footprint Removal** | Kills the entire OS Process | Reclaims loaded `.so` text/data mappings, native allocator arenas (`jemalloc`/`scudo`), and static globals | Only possible without killing the Host if the Guest was isolated in a **separate Android OS Process** (`android:process=":guest"`), as detailed in [Chapter 4](./native-engines-memory-ceilings-and-process-isolation.md). |

---

## 5. OS Identity Ownership: Splash Screens, App Icons & Permissions

To Android and iOS, **the Host is the application's sole identity card**. Every system-level declaration lives inside the Host's `AndroidManifest.xml` / `res/` or `Info.plist` / `Assets.xcassets`.

### Two-Stage Splash Screen Ownership

1. **Stage 1 — Static OS Splash Screen:** Displayed immediately by Android 12+ (`SplashScreen API` / `themes.xml`) or iOS (`LaunchScreen.storyboard`) **before a single line of Host or Guest code executes**. The Guest cannot alter its design at runtime because the Guest runtime does not exist in RAM yet.
2. **Stage 2 — Dismissal Handoff & In-App Animated Splash:** The Host can hold the OS splash (`setKeepOnScreenCondition`) until the Guest finishes initializing and fires a bridge signal (`SplashBridge.hide()`). Once mounted, the Guest is free to render its own animated *in-app* loading component—which the OS treats purely as ordinary screen UI.

### Dynamic App Icons, Permissions & Why Guest Plugins Seem to Control Them

Guests cannot download an image from the internet and set it as the launcher icon, nor can they request OS permissions unilaterally. When libraries like `react-native-change-icon`, `flutter_native_splash`, or Capacitor plugins appear to let Guest code control OS identity, they actually work in two steps: **patching the Host's native build files at compile time** (`activity-alias` entries in `AndroidManifest.xml`, `CFBundleAlternateIcons` in `Info.plist`) and **shipping native Host Kotlin/Swift glue** that executes `PackageManager.setComponentEnabledSetting()` or `UIApplication.shared.setAlternateIconName()` when the Guest sends a bridge request.

| OS-Level App Capability | Direct Guest Control? | How Brownfield Production Apps Handle It |
| :--- | :--- | :--- |
| **Static OS Splash, Base App Icon, App Name** | **No — impossible at runtime** | Baked into Host build artifacts exclusively. |
| **In-App Animated Splash Screen** | **Yes — directly** | Standard UI component inside the Guest viewport. |
| **Hiding OS Splash / Switching Pre-Bundled Alternate Icon** | **Indirectly (via Host bridge)** | Guest sends an intent (`HostAPI.setAppIcon("dark")`); Host validates and executes *(note: Android `activity-alias` swaps can restart the app process, requiring Host state coordination)*. |
| **OS Permissions (Camera, Location, Notifications)** | **Indirectly (via Host)** | Must be declared in Host Manifest / `Info.plist`; Host owns permission dialogs and delegates granted capabilities down. |
| **Deep Links, Push Taps, Status Bar & Orientation** | **Host receives & arbitrates** | Host intercepts incoming URLs/notifications and routes to Guest; Status Bar / orientation changes must be restored by Host on Guest exit so Host screens never stay corrupted. |

---

## Sources & Primary References

- [Flutter Architectural Overview — Flutter Documentation](https://docs.flutter.dev/resources/architectural-overview)
- [Building an Integrated React Native Brownfield App — Software Mansion](https://swmansion.com/blog/building-an-integrated-react-native-brownfield-app-using-expo-step-by-step-android-guide-ee341c0fd982/)
- [React Native Brownfield Integration Guide — Kanopy Labs](https://kanopylabs.com/blog/react-native-brownfield-integration-guide)
- [Android Splash Screens API — Android Developers](https://developer.android.com/develop/ui/views/launch/splash-screen)
