---
title: "The Hidden Cost of Over-Modularization: When Better Architecture Makes Development Slower"
description: "Every architectural boundary introduces complexity with real computational and operational costs. When folders beat packages, when packages earn their keep, and how to measure the trade-off before committing."
date: 2026-12-10
category: "Software Engineering"
tags: [modularity, software-architecture, build-performance, monorepo, packages, developer-productivity]
lang: en
thumbnail: ../../assets/blogs/hidden-cost-of-over-modularization/cover.jpg
---

# The Hidden Cost of Over-Modularization: When Better Architecture Makes Development Slower

Modern software engineering encourages modularity. We are constantly advised to separate responsibilities, create independent packages, isolate business domains, and build reusable components. These are good practices, and they can make large software systems easier to understand, maintain, and scale.

However, there is an important trade-off that is not discussed enough: **every architectural boundary introduces complexity, and that complexity has both computational and operational costs.**

I started noticing this while working on different projects, particularly TypeScript and C# applications. In several cases, simply changing the project structure from a collection of folders into multiple packages or independent projects resulted in noticeably longer build, compilation, and testing times — even though the actual code and functionality remained almost exactly the same.

This raises an interesting question:

> **Are we sometimes making our projects harder and slower to develop in pursuit of better architecture?**

## 1. The Difference Between Organizing Code and Creating Boundaries

Consider a simple application organized into folders:

```text
src/
├── auth/
├── users/
├── payments/
├── notifications/
└── shared/
```

Everything belongs to one project and shares the same compilation environment.

Now imagine converting each folder into an independent package:

```text
packages/
├── auth/
│   ├── package.json
│   └── src/
├── users/
│   ├── package.json
│   └── src/
├── payments/
│   ├── package.json
│   └── src/
├── notifications/
│   ├── package.json
│   └── src/
└── shared/
    ├── package.json
    └── src/
```

The business logic might remain identical. The functions, classes, algorithms, and responsibilities have not necessarily changed.

Yet the development environment now has more things to manage: package resolution, dependency graphs, package exports and entry points, type declaration resolution, build orchestration, independent compilation configurations, and package-level testing environments.

The important distinction is that **organizing code does not necessarily require creating independent build units.**

A folder can represent a module without becoming a separate package. A module can have clear responsibilities and public interfaces while remaining part of the same compilation unit. We should not confuse logical separation with physical or build-time separation — the same principle that governs [responsibility ownership](/amr-tech/blogs/responsibility-ownership/) and [layers in software architecture](/amr-tech/blogs/layers-in-software-architecture/): a boundary is a decision, and decisions have costs.

## 2. Why More Packages Can Mean Slower Builds

The problem becomes clearer when looking at what happens during compilation.

In a single-project structure, the compiler analyzes a relatively unified project: it resolves dependencies, builds its internal representation, performs type checking, and generates the required output.

When we introduce multiple projects or packages, additional operations become necessary.

**TypeScript.** A project using `tsc` may need to handle multiple `tsconfig.json` files, project references, declaration file generation, cross-package type resolution, different compilation configurations, and workspace dependency resolution. Project references and build mode help manage these relationships, but they also introduce configuration and dependency-graph considerations.

**C#.** Converting folders into separate `.csproj` projects means MSBuild must evaluate multiple projects and their references, determine build order, resolve dependencies, and potentially generate multiple assemblies:

```text
MyApplication/
├── MyApplication.sln
├── Auth/
│   └── Auth.csproj
├── Users/
│   └── Users.csproj
├── Payments/
│   └── Payments.csproj
└── Infrastructure/
    └── Infrastructure.csproj
```

This structure provides stronger isolation, but it also introduces project evaluation, reference management, and additional build orchestration.

These costs are not necessarily proportional to the number of packages — build systems can parallelize independent work, reuse outputs, and perform incremental builds. However, poorly structured project dependencies, unnecessary compilation boundaries, and duplicated work can significantly increase build times.

## 3. The Hidden Cost of Testing

Compilation is only part of the problem. Testing can become more expensive as well.

Imagine an application with twenty independent packages, each with its own test configuration, setup, dependencies, and potentially its own test runner. Running the entire suite might involve discovering all packages, resolving their dependencies, loading multiple testing configurations, initializing separate test environments, running tests across packages, and performing additional integration tests.

Some of these operations may be repeated unnecessarily — particularly when every package independently initializes tools, loads shared dependencies, or performs type checking.

It is important to understand that more packages do not automatically mean more tests or slower tests. A well-designed modular architecture can actually *improve* testing efficiency by allowing isolated tests to run independently. The real problem is unnecessary duplication and poor test orchestration.

A better approach distinguishes between testing levels:

- **Unit tests** test individual modules or components.
- **Integration tests** test interactions between related modules.
- **End-to-end tests** test complete application workflows.

Not every code change should require rebuilding and retesting the entire system.

## 4. The Granularity Problem: How Much Modularity Is Enough?

This is probably the most important architectural decision. There are several levels of separation, and each has different costs and benefits.

### Level 1: Folder-Based Organization

Everything belongs to one project, but the source code is organized into logical directories.

**Advantages:** simple build configuration, minimal dependency-management overhead, easy navigation, shared compilation environment.

**Disadvantages:** less enforcement of module boundaries, and potentially stronger coupling if internal APIs are not controlled.

### Level 2: Modular Monolith

The application remains one deployable project, but its internal modules have clearly defined responsibilities and interfaces:

```text
src/
├── modules/
│   ├── auth/
│   ├── users/
│   ├── payments/
│   └── notifications/
├── shared/
└── infrastructure/
```

**Advantages:** strong logical separation, easier maintenance, controlled dependencies, and simpler deployment and build orchestration than many independent projects.

**Disadvantages:** requires discipline to prevent unwanted dependencies, and does not provide the same isolation as independent projects.

For many applications, this offers an excellent balance between maintainability and development efficiency.

### Level 3: Multiple Projects or Packages

Each major module becomes an independent project or package.

**Advantages:** stronger isolation, independent compilation, reusability across applications, clearer ownership, and potentially independent publishing and deployment.

**Disadvantages:** more configuration, more dependency management, additional build orchestration, more complicated testing pipelines, and greater tooling and debugging complexity.

None of these approaches is universally better. The right choice depends on the actual requirements of the system.

## 5. When Should Something Become a Separate Package?

A separate package or project should provide a meaningful benefit that justifies its additional complexity. Some valid reasons:

**Independent reusability.** If a module is genuinely needed by multiple applications, extracting it into a reusable package can make sense.

**Independent lifecycle.** If a component has its own release cycle, versioning requirements, or maintenance responsibilities, separation can be valuable.

**Isolation.** If a module requires strict dependency restrictions or a different runtime environment, an independent project may be appropriate.

**Independent deployment.** If a component needs to be deployed separately, it may deserve a stronger architectural boundary.

**Team ownership.** When different teams independently develop and maintain components, project boundaries can help establish ownership and responsibilities.

However, if the only reason for creating a package is that a folder contains several files or represents a particular business domain, that might not be enough. A module does not need to be an independently compiled project to be modular.

Here is the intuition I keep coming back to: choose the boundary that matches the *shape* of the thing, not the tidiness of the diagram. A bounded set of platforms, tenants, or deployables is fixed and enumerable — packages fit naturally. A growing collection of features is unbounded — folders scale, packages do not. Turn every feature into a package and fifty features later you are managing a hundred build units, and the architecture that looked cleaner on paper makes every build, test, and refactor cycle measurably slower.

## 6. Incremental Builds and Caching: The Other Side of the Equation

There is an important qualification. Although multiple projects can make clean builds slower, they can also make repeated development workflows faster.

Consider two situations. In a single large project, you change one file but the build system may need to re-evaluate or recompile a substantial part of the application. With multiple independent projects, you change one file in the authentication project and only that project and its affected dependents need rebuilding.

Incremental compilation and caching can provide significant benefits — which means we should not evaluate an architecture based only on its initial build time. We should measure:

- Clean build time.
- Incremental build time.
- Type-checking time.
- Unit testing time.
- Integration testing time.
- Memory consumption.
- Rebuild scope after a small change.

A good architecture should optimize the overall development experience, not just one isolated operation.

## 7. A Practical Benchmark Before Making Architectural Decisions

Instead of assuming that more packages are better or worse, test the actual impact.

Take the same codebase and implement three structures:

| Structure | Organization |
|---|---|
| A | One project with folders |
| B | One project with well-defined modules |
| C | Multiple independent projects/packages |

Keep the source code, dependencies, compiler settings, and hardware as consistent as possible. Then measure:

| Metric | A | B | C |
|---|---|---|---|
| Clean build | Measure | Measure | Measure |
| Incremental build | Measure | Measure | Measure |
| Type checking | Measure | Measure | Measure |
| Unit testing | Measure | Measure | Measure |
| Integration testing | Measure | Measure | Measure |
| Memory usage | Measure | Measure | Measure |

This gives you actual evidence about whether the additional architectural boundaries provide enough value to justify their cost — and helps identify whether the bottleneck comes from project structure, dependency resolution, duplicated work, configuration, or inefficient build tooling.

## 8. The Principle: Minimum Necessary Boundaries

A useful principle for software architecture:

> **Every architectural boundary should have a clear purpose, and its benefits should justify its computational and maintenance costs.**

We should not maximize the number of packages, projects, services, or abstractions simply because modularity is considered a best practice. Instead, aim for the minimum necessary boundaries that provide the isolation, maintainability, reusability, and scalability the system actually needs.

Start with logical modularity. Establish clear interfaces and dependency rules. Introduce independent projects or packages when there is a concrete reason to do so.

This does not mean avoiding modularity. It means understanding that modularity has different levels — and choosing the right level for each part of the system.

## Conclusion

Good architecture is not about creating the largest number of independent components. It is about creating a system that remains understandable, maintainable, and efficient as it grows.

A project can be highly modular without being divided into dozens of packages. Similarly, a large number of independent projects does not automatically make an architecture better. Every new boundary adds another layer that developers and tools must understand and manage.

The real objective is to find the right balance between separation and simplicity.

> **Don't create architectural boundaries just to make the project look more modular. Create them when they solve a real problem.**

An architecture that looks cleaner on paper but makes every build, test, and development cycle unnecessarily expensive might not be an improvement at all.
