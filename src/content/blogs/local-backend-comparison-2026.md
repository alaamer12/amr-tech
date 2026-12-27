---
title: "Best Local Backend in 2026: PocketBase, TrailBase, Supabase, Appwrite, Nhost and Directus Compared"
description: "A practical comparison of six open-source backends for local development: footprint, database, extensibility, workflow, maturity and licensing, with a pick-by-situation guide."
date: 2026-12-26
category: "Software Architecture"
tags: ["pocketbase", "supabase", "appwrite", "directus", "nhost", "trailbase", "backend-as-a-service", "local-development"]
lang: en
thumbnail: ../../assets/blogs/local-backend-comparison-2026/cover.jpg
---

# Which Backend Should You Run Locally in 2026? PocketBase, TrailBase, Supabase, Appwrite, Nhost and Directus Compared

If you only need a backend on your own machine, the six popular open-source options split into two camps. ==PocketBase=={terracotta text} and ==TrailBase=={amber text} are single-binary servers on SQLite. ==Supabase=={sage text}, ==Appwrite=={slate text}, and ==Nhost=={purple text} are Docker-based stacks. ==Directus=={ios text} is a different kind of tool: it puts an admin app and API on top of a SQL database you already have.

That split decides most of your day-to-day experience: how fast the backend starts, how much memory it takes, and how closely your local setup matches production. This comparison covers local use only, so hosted pricing and cloud features are left out.

> **Key Takeaways**
> - **Single-binary vs. container stack:** PocketBase and TrailBase run as one process; Supabase, Appwrite, and Nhost need a container stack, and Appwrite's official minimum is 2 CPU cores, 4 GB RAM, and 2 GB swap.
> - **Database parity matters:** Supabase and Nhost give you Postgres locally, which removes the dialect gap if production is Postgres. Appwrite uses MariaDB behind its own API.
> - **Maturity requires version pinning:** PocketBase warns that backward compatibility is not guaranteed before v1.0, and TrailBase is a younger project, so pin exact versions.
> - **Directus licensing:** Directus uses BSL 1.1—free in production under US $5 million in total finances, with a license restructuring now under discussion.

---

## At-a-Glance Comparison

![Six open-source local backends grouped by architecture: PocketBase and TrailBase (single-binary SQLite), Supabase, Appwrite, and Nhost (Docker stacks), and Directus (SQL wrapper)](../../assets/blogs/local-backend-comparison-2026/vendor-logos.jpg)

| Backend | Runtime Footprint | Database Engine | Extension Model | License (Verify in Repo) |
| --- | --- | --- | --- | --- |
| **PocketBase** | Single Go binary | SQLite (no CGO) | Embedded JS VM or Go library | MIT |
| **TrailBase** | Single Rust binary | SQLite | WebAssembly (Wasmtime) | Check repo |
| **Supabase** | Docker stack *(native alpha)* | Postgres | Deno Edge Functions | Apache 2.0 |
| **Nhost** | Docker stack | Postgres + Hasura | Serverless functions + GraphQL | MIT |
| **Appwrite** | Docker stack (4 GB RAM min) | MariaDB / MySQL | Own JSON REST API & functions | BSD 3-Clause |
| **Directus** | Node.js app over existing DB | Bring your own SQL | Visual admin / CMS + API | BSL 1.1 (< $5M free) |

---

## How much does each backend cost you to run locally?

Single-binary backends are far lighter than container stacks, and that is the biggest practical difference between these tools.

==PocketBase=={terracotta text} is one executable. It [embeds SQLite without requiring CGO](https://pkg.go.dev/github.com/pocketbase/pocketbase@v0.22.43), so you download it and start it. ==TrailBase=={amber text} takes the same approach with a Rust implementation, and its documentation describes [a single executable with an admin UI, auth, realtime and a WebAssembly runtime](https://trailbase.io/reference/benchmarks).

The others are heavier. ==Supabase=='s local stack [includes Postgres, Auth, Realtime, Storage, Edge Functions and the Supabase APIs, started through Docker](https://dev.to/apilover/how-to-use-supabase-cli-the-complete-developer-guide-2026-3bpg). ==Nhost=={purple text} [requires Docker for its Postgres, GraphQL engine, Auth and Storage services](https://docs.nhost.io/getting-started/local-development/cli). ==Appwrite=={slate text} [publishes a minimum of 2 CPU cores, 4 GB of RAM and 2 GB of swap](https://www.appwrite.io/docs/configuration).

**Why it matters:** The footprint decides whether the backend can sit next to your editor on a laptop, run in CI, or spin up fresh for every test run.

One caveat on Supabase: it now has an experimental mode, [in public alpha](https://supabase.com/features/local-development), where Postgres starts first, other services start on their first request, and the CLI can use a native runtime when no container engine responds. That narrows the gap, but it is not yet the default path.

---

## Which database do you actually get?

Your local database engine determines how closely development matches production, so this matters more than most feature lists.

- **Supabase and Nhost** give you Postgres. That means row-level security, extensions, and standard Postgres tooling, plus an identical engine if you deploy to Postgres.
- **Appwrite** is [SQL-backed on MariaDB/MySQL, accessed through its own JSON REST API](https://appwrite.io/blog/post/open-source-baas-alternatives). You cannot point regular Postgres tools at it.
- **PocketBase and TrailBase** use SQLite. SQLite allows one writer at a time, which only becomes a limit for write-heavy, highly concurrent workloads—rare on a development machine.
- **Directus** [wraps an existing SQL database](https://appwrite.io/blog/post/open-source-baas-alternatives) rather than shipping its own, so the engine is whichever one you point it at.

**Why it matters:** Developing on SQLite and deploying to Postgres means a dialect gap you will meet at deploy time. If production is Postgres, Supabase and Nhost avoid it.

---

## How do you add custom logic?

Each tool has a different extension model, and it affects which language your backend code lives in.

PocketBase can be extended two ways: its prebuilt executables [include a JavaScript VM plugin](https://pkg.go.dev/github.com/pocketbase/pocketbase@v0.39.3), or you can use it as a Go library and compile your own single binary. TrailBase's documentation describes a [built-in WebAssembly runtime built on Rust, SQLite and Wasmtime](https://docsearch.algolia.com/mcp/docs/repo/trailbaseio/trailbase). Supabase uses Deno-based Edge Functions that you can serve locally. Nhost offers serverless functions alongside its Hasura-based GraphQL layer.

**Why it matters:** A Go team gets the most from PocketBase's library mode, while a TypeScript team will find Supabase's Edge Functions or PocketBase's JS hooks closer to their daily work.

---

## How good is the local developer workflow?

Supabase and Nhost have the most complete tooling, built around migrations.

Supabase's CLI offers [migrations, seed data, schema diffing and local Studio](https://dev.to/apilover/how-to-use-supabase-cli-the-complete-developer-guide-2026-3bpg). Nhost's CLI [tracks database migrations and Hasura metadata automatically](https://awesome.ecosyste.ms/projects/github.com%2Fnhost%2Fcli). PocketBase has its own migration command, with migrations stored as JS or Go files, which is simpler but not Postgres-native.

One detail to verify if you work offline: Nhost's local URLs use `*.local.nhost.run` hostnames. Verify how they behave without a connection before relying on them offline.

---

## How mature are they?

For throwaway local work, maturity matters little. For a project you will maintain for years, it matters a lot.

[PocketBase's README warns](https://github.com/pocketbase/pocketbase) that it is still in active development and that full backward compatibility is not guaranteed before v1.0.0. TrailBase is newer, and one third-party review described it as alpha, though that was not confirmed against current TrailBase documentation. Supabase, Appwrite, Nhost, and Directus are larger, longer-running projects.

**Why it matters:** Pin exact versions of the younger tools and read changelogs before upgrading.

---

## What do the licenses allow?

Directus is the one license worth reading carefully. It uses BSL 1.1, and its [self-hosting documentation](https://directus.io/docs/self-hosting/overview) says a license is required if your entity has over $5 million in total finances. Below that, production use is free. A [proposed restructuring](https://community.directus.com/t/directus-license-revision-community-feedback-requested/2125) would move to a separate grant for organizations under $5M in revenue and 25 headcount, and it drew pushback from the community.

According to [Appwrite's own comparison](https://appwrite.io/blog/post/open-source-baas-alternatives), PocketBase is MIT, Supabase is Apache 2.0, Appwrite is BSD 3-Clause, and Nhost is MIT. That is a vendor's summary, so confirm each license in its repository. TrailBase's license should likewise be verified directly in its repository.

Local development is unaffected by any of this. The difference shows up when you go to production.

---

## What about the performance claims?

Treat most published benchmarks as directional, and weigh them by who ran them.

The main public comparison comes from TrailBase's own authors. They report [large insertion-speed gains over PocketBase and Supabase](https://dev.to/trailbase/trailbase-fast-open-firebase-alternative-eg0), and a memory footprint for a full local Supabase stack roughly 50 times larger, at about 6 GB at rest. The same write-up notes that the Supabase setup skipped row-level access checks and that much of that stack is not needed for the test. The benchmark code is published, so it can be rerun, but the numbers are vendor-run and should carry less weight than structural facts like "one process versus a container stack."

For local work, throughput rarely decides anything. Startup time and idle memory matter more, and the single-binary tools win both by design.

---

## Frequently Asked Questions

### Can I run Supabase locally without Docker?

Not by default. The standard `supabase start` flow uses Docker, but an experimental native runtime is in [public alpha](https://supabase.com/features/local-development) for setups with no container engine.

### Is PocketBase production-ready?

Many people run it in production, but its maintainers state that backward compatibility is not guaranteed before v1.0.0. Pin your version and test upgrades before applying them.

### Which option is best if my production database is Postgres?

Supabase or Nhost, because both give you Postgres locally. Directus also works if you point it at a Postgres instance.

---

## Conclusion: Pick by Situation

- **Pick ==PocketBase=={terracotta text}** for the quickest start and the most mature single-binary option. It suits prototypes, small apps, and extending in Go or JS.
- **Pick ==TrailBase=={amber text}** if you want PocketBase's shape with Rust, WASM extensibility, and a stronger performance focus. You're accepting a younger project.
- **Pick ==Supabase=={sage text}** if production is Postgres, or you need RLS, SQL-first migrations, and edge functions. You're accepting heavier local resource use.
- **Pick ==Nhost=={purple text}** if you want GraphQL on Postgres through Hasura and are comfortable with that stack's moving parts.
- **Pick ==Appwrite=={slate text}** if you want a full BaaS with broad SDK coverage and don't mind MariaDB and a 4 GB-class stack. It has the least overlap with standard Postgres tooling.
- **Pick ==Directus=={ios text}** if non-developers need a visual admin or CMS over an existing SQL database, and the BSL terms suit you.

---

## Sources

All sources retrieved 2026-12-26.

- [Appwrite docs, system requirements](https://www.appwrite.io/docs/configuration)
- [Appwrite blog, open-source BaaS alternatives](https://appwrite.io/blog/post/open-source-baas-alternatives)
- [Supabase, local development feature page](https://supabase.com/features/local-development)
- [DEV Community, Supabase CLI developer guide](https://dev.to/apilover/how-to-use-supabase-cli-the-complete-developer-guide-2026-3bpg)
- [Nhost docs, local development CLI](https://docs.nhost.io/getting-started/local-development/cli)
- [Nhost CLI repository summary](https://awesome.ecosyste.ms/projects/github.com%2Fnhost%2Fcli)
- [PocketBase Go package documentation](https://pkg.go.dev/github.com/pocketbase/pocketbase@v0.39.3)
- [PocketBase repository](https://github.com/pocketbase/pocketbase)
- [TrailBase benchmark write-up (vendor-authored)](https://dev.to/trailbase/trailbase-fast-open-firebase-alternative-eg0)
- [TrailBase documentation summary](https://docsearch.algolia.com/mcp/docs/repo/trailbaseio/trailbase)
- [Directus self-hosting overview](https://directus.io/docs/self-hosting/overview)
- [Directus license revision discussion](https://community.directus.com/t/directus-license-revision-community-feedback-requested/2125)

