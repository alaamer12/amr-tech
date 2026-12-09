---
title: "Adoption: Observability, Architecture, Principles, and Roadmap"
order: 7
---

This final document covers what an FEA implementation actually looks like: the evidence it needs, the responsibilities it organizes, the principles it holds to, the anti-patterns it avoids, how it relates to practices you already have, and how to adopt it incrementally.

### Observability and evidence

FEA requires reliable evidence about what the system is doing. Useful sources include structured logs, metrics, distributed traces, domain events, health checks, queue and workload measurements, data-quality checks, and security audit events. These complement — not replace — the error-management foundation.

A normalized failure event might look like:

```json
{
  "event_type": "failure_signal",
  "error_code": "EXTRACTION_FAILED",
  "scope": "source",
  "origin": "external_or_unknown",
  "component": "scraper",
  "operation": "extract_record",
  "source_id": "source_x",
  "behavior": "repeated",
  "severity": "high",
  "timestamp": "2026-01-01T12:00:00Z",
  "correlation_id": "example-correlation-id",
  "attempt": 3,
  "retryable": false
}
```

This is an illustrative schema. Production systems should define stable schemas, validate event data, and avoid storing secrets or unnecessary personal information.

One subtlety worth keeping separate: an **error code** identifies a specific error category (`EXTRACTION_FAILED`), while a **failure state** describes an assessed condition at a particular scope (`SOURCE_DEGRADED`, `SCRAPING_WORKFLOW_FAILED`). Keeping them distinct prevents an individual error from being confused with the state of the whole system.

### Architectural responsibilities

A practical FEA implementation organizes into six responsibilities:

| Layer | Responsibility |
| :--- | :--- |
| **Domain and operation** | Executes business operations; produces meaningful typed errors or result outcomes; preserves relevant context; defines domain-specific success criteria. |
| **Error management** | Defines error types and codes; preserves causes; applies consistent handling and propagation; normalizes error information; maps errors to appropriate boundaries. |
| **Failure-signal collection** | Receives structured errors, statuses, and outcome events; adds timestamps and correlation information; aggregates signals by operation, source, component, and time. |
| **Failure assessment** | Evaluates scope, patterns, thresholds, impact, and requirements; determines healthy/degraded/critical/failed; records the evidence behind each assessment. |
| **Response policy** | Selects an approved response; enforces authorization boundaries; executes or recommends actions; records decisions and outcomes. |
| **Recovery validation** | Checks whether recovery succeeded; updates system and component states; returns the system to normal assessment. |

These responsibilities may live in one application or across several services. FEA does not require microservices or a separate runtime framework.

### Design principles

1. **Failure is a first-class concern.** Design systems with failure identification and response in mind.
2. **Errors must carry meaning.** Generic errors destroy the information assessment needs.
3. **Preserve the original cause.** Higher layers add context, not erase evidence.
4. **Separate errors from assessed failures.** An error event does not automatically mean system failure.
5. **Assess at multiple scopes.** Operation, source, component, workflow, dependency, and system states can differ.
6. **Evaluate context and impact.** Counts alone do not describe a failure's importance.
7. **Use time-aware measurements.** Thresholds need windows, sample sizes, and baselines.
8. **Correlate before concluding.** Shared patterns can reveal a common cause, but correlation is not proof.
9. **Choose proportionate responses.** Isolate a failing source when appropriate; do not shut down a system unnecessarily.
10. **Respect domain and security policies.** FEA must not override business ownership or authorization rules.
11. **Validate recovery.** An attempted fix is not proof of restored operation.
12. **Continuously reassess.** System health changes over time and must be evaluated repeatedly.

### Anti-patterns to avoid

- **One generic exception for everything** — removes the information needed to identify and classify failures.
- **Treating every exception as a system failure** — causes unnecessary shutdowns, alerts, and false alarms.
- **Treating a running process as a healthy system** — a process can be alive while its essential work fails.
- **Using one global threshold** — different operations have different criticality, volume, and acceptable failure rates.
- **Retrying every error** — retries can worsen overload, duplicate non-idempotent operations, or repeat permanent failures.
- **Hiding errors after logging** — logging an error does not mean its consequences were handled.
- **Assuming the source of a failure** — preserve uncertainty until the evidence supports a conclusion.
- **Automatically shutting down the whole system** — the response should match the scope and impact.
- **Treating policy rejection as a technical defect** — expired licenses and authorization failures may be correct behavior.
- **Declaring recovery too early** — a component is not healthy because it restarted or one retry succeeded.

### Relationship to existing practices

FEA overlaps with disciplines you likely already use. It is a unifying approach that *uses* them, not a claim that they do not exist:

| Practice | Main contribution | Relationship to FEA |
| :--- | :--- | :--- |
| Error handling | Handles individual errors | Provides the foundational error signals |
| Exception taxonomy | Gives errors meaningful types | Enables classification and decision-making |
| Logging | Records events | Preserves evidence |
| Observability | Explains system behavior | Supplies metrics, traces, and logs for assessment |
| Site Reliability Engineering | Manages service reliability | Provides SLOs, error budgets, and operational methods |
| Fault tolerance | Maintains service despite faults | Provides resilience mechanisms |
| Circuit breaker | Stops repeated calls to an unhealthy dependency | Implements one possible response |
| Chaos engineering | Tests behavior under injected faults | Validates failure handling and resilience |
| Security incident response | Handles suspected security threats | Supports adversarial and security-related responses |

FEA's contribution is the explicit connection between a structured error foundation, contextual failure assessment, and policy-driven response across different system scopes.

### A practical adoption roadmap

FEA should be adopted incrementally, in seven phases:

**Phase 1 — Improve the error foundation.** Inventory existing errors and exceptions; remove overly generic handling that hides distinctions; define stable error codes and categories; preserve causal chains; add operation and component context; establish consistent handling and propagation rules.

**Phase 2 — Define system success and failure criteria.** Identify critical capabilities; define what success means for each; define acceptable degradation; identify critical invariants and non-negotiable requirements; distinguish policy outcomes from technical faults.

**Phase 3 — Add failure-signal collection.** Emit structured events; collect logs, metrics, and traces; track attempts and outcomes; group signals by source, component, operation, and time.

**Phase 4 — Implement failure assessment.** Define scopes and states; add rolling windows and sample-size rules; establish baselines and thresholds; measure distribution and impact; identify repeated, correlated, and cascading patterns.

**Phase 5 — Define response policies.** Map failure conditions to approved actions; set retry and fallback rules; define isolation and degradation behavior; set escalation and shutdown criteria; make decisions auditable.

**Phase 6 — Validate recovery.** Define health checks; verify restored functionality and output quality; use controlled reactivation for isolated components; confirm recovery does not introduce further failures.

**Phase 7 — Improve continuously.** Review recurring failure patterns; adjust thresholds based on evidence; improve error types and context; test failure scenarios; update policies as requirements evolve.

### Core vocabulary

For consistency, the approach uses a fixed vocabulary:

| Term | Definition |
| :--- | :--- |
| **Error** | An event or condition indicating an operation did not proceed as intended |
| **Error signal** | A structured representation of an error or unsuccessful outcome |
| **Error taxonomy** | The organized set of error categories and types |
| **Failure** | An assessed condition in which a capability does not meet its requirements |
| **Failure scope** | The level at which a failure is observed |
| **Failure origin** | The apparent source of the failure |
| **Failure intent** | Whether behavior appears accidental, intentional, adversarial, or unknown |
| **Failure pattern** | The temporal or relational behavior of failures |
| **Failure impact** | The consequence for system capabilities or requirements |
| **Failure criteria** | The conditions used to determine whether a capability has failed |
| **Failure threshold** | A configured measurement boundary used in assessment |
| **Failure assessment** | The process of evaluating signals against context and requirements |
| **Failure response** | The selected action following an assessment |
| **Recovery validation** | Verification that required behavior has been restored |
| **System state** | The current assessed health of a system or capability |

### Formal definition

**Failure Engineering Awareness (FEA)** is a software-engineering philosophy and architectural approach that builds upon a structured error-management foundation to identify, classify, contextualize, assess, and respond to failures at multiple system scopes.

It recognizes that the reliability of failure assessment depends on the quality of the underlying error model. Meaningful error types, preserved causes, consistent handling, and rich context provide the information required to identify failure patterns and determine their impact.

FEA distinguishes individual error events from assessed failure conditions, evaluates those conditions against system purpose and requirements, and selects proportionate responses based on scope, origin, intent, behavior, severity, impact, and time.

Its objective is not to eliminate every error. Its objective is to ensure that a system can recognize when errors matter, understand how they affect its ability to fulfill its purpose, respond appropriately, and verify that the required behavior has been restored.

> **An error is an event. A failure is an assessed condition. A response is an intentional decision.**
>
> **The quality of Failure Engineering Awareness is limited by the quality of the system's underlying error model.**
>
> A system cannot reliably understand what it cannot meaningfully identify. Strong failure awareness therefore begins with strong error engineering.
