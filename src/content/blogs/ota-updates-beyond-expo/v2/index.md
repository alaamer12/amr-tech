---
title: "Over-the-Air Updates Beyond Expo: A 2026 Guide for Native, Flutter and KMP Teams"
description: "How to ship OTA updates for Kotlin, Swift, Flutter and KMP apps without breaking App Store or Google Play rules: the four architectural tiers, tool comparison, and a crash-proof implementation blueprint."
date: 2026-12-13
category: "Software Engineering"
tags: ["OTA updates", "mobile architecture", "server-driven UI", "Shorebird", "Kotlin Multiplatform", "SwiftUI", "code push"]
lang: en
thumbnail: ../../../../assets/blogs/ota-updates-beyond-expo/cover.jpg
---

# Over-the-Air Updates Beyond Expo: A 2026 Guide for Native, Flutter and KMP Teams

React Native teams get over-the-air (OTA) updates almost for free. Everyone else has to engineer them.

If your app is written in Kotlin with Jetpack Compose, Swift with SwiftUI, Flutter, or a Rust/C++ core, there is no JavaScript bundle to swap. Your UI and logic are compiled into signed machine code, and both Apple and Google forbid downloading new native executables after install. So "EAS Update for native" does not exist as a drop-in product. What exists instead is a spectrum of store-compliant techniques, each with a different price.

This guide maps that spectrum, compares the main tools, and lays out an implementation blueprint you can build on. It is written for mobile architects and engineering leads deciding whether OTA is worth the investment, and how to do it safely if so.

> **Companion Follow-Up (v2):** Building with **Ionic/Capacitor**, **.NET MAUI (Blazor Hybrid)**, or **Dioxus (Rust)**—or wondering why embedding an interpreter does not give you UI code push? Read the follow-up chapter: [The WebView Illusion and the Logic-vs-UI Trap](./webview-illusion-and-logic-vs-ui.md).

> **Key Takeaways**
> - Compiled apps cannot hot-swap binaries. Every compliant OTA approach falls into one of four tiers: remote config, server-driven UI (SDUI), an embedded sandboxed runtime, or store-backed delivery.
> - **Logic OTA is not UI OTA:** standalone embedded interpreters (`Wasmi`, `QuickJS`, `Rhai`, `Lua`) patch business logic, not native screens—unless paired with SDUI or a specialized engine fork like Shorebird.
> - Choose the narrowest mechanism that solves your real bottleneck. For most small or stable teams, remote config, feature flags and staged store rollouts are enough.
> - If you build your own runtime, treat OTA as authorized remote code execution: signed manifests, anti-rollback counters, an atomic three-state loader, and staged canary rollouts are non-negotiable.
> - Operational costs hide in places teams forget: schema compatibility across old app versions, crash symbolication for patched code, and the fact that updates only activate on the next cold start.

## Why can't compiled apps swap code like React Native?

Because the code lives inside OS-signed binaries, and store policy forbids replacing it. React Native with Expo works because the app is split at design time into a static native shell and a dynamic JavaScript payload (compiled to Hermes bytecode). An update is just a new file for the embedded engine to load.

Compiled stacks have no such seam:

- **Android.** Kotlin and Java compile to DEX bytecode, which the Android Runtime compiles ahead of time to native code. Flutter compiles Dart ahead of time into a per-architecture shared library. Android technically offers `DexClassLoader`, but Google Play's [Device and Network Abuse policy](https://support.google.com/googleplay/android-developer/answer/16559646) bans downloading executable code (`.dex`, `.jar`, `.so`, `.apk`) from outside Google Play.
- **iOS.** Swift, Objective-C and Flutter's `App.framework` compile to signed Mach-O ARM64 binaries. The kernel refuses to load unsigned dynamic libraries, and write-xor-execute memory protection means third-party App Store apps cannot run a JIT compiler. Any in-process OTA engine on iOS must be a pure interpreter that treats downloaded bytecode as data.

### What do the store rules actually allow?

Both stores carve out interpreted code, but they police different things.

| Dimension | Apple | Google Play |
| :--- | :--- | :--- |
| **Governing rules** | App Review Guideline 2.5.2 and Developer Program License Agreement §3.3.1(B) | Device and Network Abuse policy |
| **Main focus** | Behavior: does the downloaded code change the app's primary purpose or bypass the sandbox? | File format: is the app downloading executable code? |
| **Carve-out** | Interpreted code is allowed if it does not change the app's primary advertised purpose, does not bypass signing or sandbox, and does not create a store for other apps | Code running in a VM or interpreter that gives only indirect access to Android APIs is exempt |
| **Safe scope** | Bug fixes, copy, styling, UI iteration and business-rule tweaks within the reviewed purpose | Bug fixes, layout and logic updates that do not violate Play policies |

The practical lesson is that compliance depends on **where your code executes** and **what it does**, not merely on whether a WebView draws pixels on screen (see [The WebView Illusion and the Logic-vs-UI Trap](./webview-illusion-and-logic-vs-ui.md)). No OTA vendor holds an "Apple-approved" stamp; the risk of review rejection stays with you.

### Three enforcement episodes worth remembering

1. **2017 runtime-patching purge.** Frameworks such as JSPatch and Rollout.io let downloaded scripts redefine native methods through the Objective-C runtime. After security researchers showed unauthenticated payloads could reach private APIs, Apple removed thousands of apps. It then rewrote its license clause into an engine-agnostic, condition-based rule, which is the legal basis for today's interpreters.
2. **March 2026 "vibe-coding" enforcement.** Trade press reported Apple pausing updates for AI app-builder platforms and twice removing one app, citing Guideline 2.5.2, because those hosts generated and ran user-created apps inside themselves. Arbitrary app hosting is policed; scoped bug-fix iteration is not.
3. **Transitive SDK traps on Google Play.** Play's scanners inspect every active build, including paused tracks, for `DexClassLoader`, `System.load()` and remote binary downloads. Developers have reported suspensions caused by an ad SDK, an ad-mediation library, and even a test library's native runtime leaking into a production bundle. Your own code can be clean and still be flagged.

## What are the four tiers of OTA for non-JavaScript apps?

Every compliant approach moves the line between what stays frozen in the signed binary and what crosses the network at runtime. Moving from tier 1 to tier 3 buys expressive power at the cost of operational simplicity.

| Tier | What crosses the network | What it can change | Main cost |
| :--- | :--- | :--- | :--- |
| **1. Remote config and feature flags** | Key-value data | Which pre-shipped code path runs | Flag debt |
| **2. Server-driven UI (SDUI) and binary remote drawing** | Layout trees or drawing commands | Screens, flows, ordering, copy | Schema compatibility, UI jank, backend cost |
| **3. Embedded sandboxed runtime** | Bytecode, WASM, or binary diffs | Client business logic (and UI only via a forked engine like Shorebird or a paired SDUI bridge) | Footprint, interpreter speed, security and symbolication work |
| **4. Store-backed delivery** | Store-reviewed modules and assets | Native code and large assets | Still bound by store review |

### Tier 1: Is remote config enough?

Often, yes. Firebase Remote Config, LaunchDarkly, Statsig and Unleash let you toggle shipped code paths, kill a flaky SDK, swap endpoints or tune thresholds in seconds. They cannot add a single new line of logic.

Know the limits before you commit. Firebase documents quotas such as 300 lifetime template versions and 24 combined active A/B tests and rollouts, and values are inspectable on the device, so never store secrets there. Mobile SDKs usually apply new values on the next cold launch. Flags rot: release-engineering guides recommend giving each flag a sunset date at creation and auditing any flag that has returned the same value for more than 90 days.

### Tier 2: Server-driven UI

SDUI sends structured data that pre-compiled, pre-reviewed native widgets render. Because no code is downloaded, it sidesteps both stores' executable-code concerns, and one backend change updates Android, iOS and web together.

**Pick the right abstraction depth.** Production platforms at Airbnb, Shopify, Lyft, DoorDash and Netflix converge on three building blocks: sections (domain components such as a listing card), screens (ordered compositions of sections), and actions (declarative intents like navigate or track). Fine-grained "atomic" SDUI that emits nested rows, columns and raw hex colors gives HTML-like flexibility but bloats payloads, adds parsing and reconciliation jank, erodes design-system discipline, and can sharply raise cloud costs. Coarse, semantic SDUI with a Bring-Your-Own-Components registry and design tokens resolved on the client keeps trees shallow and preserves native accessibility and animation.

**Plan for schema breakage.** A 2026 MDPI *Software* study of commit histories across DivKit, Redwood and HubFramework analyzed 211 tagged releases and found that [40.5% of schema-touching releases shipped at least one breaking change](https://www.mdpi.com/2674-113x/5/4/52). The authors' "contract fragility" metric is new and still needs outside validation, but the direction is clear: client parser posture matters. DivKit drops unfamiliar nodes defensively, so older clients keep running. Redwood's default handler throws on a protocol mismatch unless you override it.

**Binary remote drawing.** AndroidX [RemoteCompose](https://developer.android.com/jetpack/androidx/releases/compose-remote) (1.0.0-alpha24) takes a different route: you write Compose-style Kotlin on a JVM server, capture Canvas drawing operations into a compact binary document, and replay it on the device. It is fast, but Android-only, still in alpha with API churn, and offers no way to mount your own design-system composables.

**Rendering traps that cause jank:**

- Wire format: Protocol Buffers are reported to cut payloads by 40–60% versus JSON and pair well with `buf` breaking-change checks. FlatBuffers deserialize faster but skip default verification, which is risky for untrusted payloads.
- iOS: never build a SwiftUI registry that returns `AnyView`. Type erasure breaks structural identity, diffing and `@State` lifetimes. Dispatch with a typed `@ViewBuilder` switch over a closed enum instead.
- Android: do not pass raw `Map<String, Any>` payloads into Compose. Unstable parameters defeat skipping and trigger recomposition cascades. Decode into `@Immutable` models off the main thread.

### Tier 3: Embedded runtimes and custom bytecode VMs

This is the closest thing to EAS Update. You embed an interpreter in the signed binary and ship patches to it as data. Each stack makes a different bet—and crucially, **standalone interpreters patch business logic, not UI**, unless paired with an engine fork or UI bridge (explored in depth in [The WebView Illusion and the Logic-vs-UI Trap](./webview-illusion-and-logic-vs-ui.md)).

**Flutter with Shorebird.** Shorebird ships a binary-compatible fork of the Flutter engine with an open-source Rust updater. `shorebird release` builds your store binary; `shorebird patch` compiles changed Dart and distributes a compressed binary diff against that exact release. On Android, a patch is a full ahead-of-time compiled copy of your Dart code, and one independent test reported no measurable cold-start regression and patches from about 11 KB to about 1.4 MB. On iOS, unchanged functions keep running natively from the signed framework while changed functions run in Shorebird's Dart interpreter. Shorebird says 98% or more of a typical patched app stays native.

Know the caveats. Shorebird's FAQ lists an engine overhead of +2.58 MB on Android arm64 and +4.67 MB on iOS arm64. Compiler optimizations can force a small edit to "un-link" a helper and all its callers into the interpreter, and CPU-bound loops there can run up to about 100x slower. Patches cannot change native plugins, the Flutter SDK version or bundled assets, and iOS patches do not run on the simulator.

**Native Android with Ketoy.** Ketoy (0.4.20-alpha) uses a Kotlin compiler plugin to lower `@KetoyComposable` and ViewModel code into a custom register bytecode packed into a signed, Brotli-compressed `.ktx` bundle. Vendor documentation reports bundles of 1.5 KB for a hello-world screen and 8–20 KB for multi-screen surfaces, with sub-millisecond adapter dispatch. These are vendor numbers; the project is alpha, Android-only today, and has no independent production benchmarks. Its optional DexMaker JIT uses `DexClassLoader`, which Play scanners are known to flag, so production teams should keep it disabled and stay in the pure interpreter.

**Kotlin Multiplatform with Zipline.** Cash App's Zipline runs Kotlin/JS inside the QuickJS engine and verifies signed manifests. It remains actively maintained. Its UI companion, Redwood, was discontinued at v0.19.0 in November 2025, so do not start a greenfield UI architecture on it. Zipline fits dynamic business logic (pricing, validation, state rules) behind native or Compose UI. Budget roughly 1.2 MB of native library and about 1–1.5 MB of RAM per Android context, and expect heavy compute to lag V8 considerably.

**Native iOS with Patch and WasmKit.** Patch compiles Swift and SwiftUI to WebAssembly and executes updates inside WasmKit, a pure-Swift interpreter. A build-time partitioner sorts functions into pure WASM, bridged host calls, split, or native-only. In Patch's vendor-published census of 24 real SwiftUI apps, automated lowering reached 74.6% of view bodies on average, ranging from 45% for apps dense with custom native views to 100% for the cleanest codebase. Interpreted WebAssembly is one to two orders of magnitude slower than JIT, so it suits event-driven logic and view bodies, not render loops or audio.

**Do-it-yourself engines (logic OTA only).** Teams sharing rules across Kotlin, Swift, C#, and Rust can embed a standalone interpreter. All of these are pure interpreters, so they are iOS-safe—but they update isolated logic, not native UI views:

| Engine | Language model | Footprint (reported) | Safety features |
| :--- | :--- | :--- | :--- |
| **Wasmi 2.0** | WebAssembly, from Rust, C, Swift, Zig, Go | CLI about 1.2–2.0 MB; smaller as a library | Fuel metering; audited twice |
| **WasmKit** | WebAssembly, Swift host | No external dependencies | Isolated linear memory |
| **Wasm3** | WebAssembly, C | About 64 KB code, about 10 KB RAM minimum | Gas metering, memory caps; maintenance mode |
| **Chicory** | WebAssembly, pure Java | No native `.so` bloat | Isolated memory inside the JVM |
| **QuickJS** | JavaScript, TypeScript, Kotlin/JS | About 400–620 KB engine; 200–400 KB per context | You must remove `eval()` and risky bindings |
| **Lua 5.4** | Lua | About 200 KB runtime | Host must wire limits manually |
| **Rhai** | Rust-like script | Under 400 KB WASM32 build | Max-operations, stack and data limits |
| **Starlark** | Python-like subset | Compact | Hermetic and guaranteed to terminate |

Across all of them, chatty calls across the host/guest boundary are the hidden latency trap. Design coarse-grained host calls and batch updates, as Zipline and Redwood do.

### Tier 4: Store-backed delivery

When you must change native code, permissions or multi-gigabyte assets, use the stores' own mechanisms. They carry zero policy risk, but they are not instant.

- **Google Play In-App Updates** offer flexible (background) and immediate (blocking) flows, gated by update staleness and a priority value from 0 to 5. Updates still pass Play review.
- **Play Feature Delivery** ships dynamic feature modules as on-demand split APKs. They are reviewed inside your bundle, so they defer installation rather than patch after review.
- **Apple-Hosted Background Assets** replace the deprecated On-Demand Resources, hosting up to 200 GB across up to 100 active asset packs. They suit ML models and media and cannot deliver executable code.

## Which approach fits your team?

Match the mechanism to the bottleneck.

| Team profile | Primary approach | Safety layer | Avoid |
| :--- | :--- | :--- | :--- |
| **Native Swift + Kotlin enterprise app** (commerce, travel, delivery, finance) | Semantic SDUI with Protobuf and a native component registry on high-churn surfaces | Flags, kill switches, Play In-App Updates | Fine-grained atomic JSON SDUI; Android-only RemoteCompose for cross-platform |
| **Flutter team** | Shorebird | Remote config, plus Sentry for Android patch symbolication | Relying on Crashlytics alone for Android patch traces |
| **Pure Android / Compose** | Remote config plus semantic SDUI; pilot Ketoy in interpreter mode on non-critical cards | In-App Updates, Feature Delivery | Enabling Ketoy's DexClassLoader JIT |
| **Pure Swift / iOS** | Flags plus semantic SwiftUI SDUI; evaluate Patch and WasmKit | Phased Release, Background Assets | `AnyView` registries; On-Demand Resources |
| **KMP team** | Zipline for shared business rules | Flags; optional SDUI for layout | New projects on Redwood |
| **Ionic / Capacitor, .NET MAUI, or Dioxus** | See [WebView Illusion & Logic-vs-UI Trap](./webview-illusion-and-logic-vs-ui.md) | Capawesome/Capgo (Capacitor); SDUI or flags (MAUI/Dioxus) | Assuming Blazor Hybrid or Dioxus Mobile get WebView code OTA |
| **Regulated logic** (fintech, fraud, compliance) | Wasmi 2.0 or Starlark behind a TUF-style signed updater | Strict anti-rollback, embedded rules fallback | Rolling your own unaudited VM |
| **Under five mobile developers, stable utility, or GPU/sensor-heavy app** | **Do not build OTA.** Use remote config, flags and staged store rollouts | Fast CI/CD to TestFlight and Play internal tracks | Over-engineering |

That last row deserves emphasis. Apple reports that 90% of submissions are reviewed in under 24 hours, and Google's staged rollouts are mature. Unless review latency or slow user adoption is a measured problem, the upfront engineering, compatibility testing and symbolication upkeep of OTA will cost more than it saves.

## What do teams underestimate after launch?

Four realities catch teams off guard.

1. **Two-launch activation lag.** Safe code push downloads and verifies in the background on launch 1 and activates on launch 2. Fleet convergence depends on how often users restart, so Sev-1 fixes need an explicit mandatory-reload path.
2. **Costs move to the cloud.** Server-generated UI trees raise backend CPU and egress. SDUI also re-fetches every session, which the bandwidth model below makes concrete.
3. **Accessibility and offline resilience.** Lyft's engineering team reported that letting backend engineers without native UI expertise ship screens can compromise VoiceOver and TalkBack support, add loading latency on flaky networks, and cause navigation collisions during migrations.
4. **The parser-maintainer trap.** When product teams treat screens as "just JSON," senior mobile engineers can end up maintaining tree parsers and version-compatibility shims, which hurts morale and retention.

## How do you build a production OTA system?

Whether you embed Wasmi, QuickJS or Lua, or run an Expo-compatible backend yourself, treat OTA as authorized remote code execution. A production system is a layered distributed system designed so that neither a compromised CDN nor a bad Friday deploy can brick your fleet.

### Protocol and compatibility fingerprinting

Model your check-and-fetch protocol on the [Expo Updates v1 specification](https://docs.expo.dev/technical-specs/expo-updates-1/), and add a deterministic native-shell fingerprint. At build time, compute a SHA-256 over everything that fixes the native ABI: native sources outside the OTA-updatable boundary, host bridge definitions, embedded VM version, linked dependencies, manifest and entitlements, deployment target and compiler version. Exclude OTA-updatable guest sources so pure-logic patches stay fingerprint-stable. Stamp the fingerprint, platform, channel, update URL and pinned public keys into the store binary.

A client check might look like this:

```http
GET /v1/ota/check HTTP/2
Host: updates.example.com
X-OTA-Protocol-Version: 1
X-OTA-Platform: ios
X-OTA-Arch: arm64
X-OTA-Runtime-Fingerprint: sha256:9f86d081884c7d65...
X-OTA-Channel: production
X-OTA-Current-Sequence: 42
Accept: multipart/mixed, application/json
```

And a signed manifest:

```json
{
  "manifestVersion": 1,
  "updateId": "0193a8f2-7c1b-7d8e-b310-4f2c9a18e5d1",
  "sequence": 43,
  "issuedAt": "2026-12-02T17:00:00Z",
  "expiresAt": "2026-12-16T17:00:00Z",
  "minHostVersionCode": 140,
  "runtimeFingerprint": "sha256:9f86d081884c7d65...",
  "mandatory": false,
  "artifact": {
    "url": "https://cdn.example.com/ota/0193a8f2.pmod.zst",
    "encoding": "zstd",
    "sizeBytes": 18432,
    "uncompressedMaxBytes": 131072,
    "sha256": "b94d27b9934d3e08..."
  }
}
```

Two HTTP rules matter. Serve manifest responses with `Cache-Control: private, max-age=0` so rollbacks propagate immediately, and serve bundles and diffs from immutable, content-addressed URLs cached for a year. Support a signed `rollBackToEmbedded` directive so you can revert devices to the compiled-in baseline without republishing an old bundle.

### Payload economics: why binary diffing matters

The source guide models a 1M-monthly-active-user fleet with four OTA pushes per month, a \$0.05/GB CDN rate, and 1.5 Mbps 3G throughput. Treat the output as a model, not a measurement.

| Delivery method | Monthly fleet transfer | Est. CDN egress | 3G transfer per payload |
| :--- | :--- | :--- | :--- |
| **Full 10 MB bundle, no diff** | 38.15 TB | about \$1,953 | 54.6 s |
| **Binary diff (about 200 KB)** | 0.745 TB | about \$38 | 1.07 s |
| **SDUI JSON, 20 fetches/user/month** | 0.261 TB | about \$13 | n/a |
| **Compact bytecode (about 15 KB)** | 0.056 TB | about \$3 | n/a |

Two lessons follow. Diffing closes most of the cost gap between full-featured runtimes and ultra-compact formats. And SDUI's fetch frequency inverts the picture: a single SDUI screen can be about the size of a whole compact bytecode bundle, yet it is fetched far more often, producing roughly 4.7x more monthly wire volume in the model, plus server layout compute.

Practices that keep patches small: make builds deterministic (strip timestamps, build paths and unstable file ordering), diff uncompressed bytecode rather than already-compressed archives, then compress the patch with Zstandard or Brotli. Classic bsdiff reaches roughly 98–99% reduction on compiled bytecode; HDiffPatch matches or beats it with lower client memory. Verify the SHA-256 of both the downloaded patch and the reconstructed artifact against the signed manifest.

### Zero-trust security: do not rely on TLS alone

TLS protects data in transit. It does nothing if your CDN, storage bucket, build runner or update API credentials are compromised. Borrow from The Update Framework (TUF) and Uptane:

1. **Sign offline with Ed25519.** Sign the raw manifest bytes in an HSM or isolated signing step, and embed the public key in the store binary. Verify the signature before parsing any JSON, so parser bugs cannot be triggered by untrusted input. Because the manifest carries each artifact's digest, signing it authenticates the whole update.
2. **Rotate keys without downtime.** Ship a key ring indexed by key ID. Release N adds the new key beside the old, CI switches to the new key once adoption is high enough, and release N+2 retires the old one.
3. **Block rollback and freeze attacks.** Keep a monotonic `maxSequenceSeen` on the device, advanced only after a bundle commits healthy, and reject any manifest with a lower or equal sequence. Add a signed `expiresAt` so an attacker cannot serve stale manifests forever. Roll back intentionally by shipping a forward fix or a signed `rollBackToEmbedded` directive.
4. **Harden extraction.** Reject zip-slip paths, symlinks and hardlinks, and enforce an uncompressed size cap. Bake the update origin into the signed binary so guest code can never redirect it.
5. **Keep OTA files out of backups.** On iOS, exclude bundles from backup. On Android, store them in `noBackupFilesDir` so a restored phone never receives a stale bundle for a newer binary.

### The three-state loader that prevents bricking

One invariant governs the client: **the worst outcome of a bad update is running the last known-good bundle, never a crash loop.**

```mermaid
flowchart TD
    DL[Download Artifact] --> Verify[Verify Ed25519 Signature & Expiry]
    Verify --> Seq[Check Monotonic Sequence & SHA-256]
    Seq --> Staged[STAGED: Atomic Unpack & Pointer Swap]
    Staged -->|Next Cold Start| Booting[BOOTING: Persist State Before Mount]
    Booting -->|First Frame / notifyAppReady| Committed[COMMITTED: Healthy Active Slot]
    Booting -->|Crash or Hang Before Ready| Blacklist[BLACKLIST Hash]
    Blacklist --> Fallback[Fall Back to Last Committed Slot or Embedded Baseline]
```

Five disciplines make it work:

1. **Publish atomically.** Unpack into a staging directory, `fsync`, rename into the slot directory, then update a checksummed pointer file via write-then-rename. A killed download never damages the active slot.
2. **Persist `booting` before running guest code.** Flush state to disk synchronously, and only then mount the new bundle.
3. **Commit on UI mount, never on login or network.** Call `notifyAppReady()` after the first successful render. Tying it to a backend call lets a server outage condemn healthy bundles fleet-wide.
4. **Blacklist failures and keep the embedded floor.** If the next launch finds the state still `booting`, blacklist that artifact hash, emit a failure beacon and restore the last committed slot or the embedded bundle. Never retry a blacklisted hash, and clear cached OTA bundles when a newer store binary installs.
5. **Migrate local data additively.** A committed bundle may migrate SQLite, Room, Core Data or preferences. Rolling back to code that cannot read the new schema causes a second crash loop, so use expand-and-contract migrations and prefer fixing forward.

### Capability bridges and metering

Both security and store compliance live in the host bridge. Expose narrow, domain-scoped capabilities such as `submitOrder(payload)` rather than raw primitives such as `httpRequest(anyUrl)` or `readFile(path)`. Keep tokens and keys on the native side and attach authorization inside native networking code. Run guest code off the main thread with hard resource caps: fuel metering in Wasmi, gas and memory caps in Wasm3, max-operations in Rhai, or Starlark's guaranteed termination. Wherever possible, enforce the sandbox at compile time, as Ketoy's compiler validator and Patch's partitioner do.

### Staged canary rollouts with automated gates

Unlike Apple's fixed seven-day phased release, which can pause but not rewind, an OTA backend can offer real rollback.

1. **Ring 0:** internal channel on production-signed physical devices.
2. **Ring 1:** a 1–5% stratified canary, bucketed deterministically by hashing a stable device ID with the update ID. Hold for 60–90 minutes for urgent hotfixes or a day for larger changes.
3. **Automated halt gates:** the guide's reference thresholds include a drop of more than 0.3% in crash-free sessions versus baseline, or a boot-revert rate above 0.1% (commit rate below 99.5%).
4. **Progressive ramp:** 25%, then 50%, then 100%, tracking change-failure rate and time to recovery against DORA elite benchmarks.

## What does the developer workflow look like?

OTA fails in practice when engineers hate the inner loop or cannot read production crashes.

### Inner-loop speed

Compiled-to-OTA pipelines can stall at 15–20 seconds per save. Cash App's published case study on Zipline hot reload cut that to about 2.7 seconds through nine incremental optimizations, among them Gradle file watching, incremental compilation, separate dev and prod tasks, the Gradle configuration cache, and replacing polling with WebSockets. The key finding: at the end, running the app in QuickJS took 30 ms while the Kotlin/JS compiler consumed 1,800 ms. Build-graph plumbing, not the on-device VM, drives iteration pain.

Companion tools help. Shorebird has `shorebird preview` for release-mode patch testing on devices, Ketoy ships an IDE plugin that inspects `.ktx` bundles, and DivKit offers a live preview sandbox. Several projects also publish machine-readable context for AI coding assistants so generated code stays inside the sandbox.

### Crash symbolication

Capturing crashes is easy. Symbolicating patched code is where OTA breaks silently, because the stack traces no longer match the symbols uploaded for the store build. Build symbol upload into the publish pipeline:

- **JavaScript or Zipline:** emit source maps with a unique debug ID per publish and keep them off public CDNs. Target ES2015 in Zipline so QuickJS traces retain function names.
- **Shorebird:** upload two symbol sets: engine symbols and per-patch Dart symbols written to a unique directory (for example `--split-debug-info=build/symbols/patch-N`). Shorebird documents that Crashlytics 5.2.0+ reports the release build ID on Android and cannot decode patch frames automatically, while Sentry can match them by build ID. Interpreter frames on iOS need specialized decoding.
- **WebAssembly or custom VMs:** wrap guest exceptions with the update ID, function index, program counter offset and host version, and attach them as tags or breadcrumbs.
- **Telemetry:** emit breadcrumbs across check, download, verify, stage, activate and fallback, and flush telemetry before any mid-session reload.

### Testing gates

Because OTA bypasses the store, manual store QA no longer catches regressions. Add three automated gates:

1. **Schema evolution checks.** Run `buf lint` and `buf breaking` against every supported N-k release branch, and track schema-skew telemetry so you know which devices still rely on legacy fields before you remove them.
2. **Visual regression.** Glovo's two-tier approach screenshots every variant of app-local design-system components, plus one or two golden-path full screens per feature, with reference images generated only on Linux CI to avoid rendering drift.
3. **Rollback chaos tests.** Before shipping your first OTA-enabled binary, push a crashing payload, truncate a download mid-stream, flip a byte to break the signature, and replay an old sequence number, all on physical iOS and Android devices.

## What should your first 90 days look like?

Once review latency or slow adoption justifies the investment, phase it to cap the blast radius.

| Days | Focus | Deliverables |
| :--- | :--- | :--- |
| **1–30** | Foundation and safety harness | Multi-key Ed25519 verification, native fingerprinting, three-state loader, backup-excluded storage, OTA telemetry, chaos tests on real devices |
| **31–60** | One high-churn surface | A single non-critical screen or logic module with 5–10 semantic components or narrow capabilities; automated symbol uploads; schema-breaking checks in CI |
| **61–90** | Canary automation and governance | Stratified rings (5%, 25%, 100%) with crash-free halt rules, golden-path visual snapshots, a written policy separating what ships over the air from what needs full store review |

That policy is the most important document you will write. Bug fixes, copy and layout or logic tweaks within the reviewed purpose can travel over the air. New permissions, native SDKs and net-new major features must go through App Store and Google Play review.

## Frequently Asked Questions

### Is OTA allowed on the App Store and Google Play?

Yes, within limits. Both stores permit interpreted or data-driven updates that do not change the app's primary purpose, bypass the sandbox or security model, or turn the app into a distribution channel for other apps. Neither permits downloading native executables. Responsibility for review outcomes stays with the app developer.

### Can I use a native Kotlin or Swift app with something like EAS Update?

Not directly. You need to introduce a dynamic layer: server-driven UI, an embedded interpreter such as Shorebird's Dart interpreter, Zipline, Patch with WasmKit, or a custom VM. Parts of your app (native modules, entitlements, OS permissions) will always require a store release.

### Should I choose SDUI or an embedded runtime?

Choose SDUI when your goal is changing layouts, promotions, onboarding or checkout flows across platforms. Choose an embedded runtime when you need to patch client-side logic or fix bugs in real code. Many large apps use flags plus SDUI for high-churn surfaces and keep core flows native.

### Why do OTA updates only apply after a restart?

Applying code mid-session risks state corruption and dropped telemetry. Mature systems download and verify on one launch and activate on the next cold start. For emergencies, build an explicit mandatory-reload flow.

### What is the biggest security mistake in custom OTA?

Trusting HTTPS alone. Without offline-signed manifests, a monotonic sequence check and signed expiry, a compromised CDN or a replayed old bundle can push malicious or vulnerable code to your whole fleet.

## Conclusion: build the narrowest OTA that solves your real problem

Over-the-air updates for compiled apps are a spectrum, not a product. Start with remote config and feature flags. Add semantic SDUI where product velocity demands it. Reach for an embedded runtime only when you must patch real client logic, and when you do, invest as heavily in the safety harness (signing, anti-rollback, atomic staging, canaries, symbolication) as in the runtime itself. A small team with a stable app may be best served by doing none of this and relying on fast store pipelines.

If you are weighing these options, start by writing down which of your last ten production incidents an OTA mechanism would have shortened, and by how much. That list usually points to the right tier.

Next in this v2 series: **[The WebView Illusion and the Logic-vs-UI Trap: OTA Updates in Ionic, .NET MAUI, and Dioxus](./webview-illusion-and-logic-vs-ui.md)**.

## Sources and notes

This article synthesizes the research compilation *Engineering Over-the-Air Updates Beyond Expo* and the primary sources it cites. Vendor-reported figures (Shorebird, Ketoy, Patch) are labelled as such and have not been independently verified here. The bandwidth table is a model, not a measurement.

The full research document is available for download:

[Building Mobile OTA Update Systems (PDF)](/media/blogs/ota-updates-beyond-expo/building-mobile-ota-update-systems.pdf)

- [Google Play Device and Network Abuse policy](https://support.google.com/googleplay/android-developer/answer/16559646)
- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Shorebird documentation: system architecture, FAQ, performance, symbol upload](https://docs.shorebird.dev/code-push/system-architecture/)
- [Expo Updates v1 technical specification](https://docs.expo.dev/technical-specs/expo-updates-1/)
- [The Evolution of Config-Driven (Server-Driven) UI Frameworks, MDPI *Software*](https://www.mdpi.com/2674-113x/5/4/52)
- [AndroidX Remote Compose release notes](https://developer.android.com/jetpack/androidx/releases/compose-remote)
- [Ketoy documentation](https://ketoy.dev/docs)
- [Patch documentation: how it works, coverage, fingerprint](https://docs.patchrelease.com/how-it-works/)
- [Cash App Redwood changelog](https://github.com/cashapp/redwood/blob/trunk/CHANGELOG.md) and [Zipline repository](https://github.com/cashapp/zipline)
- [Cash App: how we sped up Zipline hot reload](https://code.cash.app/how-we-sped-up-zipline-hot-reload)
- [Glovo: scaling BDUI with screenshot testing](https://tech-blog.glovoapp.com/blog/scaling-bdui-how-we-solved-visual-regression-at-scale-with-screenshot-testing/)
- [Wasmi 2.0 release notes](https://wasmi-labs.github.io/blog/posts/wasmi-v2.0/)
- [Android In-App Updates guide](https://developer.android.com/guide/playcore/in-app-updates) and [Play Feature Delivery overview](https://developer.android.com/guide/playcore/feature-delivery)

