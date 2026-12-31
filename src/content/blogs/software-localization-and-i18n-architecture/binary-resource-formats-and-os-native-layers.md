---
title: "Under the Hood of Localization Formats: .resx, .pak, .arsc, gettext, Qt & OS Native Layers"
description: "Why .resx, .pak, .arsc, .mo, .qm, and .json represent fundamentally different memory, compilation, and lookup architectures—plus .NET publish folder mechanics, JSON/SQLite alternatives, and Windows vs. macOS vs. Linux OS native layers."
date: 2026-12-31
category: "Software Architecture"
tags: ["resx", "gettext", "chromium-pak", "android-arsc", "qt", "mmap", "dotnet", "macos", "linux"]
thumbnail: ./_assets/cross-platform-dotnet-vs-os-layers.png
order: 3
lang: en
---

Developers moving between C# (`.resx`), Electron (`.pak`), Android (`strings.xml`), Python/Linux (`gettext`), Qt (`.qm`), and the Web (`JSON`) often assume these formats are just arbitrary file extensions for the same key-value list.

In reality, every format is a **compiled data contract engineered around its platform's hardest bottleneck**—whether that is multi-process RAM sharing, zero-parse binary lookup, compile-time type safety, complex plural grammar, or over-the-wire network size.

> **Key Takeaways**
> - **Localization formats diverge across four engineering dimensions:** Lookup Key (`Integer/Bitwise ID` vs. `String Key` vs. `Source Prose`), Build-Time vs. Runtime work, Memory Model (`mmap` read-only shared pages vs. Assembly loading vs. Heap objects), and Language Typing.
> - **Every desktop stack ships OS/engine locales—`.NET` just puts them in the root folder:** Chromium hides 50 `.pak` files in `locales/`, Qt puts `.qm` files in `translations/`, and Win32/Tauri rely on system-installed Windows `.mui` or Evergreen WebView2 files—whereas self-contained `.NET MAUI` places `ar/` (NuGet Satellite Assemblies) alongside `ar-SA/` and `en-us/` (WinUI 3 `.mui`/`.pri`) directly beside your `.exe`.
> - **You are never forced to use `.resx` for your own app strings:** Store your own translations in `JSON` or `SQLite` loaded once into an in-RAM `Dictionary<string, string>` (or custom `IStringLocalizer`), while keeping `en-us` intact as the WinUI neutral fallback.
> - **Application `.resx` is cross-platform; OS chrome is always platform-native:** `.NET` Satellite Assemblies run identically on Windows, macOS, and Linux, while native file dialogs and system menus belong to WinUI/System32, macOS `Info.plist` + `.lproj`, or Linux `xdg-desktop-portal` + `LANG`.

---

## 1. Six Localization Architectures Compared (Build Time vs. Runtime)

![Architecture diagram comparing build-time compilation and runtime memory lookup across .NET/MAUI Satellite Assemblies, Chromium/Electron mmap .pak files, and Android AAPT2 resources.arsc](./_assets/localization-compiled-binary-architectures.png)

![Architecture diagram comparing GNU gettext source-as-key .po/.mo catalogs, Qt Class-Context .ts/.qm live broadcasting, and Web/JavaScript lazy-loaded JSON bundles](./_assets/localization-text-context-web-architectures.png)

| Ecosystem | Source → Binary | Lookup Key | Runtime Memory & Lookup | Primary Bottleneck Solved |
| :--- | :--- | :--- | :--- | :--- |
| **.NET / C# / MAUI** | `.resx` → `*.resources.dll` *(WinUI: `.resw` → `resources.pri`)* | Strongly-typed C# property (`Strings.SaveBtn`) | Hub-and-Spoke CLR Satellite probing (`ar-SA → ar → neutral`) + RAM `ResourceSet` cache | Compile-time typo safety + drop-in language packs without recompiling `.exe` |
| **Chromium / Electron** | `.grd/.xtb` → `locales/*.pak` | Compile-time **Integer ID** (`#define IDS_SAVE 14203`) | OS **`mmap()`** into shared Read-Only RAM across all renderer processes + binary search | Multi-process RAM duplication (15 tabs share 1 physical RAM copy) |
| **Android** | `strings.xml` → `resources.arsc` | **32-bit Bitwise Hex ID** (`0x7f0b0012` = Package / Type / Index) | `AssetManager` C++ `mmap()` + direct O(1) index decode matched to Locale & DPI | Device fragmentation and strict mobile memory budgets |
| **GNU gettext** *(Python/Linux/GTK)* | `.po` → `.mo` | **Original source prose** `_("Save file")` | `mmap` (C) or `dict` (Python) O(1) hash lookup + embedded **Plural-Forms** math (6 Arabic forms) | Zero code-gen friction; missing translations degrade gracefully to readable source text |
| **Qt** *(C++/PyQt)* | `.ts` → `.qm` | **Class Context + Source Text** via `moc` | Compressed binary hash (`QTranslator`) + live `QEvent::LanguageChange` broadcast | Disambiguating identical words (`"Open"` menu action vs. `"Open"` store badge) |
| **Web / JavaScript** | `.json` *(or pre-compiled ICU AST)* | Dynamic string key `t("save")` | Lazy `fetch()` per route + Brotli + `JSON.parse()` into JS Heap → Virtual DOM diff | Minimizing over-the-network initial bundle payload |

*(Note on WinUI 3's **MRT Core**: `resources.pri` resolves not only language, but a multi-dimensional matrix of `(Language × Screen Scale DPI × Light/Dark Theme)` in a single binary lookup.)*

---

## 2. Demystifying .NET `publish/` Folders & Choosing `.resx` vs. `JSON` vs. `SQLite`

When publishing a self-contained Windows `.NET MAUI` app, developers are often surprised to see dozens of language folders—including `ar/`, `ar-SA/`, and `en-us/`—even in an Arabic-only app:
* **`ar/` (2-letter codes):** `.NET Satellite Assemblies` (`*.resources.dll`) shipped by NuGet dependencies (`CommunityToolkit`, `EntityFramework`, `System.*`). Trim them cleanly at build time via `<SatelliteResourceLanguages>ar;ar-SA;en-US</SatelliteResourceLanguages>` in your `.csproj`.
* **`ar-SA/` & `en-us/` (language-region codes):** `Windows App SDK / WinUI 3` native control translations (`.mui` / `.pri` for `DatePicker`, copy/paste context menus, accessibility). **Never delete `en-us/`** in post-build cleanup scripts—it is the mandatory neutral fallback language for WinUI 3 internals.

### Should You Use `.resx`, `JSON`, or `SQLite` for Your Own App Copy?
You are **never** forced to use `.resx` for your own screens. Separate **your application's text** from **OS/framework chrome**:
* **`.resx`:** Best for compile-time property checking in static desktop apps, but XML-heavy and requires a rebuild for every copy typo.
* **`JSON`:** Ideal for most Web and **MAUI Blazor Hybrid** apps—lightweight, translator-friendly, and OTA-updatable.
* **`SQLite`:** Ideal for ERP/POS platforms where admins customize labels per tenant—**always load the active locale's rows once into an in-RAM `Dictionary<string, string>`** rather than querying SQLite per UI widget render! (Wrap it in a custom `IStringLocalizer` so standard `.NET` components consume it seamlessly.)

---

## 3. Cross-Platform `.NET` vs. OS-Specific Native Windows (Windows, macOS, Linux)

`.resx` is **not** Windows-only: `.NET ResourceManager` executes identically across Windows, macOS, and Linux. Only **native OS chrome and system dialogs** split by operating system:

![Two-tier architecture diagram separating the shared cross-platform .NET ResourceManager layer from Windows Win32/WinUI, macOS AppKit/lproj, and Linux GTK/Qt/xdg-desktop-portal native layers](./_assets/cross-platform-dotnet-vs-os-layers.png)

| Layer / Behavior | Windows | macOS | Linux |
| :--- | :--- | :--- | :--- |
| **Shared `.NET` `.resx` / `JSON`** | Identical (`ar/*.resources.dll`) | Identical (`ar/*.resources.dll`) | Identical (`ar/*.resources.dll`) |
| **Native Window & Dialog Engine** | `Win32` / `WinUI 3` | `AppKit` / `Mac Catalyst` | `GTK` / `Qt` / `xdg-desktop-portal` |
| **OS Chrome Resource Format** | `C:\Windows\System32\ar-SA\*.mui` + WinUI `.pri` | `MyApp.app/.../ar.lproj/` (`.strings`/`.xcstrings`) | `/usr/share/locale/ar/LC_MESSAGES/*.mo` or `.qm` |
| **Critical Platform Gotcha** | Non-client titlebar RTL requires `PrimaryLanguageOverride` + restart | Native menus stay English unless `CFBundleLocalizations` lists `"ar"` in `Info.plist` | Native file portals obey OS env `LANG` / `LC_ALL`, ignoring in-app `CultureInfo` |
