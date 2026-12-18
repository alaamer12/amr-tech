---
title: "Native Engines (C++, Rust, Go), Android Memory Ceilings, Crash Isolation & Process Lifecycles"
description: "Deep systems guide to embedding C++, Rust, and Go inside Android/iOS apps: JNI vs. Android :sidecar services, Surgical C++ for Android-only apps, ART Heap vs. lmkd/PSI vs. iOS Jetsam memory limits, ADB profiling, and preventing leaked threads and orphan sidecars."
date: 2026-12-18
category: "Software Architecture"
tags: ["cpp", "rust", "golang", "android-ndk", "memory-management", "lmkd", "jetsam", "crash-isolation"]
thumbnail: ./_assets/cover-native-memory.jpg
order: 4
lang: en
---

Brownfield integration is not restricted to UI frameworks like React Native or Flutter. The oldest, cleanest, and highest-leverage form of multi-language mobile architecture is sharing a **headless native engine** written in ==C++=={terracotta text}, ==Rust=={amber text}, or ==Go=={slate text} underneath a native Kotlin/Swift UI—the exact model powering **Telegram (`TDLib`)**, **Signal**, **WhatsApp**, **Tailscale**, **WireGuard**, **FFmpeg**, and on-device **llama.cpp** inference.

This chapter dissects when native engines earn their complexity, how C++/Rust differ fundamentally from Go in RAM, how to build a compliant Android Sidecar process, how Android's `ART` Heap, `lmkd`, and iOS's `Jetsam` enforce memory ceilings, and how to prevent leaked threads and orphan processes.

> **Key Takeaways**
> - **C++ and Rust add zero runtime; Go turns your app into a Multi-Runtime system:** Compiled C++/Rust `.so` libraries carry no GC or scheduler, whereas a Go shared library (`gomobile` / `c-shared`) embeds a full Go Garbage Collector, Goroutine Scheduler, and `cgo` stack-switching tax (~3–6 MB baseline per ABI) that stays resident until process exit.
> - **Use JNI In-Process for speed; use an Android `:sidecar` Service for crash isolation:** Never launch standalone executables via `ProcessBuilder` on Android 10+ (blocked by SELinux `W^X`). Declaring `<service android:process=":cpp_sidecar" />` gives true OS crash isolation via AIDL/`ashmem`—an Android-only pattern prohibited inside the iOS sandbox.
> - **Even on Android-only apps, "Surgical C++" beats Java/Kotlin in five exact walls:** Escaping the 256–512 MB `ART` Java Heap cap, eliminating GC pauses in real-time audio/camera loops, `ARM NEON` SIMD + contiguous cache-friendly structs, C++-only NDK APIs (`Vulkan`, `AAudio`/`Oboe`), and cryptographic memory zeroing (`explicit_bzero`) + reverse-engineering resistance.
> - **Escaping `ART` Heap does not mean infinite RAM:** Native allocations (C++, Rust, Flutter, Hermes, `DirectByteBuffer`) bypass `OutOfMemoryError` and face Android's **`lmkd` (PSI + ZRAM)**, which terminates heavy processes silently via `SIGKILL`—while iOS **`Jetsam`** enforces a strict numeric cap across all memory combined.
> - **True Linux Zombie processes (`Z`) are rare on mobile, but Leaked Threads and Orphan Sidecars are common:** `Zygote` (Android) and `launchd` (iOS) reap dead child processes automatically; real leaks happen when Host screens unmount without cancelling Guest threads or when Sidecars run via `startService()` without `bindService()` / `IBinder.linkToDeath()`.

---

## 1. C++ & Rust (Zero Runtime) vs. Go (Embedded Multi-Runtime)

C++ and Rust compile directly to native ARM64 machine code with no virtual machine and no garbage collector—only a tiny standard library (`libc++_shared.so`). You can still turn C++/Rust into a dedicated local **Engine** by running your own event loop, thread pool, or embedded interpreter (Lua/Wasm) inside it.

**Go behaves completely differently.** When compiled into an Android `.so` via `gomobile` or `-buildmode=c-shared`, the Go compiler embeds the **entire Go Runtime** inside your app process—creating **two Garbage Collectors** (`ART` + `Go`), **two thread schedulers**, and a `cgo` call boundary that must switch between Goroutine stacks and OS thread stacks on every crossing:

| Engineering Dimension | C++ / Rust `.so` Library | Go `.so` Library (`gomobile` / `c-shared`) |
| :--- | :--- | :--- |
| **Adds a second VM/GC in RAM?** | **No** (Zero Runtime) | **Yes** (2 GCs, 2 schedulers, permanent resident runtime until process exit) |
| **Binary Size Baseline (per ABI)** | Tens of kilobytes upward | **~3–6 MB** empty baseline due to Go runtime |
| **Bridge Crossing Path** | `Kotlin/Java → JNI → C++/Rust` | `Kotlin/Java → JNI → C → cgo → Go` (higher per-call overhead) |
| **Hard Real-Time Audio / Video** | Excellent (zero GC pauses) | Less suitable for sub-10 ms real-time audio due to GC |
| **Where Go Wins on Mobile** | — | **Networking, VPN & P2P engines** (**Tailscale**, **WireGuard**, **Syncthing**, **Sing-box/Xray**) where Kotlin boots Go once inside a `VpnService` instead of making thousands of `cgo` calls/sec, capped via `GOMEMLIMIT` |

---

## 2. In-Process JNI vs. Android Sidecar Services

When wiring a C++/Rust core into a Kotlin/Java app, choose between **In-Process (JNI)** and **Out-of-Process (Android Sidecar)**:

```mermaid
flowchart LR
    subgraph InProc["Option A: In-Process (JNI — Default & Fastest)"]
        HostA["Host Kotlin/Java (ART)"] <-->|"Direct JNI + DirectByteBuffer<br/>Zero-Copy, Shared Crash Fate"| LibA["C++ / Rust .so"]
    end

    subgraph Sidecar["Option B: Android Sidecar (android:process=':sidecar')"]
        HostB["Host Process (UI Stays Alive)"] <-->|"Binder AIDL / Unix Socket / ashmem<br/>100% Crash & OOM Isolation"| SvcB["Isolated Service Process<br/>C++ / Rust .so + Event Loop"]
    end
```

| Dimension | Option A: In-Process via JNI *(Most Common)* | Option B: Android Sidecar (`android:process=":cpp_sidecar"`) |
| :--- | :--- | :--- |
| **Throughput & Latency** | Fastest — zero-copy shared RAM via `DirectByteBuffer` | Extra hop across **Binder (AIDL)** (1 MB transaction limit), Unix Domain Sockets, or **`ashmem` Shared Memory** for video/frames |
| **Crash & OOM Isolation** | **None** — a C++ `SIGSEGV` kills the entire Host app immediately | **100% isolated** — if C++ segfaults or OOMs, only `:cpp_sidecar` dies and Host gracefully restarts it |
| **Android 10+ Compliance** | Fully compliant | Fully compliant *(unlike server-style `ProcessBuilder` / `exec()` binaries, which Android 10+ blocks via **SELinux `W^X`**)* |
| **iOS Support** | Full support (C / Objective-C++ `XCFramework`) | **Prohibited on iOS** (`fork`/`exec` blocked inside sandbox; only Apple-defined App Extensions allowed) |

---

## 3. Why Write C++ Over Java/Kotlin? Cross-Platform Core vs. "Surgical C++"

Why did **Telegram** write `TDLib` in C++ instead of Java/Kotlin? The #1 reason is **Write Once Across Five Platforms**: Java is only "native" to Android—never to iOS, macOS, Windows, Linux, or WebAssembly. Maintaining `MTProto` cryptography and sync logic across four separate languages guarantees four divergent bug surfaces.

**What if you are building strictly for Android—zero iOS, zero desktop?** Writing an entire `TDLib`-sized client in C++ becomes unnecessary over-engineering. Instead, Android engineers practice **Surgical C++**—writing 90% of the app (UI, networking, DB, state) in Kotlin and dropping into C++/Rust *only* when hitting one of **five hard `ART` walls**:

1. **Escaping the Fixed `ART` Java Heap Ceiling (256–512 MB):** Avoids `OutOfMemoryError` when processing massive bitmaps, video buffers, or ML weights.
2. **Hard Real-Time Zero-GC Deadlines:** VoIP audio chunks (5–10 ms) and 60/120 FPS live camera filters cannot tolerate even brief `ART` GC pauses that produce audible crackles or dropped frames.
3. **Contiguous Memory & `ARM NEON` SIMD:** Dense C++/Rust structs saturate L1/L2 CPU caches and process 4–8 values per instruction—finishing 3–10× faster so the mobile CPU returns to idle sooner, saving battery and preventing thermal throttling.
4. **C/C++-Only Android NDK Hardware APIs:** **`Vulkan`** (low-overhead GPU) and **`AAudio` / `Oboe`** (ultra-low-latency audio) expose their full performance surface strictly through C/C++.
5. **Cryptographic Hygiene & Reverse-Engineering Resistance:** C++/Rust lets you zero secret keys deterministically in RAM (`explicit_bzero`) without a compacting GC leaving stale key copies behind, and stripped `.so` binaries raise the reverse-engineering bar substantially above `.dex` files trivially decompiled by `JADX`.

---

## 4. The Four Memory Ceilings: `ART` Heap vs. `lmkd`/PSI vs. iOS `Jetsam`

Bypassing Android's `ART` Java Heap is **not** exclusive to C++—every native language (C, C++, Rust, Zig, Go), every embedded runtime (**Dart VM**, **Hermes**, **.NET CLR**, **Unity**), and even Kotlin/Java wrappers backed by native buffers (`ByteBuffer.allocateDirect()`, Android 8+ `Bitmap` pixel storage, `SharedMemory`) allocate via Linux `malloc`/`mmap` into **Native/Anonymous Memory**.

![Architectural diagram comparing three mobile memory models: a compact capped ART Java Heap chamber on the left, a tall dynamically pressured Android Native Heap chamber in the center, and a unified laser-capped iOS Jetsam vault on the right](./_assets/diagram-memory-ceilings.jpg)

| Memory Environment | Ceiling Type | What Determines the Limit? | What Happens When You Exceed It? |
| :--- | :--- | :--- | :--- |
| **Android `ART` Java Heap** | **Fixed & Numeric** | OEM `dalvik.vm.heapgrowthlimit` (typically **256–512 MB** even on 12 GB phones) | Throws catchable **`OutOfMemoryError`** with full stack trace |
| **Android Native Heap** *(C++, Rust, Go, Flutter, Hermes, `DirectByteBuffer`)* | **Dynamic Pressure (`lmkd` + `PSI` + `ZRAM`)** | Free physical RAM + ZRAM swap + process priority (`oom_score_adj`): foreground apps may claim **2–4 GB** on high-RAM phones; backgrounded apps using 400–500 MB become Target #1 | Instant silent **`SIGKILL`** — zero exception; visible later only via `ApplicationExitInfo` (`REASON_LOW_MEMORY`) |
| **32-bit vs. 64-bit Architecture** | **Address-Space Math** | Legacy 32-bit processes hit virtual fragmentation near **1.5–2 GB** regardless of RAM; mandatory 64-bit apps eliminate this ceiling | `malloc` returns `NULL` / native abort |
| **iOS Unified Memory** *(Swift + C++ + Go + GPU)* | **Hard Numeric Cap (`Jetsam`)** | Fixed percentage (~50%–65%) of device RAM (e.g., ~1.4 GB on 3 GB iPhone, ~2.1 GB on 4 GB, ~3 GB on 6 GB; higher with `Increased Memory Limit` entitlement) | Immediate **`Jetsam Kill`** even if no other apps are open |

**How Production Native Engines Survive Invisible Android Limits:** Query `ActivityManager.getMemoryInfo()` at startup to self-impose a soft budget (e.g., 15%–25% of device RAM for C++ caches or Go's `GOMEMLIMIT`), and wire Android's **`onTrimMemory()`** callback directly into your native engine to flush caches the instant the app backgrounds or memory pressure rises.

---

## 5. Crash Isolation, `ADB` Multi-Runtime Diagnostics & Orphan Lifecycles

### Surviving Guest Crashes & Profiling with `ADB`

* **Same Process:** Logical Guest errors (a JS `TypeError` in Hermes or uncaught Dart exception) are trapped inside the Guest VM (`ErrorBoundary` / `JSExceptionHandler` / `PlatformDispatcher.onError`), letting the Host catch the failure and unmount the broken screen cleanly. By contrast, a **native crash (`SIGSEGV`) or OOM** inside the same process kills both Guest and Host instantly—only **OS Process Isolation** (`WebView isolatedProcess` or Android `:sidecar`) shields the Host from native faults.
* **What `ADB` Can and Cannot See:** `ADB` operates at the Linux OS layer and has no built-in awareness of React Native or Flutter—yet it provides two critical superpowers: (1) exposing each runtime's **external OS footprint** (`adb logcat` tags like `ReactNativeJS`, `flutter`, `chromium`, `DOTNET`; `adb shell dumpsys meminfo <pkg>` splitting Java Heap vs. Native Heap vs. Graphics), and (2) acting as a **TCP/Unix socket tunnel (`adb forward` / `adb reverse`)** so Metro/Hermes Inspector, Flutter DevTools, and Chrome DevTools attach to their respective engines simultaneously.

### Zombie Processes vs. Leaked Threads & Orphan Sidecars

Classic desktop Linux **Zombie processes (`defunct / Z` state)** are almost nonexistent on Android and iOS because your Host app is **not the real OS parent (`PPID`)** of a `:sidecar` service or WebView—Android's **`Zygote`** and iOS's **`launchd`** fork and automatically reap dead processes. The real mobile Brownfield hazards are **Leaked Threads** and **Orphan Sidecars**:

| Lifecycle Hazard | Mobile Likelihood | Root Cause | Standard Engineering Defense |
| :--- | :--- | :--- | :--- |
| **Leaked / Logically Orphaned Threads** *(same process)* | **Very High** | Host unmounts Guest screen without destroying the Guest engine or cancelling timers, WebSockets, Goroutines, or `pthread`s (an unjoined non-detached C++ `pthread` becomes an in-process zombie thread leaking its stack). | Bind Guest teardown strictly to Host lifecycle (`onDestroy`); explicitly cancel jobs/listeners and `join` or `detach` every C++ `pthread`. |
| **True Linux Zombie Process (`Z`)** | **Near Zero** | `Zygote` / `launchd` reaps child processes automatically (unless you manually `fork`/`exec` a binary without `waitFor()`). | Never manually `fork`/`exec` binaries; use Android Services. |
| **Orphan `:sidecar` Process** *(multi-process)* | **High if misconfigured** | Starting a `:sidecar` via `startService()` instead of `bindService()`, leaving the sidecar burning RAM/battery after the Host crashes. | Prefer **`bindService()`** so Android kills the sidecar when the Host dies, or register **`IBinder.linkToDeath()` (`DeathRecipient`)** so the sidecar self-terminates cleanly the instant the Host dies. |

---

## Sources & Primary References

- [Android NDK Overview — Android Developers](https://developer.android.com/ndk)
- [Overview of Memory Management & `lmkd` — Android Developers](https://developer.android.com/topic/performance/memory-overview)
- [Application Exit Info (`REASON_LOW_MEMORY`) — Android Developers](https://developer.android.com/reference/android/app/ApplicationExitInfo)
- [Improving Platform Channel Performance — Flutter Engineering](https://flutter.dev/blog/improving-platform-channel-performance-in-flutter)
