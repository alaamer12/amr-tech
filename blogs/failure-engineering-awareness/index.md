---
title: "Failure Engineering Awareness (FEA)"
description: "A failure-centric approach to error modeling, system assessment, and response — distinguishing error events from assessed failure conditions, classifying failures across five dimensions, evaluating them against system purpose, and choosing proportionate policy-driven responses."
date: 2026-12-09
category: "Software Architecture"
tags: [error-handling, reliability, observability, system-design, resilience, failure-engineering]
thumbnail: ./_assets/cover.jpg
order: 0
lang: en
---

# Failure Engineering Awareness (FEA)

**Failure Engineering Awareness** is a software-engineering philosophy and architectural approach that treats failure as a first-class concern throughout a system's design and runtime behavior.

It starts from a simple observation: a system should not merely record that something went wrong. It should be able to determine *what* went wrong, *where* and *why* it happened, *how much* it matters, whether it represents a local error or a wider system failure, and *what response* is appropriate.

This index links every document in the set, in the order a new reader should approach them.

## The core distinction

FEA is built on one foundational separation:

> **An error is an event. A failure is an assessed condition. A response is an intentional decision.**

An *error* is an event or condition indicating that an operation did not proceed as intended — an exception, a failed result, a timeout. A *failure* is an assessed condition in which a system, component, workflow, or capability does not meet its defined requirements. The same error can be harmless in one system and critical in another, so failure is always judged against context, never counted in the abstract.

And the approach has a hard dependency:

> **The quality of Failure Engineering Awareness is limited by the quality of the system's underlying error model.**

A system that reports every problem as one generic exception gives higher layers almost nothing to reason about. FEA therefore begins with structured error engineering — meaningful types, preserved causes, consistent propagation — and only then adds assessment and response on top.

## The three pillars

1. **Failure Identification and Classification** — describing what kind of failure signal occurred across five dimensions: scope, origin, intent, behavior, and severity.
2. **Failure Context and Assessment** — determining what the failure *means* in context: where it happened, what it correlates with, how it is distributed, what it impacts, and whether it is propagating.
3. **Failure Response and Handling** — selecting a proportionate action through explicit policy: ignore, record, retry, fallback, isolate, degrade, recover, escalate, abort, or shutdown.

These pillars sit on a foundation of measurable failure criteria, time-aware thresholds, system state tracking, recovery validation, and continuous reassessment.

## Reading order

1. **[`error-foundation.md`](./error-foundation.md)** — the error-versus-failure distinction and the open-ended error-management maturity spectrum the whole approach depends on.
2. **[`identification.md`](./identification.md)** — Pillar One: the five classification dimensions (scope, origin, intent, behavior, severity).
3. **[`assessment.md`](./assessment.md)** — Pillar Two: failure location, correlation, distribution, impact, propagation, and system-specific failure criteria.
4. **[`thresholds-state.md`](./thresholds-state.md)** — time-based, volume-based, and consecutive-failure thresholds, plus the five-state system health model.
5. **[`response-recovery.md`](./response-recovery.md)** — Pillar Three: the ten response strategies, policy-driven decisions, licensing as a policy problem, and recovery validation.
6. **[`worked-examples.md`](./worked-examples.md)** — a fifty-source scraping system walked end to end, from structured errors to validated recovery.
7. **[`adoption.md`](./adoption.md)** — observability requirements, architectural responsibilities, design principles, anti-patterns, relationship to existing practices, and a seven-phase adoption roadmap.

## Where FEA sits among existing disciplines

FEA is not a replacement for error handling, observability, SRE, fault tolerance, or chaos engineering — it is a unifying approach that *uses* them. Its contribution is the explicit connection between a structured error foundation, contextual failure assessment, and policy-driven response across different system scopes. For the companion philosophy on giving each distinct failure its own explicit identity and explanation, see [Error as Truth](/amr-tech/blogs/error-as-truth/).
