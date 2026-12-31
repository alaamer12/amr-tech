---
title: "The Six-Axis Localization Taxonomy: Beyond Restart vs. Reactive to Compiled-Core Systems"
description: "First-principles formulation of localization across six orthogonal axes—Binding Time, Execution Locus, Representation, Content Supply, Beyond Strings (CLDR/BiDi/Media), and Distributed Backends—plus the three independent UI/DB/UGC containers and 3-level asset materialization."
date: 2026-12-31
category: "Software Architecture"
tags: ["i18n-architecture", "messageformat", "fluent", "sdui", "edge-computing", "cldr", "rfc-9457"]
thumbnail: ./_assets/six-axis-localization-landscape.png
order: 5
lang: en
---

Framing internationalization as *"Restart vs. Reactive"* examines only one corner of a much larger engineering landscape. Stripped to first principles, localization in any computing system is evaluating a pure transformation:

$$f(\text{SemanticIntent},\ \text{Arguments},\ \text{LocaleContext}) \rightarrow \text{LocalizedArtifact}$$

where the output encompasses **grammatically valid text**, **layout direction (`RTL/LTR`)**, **CLDR cultural formatting**, **script fonts**, and **binary media**. Once you drop the hidden assumption that *"translation must happen inside the client UI from a flat JSON file,"* **six orthogonal architectural axes** emerge.

> **Key Takeaways**
> - **Binding time spans six distinct stages—not two:** Ahead-of-Time (**AOT**) compile-time baking eliminates runtime lookup completely; Install-Time Split Delivery shrinks app downloads; Startup, Soft-Reset, Reactive, and Immediate-Mode trade memory against switch latency.
> - **Execution can move off the client entirely:** **Edge/SSR HTML Rewriting** (Cloudflare `HTMLRewriter`, Next.js) ships zero client i18n JS; **Server-Driven UI (SDUI)** sends pre-localized schemas; **OS Per-App Locales** (Android 13+, iOS) delegate persistence to the platform.
> - **Modern representations compile asymmetric grammar at build time:** **Unicode MessageFormat 2.0**, **Mozilla Fluent (`.ftl`)**, and **Paraglide JS** compile Arabic's 6 CLDR plural forms, grammatical gender, and declensions into zero-parse functions.
> - **Separate Static UI Chrome, Dynamic DB/CMS Data, and User-Generated Content (UGC):** Never dump database product catalogs into JSON files, never translate internal server logs (send **RFC 9457** error codes instead), and materialize locale assets across **3 progressive levels**.

---

## 1. The Complete Six-Axis Localization Taxonomy

![Comprehensive six-axis landscape of software localization methods showing Binding Time, Execution Locus, Representation, Content Supply, Cultural/Media layers, and Distributed Backends](./_assets/six-axis-localization-landscape.png)

| Axis | Method Family | Engineering Mechanism & Best Fit |
| :--- | :--- | :--- |
| **1. Binding Time (When)** | **AOT Compile-Time Baking** | Compiler outputs one specialized bundle/binary per locale (`@angular/localize` AOT, static site builds, regional embedded firmware). **Zero runtime lookup or parser shipped.** |
| | **Install-Time Split Delivery** | Store/OS delivers only the user's locale slice (Android App Bundles / Play Feature Delivery, Windows `.mui` packs). |
| | **Startup / Soft-Reset / Reactive / Immediate-Mode** | Process relaunch (legacy desktop), root-shell remount (mobile/Next.js), live reactive tree diffing, or stateless 60–144 FPS per-frame redraw. |
| **2. Execution Locus (Where)** | **Client Local Catalog** | Catalog resident, `mmap`-ed, or lazy-fetched inside the client process. |
| | **Edge / SSR HTML Rewriting** | CDN worker (Cloudflare `HTMLRewriter`) or SSR origin translates HTML before bytes hit the browser—ideal for SEO and zero client bundle cost. |
| | **Server-Driven UI (SDUI)** | Backend resolves `Accept-Language` and emits pre-localized UI schemas/strings/errors; the mobile app acts as a dumb renderer. |
| | **External DOM Proxy** | Reverse proxy or injected script (e.g., Weglot) intercepts rendered text outside app source—fast for static marketing sites, fragile for stateful apps. |
| | **OS-Mediated Per-App Locale** | OS stores and injects per-app locale natively (`AppCompatDelegate.setApplicationLocales` on Android 13+; iOS per-app Settings). |
| **3. Representation (How)** | **Key-Value / Source-as-Key / Bitwise IDs** | JSON/YAML/`.resx`/`.strings`; `gettext`/Qt source prose; Chromium `.pak` integers and Android `0x7f0b0012` bitwise IDs. |
| | **Compiled Asymmetric-Grammar Functions** | **MessageFormat 2.0**, **Mozilla Fluent**, and **Paraglide JS** compile plural/gender/case rules into compact functions with zero runtime AST parser. |
| | **Fixed-Byte ROM Tables** | Embedded/RTOS Flash arrays with compile-time pixel/character width validation and zero heap allocation. |
| **4. Content Supply** | **Build-Bundled TMS / Signed OTA CDN** | CI-synced XLIFF/PO from Crowdin/Lokalise/Weblate, or versioned CDN bundles (`ETag` + `SHA-256`) shipping copy fixes without App Store review. |
| | **Database / CMS Content Graph** | PostgreSQL `JSONB` locale maps (`name->>'ar'`) or normalized `entity_translations(entity_id, locale)` tables for dynamic domain catalogs. |
| | **JIT Neural / LLM + Glossary Cache** | On-device models (Apple Translation, Android ML Kit) or server LLMs guarded by locked brand glossaries + hash caches for UGC and chat. |
| **5. Beyond Strings** | **CLDR, BiDi, Fonts & Binary Media** | Non-Gregorian calendars (Hijri, Japanese, Hebrew), numeral scripts (`123` vs. `١٢٣`), currencies, collation, Unicode BiDi (UAX #9), `HarfBuzz` shaping, font subsetting, and voice-over audio banks. |
| **6. Distributed Backends & CLIs** | **Machine-Readable Edge Localization** | Backends emit **RFC 9457 Problem Details** (`code` + structured `params`) so the user-facing edge formats copy—while **internal logs stay strictly untranslated** for incident grep and observability. |

---

## 2. Three Independent Containers & Precedence Resolution

A real application rarely localizes just one flat set of buttons. It simultaneously manages **three distinct containers** with completely different refresh semantics:

![Architecture diagram separating the three localized content containers—Static UI Chrome, Dynamic Database/CMS Data, and User-Generated Content—paired with Execution Locus models](./_assets/localization-taxonomy-and-containers.png)

1. **Static UI Chrome:** Buttons, labels, validation copy → switches atomically inside `LocalizationCoordinator`.
2. **Dynamic Domain Data (DB / CMS):** Product catalogs, menus, articles, invoices → queried or projected per `activeLocale` using PostgreSQL `JSONB` or indexed translation tables.
3. **User-Generated Content (UGC) & Chat:** Unbounded user text → translated lazily **only inside the active viewport window** (`viewport ± 1 screen`) via a cancellable JIT neural/LLM queue with explicit *"Machine Translated"* disclosure.

### Deterministic BCP 47 Precedence Chain (RFC 4647)
Never let UI widgets, OS callbacks, and URL parsers fight over the active language. Resolve intent inside one `LocaleIntentController` using strict precedence:

```text
Explicit User Override  >  Route / Accept-Language Header  >  OS Per-App Locale  >  OS System Locale  >  Pinned Neutral Build-In Fallback (e.g., en-US)
```

---

## 3. Three-Level Asset Materialization

Loading every font weight, route chunk, and voice bank upfront stalls launches; loading everything lazily causes flickering tofu (`□□□`). Split every locale bundle into three tiers:

| Materialization Level | Typical Payload | When Loaded | Purpose |
| :--- | :---: | :--- | :--- |
| **Level 0 — Metadata Only** | ~1 KB | Always resident | Native language names (`العربية`, `English`, `日本語`), script direction (`rtl`/`ltr`), and OTA manifest hashes so the language picker opens instantly. |
| **Level 1 — Core Chrome + Script Font Subset** | ~20–150 KB | **Atomic Commit Barrier** | Route-critical compiled strings + unicode-range script font subset—both MUST resolve before the UI swaps. |
| **Level 2 — Heavy Domain & Media Assets** | MBs–GBs | Async post-commit or safe boundary | Secondary route chunks, full CJK/Arabic weights, localized product descriptions, or game VO audio banks. |
